"""api/search.js 단위 점검 — 데모/파라미터/HMAC 헤더/상품 정규화/오류 경로."""
import hashlib
import hmac
import json
import os
import subprocess
import sys
from urllib.parse import urlparse

NODE = "/workspace/.tools/node/bin/node"
HANDLER = "/workspace/clean-toolbox/api/search.js"

RUNNER = r"""
const handler = require(process.env.HANDLER);

function fakeRes() {
  const out = { status: 200, headers: {}, body: null };
  return {
    setHeader(k, v) { out.headers[k.toLowerCase()] = v; },
    status(c) { out.status = c; return { json(o) { out.body = o; return out; } }; },
    _out: out
  };
}

async function call(q, method) {
  const res = fakeRes();
  await handler({ method: method || 'GET', query: q || {}, headers: {}, socket: {} }, res);
  return res._out;
}

(async () => {
  const result = {};
  result.demo = await call({ keyword: '허브너트 38mm', limit: '10' });
  process.env.COUPANG_ACCESS_KEY = 'AK';
  process.env.COUPANG_SECRET_KEY = 'SK';
  result.noKeyword = await call({});
  result.method = await call({}, 'POST');

  let captured = null;
  global.fetch = async (url, opts) => {
    captured = { url, auth: opts.headers.Authorization };
    return {
      status: 200,
      ok: true,
      json: async () => ({
        rCode: '0',
        data: { productData: [
          { productId: 1, productName: ' 허브너트 복스알 38mm 세트', productPrice: 12900, productImage: 'https://x/1.jpg', productUrl: 'https://link.coupang.com/a/abc', isRocket: true, isFreeShipping: true, categoryName: '공구' },
          { productId: 2, productName: '', productPrice: 100, productUrl: 'x' },
          { productId: 3, productName: '저가', productPrice: 0, productUrl: 'x' }
        ] }
      })
    };
  };
  result.live = await call({ keyword: '허브너트 38mm', limit: '50', subId: 'clean-toolbox!' });
  result.live2 = await call({ keyword: '허브너트 38mm', limit: '50', subId: 'clean-toolbox!' });
  result.captured = captured;

  global.fetch = async () => ({ status: 401, ok: false, json: async () => ({}) });
  result.authFail = await call({ keyword: '다른검색어' });

  global.fetch = async () => { throw new Error('boom'); };
  result.netFail = await call({ keyword: '또다른검색어' });

  console.log(JSON.stringify(result, null, 1));
})();
"""

env = dict(os.environ)
env["HANDLER"] = HANDLER
for key in ("COUPANG_ACCESS_KEY", "COUPANG_SECRET_KEY"):
    env.pop(key, None)

proc = subprocess.run([NODE, "-e", RUNNER], capture_output=True, text=True, env=env, cwd="/workspace/clean-toolbox")
if proc.returncode != 0:
    print(proc.stdout)
    print(proc.stderr)
    sys.exit(1)

data = json.loads(proc.stdout)
checks = []


def check(name, cond, extra=""):
    checks.append((name, bool(cond), extra))


check("데모 모드 ok=false / mode=demo",
      data["demo"]["body"]["ok"] is False and data["demo"]["body"]["mode"] == "demo", data["demo"]["body"])
check("데모 응답은 no-store", data["demo"]["headers"].get("cache-control") == "no-store")
check("검색어 없으면 400", data["noKeyword"]["status"] == 400 and data["noKeyword"]["body"]["mode"] == "error")
check("POST는 405", data["method"]["status"] == 405)
check("live 모드 응답", data["live"]["body"]["mode"] == "live" and data["live"]["body"]["count"] == 1,
      data["live"]["body"])
check("가격 0·이름 없는 상품 제외", data["live"]["body"]["count"] == 1)
check("상품 URL 보존", data["live"]["body"]["products"][0]["url"].startswith("https://link.coupang.com/"))
check("limit 10 이하로 제한", "limit=10" in data["captured"]["url"], data["captured"]["url"])
check("subId 정제(영문·숫자·-)", "subId=clean-toolbox" in data["captured"]["url"], data["captured"]["url"])
check("캐시 히트 표시", data["live2"]["body"].get("cached") is True)
check("캐시 응답 s-maxage", "s-maxage=900" in data["live2"]["headers"].get("cache-control", ""))
check("401 → mode=error", data["authFail"]["body"]["mode"] == "error" and "인증" in data["authFail"]["body"]["message"])
check("네트워크 실패 → 502", data["netFail"]["status"] == 502)

auth = data["captured"]["auth"]
parts = dict(p.strip().split("=", 1) for p in auth.replace("CEA ", "").split(",") if "=" in p)
u = urlparse(data["captured"]["url"])
message = parts["signed-date"] + "GET" + u.path + u.query
expected = hmac.new(b"SK", message.encode(), hashlib.sha256).hexdigest()
check("HMAC 서명 일치", expected == parts["signature"], parts["signature"][:12])

passed = 0
for name, ok, extra in checks:
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  → {extra}"))
    passed += 1 if ok else 0

print(f"\n{passed}/{len(checks)} 통과")
sys.exit(0 if passed == len(checks) else 1)
