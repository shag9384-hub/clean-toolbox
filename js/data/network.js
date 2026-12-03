/* 전국 오더 지점 데이터
 * 지점: 세수해 공식인증점 공개 목록(https://sesuhae-map.pages.dev/api/members, 2026-12-03 조회) + 케어툴박스 운영 한스홈케어
 * 재생성: python3 tools/fetch-network.py
 */
window.CT_NETWORK={
 "source": "https://sesuhae-map.pages.dev/api/members",
 "fetchedAt": "2026-12-03",
 "hq": {
  "name": "세수해 본사 고객센터",
  "phone": "1833-3363"
 },
 "services": [
  {
   "id": "repair",
   "icon": "🔧",
   "label": "세탁기 수리",
   "desc": "고장·소음·누수·에러코드",
   "head": "세탁기 출장수리"
  },
  {
   "id": "wclean",
   "icon": "🧼",
   "label": "세탁기 청소",
   "desc": "분해 세척·곰팡이·냄새 제거",
   "head": "세탁기 청소"
  },
  {
   "id": "aclean",
   "icon": "❄️",
   "label": "에어컨 청소",
   "desc": "벽걸이·스탠드·시스템 에어컨",
   "head": "에어컨 청소"
  }
 ],
 "tags": [
  {
   "id": "hq",
   "icon": "🏢",
   "label": "본사",
   "color": "#9cc4ff",
   "bg": "rgba(47,124,255,.16)"
  },
  {
   "id": "best",
   "icon": "🏆",
   "label": "우수 공식인증점",
   "color": "#ffd79a",
   "bg": "rgba(251,191,36,.13)"
  },
  {
   "id": "own",
   "icon": "🧰",
   "label": "직접 운영",
   "color": "#9ff0cd",
   "bg": "rgba(52,211,153,.14)"
  }
 ],
 "members": {
  "인천 연수구": [
   {
    "name": "세수해 본사",
    "phone": "010-5533-5965",
    "rep": "김선옥",
    "dong": "송도4동",
    "addr": "인천 연수구 송도미래로 30 (송도동)",
    "addr2": "B동505호",
    "svc": [
     "repair"
    ],
    "tags": [
     "hq"
    ],
    "url": "https://cafe.naver.com/rnrc"
   }
  ],
  "경기 성남시": [
   {
    "name": "세수해 성남수정점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "dong": "신흥1동",
    "addr": "경기 성남시 수정구 수정로 283 (신흥동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   },
   {
    "name": "세수해 성남중원점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "dong": "성남동",
    "addr": "경기 성남시 중원구 제일로 36 (성남동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   },
   {
    "name": "세수해 성남분당점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "dong": "수내3동",
    "addr": "경기 성남시 분당구 분당로 50 (수내동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   }
  ],
  "경기 수원시": [
   {
    "name": "세수해 수원영통점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "dong": "매탄1동",
    "addr": "경기 수원시 영통구 효원로 407 (매탄동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   },
   {
    "name": "세수해 수원팔달점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "addr": "경기 수원시 팔달구 창룡대로 23 (매향동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   },
   {
    "name": "세수해 수원권선점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "addr": "경기 수원시 권선구 호매실로 12 (탑동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   },
   {
    "name": "세수해 수원장안점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "dong": "조원1동",
    "addr": "경기 수원시 장안구 송원로 101 (조원동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   }
  ],
  "경기 용인시": [
   {
    "name": "세수해 용인처인점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "addr": "경기 용인시 처인구 금령로 50 (김량장동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   },
   {
    "name": "세수해 용인기흥점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "dong": "구갈동",
    "addr": "경기 용인시 기흥구 관곡로 95 (구갈동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   },
   {
    "name": "세수해 용인수지점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "dong": "상현3동",
    "addr": "경기 용인시 수지구 포은대로59번길 15 (상현동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   }
  ],
  "경기 화성시": [
   {
    "name": "세수해 화성동탄점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "addr": "경기 화성시 동탄구 동탄역로 122 (여울동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   },
   {
    "name": "세수해 화성병점점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "dong": "진안동",
    "addr": "경기 화성시 병점구 병점3로 23 (진안동)",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   },
   {
    "name": "세수해 화성효행점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "addr": "경기 화성시 효행구 봉담읍 최루백로 165",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   },
   {
    "name": "세수해 화성만세점",
    "phone": "010-4784-9266",
    "rep": "한승한",
    "addr": "경기 화성시 만세구 향남읍 향남로 470",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "best"
    ],
    "url": "https://cafe.naver.com/rnrc/1848"
   }
  ],
  "인천 미추홀구": [
   {
    "name": "한스홈케어",
    "dong": "주안2동",
    "addr": "인천 미추홀구 주안동",
    "svc": [
     "repair",
     "wclean",
     "aclean"
    ],
    "tags": [
     "own"
    ],
    "note": "케어툴박스 운영 · 에어컨·세탁기 완전분해 청소·수리",
    "url": "https://www.daangn.com/kr/local-profile/%ED%95%9C%EC%8A%A4%ED%99%88%EC%BC%80%EC%96%B4-1vm4bhryn8nq/",
    "links": [
     {
      "label": "당근에서 보기",
      "href": "https://www.daangn.com/kr/local-profile/%ED%95%9C%EC%8A%A4%ED%99%88%EC%BC%80%EC%96%B4-1vm4bhryn8nq/"
     },
     {
      "label": "스레드 DM",
      "href": "https://www.threads.com/@hans_homecare_"
     },
     {
      "label": "견적 접수",
      "href": "#orderForm"
     }
    ]
   }
  ]
 }
};
