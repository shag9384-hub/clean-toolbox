# 🧰 케어툴박스 (clean-toolbox)

에어컨·세탁기 청소·수리 기사와 셀프 수리 사용자를 위한 **현장 공구 44종 큐레이션 + 쿠팡 파트너스 최저가 검색 + 전국 오더 확장 모듈**.

- 라이브(예정): https://clean-toolbox.vercel.app
- 스택: Vercel 무서버 — 정적 HTML/CSS/JS + Serverless Function 1개(`api/search.js`)
- 외부 런타임 의존성 0 (프레임워크·번들러 없음)

## 구조

```
clean-toolbox/
├── index.html          # 화면 (카드/칩은 빌드 스크립트가 채움)
├── css/style.css       # 다크네이비 + 블루 + 화이트, 모바일 390px 우선
├── js/catalog.js       # 공구 44종 단일 데이터 소스 (이름·검색어·현장 팁)
├── js/app.js           # 탭·필터·공구함(localStorage)·검색·오더 폼
├── api/search.js       # 쿠팡 파트너스 Open API 프록시 (HMAC-SHA256, 15분 캐시)
├── tools/build.mjs     # catalog.js → index.html 카드/칩 재생성
├── tools/gen_og.py     # OG 카드(1200×630) 생성
├── assets/             # favicon.svg · og_card.jpg
├── robots.txt · sitemap.xml · blocked.html · vercel.json
```

## 화면 3개

| 탭 | 내용 |
|---|---|
| 🧰 필수 공구함 | 카테고리 칩 7개(전체·에어컨 세척·세탁기 분해·수리·전동·기본공구·약품·분무기·보양·안전·마무리·입문자 추천), 공구 44종 카드, 현장 팁, `실시간 최저가` / `공구함에 담기`, FAQ |
| 🔍 최저가 검색 · 내 공구함 | 자유 검색 + 추천 검색어, 공구함 자동완성, 로켓배송만 보기, 정렬(최저가·높은가격·로켓 우선), 최저가 배지, 담은 공구 체크리스트·목록 복사(쿠팡 링크 포함 복사) |
| 🛠️ 전국 세척·수리 오더 | 시·도/시·군·구 연동 선택, 기기 6종, 서비스 3종, 증상 메모(300자), 연락처, 동의 체크 → 오픈 준비 중 안내 + 문의 내용 복사, 인천 즉시 방문 카드(한스홈케어 당근 업체), 파트너 기사 합류 배너 |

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

## 오더 접수 연결 (확장 지점)

`js/app.js` 상단:

```js
var ORDER_API_URL = '';   // 구글 시트 웹앱 URL 또는 Supabase Edge Function URL
```

- 비어 있으면: 입력값을 **어디에도 전송하지 않고** "오픈 준비 중" 모달 + 문의 내용 복사/문의 링크 안내.
- 채우면: `POST` JSON(`sido, sigungu, device, service, memo, phone, source, createdAt`) → 응답 `{ ok:true }` 시 접수 완료 모달.
- 구글 시트 웹앱은 `doPost` 에서 `e.postData.contents` 를 시트에 append 하고 `{ok:true}` 를 반환하면 바로 붙는다.

지금 바로 문의할 수 있는 경로는 오더 탭 상단 카드와 모달에서 **당근 동네업체 `한스홈케어`**(`daangn.com/kr/local-profile/한스홈케어-1vm4bhryn8nq`), 스레드 `@hans_homecare_`, 인포크 `link.inpock.co.kr/hak` 로 연결된다.

## 검증 (2026-12-03)

- `python3 tests/test_api.py` → **14/14** (데모·인증·서명·캐시·한도·오류 경로)
- `qa/run_qa.py` (Playwright, 390×844·360·320·1280×800, 라이브 목 API·JS 꺼짐 포함) → **69/69**
  - 탭·칩 필터(10/15종)·담기 토글·localStorage·모달(데모/라이브)·자동완성·검색 정렬·로켓 필터·최저가 배지·목록/링크 복사·오더 검증·준비 중 모달·가로 오버플로·콘솔 에러 0
  - 스크린샷: `qa/shots/` (모바일 10장 · PC 5장)

## 접근·SEO

- `robots.txt`: 네이버 Yeti·구글·빙·다음 허용, GPTBot·ClaudeBot·CCBot 등 AI 크롤러 차단, `/api/` 차단.
- `vercel.json`: AI 크롤러 UA → 307 `/blocked.html`, 보안 헤더(nosniff·SAMEORIGIN·Referrer-Policy·Permissions-Policy), `/api/*` noindex.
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
