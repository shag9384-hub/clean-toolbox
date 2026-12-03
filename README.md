# 🧰 케어툴박스 (clean-toolbox)

에어컨·세탁기 청소·수리 기사와 셀프 수리 사용자를 위한 **현장 공구 44종 큐레이션 + 쿠팡 파트너스 최저가 검색 + 전국 세척·수리 오더(공식인증점 지도)**.

- 라이브(예정): https://clean-toolbox.vercel.app
- 스택: Vercel 무서버 — 정적 HTML/CSS/JS + Serverless Function 1개(`api/search.js`)
- 외부 런타임 의존성 0 (프레임워크·번들러 없음)

## 구조

```
clean-toolbox/
├── index.html          # 화면 (카드/칩은 빌드 스크립트가 채움)
├── css/style.css       # 다크네이비 + 블루 + 화이트, 모바일 390px 우선
├── js/catalog.js       # 공구 44종 단일 데이터 소스 (이름·검색어·현장 팁)
├── js/app.js           # 탭·필터·공구함(localStorage)·최저가 검색
├── js/order.js         # 전국 오더 — 서비스 선택·지역 검색·SVG 지도·거리순 지점·전화/문자 문의 (견적 폼은 ORDER_API_URL 연결 시)
├── js/data/            # 전국 오더 데이터 (오더 탭을 열 때만 지연 로드, 약 270KB)
│   ├── regions.js      #   시·도 / 시·군·구 2026.07 기준
│   ├── dongs.js        #   읍·면·동 이름 + 대표 좌표
│   ├── shapes.js       #   시군구 경계 SVG 좌표(차분 압축)
│   ├── find.js         #   동네·주소 문자열 → 시·군·구/동 검색
│   └── network.js      #   공식인증점 15곳 + 한스홈케어 + 본사 고객센터
├── api/search.js       # 쿠팡 파트너스 Open API 프록시 (HMAC-SHA256, 15분 캐시)
├── google-apps-script.gs  # 견적 접수 → 구글 시트 저장용 Apps Script 웹앱 (복붙 5단계)
├── tools/build.mjs     # catalog.js → index.html 카드/칩 재생성
├── tools/fetch-network.py  # 공식인증점 공개 목록 → js/data/network.js 재생성
├── tools/gen_og.py     # OG 카드(1200×630) 생성
├── tools/test-sheet-script.py  # 견적 시트 스크립트 검증(가짜 스프레드시트로 42개 확인)
├── assets/             # favicon.svg · og_card.jpg
├── robots.txt · sitemap.xml · blocked.html · vercel.json
```

## 화면 3개

| 탭 | 내용 |
|---|---|
| 🧰 필수 공구함 | 카테고리 칩 7개(전체·에어컨 세척·세탁기 분해·수리·전동·기본공구·약품·분무기·보양·안전·마무리·입문자 추천), 공구 44종 카드, 현장 팁, `실시간 최저가` / `공구함에 담기`, FAQ |
| 🔍 최저가 검색 · 내 공구함 | 자유 검색 + 추천 검색어, 공구함 자동완성, 로켓배송만 보기, 정렬(최저가·높은가격·로켓 우선), 최저가 배지, 담은 공구 체크리스트·목록 복사(쿠팡 링크 포함 복사) |
| 🛠️ 전국 세척·수리 오더 | 서비스 3종(세탁기 수리·세탁기 청소·에어컨 청소) 선택 → 동네·주소 검색 / 📍 내 위치 / 전국·시군구 인터랙티브 지도 → 거리순(`약 N km`) 공식인증점 카드(💬 문자·📞 전화·미니홈피) → 본사 고객센터 안내 → 인천 한스홈케어 카드 → 파트너 합류 배너 (접수 API 연결 전에는 빠른 견적 접수 폼을 숨김) |

## 카탈로그 고치기

`js/catalog.js` 의 `TOOLS` 배열을 수정한 뒤:

```bash
node tools/build.mjs      # index.html 카드/칩/카운트 자동 재생성
```

