'use strict';

/**
 * 케어툴박스 — 쿠팡 파트너스 상품 검색 프록시 (Vercel Serverless Function)
 *
 * GET /api/search?keyword=허브너트 38mm&limit=10&subId=cleantoolbox
 *
 * - 쿠팡 파트너스 Open API v1 (HMAC-SHA256 / CEA 인증)
 * - 인증 키는 오직 환경변수에서만 읽는다: COUPANG_ACCESS_KEY, COUPANG_SECRET_KEY
 * - 키가 없으면 200 + { ok:false, mode:"demo" } 로 응답해
 *   프론트엔드가 쿠팡 검색 직결 링크(파트너스 태그 유지)로 안전하게 동작하도록 한다.
 */

const crypto = require('crypto');

const API_HOST = 'https://api-gateway.coupang.com';
const SEARCH_PATH = '/v2/providers/affiliate_open_api/apis/openapi/v1/products/search';

const CACHE_TTL_MS = 15 * 60 * 1000; // 15분 인메모리 캐시
const CACHE_MAX = 200;
const LIMIT_MAX = 10;                // 쿠팡 검색 API의 limit 최대값
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 80;                 // IP당 10분에 80회 (업스트림 호출 기준)
const UPSTREAM_TIMEOUT_MS = 8000;
const DEFAULT_SUBID = 'cleantoolbox';

const cache = new Map();
const rateBuckets = new Map();

/* ── HMAC 서명 ───────────────────────────────────────────── */

/** UTC 기준 yyMMdd'T'HHmmss'Z' */
function signedDate(date) {
  const d = date || new Date();
  const p = (n) => String(n).padStart(2, '0');
  return (
    String(d.getUTCFullYear()).slice(-2) +
    p(d.getUTCMonth() + 1) +
    p(d.getUTCDate()) +
    'T' +
    p(d.getUTCHours()) +
    p(d.getUTCMinutes()) +
    p(d.getUTCSeconds()) +
    'Z'
  );
}

/**
 * Authorization: CEA algorithm=HmacSHA256, access-key=..., signed-date=..., signature=...
 * 서명 대상 = signed-date + method + path + query
 */
function buildAuthorization(method, path, query, accessKey, secretKey, datetime) {
  const message = datetime + method + path + query;
  const signature = crypto.createHmac('sha256', secretKey).update(message, 'utf8').digest('hex');
  return (
    'CEA algorithm=HmacSHA256, access-key=' + accessKey +
    ', signed-date=' + datetime +
    ', signature=' + signature
  );
}

/* ── 유틸 ────────────────────────────────────────────────── */

function cleanKeyword(raw) {
  return String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

function cleanSubId(raw) {
  return String(raw == null ? '' : raw)
    .slice(0, 20)
    .replace(/[^\w가-힣-]/g, '');
}

function clampLimit(raw) {
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) return LIMIT_MAX;
  return Math.min(n, LIMIT_MAX);
}

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim();
  if (Array.isArray(fwd) && fwd.length) return String(fwd[0]).trim();
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function takeToken(ip) {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.start > RATE_WINDOW_MS) {
    rateBuckets.set(ip, { start: now, count: 1 });
    return true;
  }
  if (bucket.count >= RATE_MAX) return false;
  bucket.count += 1;
  return true;
}

function getCached(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function setCached(key, value) {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  cache.set(key, { at: Date.now(), value });
}

function normalizeProduct(p) {
  const price = Number(String(p.productPrice == null ? '' : p.productPrice).replace(/[^\d.]/g, '')) || 0;
  return {
    id: String(p.productId == null ? '' : p.productId),
    name: String(p.productName == null ? '' : p.productName),
    price: price,
    image: String(p.productImage == null ? '' : p.productImage),
    url: String(p.productUrl == null ? '' : p.productUrl),
    isRocket: p.isRocket === true || p.isRocket === 'true',
    isFreeShipping: p.isFreeShipping === true || p.isFreeShipping === 'true',
    categoryName: String(p.categoryName == null ? '' : p.categoryName)
  };
}

/** 검색 응답은 data.productData 배열로 온다. */
function extractProducts(body) {
  const data = body && body.data;
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.productData)) return data.productData;
  return [];
}

