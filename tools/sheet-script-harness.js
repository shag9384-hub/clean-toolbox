/**
 * 케어툴박스 견적 시트 스크립트(google-apps-script.gs) 오프라인 검증 — JS 본체
 * 구글 스프레드시트·ContentService 등을 흉내 낸 가짜 객체로 doPost/setup 흐름을 실제로 돌린다.
 *
 * 실행: python3 tools/test-sheet-script.py   (표시 줄 자리에 원본 .gs 코드가 들어간다)
 */
var PASS = 0;
var FAILS = [];

function ok(cond, name, extra) {
  if (cond) {
    PASS += 1;
    OUT.push('  ✓ ' + name);
  } else {
    FAILS.push(name + (extra ? ' — ' + extra : ''));
    OUT.push('  ✗ ' + name + (extra ? ' — ' + extra : ''));
  }
}
function section(t) { OUT.push(''); OUT.push(t); }
var OUT = [];

/* ── 가짜 스프레드시트 ───────────────────────────────────── */
function makeRange(rows, r, c, nr, nc) {
  var api = {
    getValues: function () {
      var out = [];
      for (var i = 0; i < nr; i += 1) {
        var src = rows[r - 1 + i] || [];
        var line = [];
        for (var j = 0; j < nc; j += 1) line.push(src[c - 1 + j] === undefined ? '' : src[c - 1 + j]);
        out.push(line);
      }
      return out;
    },
    setValues: function (vals) {
      for (var i = 0; i < vals.length; i += 1) {
        var idx = r - 1 + i;
        while (rows.length <= idx) rows.push([]);
        var line = rows[idx];
        for (var j = 0; j < vals[i].length; j += 1) line[c - 1 + j] = vals[i][j];
      }
      return api;
    },
    setNumberFormat: function () { return api; },
    setFontWeight: function () { return api; },
    setFontColor: function () { return api; },
    setBackground: function () { return api; },
    setWrap: function () { return api; },
    setDataValidation: function () { return api; },
    setConditionalFormatRules: function () { return api; },
    clearConditionalFormatRules: function () { return api; }
  };
  return api;
}

function makeSheet(name) {
  var rows = [];
  return {
    _name: name,
    _rows: rows,
    getName: function () { return name; },
    getLastRow: function () { return rows.length; },
    getLastColumn: function () { return rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0); },
    getMaxRows: function () { return Math.max(rows.length + 999, 1000); },
    appendRow: function (r) { rows.push(r.slice()); },
    setFrozenRows: function () {},
    setColumnWidth: function () {},
    getRange: function (r, c, nr, nc) { return makeRange(rows, r, c, nr === undefined ? 1 : nr, nc === undefined ? 1 : nc); }
  };
}

function makeSpreadsheet(title) {
  var sheets = {};
  return {
    getName: function () { return title; },
    getId: function () { return 'test-sheet-id'; },
    getUrl: function () { return 'https://docs.google.com/spreadsheets/d/test-sheet-id/edit'; },
    getSpreadsheetTimeZone: function () { return 'Asia/Seoul'; },
    getSheetByName: function (n) { return sheets[n] || null; },
    insertSheet: function (n) { sheets[n] = makeSheet(n); return sheets[n]; },
    sheet: function (n) { return sheets[n] || null; }
  };
}

/* ── 가짜 구글 서비스 (ENV 를 통해 매번 새로 연결) ───────── */
var ENV = null;

function pad2(n) { return (n < 10 ? '0' : '') + n; }
function kstParts(d) {
  var t = new Date(d.getTime() + 9 * 3600 * 1000);
  return { y: t.getUTCFullYear(), M: pad2(t.getUTCMonth() + 1), d: pad2(t.getUTCDate()),
    H: pad2(t.getUTCHours()), m: pad2(t.getUTCMinutes()), s: pad2(t.getUTCSeconds()) };
}

var SpreadsheetApp = {
  getActiveSpreadsheet: function () { return ENV.containerBound ? ENV.ss : null; },
  create: function () { return ENV.ss; },
  openById: function () { return ENV.ss; },
  flush: function () {},
  newDataValidation: function () {
    var c = { requireValueInList: function () { return c; }, setAllowInvalid: function () { return c; }, build: function () { return { kind: 'validation' }; } };
    return c;
  },
  newConditionalFormatRule: function () {
    var c = { whenTextEqualTo: function () { return c; }, setBackground: function () { return c; },
      setFontColor: function () { return c; }, setRanges: function () { return c; }, build: function () { return { kind: 'rule' }; } };
    return c;
  }
};