필드: `id` · `cat`(ac·washer·power·chem·safety) · `name` · `kw`(쿠팡 검색어) · `tip`(현장 한 줄) · `pick`(입문 추천) · `icon`.

## 쿠팡 파트너스

- 파트너스 태그 `lptag=AF6171758`, 추적 서브ID `subId=cleantoolbox` 를 **모든 링크**에 유지한다.
  - API가 돌려준 상품 링크에 태그가 없으면 `js/app.js` 의 `tagUrl()` 이 붙인다.
  - 검색 직결 링크는 `coupangUrl()` 이 항상 태그를 붙인다.
- 공정위 대가성 문구를 상단 배너·푸터·검색 결과 하단·가격 모달에 노출한다.

### API

```
GET /api/search?keyword=허브너트 38mm&limit=10&subId=cleantoolbox
```

| 응답 | 의미 |
|---|---|
| `{ ok:true, mode:"live", products:[...] }` | 실시간 최저가(최대 10건) |
| `{ ok:false, mode:"demo" }` | 키 미연결 → 프론트가 쿠팡 검색 직결 링크 안내 |
| `{ ok:false, mode:"error", message }` | 인증 실패·한도 초과·업스트림 오류 |

- 인메모리 15분 캐시(키: keyword·limit·subId), IP당 10분 80회 제한, 업스트림 8초 타임아웃.
- 인증: `Authorization: CEA algorithm=HmacSHA256, access-key=..., signed-date=yyMMdd'T'HHmmss'Z', signature=...`
  (서명 대상 = signed-date + method + path + query)

### Vercel 환경변수

| 이름 | 값 |
|---|---|
| `COUPANG_ACCESS_KEY` | 쿠팡 파트너스 Open API 액세스 키 |
| `COUPANG_SECRET_KEY` | 쿠팡 파트너스 Open API 시크릿 키 |

키를 넣지 않아도 사이트는 정상 동작하며, 최저가 버튼이 쿠팡 검색(파트너스 태그 포함)으로 연결된다.

## 전국 오더 데이터 (js/data/)

