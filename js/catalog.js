/* 케어툴박스 — 현장 공구 카탈로그 (사이트의 단일 데이터 소스)
 *
 * 이 파일을 고치면 `node tools/build.mjs`로 index.html의 카드/칩 마크업을 다시 만든다.
 * - cat  : ac | washer | power | chem | safety
 * - kw   : 쿠팡 검색에 그대로 넘기는 검색어
 * - pick : 입문자 추천 여부
 * - tip  : 카드에 보이는 현장 한 줄 팁
 */
(function (root) {
  'use strict';

  var CATS = [
    { key: 'power',  label: '전동·기본공구',   short: '전동' },
    { key: 'washer', label: '세탁기 분해·수리', short: '세탁기' },
    { key: 'ac',     label: '에어컨 세척',      short: '에어컨' },
    { key: 'chem',   label: '약품·분무기',      short: '약품' },
    { key: 'safety', label: '보양·안전·마무리', short: '보양' }
  ];

  var TOOLS = [
    /* ── 전동·기본공구 ───────────────────────────── */
    {
      id: 'p-drill12', cat: 'power', pick: true, icon: '🔌',
      name: '12V 전동드라이버',
      kw: '밀워키 12V 전동드라이버',
      tip: '에어컨 분해는 12V가 나사선 보호에 유리 — 토크가 세면 플라스틱 체결부가 먼저 나간다'
    },
    {
      id: 'p-impact12', cat: 'power', icon: '⚡',
      name: '12V 임팩드라이버',
      kw: '디월트 12V 임팩트 드라이버',
      tip: '오래된 세탁기 볼트는 임팩 없이 돌리면 나사머리부터 뭉개진다'
    },
    {
      id: 'p-extension', cat: 'power', pick: true, icon: '📏',
      name: '300mm 비트 연장대',
      kw: '비트 연장대 300mm',
      tip: '스탠드 실내기 상단·시스템 천장 나사는 연장대 없으면 손이 안 닿는다'
    },
    {
      id: 'p-stubby', cat: 'power', pick: true, icon: '🪛',
      name: '주먹드라이버(스텁)',
      kw: '주먹드라이버 짧은 드라이버',
      tip: '실내기 커버 틈처럼 좁은 곳은 짧은 드라이버 말고는 답이 없다'
    },
    {
      id: 'p-plier', cat: 'power', pick: true, icon: '🔧',
      name: '롱노우즈 플라이어 160mm',
      kw: '롱노우즈 플라이어 160mm',
      tip: '배관 클립·호스 고정링은 롱노우즈로 잡아야 손이 안 다친다'
    },
    {
      id: 'p-monkey', cat: 'power', icon: '🔩',
      name: '미니 몽키스패너 4인치',
      kw: '미니 몽키스패너 4인치',
      tip: '드레인 너트·호스 이음새는 작은 몽키가 각도가 나온다'
    },
    {
      id: 'p-shear', cat: 'power', icon: '✂️',
      name: '항공가위(함석가위)',
      kw: '항공가위 함석가위',
      tip: '보양 비닐·함석 커버 재단은 항공가위가 제일 깔끔하다'
    },
    {
      id: 'p-tap', cat: 'power', icon: '🪡',
      name: '히아리탭(나사산 정리)',
      kw: '히아리탭 나사산 정리',
      tip: '십자 머리가 뭉개졌을 때 마지막 카드 — 새 나사보다 이게 먼저다'
    },
    {
      id: 'p-bitset', cat: 'power', pick: true, icon: '🧷',
      name: '드라이버 비트 세트 32종',
      kw: '전동드라이버 비트 세트 32종',
      tip: 'PH·PZ·T를 한 통에 — 비트 하나 찾느라 현장을 뒤지지 않는다'
    },

    /* ── 세탁기 분해·수리 ────────────────────────── */
    {
      id: 'w-hub36', cat: 'washer', icon: '🔘',
      name: '허브너트 복스알 36mm',
      kw: '허브너트 복스알 36mm',
      tip: '소형 드럼·미니 세탁기 허브에서 자주 나오는 규격'
    },
    {
      id: 'w-hub38', cat: 'washer', pick: true, icon: '🔘',
      name: '허브너트 복스알 38mm',
      kw: '허브너트 복스알 38mm',
      tip: '가장 자주 쓰는 규격 중 하나 — 없으면 작업이 그 자리에서 멈춘다'
    },
    {
      id: 'w-hub41', cat: 'washer', icon: '🔘',
      name: '허브너트 복스알 41mm',
      kw: '허브너트 복스알 41mm',
      tip: '38mm와 헷갈리기 쉬운 규격 — 헛돌면 너트 각이 바로 망가지니 실측하고 쓴다'
    },
    {
      id: 'w-socket-set', cat: 'washer', pick: true, icon: '🧰',
      name: '복스알 세트 8~24mm',
      kw: '복스알 세트 8-24mm 1/2인치',
      tip: '볼트·너트 전반은 이 한 세트로 커버 — 1/2인치 핸들과 같이 두면 끝'
    },
    {
      id: 'w-puller', cat: 'washer', icon: '🪝',
      name: '기어풀러 2·3발 겸용',
      kw: '기어풀러 3발 2발 겸용',
      tip: '드럼 베어링·풀리는 이걸로 뽑아야 한다 — 억지로 뽑으면 드럼을 통째로 망친다'
    },
    {
      id: 'w-snapring', cat: 'washer', icon: '🗜️',
      name: '스냅링 플라이어(세이버링)',
      kw: '스냅링 플라이어 세이버링',
      tip: '베어링 고정링은 힘으로 빼면 튀어서 손을 친다 — 전용 플라이어로'
    },
    {
      id: 'w-grease', cat: 'washer', icon: '🧴',
      name: '베어링·댐퍼 그리스',
      kw: '세탁기 베어링 그리스 내열',
      tip: '재조립 때 그리스를 아끼면 몇 달 뒤 소리로 돌아온다'
    },
    {
      id: 'w-mallet', cat: 'washer', pick: true, icon: '🔨',
      name: '고무망치',
      kw: '고무망치 32oz',
      tip: '허브·풀리 뺄 때 쇠망치는 부품을 살짝 휘게 만든다'
    },
    {
      id: 'w-hook', cat: 'washer', icon: '🪝',
      name: '빨래판 후크(분해 훅)',
      kw: '세탁기 빨래판 후크',
      tip: '통돌이 빨래판은 후크 없이 드라이버로 억지로 들면 깨진다'
    },
    {
      id: 'w-level', cat: 'washer', icon: '📐',
      name: '자석 수평계',
      kw: '자석 수평계',
      tip: '설치 후 수평이 안 맞으면 진동·소음 클레임으로 그대로 돌아온다'
    },

    /* ── 에어컨 세척 ─────────────────────────────── */
    {
      id: 'a-washer', cat: 'ac', icon: '💦',
      name: '자흡식 고압세척기',
      kw: '자흡식 고압세척기 계양',
      tip: '물통에서 바로 빨아 쓰는 자흡식이라야 아파트 현장에서 물 확보가 된다'
    },
    {
      id: 'a-nozzle', cat: 'ac', pick: true, icon: '🚿',
      name: '180도 회전 세척노즐+건',
      kw: '180도 회전 노즐 세척건',
      tip: '핀 사이 각도를 바꿔가며 쏠 수 있어야 열교환기가 실제로 씻긴다'
    },
    {
      id: 'a-stand', cat: 'ac', pick: true, icon: '🛠️',
      name: '에어컨 세척가대(벽걸이)',
      kw: '에어컨 세척가대 벽걸이',
      tip: '실내기를 벽에서 띄워 물길을 만드는 기본 — 없으면 바닥이 논이 된다'
    },
    {
      id: 'a-stand-floor', cat: 'ac', icon: '🛠️',
      name: '에어컨 세척가대(스탠드)',
      kw: '에어컨 세척가대 스탠드',
      tip: '스탠드는 무게 때문에 전용 가대 없이 분해하면 그 자체가 사고 위험이다'
    },
    {
      id: 'a-system-cover', cat: 'ac', icon: '🧻',
      name: '시스템 천장형 세척 커버',
      kw: '시스템 에어컨 세척 커버',
      tip: '천장형은 커버 설치 10분이 작업 시간을 30분 줄여준다'
    },
    {
      id: 'a-blower', cat: 'ac', icon: '🌬️',
      name: '유선 송풍기',
      kw: '유선 송풍기 공업용',
      tip: '세척 후 건조가 곧 재작업 여부 — 유선이 출력이 안정적이다'
    },
    {
      id: 'a-blower-cordless', cat: 'ac', icon: '🌀',
      name: '무선 송풍기(에어건)',
      kw: '무선 송풍기 에어건',
      tip: '콘센트 없는 옥외기·실외기 주변 정리는 무선이 편하다'
    },
    {
      id: 'a-ladder', cat: 'ac', icon: '🪜',
      name: 'LS 5단 사다리(A형)',
      kw: 'LS 사다리 5단 A형',
      tip: '실외기·천장 작업은 5단이 있어야 발이 안전하게 선다'
    },
    {
      id: 'a-brush', cat: 'ac', icon: '🧽',
      name: '핀 세척 브러시',
      kw: '에어컨 핀 세척 브러시',
      tip: '노즐이 닿지 않는 코일 안쪽은 브러시로 한 번 더 긁어내야 냄새가 잡힌다'
    },
    {
      id: 'a-cover', cat: 'ac', pick: true, icon: '🧼',
      name: '물받이 보양 비닐(세척 커버)',
      kw: '에어컨 세척 비닐 커버',
      tip: '보양은 10분, 원상복구 클레임은 몇 배 — 커버는 넉넉한 사이즈로'
    },

    /* ── 약품·분무기 ─────────────────────────────── */
    {
      id: 'c-evabra', cat: 'chem', pick: true, icon: '🧪',
      name: '에어컨 핀 세척제(에바브라이트)',
      kw: '에바브라이트 에어컨 세척제',
      tip: '알루미늄 핀 전용 약제 — 다른 세정제로 대신하면 핀이 먼저 삭는다'
    },
    {
      id: 'c-calc', cat: 'chem', icon: '🧴',
      name: '에어컨 세척제(칼크린)',
      kw: '칼크린 에어컨 세척제',
      tip: '거품형은 헹굼이 짧아 실내기 작업에서 특히 유리하다'
    },
    {
      id: 'c-touch', cat: 'chem', icon: '🧽',
      name: '다목적 세정제(터치크린골드)',
      kw: '터치크린골드',
      tip: '외관·필터·바닥까지 한 통으로 — 현장 가방 무게가 줄어든다'
    },
    {
      id: 'c-maro1', cat: 'chem', pick: true, icon: '💨',
      name: '마로렉스 압축분무기 1L',
      kw: '마로렉스 압축분무기 1L',
      tip: '실내기 핀 세척은 1L가 각도 잡기 좋다'
    },
    {
      id: 'c-maro2', cat: 'chem', icon: '💨',
      name: '마로렉스 압축분무기 2L',
      kw: '마로렉스 압축분무기 2L',
      tip: '실외기·대형 실내기는 2L가 한 번에 끝난다'
    },
    {
      id: 'c-tub', cat: 'chem', icon: '🫧',
      name: '세탁조 세정제(과탄산·구연산)',
      kw: '세탁조 세정제 과탄산',
      tip: '분해 없이 가는 유지보수 상품에 같이 쓰면 단가가 산다'
    },

    /* ── 보양·안전·마무리 ────────────────────────── */
    {
      id: 's-tape45', cat: 'safety', icon: '🩹',
      name: '보양테이프 45mm',
      kw: '보양테이프 45mm',
      tip: '가구·몰딩 모서리는 45mm가 손이 빨리 간다'
    },
    {
      id: 's-tape90', cat: 'safety', pick: true, icon: '🩹',
      name: '보양테이프 90mm',
      kw: '보양테이프 90mm',
      tip: '벽지·바닥 경계는 90mm 한 줄이면 한 번에 덮인다'
    },
    {
      id: 's-tape200', cat: 'safety', icon: '🩹',
      name: '보양테이프 200mm',
      kw: '보양테이프 200mm',
      tip: '커튼·블라인드·TV 아래는 200mm 한 장이 안전하다'
    },
    {
      id: 's-mat', cat: 'safety', icon: '🟦',
      name: '대형 방수매트',
      kw: '방수매트 대형',
      tip: '바닥 보양은 매트가 테이프보다 빠르고, 물 넘침까지 막는다'
    },
    {
      id: 's-runner', cat: 'safety', icon: '🧶',
      name: '동선매트',
      kw: '동선매트 현관',
      tip: '공구 들고 오가는 길만 깔아도 바닥 클레임이 사라진다'
    },
    {
      id: 's-glove', cat: 'safety', pick: true, icon: '🧤',
      name: '3M 작업장갑',
      kw: '3M 작업장갑',
      tip: '분해·재조립은 얇은 장갑이 나사 놓침을 줄인다'
    },
    {
      id: 's-glove-wp', cat: 'safety', icon: '🧤',
      name: '완전방수장갑',
      kw: '완전방수장갑',
      tip: '약품·고압 세척은 손이 젖으면 30분 만에 감각이 무뎌진다'
    },
    {
      id: 's-squeegee', cat: 'safety', icon: '🧹',
      name: '바닥 스퀴즈',
      kw: '바닥 스퀴즈 밀대',
      tip: '작업 끝 물 정리는 스퀴즈 한 번이 수건 열 장보다 낫다'
    },
    {
      id: 's-boots', cat: 'safety', icon: '🥾',
      name: '주방장화',
      kw: '주방장화 미끄럼방지',
      tip: '젖은 타일에서 미끄러지는 사고가 현장 사고의 절반이다'
    }
  ];

  root.CARE_CATALOG = { cats: CATS, tools: TOOLS };
})(typeof window !== 'undefined' ? window : globalThis);