var Utilities = {
  formatDate: function (date, tz, fmt) {
    var p = kstParts(date);
    return fmt.replace('yyyy', String(p.y)).replace('MM', p.M).replace('dd', p.d)
      .replace('HH', p.H).replace('mm', p.m).replace('ss', p.s);
  }
};

var ContentService = {
  MimeType: { JSON: 'application/json', JAVASCRIPT: 'application/javascript' },
  createTextOutput: function (s) {
    var out = { _text: String(s), _mime: '', setMimeType: function (m) { out._mime = m; return out; }, getContent: function () { return out._text; } };
    return out;
  }
};

var LockService = { getScriptLock: function () { return { waitLock: function () {}, releaseLock: function () {} }; } };

var CacheService = {
  getScriptCache: function () {
    return {
      get: function (k) { return ENV.cache.hasOwnProperty(k) ? ENV.cache[k] : null; },
      put: function (k, v) { ENV.cache[k] = String(v); },
      remove: function (k) { delete ENV.cache[k]; }
    };
  }
};

var PropertiesService = {
  getScriptProperties: function () {
    return {
      getProperty: function (k) { return ENV.props.hasOwnProperty(k) ? ENV.props[k] : null; },
      setProperty: function (k, v) { ENV.props[k] = String(v); }
    };
  }
};

var Session = {
  getEffectiveUser: function () { return { getEmail: function () { return 'owner@example.com'; } }; },
  getActiveUser: function () { return { getEmail: function () { return 'owner@example.com'; } }; }
};

var MailApp = { sendEmail: function (o) { ENV.sent.push(o); } };
var Logger = { log: function () {} };

function newEnv(containerBound) {
  ENV = {
    containerBound: containerBound === undefined ? true : containerBound,
    ss: makeSpreadsheet('케어툴박스 견적 접수'),
    sent: [],
    cache: {},
    props: {}
  };
  return ENV;
}

/* ── 실제 .gs 코드 ──────────────────────────────────────── */
//<<GS>>

/* ── 요청 도우미 ────────────────────────────────────────── */
function post(data) {
  return { postData: { type: 'text/plain', contents: JSON.stringify(data) }, parameter: {} };
}
function parse(res) { return JSON.parse(res.getContent()); }

var BASE = {
  sido: '인천', sigungu: '미추홀구', device: '벽걸이 에어컨', service: '에어컨 청소',
  memo: '2대, 곰팡이 냄새', phone: '010-4031-9266', source: 'clean-toolbox'
};

/* ── 1. 첫 접수에서 시트·머리글 자동 생성 ───────────────── */
section('[1] 첫 접수 → 시트·머리글 자동 생성');
(function () {
  var env = newEnv();
  var res = parse(doPost(post({ sido: BASE.sido, sigungu: BASE.sigungu, device: BASE.device, service: BASE.service,
    memo: BASE.memo, phone: BASE.phone, source: BASE.source, createdAt: '2026-12-04T07:19:51.000Z' })));
  ok(res.ok === true, '응답 ok:true', JSON.stringify(res));
  ok(/^CT-\d{8}-\d{4}-\d{4}$/.test(res.order_no || ''), '접수번호 형식 CT-YYYYMMDD-HHmm-xxxx', res.order_no);

  var sh = env.ss.sheet('견적접수');
  ok(!!sh, "'견적접수' 시트 생성");
  ok(sh && sh.getLastRow() === 2, '머리글 1줄 + 데이터 1줄', 'lastRow=' + (sh && sh.getLastRow()));
  if (!sh) return;

  var head = sh.getRange(1, 1, 1, HEAD.length).getValues()[0];
  ok(head.join('|') === HEAD.join('|'), '머리글 순서 일치', head.join('|'));

  var row = sh.getRange(2, 1, 1, HEAD.length).getValues()[0];
  ok(row[COL.at - 1] === '2026-12-04 16:19:51', '접수시각 서울 시각 변환 (UTC 07:19 → 16:19)', row[0]);
  ok(row[COL.phone - 1] === '010-4031-9266', '연락처 원문 보존', row[COL.phone - 1]);
  ok(row[COL.sido - 1] === '인천' && row[COL.sigungu - 1] === '미추홀구', '지역 2열 분리');
  ok(row[COL.device - 1] === '벽걸이 에어컨' && row[COL.service - 1] === '에어컨 청소', '기기·서비스 분리');
  ok(row[COL.memo - 1] === '2대, 곰팡이 냄새', '증상 메모');
  ok(row[COL.status - 1] === '신규', '상태 기본값 신규');
  ok(row[COL.source - 1] === 'clean-toolbox', '유입 경로');
  ok(String(row[COL.raw - 1]).indexOf('"phone":"010-4031-9266"') >= 0, '원문(JSON) 보관');
  ok(row[COL.name - 1] === '', '고객명은 폼에 칸이 없어 빈칸');
}());

