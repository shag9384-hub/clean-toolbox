/**
 * Cloudflare Pages Functions 어댑터
 *
 * 기존 Vercel(Node) 스타일 핸들러 `(req, res)` 를 그대로 재사용한다.
 * - context.request(Web Request) → req: method, url, headers(소문자 키), query, body(파싱된 값), socket
 * - res: setHeader/getHeader/removeHeader/status/statusCode/json/send/write/end
 * - context.env(바인딩·시크릿) → process.env 로도 읽히게 동기화
 */

function syncEnv(env) {
  if (!env) return;
  for (const key of Object.keys(env)) {
    const value = env[key];
    if (typeof value !== 'string') continue;
    try {
      if (process.env[key] === undefined) process.env[key] = value;
    } catch (_) { /* 읽기 전용이어도 이미 바인딩되어 있음 */ }
  }
}

function parseQuery(searchParams) {
  const query = {};
  for (const [key, value] of searchParams.entries()) {
    if (Object.prototype.hasOwnProperty.call(query, key)) {
      if (Array.isArray(query[key])) query[key].push(value);
      else query[key] = [query[key], value];
    } else {
      query[key] = value;
    }
  }
  return query;
}

export function adapt(handler, options = {}) {
  return async function onRequest(context) {
    syncEnv(context.env);
    const request = context.request;
    const url = new URL(request.url);
    const headers = {};
    request.headers.forEach((value, key) => { headers[key.toLowerCase()] = value; });
    if (!headers['x-forwarded-for'] && headers['cf-connecting-ip']) {
      headers['x-forwarded-for'] = headers['cf-connecting-ip'];
    }

    let body;
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      const raw = await request.text();
      if (raw) {
        try { body = JSON.parse(raw); } catch (_) { body = raw; }
      } else {
        body = {};
      }
    }

    const nodeReq = {
      method: request.method,
      url: url.pathname + url.search,
      headers,
      query: parseQuery(url.searchParams),
      body,
      socket: { remoteAddress: headers['cf-connecting-ip'] || 'unknown' },
    };

    const state = { status: 200, headers: {}, chunks: [], ended: false };

    const nodeRes = {
      get statusCode() { return state.status; },
      set statusCode(code) { state.status = code; },
      setHeader(name, value) {
        const key = String(name).toLowerCase();
        state.headers[key] = [
          String(name),
          Array.isArray(value) ? value.map(String).join(', ') : String(value),
        ];
        return nodeRes;
      },
      getHeader(name) {
        const hit = state.headers[String(name).toLowerCase()];
        return hit ? hit[1] : undefined;
      },
      hasHeader(name) { return Object.prototype.hasOwnProperty.call(state.headers, String(name).toLowerCase()); },
      removeHeader(name) { delete state.headers[String(name).toLowerCase()]; },
      status(code) { state.status = code; return nodeRes; },
      json(payload) {
        if (!state.headers['content-type']) nodeRes.setHeader('content-type', 'application/json; charset=utf-8');
        return nodeRes.end(JSON.stringify(payload));
      },
      send(payload) {
        if (payload === undefined || payload === null) return nodeRes.end();
        if (typeof payload === 'string') return nodeRes.end(payload);
        return nodeRes.end(JSON.stringify(payload));
      },
      write(chunk) {
        if (chunk !== undefined && chunk !== null) state.chunks.push(typeof chunk === 'string' ? chunk : String(chunk));
        return true;
      },
      end(chunk) {
        if (chunk !== undefined && chunk !== null) nodeRes.write(chunk);
        state.ended = true;
        return nodeRes;
      },
    };

    try {
      await handler(nodeReq, nodeRes);
    } catch (err) {
      console.error('[pages-adapter] handler error:', err && (err.stack || err.message || err));
      if (!state.ended) {
        return new Response(JSON.stringify({ ok: false, mode: 'error', error: 'server_error', message: '서버에서 요청을 처리하지 못했습니다.' }), {
          status: 500,
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
        });
      }
    }

    const outHeaders = new Headers();
    for (const pair of Object.values(state.headers)) outHeaders.set(pair[0], pair[1]);
    if (options.headers) {
      for (const [k, v] of Object.entries(options.headers)) {
        if (!outHeaders.has(k)) outHeaders.set(k, v);
      }
    }

    const status = state.status || 200;
    let payload = state.chunks.length ? state.chunks.join('') : null;
    if (status === 204 || status === 304 || status === 101) payload = null;
    return new Response(payload, { status, headers: outHeaders });
  };
}