- 지도 경계·동네 좌표: 통계청 SGIS(공공누리 제1유형) 기반 [vuski/admdongkor](https://github.com/vuski/admdongkor) ·
  [mapcn-kr](https://github.com/DevMinGeonPark/mapcn-kr) (CC BY 4.0, 2026-07-01 기준). 화면 하단에 출처를 표시한다.
- 지점: 세수해 공식인증점 공개 목록(`https://sesuhae-map.pages.dev/api/members`)을 2026-12-03에 받아
  `js/data/network.js`로 저장했다. 런타임에 외부 API를 호출하지 않는다.
- `한스홈케어`(인천 미추홀구, 케어툴박스 운영)는 전화번호 대신 당근·스레드로 연결한다. (접수 API 연결 전에는 '견적 접수' 링크도 숨김)
- 지점 목록을 새로 고칠 때만:

```bash
python3 tools/fetch-network.py    # → js/data/network.js
```

- 서비스 3종(`repair`·`wclean`·`aclean`)과 표시 태그(본사·우수 공식인증점·직접 운영)는 `tools/fetch-network.py` 상단에서 정의한다.
- 공유 링크: `https://clean-toolbox.vercel.app/?s=repair` (wclean·aclean) 로 오더 탭이 바로 열린다.
- 위치 권한: `vercel.json`의 `Permissions-Policy`가 `geolocation=(self)`라야 「📍 내 위치」가 동작한다(`()`이면 차단).

## 오더 접수 연결 (구글 시트)

`js/order.js` 상단:

```js
var ORDER_API_URL = '';   // 구글 시트 웹앱 URL (또는 Supabase Edge Function URL)
```

- 비어 있으면: 견적 접수 폼(`#orderForm`)·폼 점프 버튼·지점의 '견적 접수' 링크를 화면에서 **완전히 숨긴다**. 손님에게는 각 지점의 💬 문자·📞 전화 버튼과 본사 고객센터 안내만 보이고, 주소에 `#orderForm` 을 붙여도 아무것도 열리지 않는다.
- 채우면: 폼이 다시 나타나고 `POST` JSON(`sido, sigungu, device, service, memo, phone, source, createdAt`) → 응답 `{ ok:true }` 시 접수 완료 모달.

### 1분 설치 — 구글 시트 웹앱

준비된 코드: [`google-apps-script.gs`](google-apps-script.gs) (혜민 사주에서 쓰던 Apps Script 패턴과 동일)

1. 구글 드라이브 → 새로 만들기 → **Google 스프레드시트** (예: `케어툴박스 견적 접수`)
2. 시트 메뉴 **[확장 프로그램] → [Apps Script]**
3. 기본 코드(`Code.gs`)를 모두 지우고 `google-apps-script.gs` 내용을 그대로 붙여넣고 저장(⌘S)
   - 위쪽 함수 선택창에서 `setup` → **[실행]** 한 번 하면 `견적접수` 시트·머리글·상태 색이 자동 생성
   - 건너뛰어도 첫 접수 때 같은 모양으로 자동 생성된다.
4. **[배포] → [새 배포] → 유형 "웹 앱"**
   - 다음 사용자로 실행: **나**
   - 액세스 권한: **모든 사용자** (Google 계정 없이도 접수되려면 이 값)
   - [배포] → [액세스 승인] → 허용 → 나오는 **웹 앱 URL**(`.../exec`) 복사
5. 복사한 URL을 `js/order.js` 의 `ORDER_API_URL` 에 넣고 커밋·배포 → 접수 즉시 시트에 쌓인다.

### 시트에 쌓이는 열

`접수시각 · 접수번호 · 고객명 · 연락처 · 시·도 · 시·군·구 · 기기 · 희망 서비스 · 증상 메모 · 상태 · 담당 메모 · 유입 · 원문(JSON)`

- 접수시각은 서울 시각(`2026-12-04 16:19:51`), 접수번호는 `CT-20261204-1619-4821` 형식으로 자동 생성.
- **고객명** 열은 지금 비어 있다 — 견적 폼이 이름을 받지 않고 연락처·지역·기기·서비스·증상만 받기 때문. 폼에 이름 칸을 추가해 payload 에 `name` 을 넣으면 그대로 들어간다.
- **상태** 열은 드롭다운(신규·연락완료·방문예약·완료·취소)이고 색으로 구분된다. **담당 메모**는 사장님이 직접 적는 칸.
- 연락처는 문자 서식(`@`)이라 앞자리 0이 유지되고, 메모는 1,000자까지 저장.
- 같은 접수(초 단위 접수시각 + 번호)가 두 번 들어오면 한 줄만 남긴다. 같은 번호로 10분에 5건까지만 받는다(스팸 방지).
- `GET` 은 핑(`{ok:true}`)만 돌려준다 — 손님 연락처가 공개 주소로 새지 않게 접수 목록은 내보내지 않는다.

### 코드를 고친 뒤

- [배포] → [배포 관리] → 연필(수정) → 버전 **새 버전** → [배포] (URL 유지). 새 배포를 또 만들면 URL이 새로 생긴다.
- 새 접수를 메일로 받고 싶으면 `CFG.MAIL_ON_ORDER = true` (메일 권한 승인 1회 추가).
  권한 승인이 번거로우면 시트 메뉴 [도구] → **알림 설정** 으로 대신할 수 있다.
- 편집기에서 실행하는 확인 도구: `setup` · `selfCheck` · `testWrite`(테스트 1줄 기록) · `summary`(서비스별·상태별 집계)

### CORS

구글 Apps Script 웹앱은 `OPTIONS` 사전 요청을 처리하지 않아 `Content-Type: application/json` 으로 보내면 브라우저가 막는다.
그래서 `js/order.js` 는 **`text/plain;charset=UTF-8`** 로 보낸다(사전 요청 없음). 서버 `doPost` 는 본문 문자열을 그대로 `JSON.parse` 하므로 형식은 같다.

### 검증 (스프레드시트 없이)

```bash
pip install quickjs          # 없을 때만
python3 tools/test-sheet-script.py    # 가짜 스프레드시트로 42개 항목 확인
```

지금 바로 문의할 수 있는 경로는 오더 탭 상단 카드와 각 지점 카드에서 **당근 동네업체 `한스홈케어`**(`daangn.com/kr/local-profile/한스홈케어-1vm4bhryn8nq`), 스레드 `@hans_homecare_`, 인포크 `link.inpock.co.kr/hak` 로 연결된다.

## 검증 (2026-12-03 · 전국 오더 통합 후 / 2026-12-04 · 견적 폼 숨김 후)

- `python3 tests/test_api.py` → **14/14** (데모·인증·서명·캐시·한도·오류 경로)
- `qa/run_qa.py` (Playwright, 390×844·360·320·1280×800, 라이브 목 API·JS 꺼짐 포함) → 2026-12-03 **107/107**
  - 공구함: 칩 필터(10/15종)·담기 토글·localStorage·모달(데모/라이브)·자동완성·검색 정렬·로켓 필터·최저가 배지·목록/링크 복사
  - 전국 오더: 서비스 3종·전국 지도 16개 시·도·경기 31개 시군구·지역 검색(동탄)·거리순 지점 카드·문자/전화 링크(`sms:`·`tel:`)·미니홈피 링크·인천 본사/한스홈케어·`?s=` 공유 링크·해시 진입
  - 가로 오버플로 390/360/320·PC 2단 레이아웃·콘솔 에러 0
  - 스크린샷: `qa/shots/`
- **2026-12-04 견적 폼 숨김**: `qa/run_qa.py` 의 폼 입력 검사를 '폼 숨김 · `#quoteJump` 0개 · 폼으로 가는 `#orderForm` 링크 0개 · 지점마다 문자/전화 버튼 · 본사 1833-3363 노출 · JS 꺼짐에서도 폼 미노출' 로 교체. 이 작업 환경에는 Chromium 시스템 라이브러리(`libnss3` 등)가 없어 로컬 실행 대신 **라이브 배포본**(https://clean-toolbox.vercel.app/?s=aclean)에서 직접 확인: 폼 `display:none`, 점프 버튼 0개, 성남시 지점 카드 5곳 중 전화 있는 4곳 모두 💬 문자·📞 전화 버튼, 인천 미추홀구 한스홈케어는 당근·스레드만, 본사 1833-3363 노출, 가로 오버플로 없음.

## 접근·SEO

- `robots.txt`: 네이버 Yeti·구글·빙·다음 허용, GPTBot·ClaudeBot·CCBot 등 AI 크롤러 차단, `/api/` 차단.
- `vercel.json`: AI 크롤러 UA → 307 `/blocked.html`, 보안 헤더(nosniff·SAMEORIGIN·Referrer-Policy·Permissions-Policy — 위치만 self 허용), `/api/*` noindex.
- `index.html`: canonical·OG·Twitter 카드, JSON-LD(WebSite·Organization·FAQPage — 화면 FAQ와 동일 문장).
- 카드는 JS가 아니라 **빌드 시 HTML로** 들어가 네이버 크롤러도 44종을 그대로 읽는다.

## 로컬 확인

```bash
python3 -m http.server 8765     # 정적 파일만 (api/ 는 404 → 프론트가 자동으로 쿠팡 직결 안내)
node tools/build.mjs
```

`/api/search` 를 로컬에서 직접 확인하려면:

```bash
COUPANG_ACCESS_KEY=... COUPANG_SECRET_KEY=... node -e "
const h=require('./api/search.js');
h({method:'GET',query:{keyword:'허브너트 38mm',limit:'10'},headers:{},socket:{}},
  {setHeader(){},status(c){return{json(o){console.log(c,JSON.stringify(o).slice(0,300))}}}});"
```

## Git 규칙

Vercel Hobby 배포가 막히지 않도록 커밋 author는 항상 사용자 계정으로 둔다.

```bash
git config user.name "한승학"
git config user.email "shag9384-hub@users.noreply.github.com"
```