/* ── 2. 같은 접수 재전송 → 중복 방지 ────────────────────── */
section('[2] 같은 접수 두 번 → 한 줄만');
(function () {
  var env = newEnv();
  var p = { sido: BASE.sido, sigungu: BASE.sigungu, device: BASE.device, service: BASE.service,
    memo: BASE.memo, phone: BASE.phone, source: BASE.source, createdAt: '2026-12-04T07:19:51.000Z' };
  doPost(post(p));
  var again = parse(doPost(post(p)));
  ok(again.ok === true && again.duplicate === true, '중복으로 표시', JSON.stringify(again));
  ok(env.ss.sheet('견적접수').getLastRow() === 2, '줄이 늘지 않음', 'lastRow=' + env.ss.sheet('견적접수').getLastRow());

  var another = parse(doPost(post({ sido: BASE.sido, sigungu: BASE.sigungu, device: BASE.device, service: BASE.service,
    memo: '', phone: BASE.phone, source: BASE.source, createdAt: '2026-12-04T07:21:03.000Z' })));
  ok(another.ok === true && !another.duplicate, '같은 번호라도 다른 시각이면 새 접수', JSON.stringify(another));
  ok(env.ss.sheet('견적접수').getLastRow() === 3, '새 접수는 한 줄 추가');
}());

/* ── 3. 잘못된 요청 ─────────────────────────────────────── */
section('[3] 잘못된 요청 거절');
(function () {
  newEnv();
  var noPhone = parse(doPost(post({ sido: '인천', sigungu: '미추홀구', device: '벽걸이 에어컨', service: '에어컨 청소', memo: '', phone: '', source: 'clean-toolbox' })));
  ok(noPhone.ok === false && /연락처/.test(noPhone.message || ''), '연락처 없으면 ok:false', JSON.stringify(noPhone));

  var shortPhone = parse(doPost(post({ sido: '인천', sigungu: '미추홀구', device: '벽걸이 에어컨', service: '에어컨 청소', memo: '', phone: '12-34', source: 'clean-toolbox' })));
  ok(shortPhone.ok === false, '번호가 너무 짧으면 거절');

  var form = parse(doPost({ parameter: { sido: '인천', sigungu: '연수구', device: '스탠드 에어컨', service: '에어컨 청소', memo: '', phone: '032-123-4567', source: 'clean-toolbox', createdAt: '2026-12-04T08:00:00.000Z' } }));
  ok(form.ok === true, 'JSON이 아닌 폼 전송도 접수', JSON.stringify(form));

  var broken = parse(doPost({ postData: { contents: '{이건 JSON 아님' }, parameter: {} }));
  ok(broken.ok === false && /연락처/.test(broken.message || ''), '깨진 본문은 빈 값으로 보고 거절');
}());

/* ── 4. 스팸 제한 ───────────────────────────────────────── */
section('[4] 같은 번호 반복 → 제한');
(function () {
  newEnv();
  var results = [];
  for (var i = 0; i < 7; i += 1) {
    results.push(parse(doPost(post({ sido: '인천', sigungu: '미추홀구', device: '벽걸이 에어컨', service: '세탁기 수리',
      memo: '', phone: '010-4031-9266', source: 'clean-toolbox', createdAt: '2026-12-04T09:00:0' + i + '.000Z' }))));
  }
  var accepted = 0;
  for (var j = 0; j < results.length; j += 1) if (results[j].ok) accepted += 1;
  ok(accepted === CFG.RATE_LIMIT, '10분에 ' + CFG.RATE_LIMIT + '건까지만 접수', 'accepted=' + accepted);
  ok(results[6].ok === false, '넘으면 거절', JSON.stringify(results[6]));
}());

/* ── 5. GET — 목록은 내보내지 않는다 ────────────────────── */
section('[5] GET 은 핑만');
(function () {
  newEnv();
  doPost(post({ sido: '인천', sigungu: '미추홀구', device: '벽걸이 에어컨', service: '에어컨 청소', memo: '', phone: '010-4031-9266', source: 'clean-toolbox', createdAt: '2026-12-04T07:19:51.000Z' }));
  var text = doGet({ parameter: {} }).getContent();
  var res = JSON.parse(text);
  ok(res.ok === true && res.app === 'clean-toolbox', 'GET ok:true');
  ok(text.indexOf('010-4031-9266') < 0 && text.indexOf('4031') < 0, 'GET 응답에 연락처가 없다', text);
  ok(doGet({ parameter: { callback: 'cb' } }).getContent().indexOf('cb(') === 0, 'JSONP 콜백 지원');
}());

