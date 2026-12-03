"""케어툴박스 OG 카드(1200x630) 생성 — tools/gen_og.py"""
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
NAVY = (11, 27, 51)
NAVY_D = (7, 17, 30)
BLUE = (47, 124, 255)
BLUE_L = (122, 175, 255)
WHITE = (234, 241, 251)
MUTED = (155, 176, 203)

F8 = "/workspace/.fonts/NotoSansKR-w800.ttf"
F7 = "/workspace/.fonts/NotoSansKR-w700.ttf"
F5 = "/workspace/.fonts/NotoSansKR-w500.ttf"
F4 = "/workspace/.fonts/NotoSansKR-w400.ttf"

img = Image.new("RGB", (W, H), NAVY)
px = img.load()

# 세로 그라데이션 + 상단 푸른 광원
for y in range(H):
    t = y / (H - 1)
    r = int(NAVY[0] * (1 - t) + NAVY_D[0] * t)
    g = int(NAVY[1] * (1 - t) + NAVY_D[1] * t)
    b = int(NAVY[2] * (1 - t) + NAVY_D[2] * t)
    for x in range(W):
        dx = (x - W * 0.32) / (W * 0.62)
        dy = (y + H * 0.18) / (H * 1.05)
        glow = max(0.0, 1.0 - (dx * dx + dy * dy))
        px[x, y] = (
            min(255, r + int(40 * glow)),
            min(255, g + int(62 * glow)),
            min(255, b + int(92 * glow)),
        )

d = ImageDraw.Draw(img, "RGBA")

# 작업대 그리드
for gx in range(0, W, 56):
    d.line([(gx, 0), (gx, H)], fill=(130, 168, 216, 14), width=1)
for gy in range(0, H, 56):
    d.line([(0, gy), (W, gy)], fill=(130, 168, 216, 14), width=1)

# 브랜드 마크
mx, my, ms = 80, 74, 62
d.rounded_rectangle([mx, my, mx + ms, my + ms], radius=17, fill=BLUE)
d.rounded_rectangle([mx + 2, my + 2, mx + ms - 2, my + ms - 2], radius=15,
                    outline=(255, 255, 255, 60), width=2)
d.rounded_rectangle([mx + 14, my + 34, mx + ms - 14, my + ms - 12], radius=7,
                    fill=(255, 255, 255, 246))
d.line([(mx + 25, my + 34), (mx + 25, my + 28), (mx + 37, my + 28), (mx + 37, my + 34)],
       fill=(255, 255, 255, 246), width=5)
d.line([(mx + 14, my + 45), (mx + ms - 14, my + 45)], fill=(47, 124, 255, 150), width=3)

font_brand = ImageFont.truetype(F8, 33)
d.text((mx + ms + 18, my + 2), "케어툴박스", font=font_brand, fill=WHITE)
font_sub = ImageFont.truetype(F5, 20)
d.text((mx + ms + 20, my + 44), "에어컨·세탁기 공구함", font=font_sub, fill=MUTED)

# 상단 라벨
font_label = ImageFont.truetype(F7, 19)
label = "현장 순서대로 정리한 공구함"
tw = d.textlength(label, font=font_label)
d.rounded_rectangle([80, 186, 80 + tw + 34, 186 + 38], radius=19, fill=(47, 124, 255, 38),
                    outline=(96, 165, 250, 90), width=1)
d.text((80 + 17, 195), label, font=font_label, fill=BLUE_L)

# 헤드라인
font_h = ImageFont.truetype(F8, 76)
font_h2 = ImageFont.truetype(F8, 76)
d.text((78, 248), "에어컨·세탁기", font=font_h, fill=WHITE)
d.text((78, 336), "현장 공구 44종", font=font_h2, fill=WHITE)

# 서브 카피
font_p = ImageFont.truetype(F4, 26)
d.text((80, 448), "분해 → 세척 → 보양 → 마무리, 필요한 것만 담고 최저가만 확인하세요.", font=font_p, fill=(196, 212, 232))

# 하단 정보
font_s = ImageFont.truetype(F5, 22)
d.text((80, 540), "허브너트 복스알 · 세척가대 · 고압세척기 · 핀 세척제 · 보양테이프", font=font_s, fill=MUTED)
font_u = ImageFont.truetype(F7, 22)
d.text((80, 578), "clean-toolbox.vercel.app", font=font_u, fill=BLUE_L)

# 오른쪽 툴박스 일러스트
bx, by, bw, bh = 830, 258, 292, 190
d.rounded_rectangle([bx + 8, by + 14, bx + bw + 8, by + bh + 14], radius=28, fill=(4, 10, 20, 90))
d.rounded_rectangle([bx, by, bx + bw, by + bh], radius=28, fill=(26, 58, 104, 235),
                    outline=(96, 165, 250, 110), width=2)
# 손잡이
d.arc([bx + bw // 2 - 54, by - 52, bx + bw // 2 + 54, by + 34], 180, 360,
      fill=(120, 173, 255, 220), width=13)
# 뚜껑 라인
d.line([(bx, by + 58), (bx + bw, by + 58)], fill=(150, 190, 245, 90), width=3)
# 잠금쇠
d.rounded_rectangle([bx + bw // 2 - 26, by + 44, bx + bw // 2 + 26, by + 84], radius=10,
                    fill=(47, 124, 255, 240))
d.rounded_rectangle([bx + bw // 2 - 8, by + 58, bx + bw // 2 + 8, by + 70], radius=4,
                    fill=(255, 255, 255, 235))
# 나사 구멍 장식
for i, cx in enumerate((bx + 46, bx + 74, bx + bw - 74, bx + bw - 46)):
    d.ellipse([cx - 5, by + 24 - 5, cx + 5, by + 24 + 5], fill=(160, 198, 245, 120))

# 대가성 표기
font_ad = ImageFont.truetype(F4, 17)
d.text((80, 604) if False else (0, 0), "", font=font_ad, fill=MUTED)

img.save("/workspace/clean-toolbox/assets/og_card.jpg", quality=92, optimize=True)
print("saved", img.size)
