#!/usr/bin/env python3
"""subsidytips 1224c 표지 (1200x800) — 2027년 온누리상품권 제도 개편."""
from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"


def f(size):
    return ImageFont.truetype(FONT, size)


def fit_lines(draw, text, font, max_w):
    words = text.split(' ')
    lines, cur = [], ''
    for w in words:
        test = (cur + ' ' + w).strip()
        if draw.textlength(test, font=font) <= max_w:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


W, H = 1200, 800
NAVY = (18, 48, 90)
GOLD = (244, 196, 66)
BG = (244, 247, 252)
INK = (24, 32, 46)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)
d.rectangle([0, 0, W, 196], fill=NAVY)
d.rectangle([0, 196, W, 204], fill=GOLD)
d.text((56, 18), "2026.12.24 중소벤처기업부 「2027년 온누리상품권 제도 개편」 발표 · 2027년 1월 1일 시행", font=f(20), fill=(190, 206, 230))
t = "2027년 온누리상품권 제도 개편"
d.text((54, 52), t, font=f(50), fill=(255, 255, 255))
sub = "구매 할인 7% → 5% + 사용처별 환급 · 전통시장 10%, 설·추석 최대 15% · 골목상권 7~8%"
for i, line in enumerate(fit_lines(d, sub, f(23), W - 112)[:2]):
    d.text((56, 126 + i * 28), line, font=f(23), fill=GOLD)

cards = [
    ("할인", "디지털 5% 할인 구매 (기존 7%)", "10만 원 충전 시 95,000원 결제 · 월 디지털 100만 원·지류 50만 원 한도"),
    ("환급", "전통시장 5%·비수도권 골목 3%·수도권 2%", "결제 직후 자동 지급 · 설·추석 전통시장 환급 10% → 최대 15%"),
    ("제외", "2026년 구매분·지류·온라인관은 환급 제외", "별도 신청 없음 · 결제 취소 시 환급금 회수 · 2027년 1월 1일 시행"),
    ("가맹점", "연간 환전 한도 30억 원 · 자동갱신제", "골목형상점가 지정기준 재정자립도별 차등 · 상품가 상한 200만 원"),
]
cy = 228
for tag, head, desc in cards:
    d.rounded_rectangle([56, cy, W - 56, cy + 104], radius=14, fill=(255, 255, 255), outline=(200, 212, 228), width=2)
    d.rounded_rectangle([76, cy + 18, 76 + 110, cy + 58], radius=10, fill=NAVY)
    d.text((76 + 55, cy + 38), tag, font=f(22), fill=(255, 255, 255), anchor="mm")
    d.text((204, cy + 38), head, font=f(25), fill=INK, anchor="lm")
    for i, line in enumerate(fit_lines(d, desc, f(19), W - 204 - 80)[:2]):
        d.text((204, cy + 68 + i * 22), line, font=f(19), fill=(90, 102, 122), anchor="lm")
    cy += 112

d.text((56, H - 24), "숨은 돈 찾기 · 오늘의 지원금 · subsidytips.tistory.com", font=f(18), fill=(110, 120, 140), anchor="lm")
img.save("work/subsidytips_1224c/cover.png")
print("saved cover", img.size)