/* ── 6. setup / selfCheck / summary / testWrite ─────────── */
section('[6] 확인 도구');
(function () {
  var env = newEnv();
  var out = setup();
  ok(/준비 완료/.test(out), 'setup() 실행 결과 안내', out.split('\n')[0]);
  var sh = env.ss.sheet('견적접수');
  ok(sh.getLastRow() === 1, 'setup 만으로는 데이터 줄이 생기지 않음', 'lastRow=' + sh.getLastRow());
  setup();
  ok(env.ss.sheet('견적접수').getLastRow() === 1, 'setup 두 번 실행해도 머리글 한 줄', 'lastRow=' + sh.getLastRow());

  var check = selfCheck();
  ok(check.sheetReady === true && check.rows === 0, 'selfCheck — 시트 준비됨', JSON.stringify(check.rows));
  ok(check.timezone === 'Asia/Seoul', 'selfCheck — 시간대');

  var test = testWrite();
  ok(/"ok":true/.test(test), 'testWrite() 접수됨', test);
  var sum = summary();
  ok(sum.total === 1 && sum.byStatus['신규'] === 1 && sum.today === 1, 'summary() 집계', JSON.stringify(sum));
}());

/* ── 7. 단독 스크립트 · 메일 알림 ───────────────────────── */
section('[7] 단독 스크립트 · 메일 알림');
(function () {
  var env = newEnv(false);
  var res = parse(doPost(post({ sido: '인천', sigungu: '미추홀구', device: '벽걸이 에어컨', service: '에어컨 청소', memo: '', phone: '010-4031-9266', source: 'clean-toolbox', createdAt: '2026-12-04T07:19:51.000Z' })));
  ok(res.ok === true, '활성 시트가 없어도 새 시트에 접수');
  ok(env.ss.sheet('견적접수').getLastRow() === 2, '자동 만든 시트에 머리글+1줄');

  var env2 = newEnv();
  CFG.MAIL_ON_ORDER = true;
  doPost(post({ sido: '인천', sigungu: '미추홀구', device: '벽걸이 에어컨', service: '에어컨 청소', memo: '', phone: '010-4031-9266', source: 'clean-toolbox', createdAt: '2026-12-04T07:19:51.000Z' }));
  ok(env2.sent.length === 1, '메일 알림 1건 발송', 'sent=' + env2.sent.length);
  ok(env2.sent[0] && env2.sent[0].to === 'owner@example.com', '받는 사람 = 시트 주인');
  ok(env2.sent[0] && /010-4031-9266/.test(env2.sent[0].body), '메일 본문에 연락처');
  CFG.MAIL_ON_ORDER = false;

  var env3 = newEnv();
  doPost(post({ sido: '인천', sigungu: '미추홀구', device: '벽걸이 에어컨', service: '에어컨 청소', memo: '', phone: '010-4031-9266', source: 'clean-toolbox', createdAt: '2026-12-04T07:19:51.000Z' }));
  ok(env3.sent.length === 0, '기본값은 메일 안 보냄(권한 승인 최소화)');
}());

/* ── 8. 긴 메모 · 특수문자 ──────────────────────────────── */
section('[8] 긴 메모 · 특수문자');
(function () {
  var env = newEnv();
  var memo = '<script>alert(1)</script>' + (new Array(2000).join('가'));
  doPost(post({ sido: '인천', sigungu: '미추홀구', device: '벽걸이 에어컨', service: '에어컨 청소', memo: memo, phone: '010-4031-9266', source: 'clean-toolbox', createdAt: '2026-12-04T07:19:51.000Z' }));
  var row = env.ss.sheet('견적접수').getRange(2, 1, 1, HEAD.length).getValues()[0];
  ok(String(row[COL.memo - 1]).length === 1000, '메모는 1000자로 자름', String(row[COL.memo - 1]).length);
  ok(String(row[COL.memo - 1]).indexOf('<script>') >= 0, '내용은 그대로 저장(시트는 텍스트로 취급)');
}());

/* ── 결과 ───────────────────────────────────────────────── */
var __result = { pass: PASS, fails: FAILS, out: OUT };
