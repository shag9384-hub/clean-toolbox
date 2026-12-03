#!/usr/bin/env python3
"""케어툴박스 견적 시트 스크립트(google-apps-script.gs) 검증 실행기

구글 스프레드시트·ContentService 등을 흉내 낸 가짜 객체를 JS 로 깔고,
실제 google-apps-script.gs 코드를 그 위에서 돌려 접수·중복·거절·집계를 확인한다.
(quickjs 파이썬 모듈이 필요합니다. 없으면: pip install quickjs)

    python3 tools/test-sheet-script.py
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
GS = ROOT / "google-apps-script.gs"
HARNESS = ROOT / "tools" / "sheet-script-harness.js"


def main() -> int:
    try:
        import quickjs
    except ImportError:
        print("quickjs 모듈이 없습니다: pip install quickjs", file=sys.stderr)
        return 2

    gs = GS.read_text(encoding="utf-8")
    harness = HARNESS.read_text(encoding="utf-8")
    marker = "//<<GS>>"
    if marker not in harness:
        print("하네스에 //<<GS>> 표시가 없습니다.", file=sys.stderr)
        return 2
    code = harness.replace(marker, gs)

    ctx = quickjs.Context()
    try:
        ctx.eval(code)
    except Exception as err:  # JS 예외는 파이썬 예외로 올라온다
        print("스크립트 실행 중 오류:", err)
        try:
            for line in json.loads(ctx.eval("JSON.stringify(OUT)")):
                print(line)
        except Exception:
            pass
        return 1

    result = json.loads(ctx.eval("JSON.stringify(__result)"))
    for line in result["out"]:
        print(line)

    fails = result["fails"]
    passed = result["pass"]
    total = passed + len(fails)
    print()
    if fails:
        print(f"✗ 실패 {len(fails)}건 — {passed}/{total}")
        for f in fails:
            print("   - " + f)
        return 1
    print(f"✓ 전부 통과 — {passed}/{total}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
