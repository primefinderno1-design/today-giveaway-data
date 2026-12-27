#!/usr/bin/env python3
"""subsidytips 1227 표지 (1200x800) — 2026년 귀속 연말정산 달라진 혜택 5가지."""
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
d.text((56, 18), "2026.12.27 기준 · 국세청 보도참고자료(2026.12.16·12.2) · 2026년 귀속 연말정산", font=f(20), fill=(190, 206, 230))
t = "2026년 귀속 연말정산 달라진 혜택 5가지"
size = 46
while d.textlength(t, font=f(size)) > W - 112:
    size -= 2
d.text((54, 52), t, font=f(size), fill=(255, 255, 255))
sub = "간소화 서비스 2027년 1월 15일 개통 · 일괄제공 동의 1월 19일 마감 · 카드 소득공제 자녀 1명 350만원"
for i, line in enumerate(fit_lines(d, sub, f(23), W - 112)[:2]):
    d.text((56, 126 + i * 28), line, font=f(23), fill=GOLD)

cards = [
    ("일정", "간소화 1월 15일 개통 · 일괄제공 동의 1월 19일", "회사 명단 등록 1월 14일 · 국세청 자료 제공 1월 20일~22일 · 공제자료 46종"),
    ("월세", "맞벌이 주말부부 각각 세액공제 (부부 합산 연 1천만원)", "총급여 8천만원 이하 · 공제율 15% 또는 17% · 다자녀 주택 100㎡ 이하"),
    ("양육", "보육수당 자녀 1인당 월 20만원 · 카드 한도 최대 400만원", "6세 이하 자녀 2명 월 40만원(연 480만원) 비과세 · 자녀 1명 350만원"),
    ("교육", "초등 저학년 예능학원·체육시설 세액공제 15%", "9세 미만 또는 2학년 이하 · 학생 1명당 연 300만원 한도 · 대학생 900만원"),
]
cy = 228
for tag, head, desc in cards:
    d.rounded_rectangle([56, cy, W - 56, cy + 104], radius=14, fill=(255, 255, 255), outline=(200, 212, 228), width=2)
    box_w = 132 if len(tag) <= 2 else 152
    d.rounded_rectangle([76, cy + 18, 76 + box_w, cy + 58], radius=10, fill=NAVY)
    d.text((76 + box_w // 2, cy + 38), tag, font=f(21), fill=(255, 255, 255), anchor="mm")
    tx = 76 + box_w + 18
    d.text((tx, cy + 38), head, font=f(25), fill=INK, anchor="lm")
    for i, line in enumerate(fit_lines(d, desc, f(19), W - tx - 60)[:2]):
        d.text((tx, cy + 68 + i * 22), line, font=f(19), fill=(90, 102, 122), anchor="lm")
    cy += 112

d.text((56, H - 24), "숨은 돈 찾기 · 오늘의 지원금 · subsidytips.tistory.com", font=f(18), fill=(110, 120, 140), anchor="lm")
img.save("work/subsidytips_1227/cover.png")
print("saved cover", img.size)
