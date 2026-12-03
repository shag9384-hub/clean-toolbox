/* 케어툴박스 — 전국 오더 (전국 공식인증점 지도)
 * 구조: 세수해 공식인증점 찾기(sesuhae-map.pages.dev)의 서비스 선택 → 동네·주소 검색 /
 *       내 위치 / 시·도·시군구 지도 → 거리순 지점 카드 흐름을 케어툴박스 톤으로 통합.
 * 데이터: js/data/regions.js · dongs.js · shapes.js · find.js(통계청 SGIS, mapcn-kr CC BY 4.0)
 *         js/data/network.js(세수해 공식인증점 공개 목록 + 한스홈케어)
 * 지도·검색 데이터는 오더 탭을 처음 열 때만 내려받는다(약 270KB).
 */
(function () {
  'use strict';
  if (window.CTOrder) return;

  var DATA = [
    '/js/data/regions.js',
    '/js/data/dongs.js',
    '/js/data/shapes.js',
    '/js/data/find.js',
    '/js/data/network.js'
  ];

  /* 오더 접수 엔드포인트 (구글 시트 웹앱 / Supabase Edge Function 주소를 넣으면 즉시 작동)
   * 비워 두면 '빠른 견적 접수' 폼·폼 점프 버튼·'견적 접수' 링크를 화면에서 아예 숨긴다.
   * (index.html 의 form 은 hidden 으로 시작하고, 여기 값이 있을 때만 JS 가 다시 보여 준다.)
   * 채우면 폼·검증·접수 모달이 그대로 되살아난다. */
  var ORDER_API_URL = '';

  /* 접수 API 가 연결됐을 때만 견적 폼을 노출한다 */
  function formOn() { return !!ORDER_API_URL; }

  var NEAR_KM = 50;
  var MAX_BRANCH = 5;
  var NS = 'http://www.w3.org/2000/svg';

  /* 시·도 지도 표시 범위·생략 지역 (세수해 지도와 동일) */
  var CROP = { '인천': [126.26, 37.32, 126.81, 37.70] };
  var HIDE = { '경북': ['울릉군'] };
  var LABEL = {
    '서울': [126.98, 37.56], '인천': [126.62, 37.43], '경기': [127.3, 37.22], '강원': [128.3, 37.72],
    '충북': [127.72, 36.78], '세종': [127.26, 36.58], '충남': [126.82, 36.5], '대전': [127.39, 36.33],
    '전북': [127.12, 35.76], '경북': [128.78, 36.35], '대구': [128.58, 35.84], '울산': [129.24, 35.54],
    '부산': [129.06, 35.18], '경남': [128.25, 35.3], '전남광주': [126.92, 34.86], '제주': [126.55, 33.38]
  };

  var NET = null;
  var SVCS = [];
  var TAGS = [];
  var MEMBERS = {};
  var REGIONS = {};
  var DONGS = {};
  var DPOS = {};
  var FIND = null;
  var FEATS = [];
  var Q = 1000;

  var ready = false;
  var inited = false;
  var loading = null;
  var mapDrawn = false;

  var state = { svc: '', region: '', selected: '', here: null };
  var pendingSvc = '';

  /* ── 유틸 ─────────────────────────────────────── */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function byId(id) { return document.getElementById(id); }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function escAttr(value) { return esc(value).replace(/\n/g, '&#10;'); }

  function svcOf(id) {
    for (var i = 0; i < SVCS.length; i += 1) if (SVCS[i].id === id) return SVCS[i];
    return null;
  }

  function tagOf(id) {
    for (var i = 0; i < TAGS.length; i += 1) if (TAGS[i].id === id) return TAGS[i];
    return null;
  }

  function key() { return state.region + ' ' + state.selected; }

  function loadScript(src) {
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = function () { resolve(true); };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
  }

  function ensureData() {
    if (ready) return Promise.resolve(true);
    if (loading) return loading;
    loading = DATA.reduce(function (chain, src) {
      return chain.then(function (ok) {
        if (!ok) return false;
        return loadScript(src);
      });
    }, Promise.resolve(true)).then(function (ok) {
      ready = !!ok;
      return ready;
    });
    return loading;
  }

  /* ── 위치 계산 ────────────────────────────────── */
  function posOf(regKey, dong) {
    var a = DPOS[regKey];
    if (!a) return null;
    var i = 0;
    if (dong) {
      var idx = (DONGS[regKey] || '').split(' ').indexOf(dong);
      if (idx >= 0) i = idx + 1;
    }
    return [a[2 * i] / 1000, a[2 * i + 1] / 1000];
  }

  function km(a, b) {
    var R = 6371, r = Math.PI / 180;
    var dy = (b[1] - a[1]) * r, dx = (b[0] - a[0]) * r;
    var h = Math.sin(dy / 2) * Math.sin(dy / 2) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dx / 2) * Math.sin(dx / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function fmtDist(d) {
    if (!isFinite(d)) return '';
    if (d < 1) return '1km 이내';
    if (d < 10) return '약 ' + d.toFixed(1) + 'km';
    return '약 ' + Math.round(d) + 'km';
  }

  function nearestArea(p) {
    var best = null;
    Object.keys(DPOS).forEach(function (k) {
      var a = DPOS[k];
      for (var i = 0; i < a.length; i += 2) {
        var dd = Math.pow(a[i] / 1000 - p[0], 2) * 0.64 + Math.pow(a[i + 1] / 1000 - p[1], 2);
        if (!best || dd < best[1]) best = [k, dd];
      }
    });
    return best && best[0];
  }

  /* ── 서비스 선택 ──────────────────────────────── */
  function setSvc(id, opts) {
    opts = opts || {};
    state.svc = svcOf(id) ? id : '';
    var on = !!state.svc;

    var cards = document.querySelectorAll('#svcCards .svc-card');
    Array.prototype.forEach.call(cards, function (btn) {
      var active = btn.getAttribute('data-svc') === state.svc;
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    var locator = byId('orderLocator');
    if (locator) locator.hidden = !on;

    renderSvcBar();
    if (on) {
      if (formOn()) syncFormService();
      if (state.selected || state.region) {
        state.here = posOf(key(), '');
      }
      renderList();
      drawMap();
      renderBranches();
      if (opts.scroll !== false && window.innerWidth <= 760) {
        var target = byId('orderLocator');
        if (target) {
          try { target.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { target.scrollIntoView(); }
        }
      }
    }
  }

  function renderSvcBar() {
    var bar = byId('svcBar');
    if (!bar) return;
    bar.innerHTML = SVCS.map(function (s) {
      var on = s.id === state.svc;
      return '<button type="button" class="svc-bar__btn' + (on ? ' is-on' : '') + '" data-svc="' + esc(s.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span aria-hidden="true">' + esc(s.icon) + '</span> ' + esc(s.label) + '</button>';
    }).join('');
  }

  /* ── 지도 ─────────────────────────────────────── */
  function buildFeatures() {
    var G = window.SESU_GEO;
    if (!G || !Array.isArray(G.f)) return [];
    Q = G.q || 1000;
    return G.f.map(function (item) {
      return {
        r: item[0],
        n: item[1],
        rings: item[2].map(function (d) {
          var pts = [[d[0], d[1]]];
          for (var i = 2; i < d.length; i += 2) {
            var last = pts[pts.length - 1];
            pts.push([last[0] + d[i], last[1] + d[i + 1]]);
          }
          return pts;
        })
      };
    });
  }

  function drawMap() {
    var box = byId('regionMap');
    var back = byId('mapBack');
    var status = byId('mapStatus');
    if (!box) return;

    if (!FEATS.length) {
      box.innerHTML = '<p class="map-loading">지도를 불러오지 못했습니다. 아래 목록에서 지역을 선택해 주세요.</p>';
      if (status) status.textContent = '';
      return;
    }

    var nat = !state.region;
    if (back) back.hidden = nat;

    var fs = nat ? FEATS : FEATS.filter(function (f) { return f.r === state.region; });
    var gk = nat ? function (f) { return f.r; } : function (f) { return f.n; };
    var hide = nat ? [] : (HIDE[state.region] || []);
    var b = [1e9, 1e9, -1e9, -1e9];

    function ringArea(ring) {
      var s = 0;
      for (var i = 0; i < ring.length; i += 1) {
        var a1 = ring[i], a2 = ring[(i + 1) % ring.length];
        s += a1[0] * a2[1] - a2[0] * a1[1];
      }
      return Math.abs(s / 2);
    }

    var rings0 = [];
    fs.forEach(function (f) {
      if (hide.indexOf(f.n) >= 0) return;
      rings0 = rings0.concat(f.rings);
    });
    var amax = 0;
    rings0.forEach(function (r) { amax = Math.max(amax, ringArea(r)); });

    rings0.forEach(function (ring) {
      if (!nat && ringArea(ring) < amax * 0.02) return; // 아주 작은 외딴 섬은 범위에서 제외
      for (var i = 0; i < ring.length; i += 1) {
        var x = ring[i][0], y = ring[i][1];
        if (x < b[0]) b[0] = x;
        if (y < b[1]) b[1] = y;
        if (x > b[2]) b[2] = x;
        if (y > b[3]) b[3] = y;
      }
    });
    if (b[0] > b[2]) { box.innerHTML = '<p class="map-loading">지도를 그리지 못했습니다. 목록에서 선택해 주세요.</p>'; return; }

    var cut = hide.length > 0;
    var xmin = b[0] / Q, ymin = b[1] / Q, xmax = b[2] / Q, ymax = b[3] / Q;
    var crop = nat ? null : CROP[state.region];
    if (crop) { xmin = crop[0]; ymin = crop[1]; xmax = crop[2]; ymax = crop[3]; }

    var W = 600;
    /* 좁은 화면에서는 지도 글자가 너무 작아지므로 SVG 단위 글자를 키워 화면 크기를 보정한다 */
    var fontScale = Math.max(1, Math.min(1.5, W / (box.clientWidth || W)));
    var cos = Math.cos((ymin + ymax) / 2 * Math.PI / 180);
    var scale = Math.min(560 / Math.max((xmax - xmin) * cos, 1e-3), (nat ? 600 : 490) / Math.max(ymax - ymin, 1e-3));
    var height = (ymax - ymin) * scale + 40;
    var xpad = (W - (xmax - xmin) * cos * scale) / 2;

    function P(c) { return [xpad + (c[0] / Q - xmin) * cos * scale, 20 + (ymax - c[1] / Q) * scale]; }
    function pt(c) { var p = P(c); return p[0].toFixed(1) + ',' + p[1].toFixed(1); }

    var groups = new Map();
    fs.forEach(function (f) {
      var k = gk(f);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push.apply(groups.get(k), f.rings);
    });

    /* 경계선: 같은 묶음 안의 공유 변은 감추고 다른 묶음과의 경계·해안선만 그린다 */
    var E = new Map();
    function edgeKey(a, c) {
      return (a[0] < c[0] || (a[0] === c[0] && a[1] < c[1])) ? a + '|' + c : c + '|' + a;
    }
    groups.forEach(function (rs, k) {
      rs.forEach(function (r) {
        for (var i = 0; i < r.length; i += 1) {
          var e = edgeKey(r[i], r[(i + 1) % r.length]);
          var v = E.get(e);
          E.set(e, v === undefined ? k : (v === k || v === '=' ? '=' : '*'));
        }
      });
    });

    var bd = [], done = new Set();
    groups.forEach(function (rs) {
      rs.forEach(function (r) {
        var open = false;
        for (var i = 0; i < r.length; i += 1) {
          var a = r[i], c = r[(i + 1) % r.length];
          var e = edgeKey(a, c);
          if (E.get(e) === '=' || done.has(e)) { open = false; continue; }
          done.add(e);
          if (!open) { bd.push('M' + pt(a)); open = true; }
          bd.push('L' + pt(c));
        }
      });
    });

    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + height.toFixed(0));
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', (nat ? '전국 시·도' : state.region + ' 시·군·구') + ' 지도');

    function centroid(r) {
      var p = r.map(P), a = 0, cx = 0, cy = 0;
      for (var i = 0; i < p.length; i += 1) {
        var p1 = p[i], p2 = p[(i + 1) % p.length];
        var c = p1[0] * p2[1] - p2[0] * p1[1];
        a += c; cx += (p1[0] + p2[0]) * c; cy += (p1[1] + p2[1]) * c;
      }
      return Math.abs(a) < 1e-6 ? [p[0][0], p[0][1], 0] : [cx / (3 * a), cy / (3 * a), Math.abs(a / 2)];
    }

    /* 인증점이 있는 지역 표시 */
    var hasBranch = {};
    branchesForService().forEach(function (br) { hasBranch[nat ? br.r : br.n] = true; });

    var labels = [];
    groups.forEach(function (rs, k) {
      var path = document.createElementNS(NS, 'path');
      path.setAttribute('d', rs.map(function (r) { return 'M' + r.map(pt).join('L') + 'Z'; }).join(''));
      path.setAttribute('fill-rule', 'evenodd');
      path.setAttribute('class', 'map-region' + (hasBranch[k] ? ' has-branch' : '') + (!nat && k === state.selected ? ' is-sel' : ''));
      path.setAttribute('tabindex', '0');
      path.setAttribute('role', 'button');
      path.setAttribute('aria-label', k);
      var go = nat
        ? function () { pickSido(k); }
        : function () { choose(state.region, k); };
      path.addEventListener('click', go);
      path.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
      });
      var title = document.createElementNS(NS, 'title');
      title.textContent = k;
      path.appendChild(title);
      svg.appendChild(path);

      var x, y;
      if (nat && LABEL[k]) { var lp = P([LABEL[k][0] * Q, LABEL[k][1] * Q]); x = lp[0]; y = lp[1]; }
      else {
        var cs = rs.map(centroid).filter(function (c) { return c[0] >= 10 && c[0] <= W - 10 && c[1] >= 10 && c[1] <= height - 10; });
        if (!cs.length) return;
        var biggest = cs.reduce(function (m, c) { return c[2] > m[2] ? c : m; });
        x = biggest[0]; y = biggest[1];
      }
      x = Math.min(Math.max(x, 26), W - 26);
      y = Math.min(Math.max(y, 16), height - 10);
      var t = document.createElementNS(NS, 'text');
      t.setAttribute('x', x.toFixed(1));
      t.setAttribute('y', y.toFixed(1));
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('dominant-baseline', 'middle');
      var baseSize = nat ? (/^(서울|인천|대전|세종|울산|대구|부산)$/.test(k) ? 11 : 14) : (groups.size > 20 ? 11.5 : 13);
      t.setAttribute('font-size', (baseSize * fontScale).toFixed(1));
      if (!nat && k === state.selected) t.setAttribute('class', 'is-sel-label');
      t.textContent = k;
      labels.push(t);
    });

    var bp = document.createElementNS(NS, 'path');
    bp.setAttribute('d', bd.join(''));
    bp.setAttribute('class', 'map-line');
    svg.appendChild(bp);
    labels.forEach(function (t) { svg.appendChild(t); });

    box.replaceChildren(svg);
    if (Object.keys(hasBranch).length) {
      var legend = document.createElement('p');
      legend.className = 'map-legend';
      legend.innerHTML = '<i aria-hidden="true"></i> 초록 지역 = 인증점 있는 곳';
      box.appendChild(legend);
    }
    mapDrawn = true;

    if (status) {
      status.textContent = nat
        ? '시·도를 눌러 주세요 · 2026.07 행정구역 기준'
        : (crop || cut ? state.region + ' · 먼 섬 일부 생략 (목록에서 선택 가능)' : state.region + ' · 2026.07 행정구역 기준');
    }
  }

  /* ── 목록·검색 ─────────────────────────────────── */
  function pickSido(r) {
    state.region = r;
    state.selected = '';
    state.here = null;
    var search = byId('areaSearch');
    if (search) search.value = '';
    renderTabs();
    renderList();
    drawMap();
    renderBranches();
  }

  function choose(r, n, dong) {
    state.region = r;
    state.selected = n;
    var p = posOf(r + ' ' + n, dong || '');
    if (p) state.here = { p: p, label: r + ' ' + n + (dong ? ' ' + dong : '') };
    else state.here = null;

    var search = byId('areaSearch');
    if (search) search.value = '';
    var msg = byId('gpsMsg');
    if (msg) msg.textContent = '';

    renderTabs();
    renderList();
    drawMap();
    renderBranches();

    if (window.innerWidth <= 760) {
      var panel = byId('branchPanel');
      if (panel) {
        try { panel.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { panel.scrollIntoView(); }
      }
    }
  }

  function renderTabs() {
    var wrap = byId('sidoTabs');
    if (!wrap) return;
    wrap.innerHTML = Object.keys(REGIONS).map(function (r) {
      var on = r === state.region;
      return '<button type="button" class="sido-tab' + (on ? ' is-on' : '') + '" data-sido="' + esc(r) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(r) + '</button>';
    }).join('');
  }

  function renderList() {
    var search = byId('areaSearch');
    var found = byId('foundList');
    var list = byId('areaList');
    if (!search || !found || !list) return;

    var raw = search.value.trim();
    found.hidden = !raw;
    if (!raw) found.innerHTML = '';

    if (raw) {
      var res = FIND ? FIND.findPlaces(raw) : [];
      found.innerHTML = res.length
        ? res.map(function (x) {
          var label = x.r + ' ' + x.n + (x.via ? ' · ' + x.via : '');
          return '<button type="button" data-r="' + esc(x.r) + '" data-n="' + esc(x.n) + '" data-dong="' + esc((x.via || '').replace(/ 부근$/, '')) + '">' + esc(label) + '</button>';
        }).join('')
        : '<span class="area-empty">검색 결과가 없어요. 시·도에서 직접 골라 주세요.</span>';
    }

    if (!state.region) {
      list.innerHTML = '<span class="area-empty">시·도를 고르면 시·군·구 목록이 나옵니다.</span>';
      return;
    }

    var counts = {};
    branchesForService().forEach(function (br) { counts[br.n] = (counts[br.n] || 0) + 1; });

    list.innerHTML = (REGIONS[state.region] || []).map(function (n) {
      var on = state.selected === n;
      var c = counts[n] || 0;
      return '<button type="button" class="area-btn' + (on ? ' is-on' : '') + '" data-area="' + esc(n) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        esc(n) + (c ? '<i>' + c + '</i>' : '') + '</button>';
    }).join('');
  }

  /* ── 지점 ─────────────────────────────────────── */
  function hasSvc(m) {
    if (!state.svc) return true;
    var list = (m && Array.isArray(m.svc) && m.svc.length) ? m.svc : SVCS.map(function (s) { return s.id; });
    return list.indexOf(state.svc) !== -1;
  }

  function branchesForService() {
    var out = [];
    Object.keys(MEMBERS).forEach(function (k) {
      var arr = MEMBERS[k];
      if (!Array.isArray(arr)) return;
      var sp = k.indexOf(' ');
      var r = k.slice(0, sp), n = k.slice(sp + 1);
      arr.forEach(function (m) {
        if (!m || !m.name || !hasSvc(m)) return;
        var p = posOf(k, m.dong);
        out.push({
          k: k, r: r, n: n, m: m, p: p,
          d: (state.here && state.here.p && p) ? km(state.here.p, p) : Infinity
        });
      });
    });
    return out;
  }

  var DIAG = {
    repair: { label: '세탁기 고장 증상 먼저 확인', href: 'https://xn--vj4b2pu87b.com/search', sub: '세수해 바로진단 · 모델·증상 선택 30초' }
  };

  function smsBody() {
    var S = svcOf(state.svc) || {};
    var where = state.here && state.here.label && state.here.label !== '현재 위치'
      ? state.here.label
      : (state.selected ? key() : '');
    var lines = ['[케어툴박스 ' + (S.label || '') + ' 문의]'];
    if (state.svc === 'repair') lines.push('세탁기 모델명: ', '고장 증상: ');
    else if (state.svc === 'aclean') lines.push('에어컨 종류(벽걸이/스탠드/시스템): ', '대수: ', '희망 날짜: ');
    else lines.push('세탁기 종류(통돌이/드럼): ', '모델명: ', '희망 날짜: ');
    lines.push('주소: ' + where);
    return lines.join('\n');
  }

  function telHref(phone) { return 'tel:' + String(phone).replace(/[^0-9+]/g, ''); }

  function isMobile(phone) { return /^01[016789]/.test(String(phone).replace(/[^0-9]/g, '')); }

  function branchCardHtml(br) {
    var m = br.m;
    var badges = (Array.isArray(m.tags) ? m.tags : []).map(tagOf).filter(Boolean).map(function (t) {
      return '<span class="tag-chip" style="color:' + esc(t.color) + ';background:' + esc(t.bg) + '">' + esc(t.icon) + ' ' + esc(t.label) + '</span>';
    }).join('');

    var head = '<div class="branch__top"><strong>' + esc(m.name) + '</strong>';
    if (br.k === key()) head += '<span class="branch__badge">이 지역 담당</span>';
    if (isFinite(br.d)) head += '<span class="branch__dist">' + esc(fmtDist(br.d)) + '</span>';
    head += '</div>';

    var addr = m.addr ? (m.addr + (m.addr2 ? ' ' + m.addr2 : '')) : br.k + (m.dong ? ' ' + m.dong : '');
    var body = '';
    if (badges) body += '<div class="branch__tags">' + badges + '</div>';
    body += '<p class="branch__addr">' + esc(addr) + '</p>';
    if (m.rep) body += '<p class="branch__muted">대표 ' + esc(m.rep) + '</p>';
    if (m.note) body += '<p class="branch__muted">' + esc(m.note) + '</p>';

    var actions = '';
    /* 견적 폼이 숨겨진 동안에는 폼으로 보내는 '견적 접수' 링크도 감춘다 */
    var links = Array.isArray(m.links) ? m.links.filter(function (l) {
      return l && l.href && (formOn() || l.href !== '#orderForm');
    }) : [];
    if (m.phone) {
      actions += '<span class="branch__phone">' + esc(m.phone) + '</span>';
      if (isMobile(m.phone)) {
        actions += '<div class="branch__btns">' +
          '<a class="btn-sms" href="sms:' + esc(m.phone.replace(/[^0-9]/g, '')) + '?&amp;body=' + escAttr(encodeURIComponent(smsBody())) + '">💬 문자 문의</a>' +
          '<a class="btn-tel" href="' + esc(telHref(m.phone)) + '">📞 전화 문의</a>' +
          '</div>' +
          '<p class="branch__note">※ 기사님이 작업 중에는 전화 연결이 어려울 수 있습니다. ' +
          (state.svc === 'repair' ? '세탁기 모델명과 고장 증상' : '제품 종류와 희망 날짜') +
          '를 문자로 남겨 주시면 확인 후 빠르게 연락드리겠습니다.</p>';
      } else {
        actions += '<div class="branch__btns"><a class="btn-tel" href="' + esc(telHref(m.phone)) + '">📞 연락 문의하기</a></div>';
      }
    } else if (links.length) {
      actions += '<div class="branch__btns branch__btns--wrap">' + links.map(function (l) {
        var ext = /^https?:/i.test(l.href) ? ' target="_blank" rel="noopener noreferrer nofollow"' : '';
        return '<a class="btn-tel" href="' + esc(l.href) + '"' + ext + '>' + esc(l.label) + ' ↗</a>';
      }).join('') + '</div>';
    }

    if (m.url && /^https?:\/\//i.test(m.url) && !links.length) {
      actions += '<a class="branch__home" href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer nofollow">인증점 미니홈피 바로가기 ↗</a>';
    }

    return '<article class="branch" data-branch="' + esc(m.name) + '">' + head + body + actions + '</article>';
  }

  function hqHtml() {
    if (!NET || !NET.hq) return '';
    return '<div class="hq-box">' +
      '<span class="hq-box__tag">본사 고객센터</span>' +
      '<a class="hq-box__tel" href="' + esc(telHref(NET.hq.phone)) + '">' + esc(NET.hq.phone) + '</a>' +
      '<p>가까운 공식인증점이 없거나 연결이 어려우면 본사에서 안내해 드립니다.</p>' +
      '</div>';
  }

  function renderBranches() {
    var head = byId('branchHead');
    var list = byId('branchList');
    var hq = byId('hqBox');
    if (!head || !list || !hq) return;

    var S = svcOf(state.svc) || { icon: '', label: '' };
    hq.innerHTML = hqHtml();

    if (!state.selected) {
      var groups = {};
      Object.keys(MEMBERS).forEach(function (k) {
        groups[k] = MEMBERS[k].filter(function (m) { return m && hasSvc(m); }).length;
      });
      var chips = Object.keys(groups).filter(function (k) { return groups[k] > 0; }).map(function (k) {
        var sp = k.indexOf(' ');
        return '<button type="button" class="area-chip" data-r="' + esc(k.slice(0, sp)) + '" data-n="' + esc(k.slice(sp + 1)) + '">' +
          esc(k) + ' <i>' + groups[k] + '</i></button>';
      }).join('');

      head.innerHTML = '<span class="branch-tag">' + esc(S.icon) + ' ' + esc(S.label) + ' 공식인증점</span>' +
        '<h3>' + (state.region ? esc(state.region) + ' 지역' : '전국 공식인증점') + '</h3>' +
        '<p class="branch-desc">' + (state.region
          ? '지도나 아래 목록에서 시·군·구를 눌러 주세요.'
          : '지도에서 시·도를 누르거나, 동네·주소를 검색하거나, 바로 가고 싶은 지역을 눌러 주세요.') + '</p>' +
        (chips ? '<div class="area-chips">' + chips + '</div>' : '');
      list.innerHTML = '';
      return;
    }

    var title = (state.here && state.here.label && state.here.label !== '현재 위치') ? state.here.label : key();
    var arr = branchesForService();
    var same = arr.filter(function (b) { return b.k === key(); }).sort(function (a, b) { return a.d - b.d; });
    var near = arr.filter(function (b) { return b.k !== key() && isFinite(b.d) && b.d <= NEAR_KM; }).sort(function (a, b) { return a.d - b.d; });
    var picked = same.concat(near).slice(0, MAX_BRANCH);

    head.innerHTML = '<span class="branch-tag">' + esc(S.icon) + ' ' + esc(S.label) + ' 공식인증점</span>' +
      '<h3>' + esc(title) + '</h3>' +
      '<p class="branch-desc">' + (picked.length
        ? ((state.here && state.here.label === '현재 위치') ? '현재 위치에서' : '선택한 지역에서') + ' 가까운 순서입니다. 문자·전화로 바로 문의하세요.'
        : '가까운 ' + esc(S.label) + ' 인증점이 아직 없습니다. 본사에서 안내해 드립니다.') + '</p>';

    var quoteBtn = formOn()
      ? '<button type="button" class="btn-quote-jump" id="quoteJump">📝 전화 없이 빠른 견적 접수 →</button>'
      : '';

    list.innerHTML = picked.length
      ? picked.map(branchCardHtml).join('') + quoteBtn
      : '<p class="branch-empty">이 지역은 아직 공식인증점이 없어요. 인천은 한스홈케어, 그 외 지역은 본사 고객센터로 문의해 주세요.</p>' +
        quoteBtn;
  }

  /* ── 내 위치 ──────────────────────────────────── */
  function onGps() {
    var msg = byId('gpsMsg');
    if (!navigator.geolocation) {
      if (msg) msg.textContent = '이 기기에서는 위치 확인을 지원하지 않습니다. 지역을 직접 선택해 주세요.';
      return;
    }
    if (msg) msg.textContent = '위치 확인 중…';
    navigator.geolocation.getCurrentPosition(function (pos) {
      var p = [pos.coords.longitude, pos.coords.latitude];
      var k = nearestArea(p);
      if (!k || p[1] < 32.8 || p[1] > 38.8 || p[0] < 124 || p[0] > 132) {
        if (msg) msg.textContent = '국내 위치를 찾지 못했습니다. 지역을 직접 선택해 주세요.';
        return;
      }
      var i = k.indexOf(' ');
      choose(k.slice(0, i), k.slice(i + 1));
      state.here = { p: p, label: '현재 위치' };
      renderBranches();
      if (msg) msg.textContent = '현재 위치 기준으로 가까운 인증점을 보여 드립니다.';
    }, function () {
      if (msg) msg.textContent = '위치 권한이 없어 확인하지 못했습니다. 지역을 직접 선택해 주세요.';
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }

  /* ── 견적 폼 ──────────────────────────────────── */
  function fillFormRegions() {
    var sido = byId('regionSido');
    var sigungu = byId('regionSigungu');
    if (!sido) return;

    sido.innerHTML = '<option value="">선택</option>' + Object.keys(REGIONS).map(function (r) {
      return '<option value="' + esc(r) + '">' + esc(r) + '</option>';
    }).join('');

    sigungu.innerHTML = '<option value="">시·도를 먼저 선택</option>';
    sigungu.disabled = true;
  }

  function syncFormSigungu(selectedArea) {
    var sido = byId('regionSido');
    var sigungu = byId('regionSigungu');
    if (!sido || !sigungu) return;
    var list = REGIONS[sido.value] || [];
    sigungu.innerHTML = '<option value="">' + (list.length ? '선택' : '시·도를 먼저 선택') + '</option>' +
      list.map(function (g) { return '<option value="' + esc(g) + '">' + esc(g) + '</option>'; }).join('');
    sigungu.disabled = !list.length;
    if (selectedArea && list.indexOf(selectedArea) >= 0) sigungu.value = selectedArea;
  }

  function syncFormService() {
    var sel = byId('service');
    if (!sel) return;
    var map = { repair: '세탁기 수리', wclean: '세탁기 청소', aclean: '에어컨 청소' };
    var v = map[state.svc];
    if (v) sel.value = v;
  }

  function prefillForm() {
    var sido = byId('regionSido');
    var sigungu = byId('regionSigungu');
    var svc = byId('service');
    if (!sido || !sigungu) return;
    if (state.region && REGIONS[state.region]) {
      sido.value = state.region;
      syncFormSigungu(state.selected);
    }
    if (svc && svcOf(state.svc)) {
      var map = { repair: '세탁기 수리', wclean: '세탁기 청소', aclean: '에어컨 청소' };
      svc.value = map[state.svc];
    }
  }

  function goQuote() {
    var form = byId('orderForm');
    if (!form || !formOn()) return;
    prefillForm();
    try { form.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { form.scrollIntoView(); }
    var phone = byId('phone');
    if (phone) setTimeout(function () { try { phone.focus({ preventScroll: true }); } catch (e) {} }, 350);
  }

  function phoneOk(v) { return /^0\d{8,10}$/.test(String(v || '').replace(/[^0-9]/g, '')); }

  function orderPayload() {
    return {
      sido: (byId('regionSido') || {}).value || '',
      sigungu: (byId('regionSigungu') || {}).value || '',
      device: (byId('device') || {}).value || '',
      service: (byId('service') || {}).value || '',
      memo: ((byId('memo') || {}).value || '').trim(),
      phone: ((byId('phone') || {}).value || '').trim(),
      source: 'clean-toolbox',
      createdAt: new Date().toISOString()
    };
  }

  function orderText(p) {
    return [
      '[케어툴박스 세척·수리 상담]',
      '지역: ' + p.sido + ' ' + p.sigungu,
      '기기: ' + p.device,
      '희망 서비스: ' + p.service,
      p.memo ? '증상: ' + p.memo : '증상: (메모 없음)',
      '연락처: ' + p.phone
    ].join('\n');
  }

  function bindForm() {
    var form = byId('orderForm');
    if (!form || !formOn()) return;

    var sido = byId('regionSido');
    var sigungu = byId('regionSigungu');
    var device = byId('device');
    var service = byId('service');
    var phone = byId('phone');
    var memo = byId('memo');
    var memoCount = byId('memoCount');
    var agree = byId('agree');
    var foot = byId('formFoot');
    var notice = byId('formNotice');

    if (sido) {
      sido.addEventListener('change', function () {
        syncFormSigungu();
        clearError(sido);
      });
    }
    [sigungu, device, service, phone].forEach(function (el) {
      if (!el) return;
      el.addEventListener('change', function () { clearError(el); });
      el.addEventListener('input', function () { clearError(el); });
    });

    if (memo && memoCount) {
      memo.addEventListener('input', function () { memoCount.textContent = String(memo.value.length); });
    }

    if (foot) {
      foot.textContent = '입력하신 정보는 오더 매칭 목적으로만 사용됩니다.';
      if (notice) notice.hidden = true;
    }

    function fieldOf(el) { return el ? el.closest('.field') : null; }
    function markError(el) { var f = fieldOf(el); if (f) f.classList.add('is-error'); }
    function clearError(el) { var f = fieldOf(el); if (f) f.classList.remove('is-error'); }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var firstBad = null;
      [[sido, true], [sigungu, true], [device, true], [service, true]].forEach(function (pair) {
        var el = pair[0];
        if (el && pair[1] && !el.value) { markError(el); firstBad = firstBad || el; }
      });
      if (phone && !phoneOk(phone.value)) { markError(phone); firstBad = firstBad || phone; }
      if (agree && !agree.checked && window.CTToast) window.CTToast('연락처 수집·이용 동의에 체크해 주세요.');

      if (firstBad) {
        try { firstBad.focus(); } catch (err) {}
        return;
      }

      var payload = orderPayload();

      if (!ORDER_API_URL) {
        window.CTModal(
          '<h2 id="modalTitle">오더 매칭은 곧 열립니다</h2>' +
          '<p class="modal__sub">지금은 사전 안내 단계라 <b>입력하신 내용은 어디에도 전송·저장되지 않았습니다.</b> 바로 상담이 필요하면 내용을 복사해 DM으로 보내거나, 아래 번호로 전화해 주세요.</p>' +
          '<div class="modal__notice">' + esc(payload.sido + ' ' + payload.sigungu + ' · ' + payload.device + ' · ' + payload.service) + '</div>' +
          '<button type="button" class="btn-primary" data-copy="1" data-copy-text="' + escAttr(orderText(payload)) + '"><span>문의 내용 복사하기</span></button>' +
          '<a class="btn-secondary" href="' + esc(telHref('1833-3363')) + '">📞 세수해 본사 고객센터 1833-3363</a>' +
          '<a class="btn-secondary" href="https://www.daangn.com/kr/local-profile/%ED%95%9C%EC%8A%A4%ED%99%88%EC%BC%80%EC%96%B4-1vm4bhryn8nq/" target="_blank" rel="noopener noreferrer nofollow">인천 · 당근에서 한스홈케어 문의 ↗</a>' +
          '<a class="btn-secondary" href="https://www.threads.com/@hans_homecare_" target="_blank" rel="noopener noreferrer nofollow">스레드 @hans_homecare_ 로 보내기 ↗</a>' +
          '<p class="modal__foot">정식 오픈하면 이 화면에서 접수 즉시 가까운 기사님께 전달됩니다.</p>'
        );
        return;
      }

      var btn = form.querySelector('.btn-order');
      if (btn) { btn.disabled = true; btn.textContent = '접수 중…'; }

      fetch(ORDER_API_URL, {
        method: 'POST',
        /* 구글 시트 웹앱(Apps Script)은 OPTIONS 사전 요청을 받지 않는다.
         * 'application/json' 대신 'text/plain' 으로 보내면 사전 요청 없이 바로 전송되고,
         * 서버(doPost)는 본문을 그대로 JSON.parse 해서 읽는다. */
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(payload)
      })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json().catch(function () { return {}; }); })
        .then(function (json) {
          if (json && json.ok === false) throw new Error(json.message || '접수 실패');
          form.reset();
          if (memoCount) memoCount.textContent = '0';
          if (sigungu) {
            sigungu.disabled = true;
            sigungu.innerHTML = '<option value="">시·도를 먼저 선택</option>';
          }
          window.CTModal(
            '<h2 id="modalTitle">접수되었습니다</h2>' +
            '<p class="modal__sub">확인 후 가까운 기사님을 매칭해 연락드릴게요. 영업시간 내 순차 안내됩니다.</p>' +
            '<button type="button" class="btn-primary" data-close="1">확인</button>'
          );
        })
        .catch(function () {
          window.CTModal(
            '<h2 id="modalTitle">접수가 되지 않았어요</h2>' +
            '<p class="modal__sub">잠시 뒤 다시 시도해 주세요. 급하시면 본사 고객센터로 바로 문의하실 수 있습니다.</p>' +
            '<a class="btn-primary" href="' + esc(telHref('1833-3363')) + '">📞 1833-3363 전화하기</a>' +
            '<button type="button" class="btn-secondary" data-close="1">닫기</button>'
          );
        })
        .then(function () {
          if (btn) { btn.disabled = false; btn.textContent = '사전 접수 신청하기'; }
        });
    });
  }

  function bindPartner() {
    var btn = byId('partnerBtn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      window.CTModal(
        '<h2 id="modalTitle">전국 파트너 기사님 합류</h2>' +
        '<p class="modal__sub">오더가 열리면 지역 기준으로 가까운 기사님께 먼저 알림이 갑니다. 지금은 명단을 미리 받아 두는 단계예요.</p>' +
        '<ul class="modal__list">' +
          '<li><b>자격</b> 에어컨·세탁기 분해 청소 또는 수리 경력 보유</li>' +
          '<li><b>지역</b> 전국 · 활동 가능 시·군·구 등록</li>' +
          '<li><b>진행</b> 오더 알림 → 수락 → 방문 견적 → 작업 완료</li>' +
          '<li><b>정산</b> 오픈 시점에 별도 안내</li>' +
        '</ul>' +
        '<a class="btn-primary" href="https://www.threads.com/@hans_homecare_" target="_blank" rel="noopener noreferrer nofollow">스레드 DM으로 합류 문의 ↗</a>' +
        '<a class="btn-secondary" href="https://link.inpock.co.kr/hak" target="_blank" rel="noopener noreferrer nofollow">문의 링크 모음 열기 ↗</a>' +
        '<p class="modal__foot">문의 시 활동 지역과 경력 기간을 함께 적어 주시면 매칭 준비에 도움이 됩니다.</p>'
      );
    });
  }

  /* ── 이벤트 연결 ──────────────────────────────── */
  function bind() {
    var cards = document.querySelectorAll('#svcCards .svc-card');
    Array.prototype.forEach.call(cards, function (btn) {
      btn.addEventListener('click', function () { setSvc(btn.getAttribute('data-svc')); });
    });

    var bar = byId('svcBar');
    if (bar) {
      bar.addEventListener('click', function (e) {
        var b = e.target.closest('[data-svc]');
        if (!b) return;
        if (b.getAttribute('data-svc') !== state.svc) setSvc(b.getAttribute('data-svc'), { scroll: false });
      });
    }

    var tabs = byId('sidoTabs');
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var b = e.target.closest('[data-sido]');
        if (b) pickSido(b.getAttribute('data-sido'));
      });
    }

    var list = byId('areaList');
    if (list) {
      list.addEventListener('click', function (e) {
        var b = e.target.closest('[data-area]');
        if (b) choose(state.region, b.getAttribute('data-area'));
      });
    }

    var found = byId('foundList');
    if (found) {
      found.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-r]');
        if (!b) return;
        choose(b.getAttribute('data-r'), b.getAttribute('data-n'), b.getAttribute('data-dong') || '');
      });
    }

    var search = byId('areaSearch');
    if (search) {
      search.addEventListener('input', renderList);
      search.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var first = byId('foundList') ? byId('foundList').querySelector('button') : null;
        if (first) first.click();
      });
    }

    var gps = byId('gpsBtn');
    if (gps) gps.addEventListener('click', onGps);

    var back = byId('mapBack');
    if (back) back.addEventListener('click', function () { pickSido(''); });

    var branchList = byId('branchList');
    if (branchList) {
      branchList.addEventListener('click', function (e) {
        if (e.target.closest('#quoteJump')) goQuote();
      });
    }

    var panel = byId('branchPanel');
    if (panel) {
      panel.addEventListener('click', function (e) {
        var chip = e.target.closest('.area-chip');
        if (chip) choose(chip.getAttribute('data-r'), chip.getAttribute('data-n'));
      });
    }

    bindForm();
    bindPartner();
  }

  /* 접수 API 가 없으면 견적 폼을 화면에서 빼 둔다 (JS 없이도 hidden 유지) */
  function applyApiState() {
    var form = byId('orderForm');
    if (form) form.hidden = !formOn();
  }

  function init() {
    NET = window.CT_NETWORK || {};
    SVCS = NET.services || [];
    TAGS = NET.tags || [];
    MEMBERS = NET.members || {};
    REGIONS = window.SESU_REGIONS || {};
    DONGS = window.SESU_DONGS || {};
    DPOS = window.SESU_DPOS || {};
    FIND = window.SESU_FIND || null;
    FEATS = buildFeatures();

    applyApiState();
    fillFormRegions();
    bind();
    renderTabs();
    renderList();
    drawMap();
    renderBranches();
    inited = true;

    if (pendingSvc) {
      setSvc(pendingSvc, { scroll: false });
      pendingSvc = '';
    }
  }

  function fail() {
    var box = byId('regionMap');
    if (box) box.innerHTML = '<p class="map-loading">지역 데이터를 불러오지 못했습니다. 새로고침하거나 본사 고객센터(1833-3363)로 문의해 주세요.</p>';
    var panel = byId('branchHead');
    if (panel) panel.innerHTML = '<p class="branch-desc">지역 데이터를 불러오지 못했습니다. 본사 고객센터(1833-3363)로 문의해 주세요.</p>';
  }

  function activate() {
    if (inited) return;
    if (!ensureData || inited) return;
    ensureData().then(function (ok) {
      if (ok && !inited) init();
      else if (!ok) fail();
    });
  }

  window.CTOrder = { activate: activate };

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (!inited) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      var panel = byId('panel-order');
      if (panel && !panel.hidden) drawMap();
    }, 220);
  });

  /* ?s=repair·wclean·aclean 공유 링크로 바로 열기 */
  function boot() {
    applyApiState();
    var qs = '';
    try { qs = new URLSearchParams(location.search).get('s') || ''; } catch (e) { qs = ''; }
    if (qs) {
      pendingSvc = qs;
      var tab = document.querySelector('.tab[data-tab="order"]');
      if (tab) tab.click();
      else if (!byId('panel-order').hidden) activate();
      return;
    }
    var panel = byId('panel-order');
    if (panel && !panel.hidden) activate();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
