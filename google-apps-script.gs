/**
 * ============================================================================
 * 케어툴박스 | 빠른 견적 접수 → 구글 시트 (Apps Script 웹앱)
 * ============================================================================
 * 사이트(clean-toolbox)의 '빠른 견적 접수' 폼이 POST 하는 JSON 을
 * 구글 시트에 한 줄씩 차곡차곡 쌓습니다. 서버도 결제도 없이 0원.
 *
 * ---------------------------------------------------------------- 1분 설치
 *  1. 구글 드라이브 → 새로 만들기 → Google 스프레드시트
 *     (이름은 자유. 예: 케어툴박스 견적 접수)
 *  2. 시트 위쪽 메뉴 [확장 프로그램] → [Apps Script]
 *  3. 편집기의 기본 코드(Code.gs)를 전부 지우고 이 파일 내용을 그대로 붙여넣기 → 저장(Ctrl+S / ⌘+S)
 *     · 저장한 뒤 위쪽 함수 선택창에서 setup 을 고르고 [실행] 한 번 → '견적접수' 시트와 머리글이 자동 생성
 *       (건너뛰어도 됩니다. 첫 접수가 들어올 때 같은 모양으로 자동으로 만들어집니다.)
 *  4. 오른쪽 위 [배포] → [새 배포] → 왼쪽 톱니바퀴에서 '웹 앱' 선택
 *       · 설명        : 케어툴박스 견적
 *       · 다음 사용자로 실행 : 나
 *       · 액세스 권한  : 모든 사용자      ← '모든 사용자'여야 사이트에서 접수됩니다
 *     → [배포] → [액세스 승인] → 내 구글 계정 선택 → (안전하지 않음 → 계속) → 허용
 *     → 나오는 '웹 앱 URL'(.../exec) 복사
 *  5. js/order.js 맨 위 ORDER_API_URL 에 그 URL 을 넣고 배포하면 끝.
 *
 * ---------------------------------------------------------------- 참고
 *  · 코드를 고친 뒤에는 [배포] → [배포 관리] → 연필(수정) → 버전 '새 버전' → [배포].
 *    (새 배포를 또 만들면 URL 이 새로 생기니, 이미 사이트에 넣은 URL 은 '배포 관리'에서 고칩니다.)
 *  · 새 접수를 메일로도 받고 싶으면 아래 CFG.MAIL_ON_ORDER 를 true 로.
 *    메일 권한 승인이 한 번 더 뜨는 게 번거로우면 시트 메뉴 [도구] → [알림 설정] 으로 대신하세요.
 *  · 이 웹앱은 주소를 아는 사람이면 누구나 POST 할 수 있습니다. 그래서 GET 으로 접수 목록을
 *    내보내지 않습니다(손님 연락처 보호). 접수 확인은 시트에서만 하세요.
 *  · 폼은 연락처·지역·기기·서비스·증상만 받습니다(이름 칸 없음). 이름을 받고 싶으면 폼에 칸을
 *    하나 추가하면 아래 '고객명' 열에 자동으로 들어갑니다.
 * ============================================================================
 */

var CFG = {
  // 새 접수 알림을 받을 메일. 비워 두면 이 시트 주인 계정으로 갑니다.
  OWNER_EMAIL: '',
  MAIL_ON_ORDER: false,          // true 로 바꾸면 새 접수마다 메일 알림
  MAIL_SUBJECT: '새 견적 접수',

  SHEET: '견적접수',
  TIMEZONE: 'Asia/Seoul',
  SITE: 'https://clean-toolbox.vercel.app',

  RATE_LIMIT: 5,                 // 같은 번호로 10분에 최대 몇 건까지 받을지 (스팸 방지)
  RATE_WINDOW: 600               // 초
};

/* 시트 머리글 — order.js 의 payload(sido, sigungu, device, service, memo, phone, source, createdAt)
 * 를 사람이 바로 읽기 좋은 순서로 폅니다. 맨 끝 '원문(JSON)' 은 나중에 확인·복구용. */
var HEAD = ['접수시각', '접수번호', '고객명', '연락처', '시·도', '시·군·구',
  '기기', '희망 서비스', '증상 메모', '상태', '담당 메모', '유입', '원문(JSON)'];

var COL = { at: 1, no: 2, name: 3, phone: 4, sido: 5, sigungu: 6, device: 7,
  service: 8, memo: 9, status: 10, note: 11, source: 12, raw: 13 };

var STATUS_LIST = ['신규', '연락완료', '방문예약', '완료', '취소'];