/* ── 업스트림 호출 ───────────────────────────────────────── */

async function coupangGet(path, query, accessKey, secretKey) {
  const url = API_HOST + path + (query ? '?' + query : '');
  const datetime = signedDate();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: buildAuthorization('GET', path, query, accessKey, secretKey, datetime),
        'Content-Type': 'application/json;charset=UTF-8',
        Accept: 'application/json'
      },
      signal: controller.signal
    });
    let body = null;
    try { body = await upstream.json(); } catch (e) { body = null; }
    return { status: upstream.status, ok: upstream.ok, body: body };
  } catch (err) {
    return { status: 0, ok: false, body: null, error: err && err.message };
  } finally {
    clearTimeout(timer);
  }
}

/* ── 핸들러 ──────────────────────────────────────────────── */

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, mode: 'error', message: 'GET 요청만 지원합니다.' });
  }

  const accessKey = process.env.COUPANG_ACCESS_KEY;
  const secretKey = process.env.COUPANG_SECRET_KEY;

  // 키가 아직 없으면 프론트가 쿠팡 직결 링크로 동작하도록 정직하게 알린다.
  if (!accessKey || !secretKey) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ ok: false, mode: 'demo', message: 'API 키 연결 대기 중' });
  }

  const keyword = cleanKeyword(req.query && req.query.keyword);
  if (!keyword) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({ ok: false, mode: 'error', message: '검색어(keyword)가 필요합니다.' });
  }

  const limit = clampLimit(req.query && req.query.limit);
  const subId = cleanSubId(req.query && req.query.subId) || DEFAULT_SUBID;

  const queryParts = ['keyword=' + encodeURIComponent(keyword), 'limit=' + limit];
  if (subId) queryParts.push('subId=' + encodeURIComponent(subId));
  const query = queryParts.join('&');
  const cacheKey = 'search|' + keyword + '|' + limit + '|' + subId;

  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=600');
    return res.status(200).json(Object.assign({}, cached, { cached: true }));
  }

  if (!takeToken(clientIp(req))) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(429).json({
      ok: false,
      mode: 'error',
      message: '요청이 너무 많아요. 잠시 뒤 다시 검색해 주세요.'
    });
  }

  const upstream = await coupangGet(SEARCH_PATH, query, accessKey, secretKey);

  if (!upstream.status) {
    console.error('[clean-toolbox] coupang request failed:', upstream.error);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({
      ok: false,
      mode: 'error',
      message: '쿠팡 API에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
    });
  }

  if (upstream.status === 401 || upstream.status === 403) {
    console.error('[clean-toolbox] coupang auth failed:', upstream.status);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: false,
      mode: 'error',
      message: '쿠팡 API 인증에 실패했어요. Vercel 환경변수의 액세스 키/시크릿 키를 확인해 주세요.'
    });
  }

  if (upstream.status === 429) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: false,
      mode: 'error',
      message: '쿠팡 API 호출 한도를 넘었어요. 잠시 뒤 다시 검색해 주세요.'
    });
  }

  if (!upstream.ok) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: false,
      mode: 'error',
      message: '쿠팡 API가 오류를 돌려줬어요. (HTTP ' + upstream.status + ')'
    });
  }

  const body = upstream.body;
  if (!body || String(body.rCode) !== '0') {
    console.error('[clean-toolbox] coupang api error:', body && body.rCode, body && body.rMessage);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: false,
      mode: 'error',
      message: '쿠팡 API 오류: ' + String((body && body.rMessage) || '알 수 없는 오류')
    });
  }

  const products = extractProducts(body)
    .map(normalizeProduct)
    .filter((p) => p.name && p.price > 0)
    .slice(0, limit);

  const payload = {
    ok: true,
    mode: 'live',
    kind: 'search',
    keyword: keyword,
    count: products.length,
    products: products
  };

  if (products.length) setCached(cacheKey, payload);

  res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=600');
  return res.status(200).json(Object.assign({}, payload, { cached: false }));
};
