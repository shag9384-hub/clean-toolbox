#!/usr/bin/env python3
"""전국 오더 지점 데이터 생성 — 세수해 공식인증점 + 케어툴박스 운영 업체

    python3 tools/fetch-network.py

- 세수해 지도가 쓰는 공개 지점 데이터(`/api/members`)를 그대로 받아
  `js/data/network.js`의 `window.CT_NETWORK.members`로 저장한다.
- 지도 경계·동네 좌표는 `js/data/regions.js`·`dongs.js`·`shapes.js`(통계청 SGIS,
  mapcn-kr CC BY 4.0)를 그대로 쓴다.
- 서비스·태그·본사 고객센터와 케어툴박스 운영 업체 카드는 이 파일에서 정의한다.

지점 데이터를 새로 고칠 때만 실행하면 되고, 평소 배포에는 필요 없다.
"""
import json
import urllib.request

SRC = 'https://sesuhae-map.pages.dev/api/members'
OUT = 'js/data/network.js'

SERVICES = [
    {'id': 'repair', 'icon': '🔧', 'label': '세탁기 수리', 'desc': '고장·소음·누수·에러코드', 'head': '세탁기 출장수리'},
    {'id': 'wclean', 'icon': '🧼', 'label': '세탁기 청소', 'desc': '분해 세척·곰팡이·냄새 제거', 'head': '세탁기 청소'},
    {'id': 'aclean', 'icon': '❄️', 'label': '에어컨 청소', 'desc': '벽걸이·스탠드·시스템 에어컨', 'head': '에어컨 청소'},
]

TAGS = [
    {'id': 'hq', 'icon': '🏢', 'label': '본사', 'color': '#9cc4ff', 'bg': 'rgba(47,124,255,.16)'},
    {'id': 'best', 'icon': '🏆', 'label': '우수 공식인증점', 'color': '#ffd79a', 'bg': 'rgba(251,191,36,.13)'},
    {'id': 'own', 'icon': '🧰', 'label': '직접 운영', 'color': '#9ff0cd', 'bg': 'rgba(52,211,153,.14)'},
]

HQ = {'name': '세수해 본사 고객센터', 'phone': '1833-3363'}

# 케어툴박스를 운영하는 한스홈케어 — 전화번호는 공개하지 않고 당근·스레드·견적 폼으로 연결한다.
OWN = {
    'name': '한스홈케어',
    'dong': '주안2동',
    'addr': '인천 미추홀구 주안동',
    'svc': ['repair', 'wclean', 'aclean'],
    'tags': ['own'],
    'note': '케어툴박스 운영 · 에어컨·세탁기 완전분해 청소·수리',
    'url': 'https://www.daangn.com/kr/local-profile/%ED%95%9C%EC%8A%A4%ED%99%88%EC%BC%80%EC%96%B4-1vm4bhryn8nq/',
    'links': [
        {'label': '당근에서 보기', 'href': 'https://www.daangn.com/kr/local-profile/%ED%95%9C%EC%8A%A4%ED%99%88%EC%BC%80%EC%96%B4-1vm4bhryn8nq/'},
        {'label': '스레드 DM', 'href': 'https://www.threads.com/@hans_homecare_'},
        {'label': '견적 접수', 'href': '#orderForm'},
    ],
}


def main():
    req = urllib.request.Request(SRC, headers={'User-Agent': 'Mozilla/5.0 (caretoolbox-data)'})
    with urllib.request.urlopen(req, timeout=15) as res:
        members = json.loads(res.read().decode('utf-8'))

    order = ['인천 연수구', '경기 성남시', '경기 수원시', '경기 용인시', '경기 화성시']
    clean = {}
    for key in [k for k in order if k in members] + [k for k in members if k not in order]:
        rows = []
        for m in members[key]:
            if not m.get('name') or not m.get('phone'):
                continue
            rows.append({k2: m[k2] for k2 in ('name', 'phone', 'rep', 'dong', 'addr', 'addr2', 'note', 'svc', 'tags', 'url')
                         if m.get(k2) not in (None, '', [])})
        if rows:
            clean[key] = rows

    clean.setdefault('인천 미추홀구', []).insert(0, dict(OWN))

    payload = {
        'source': SRC,
        'fetchedAt': '2026-12-03',
        'hq': HQ,
        'services': SERVICES,
        'tags': TAGS,
        'members': clean,
    }

    body = json.dumps(payload, ensure_ascii=False, indent=1)
    header = (
        '/* 전국 오더 지점 데이터\n'
        ' * 지점: 세수해 공식인증점 공개 목록(' + SRC + ', 2026-12-03 조회) + 케어툴박스 운영 한스홈케어\n'
        ' * 재생성: python3 tools/fetch-network.py\n'
        ' */\n'
    )
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(header + 'window.CT_NETWORK=' + body + ';\n')

    total = sum(len(v) for v in clean.values())
    print('✓ %s — %d개 지역 · %d개 지점' % (OUT, len(clean), total))
    for k, v in clean.items():
        print('  - %s: %s' % (k, ', '.join(m['name'] for m in v)))


if __name__ == '__main__':
    main()