/* ==========================================================================
 * 0. 시트 찾기 (시트에 붙은 스크립트 · script.google.com 단독 프로젝트 모두 지원)
 *    · 시트에서 [확장 프로그램] → Apps Script 로 열면 활성 시트를 그대로 씁니다.
 *    · script.google.com 에서 단독으로 만든 경우 활성 시트가 없어 새로 만들고 ID 를 저장합니다.
 *      (프로젝트 설정 > 스크립트 속성 SPREADSHEET_ID 에 ID 를 넣으면 그 시트를 씁니다.)
 * ========================================================================== */
function getTargetSpreadsheet_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;

  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (err) {
      // 저장된 ID 가 지워졌거나 열 수 없으면 새로 만든다.
    }
  }

  var created = SpreadsheetApp.create('케어툴박스 견적 접수');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

/* ==========================================================================
 * 1. 시트 준비 (한 번만 — 다시 실행해도 안전)
 * ========================================================================== */
function setup() {
  var ss = getTargetSpreadsheet_();
  var sh = ensureSheet_(ss, CFG.SHEET);

  // 연락처 열은 문자 형식으로 (앞자리 0 유지)
  sh.getRange(2, COL.phone, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@');
  sh.setColumnWidth(COL.at, 135);
  sh.setColumnWidth(COL.no, 150);
  sh.setColumnWidth(COL.name, 85);
  sh.setColumnWidth(COL.phone, 125);
  sh.setColumnWidth(COL.sido, 75);
  sh.setColumnWidth(COL.sigungu, 95);
  sh.setColumnWidth(COL.device, 130);
  sh.setColumnWidth(COL.service, 130);
  sh.setColumnWidth(COL.memo, 320);
  sh.setColumnWidth(COL.status, 90);
  sh.setColumnWidth(COL.note, 200);
  sh.setColumnWidth(COL.source, 110);
  sh.setColumnWidth(COL.raw, 260);

  sh.getRange(2, COL.memo, Math.max(sh.getMaxRows() - 1, 1), 1).setWrap(true);

  // 상태 드롭다운
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(STATUS_LIST, true)
    .setAllowInvalid(true)
    .build();
  sh.getRange(2, COL.status, Math.max(sh.getMaxRows() - 1, 1), 1).setDataValidation(rule);

  // 상태 색 — 신규는 노랑, 완료는 초록, 취소는 회색 (상태 칸에만)
  try {
    var statusRange = sh.getRange(2, COL.status, Math.max(sh.getMaxRows() - 1, 1), 1);
    statusRange.setConditionalFormatRules([
      statusRule_(statusRange, '신규', '#FFF2CC', '#7F6000'),
      statusRule_(statusRange, '연락완료', '#DDEBF7', '#1F4E79'),
      statusRule_(statusRange, '방문예약', '#E2EFDA', '#375623'),
      statusRule_(statusRange, '완료', '#C6EFCE', '#006100'),
      statusRule_(statusRange, '취소', '#EDEDED', '#7F7F7F')
    ]);
  } catch (err) { /* 조건부 서식은 없어도 접수에 지장 없음 */ }

  SpreadsheetApp.flush();
  return '준비 완료 — [' + CFG.SHEET + '] 시트를 확인하세요.\n' +
    '시트 이름: ' + ss.getName() + '\n' +
    '시트 주소: ' + ss.getUrl() + '\n' +
    '다음: [배포] → [새 배포] → 웹 앱 → 액세스 권한 \'모든 사용자\' → URL 복사';
}

function statusRule_(range, text, bg, fg) {
  return SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo(text)
    .setBackground(bg)
    .setFontColor(fg)
    .setRanges([range])
    .build();
}

function ensureSheet_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]);
    var h = sh.getRange(1, 1, 1, HEAD.length);
    h.setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#0F2A44');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* ==========================================================================
 * 2. 웹에서 오는 요청
 *    · POST : 견적 접수 저장 ({ok:true} 응답)
 *    · GET  : 살아 있는지 확인(ping)만. 접수 목록은 내보내지 않는다.
 * ========================================================================== */
function doPost(e) {
  var out;
  try {
    var data = readBody_(e);
    var type = String(data.type || 'order');

    if (type === 'ping') {
      out = { ok: true, pong: true, sheet: CFG.SHEET };
    } else {
      out = saveOrder_(data);
    }
  } catch (err) {
    out = { ok: false, message: '서버 오류: ' + String(err && err.message ? err.message : err) };
  }
  return json_(out);
}

function doGet(e) {
  var p = (e && e.parameter) || {};

  // JSONP — 브라우저 CORS 로 막힐 때를 위한 두 번째 길
  var cb = p.callback;
  var payload = {
    ok: true,
    app: 'clean-toolbox',
    pong: true,
    sheet: CFG.SHEET,
    hint: '이 주소는 케어툴박스 견적 접수 전용입니다. (GET 으로 접수 내용은 나가지 않습니다)'
  };
  if (cb) {
    return ContentService
      .createTextOutput(String(cb) + '(' + JSON.stringify(payload) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json_(payload);
}

/** POST 본문 읽기 — JSON 이 기본, 폼 전송으로 와도 받는다. */
function readBody_(e) {
  if (!e) return {};
  if (e.postData && e.postData.contents) {
    try {
      return JSON.parse(e.postData.contents);
    } catch (err) {
      if (e.parameter && e.parameter.payload) {
        try { return JSON.parse(e.parameter.payload); } catch (err2) {}
      }
      return e.parameter || {};
    }
  }
  return e.parameter || {};
}

/* ==========================================================================
 * 3. 접수 저장
 * ========================================================================== */
function saveOrder_(data) {
  var phone = String(data.phone || '').trim();
  var digits = phone.replace(/[^0-9]/g, '');
  if (digits.length < 7) {
    return { ok: false, message: '연락처를 확인해 주세요.' };
  }

  // 스팸 방지 — 같은 번호로 짧은 시간에 너무 많이 오면 막는다.
  if (overLimit_(digits)) {
    return { ok: false, message: '잠시 뒤 다시 시도해 주세요.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = getTargetSpreadsheet_();
    var sh = ensureSheet_(ss, CFG.SHEET);

    var at = kstText_(data.createdAt) || nowText_();
    var no = String(data.order_no || '').trim() || makeNo_();

    // 같은 접수가 두 번 들어오는 경우(브라우저가 응답을 못 읽어 다시 보낸 경우) 한 줄만 남긴다.
    if (findRow_(sh, '접수번호', no) > 0) {
      return { ok: true, order_no: no, duplicate: true };
    }
    if (data.createdAt && findOrderRow_(sh, String(data.createdAt).trim(), digits) > 0) {
      return { ok: true, duplicate: true };
    }

    var row = [
      at,
      no,
      String(data.name || '').trim(),                       // 폼에 이름 칸이 생기면 자동으로 들어온다
      phone,
      String(data.sido || '').trim(),
      String(data.sigungu || '').trim(),
      String(data.device || '').trim(),
      String(data.service || '').trim(),
      String(data.memo || '').trim().slice(0, 1000),
      '신규',
      '',
      String(data.source || 'clean-toolbox').trim().slice(0, 40),
      rawJson_(data)
    ];

    var r = sh.getLastRow() + 1;
    sh.getRange(r, COL.phone, 1, 1).setNumberFormat('@');   // 앞자리 0 유지
    sh.getRange(r, 1, 1, HEAD.length).setValues([row]);
    SpreadsheetApp.flush();

    if (CFG.MAIL_ON_ORDER) {
      try { mailOrder_(row, ss); } catch (err) { /* 메일 실패해도 접수는 살린다 */ }
    }

    return { ok: true, order_no: no };
  } finally {
    lock.releaseLock();
  }
}

function rawJson_(d) {
  var keep = {};
  ['sido', 'sigungu', 'device', 'service', 'memo', 'phone', 'source', 'createdAt', 'ua', 'ref'].forEach(function (k) {
    if (d[k]) keep[k] = d[k];
  });
  var s = JSON.stringify(keep);
  return s.length > 2000 ? s.slice(0, 2000) + '…' : s;
}

function overLimit_(digits) {
  try {
    var cache = CacheService.getScriptCache();
    var key = 'ct:' + digits;
    var n = parseInt(cache.get(key), 10) || 0;
    if (n >= CFG.RATE_LIMIT) return true;
    cache.put(key, String(n + 1), CFG.RATE_WINDOW);
  } catch (err) { /* 캐시를 못 쓰면 막지 않는다 */ }
  return false;
}

function mailOrder_(row, ss) {
  var to = CFG.OWNER_EMAIL || Session.getEffectiveUser().getEmail() || Session.getActiveUser().getEmail();
  if (!to) return;

  var lines = [
    '케어툴박스에 새 견적 접수가 들어왔습니다.',
    '',
    '접수번호 : ' + row[COL.no - 1],
    '접수시각 : ' + row[COL.at - 1],
    '지역     : ' + row[COL.sido - 1] + ' ' + row[COL.sigungu - 1],
    '기기     : ' + row[COL.device - 1],
    '서비스   : ' + row[COL.service - 1],
    '연락처   : ' + row[COL.phone - 1],
    '증상     : ' + (row[COL.memo - 1] || '(메모 없음)')
  ];
  lines.push('', '시트에서 바로 보기: ' + ss.getUrl());

  MailApp.sendEmail({
    to: to,
    subject: '[케어툴박스] ' + CFG.MAIL_SUBJECT + ' — ' + row[COL.service - 1] + ' · ' + row[COL.sigungu - 1],
    body: lines.join('\n')
  });
}

/* ==========================================================================
 * 4. 잔심부름
 * ========================================================================== */
function nowText_() {
  return Utilities.formatDate(new Date(), CFG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
}

/** 브라우저가 보낸 ISO 시각(UTC)을 서울 시각 문자열로. 이상하면 '' */
function kstText_(iso) {
  if (!iso) return '';
  var d = new Date(String(iso));
  if (isNaN(d.getTime())) return '';
  return Utilities.formatDate(d, CFG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
}

function makeNo_() {
  return 'CT-' + Utilities.formatDate(new Date(), CFG.TIMEZONE, 'yyyyMMdd-HHmm') +
    '-' + Math.floor(Math.random() * 9000 + 1000);
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** 머리글 이름으로 열을 찾아, 그 열에 value 가 있는 첫 행 번호(없으면 0) */
function findRow_(sh, headName, value) {
  if (!value || sh.getLastRow() < 2) return 0;
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (v) {
    return String(v).trim();
  });
  var col = head.indexOf(headName);
  if (col < 0) return 0;
  var vals = sh.getRange(2, col + 1, sh.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim() === String(value).trim()) return i + 2;
  }
  return 0;
}

/** 같은 접수시각(초 단위) + 같은 번호 조합이 이미 있는지 (재전송 중복 방지) */
function findOrderRow_(sh, atIso, digits) {
  var wantAt = kstText_(atIso);
  if (!wantAt || sh.getLastRow() < 2) return 0;
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, HEAD.length).getValues();
  var from = Math.max(vals.length - 200, 0);   // 최근 200줄만 본다
  for (var i = vals.length - 1; i >= from; i--) {
    var row = vals[i];
    if (String(row[COL.at - 1]).trim() !== wantAt) continue;
    if (String(row[COL.phone - 1]).replace(/[^0-9]/g, '') === digits) return i + 2;
  }
  return 0;
}

/* ==========================================================================
 * 5. 확인용 도구 (편집기에서 직접 실행)
 * ========================================================================== */

/** 설치 확인 — 편집기에서 실행하면 시트 정보가 돌아옵니다. */
function selfCheck() {
  var ss = getTargetSpreadsheet_();
  var sh = ss.getSheetByName(CFG.SHEET);
  var rows = sh ? Math.max(sh.getLastRow() - 1, 0) : 0;
  return {
    sheet: ss ? ss.getName() : '(없음)',
    sheetUrl: ss ? ss.getUrl() : '',
    sheetReady: !!sh,
    header: sh ? sh.getRange(1, 1, 1, HEAD.length).getValues()[0] : [],
    rows: rows,
    timezone: CFG.TIMEZONE,
    mailOnOrder: CFG.MAIL_ON_ORDER,
    reply: doGet({ parameter: {} }).getContent()
  };
}

/** 접수 경로 점검 — 편집기에서 실행하면 [테스트] 한 줄이 시트에 들어갑니다. 들어간 걸 보고 지우세요. */
function testWrite() {
  var out = doPost({
    postData: {
      type: 'text/plain',
      contents: JSON.stringify({
        sido: '인천', sigungu: '미추홀구', device: '벽걸이 에어컨',
        service: '에어컨 청소', memo: '[테스트] 지워도 됩니다.',
        phone: '010-0000-0000', source: 'clean-toolbox', createdAt: new Date().toISOString()
      })
    },
    parameter: {}
  });
  return out.getContent();
}

/** 서비스별·상태별 건수 (편집기에서 실행해서 로그로 확인) */
function summary() {
  var ss = getTargetSpreadsheet_();
  var sh = ss.getSheetByName(CFG.SHEET);
  if (!sh || sh.getLastRow() < 2) return { total: 0 };
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, HEAD.length).getValues();
  var out = { total: 0, byStatus: {}, byService: {}, today: 0 };
  var today = Utilities.formatDate(new Date(), CFG.TIMEZONE, 'yyyy-MM-dd');
  vals.forEach(function (r) {
    if (!String(r[COL.phone - 1]).trim()) return;
    out.total += 1;
    var st = String(r[COL.status - 1] || '신규');
    var sv = String(r[COL.service - 1] || '(없음)');
    out.byStatus[st] = (out.byStatus[st] || 0) + 1;
    out.byService[sv] = (out.byService[sv] || 0) + 1;
    if (String(r[COL.at - 1]).indexOf(today) === 0) out.today += 1;
  });
  Logger.log(JSON.stringify(out, null, 2));
  return out;
}
