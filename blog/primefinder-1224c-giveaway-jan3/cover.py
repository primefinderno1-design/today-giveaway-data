#!/usr/bin/env python3
"""primefinder 1224c 표지 (1200x800) — 2027년 1월 3일~8일 새해 첫 주 마감 무료 경품 10선."""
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
GREEN = (20, 66, 40)
GOLD = (255, 205, 96)
BG = (245, 250, 244)
INK = (24, 34, 26)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)
d.rectangle([0, 0, W, 190], fill=GREEN)
d.rectangle([0, 190, W, 198], fill=GOLD)
d.text((56, 18), "2026.12.24 저녁 기준 · 공공기관·지자체·기업 공개 이벤트 · 2027년 1월 3~8일 마감", font=f(20), fill=(198, 224, 204))
tt = "2027년 1월 3일~8일 새해 첫 주 마감 무료 경품 10선"
size = 46
while d.textlength(tt, font=f(size)) > W - 112:
    size -= 2
d.text((54, 52), tt, font=f(size), fill=(255, 255, 255))
sub = "서울시 엠보팅 1,000명 · 부산 온기 꾸러미 150명 · 배달의민족 5만원권 10명 · 네이버페이 1만원권 20명"
for i, line in enumerate(fit_lines(d, sub, f(22), W - 112)[:2]):
    d.text((56, 122 + i * 28), line, font=f(22), fill=GOLD)

cards = [
    ("5", "서울특별시", "엠보팅 서비스 기념 이벤트", "커피·5,000원 쿠폰 총 1,000명", "1/5"),
    ("3", "부산관광공사 · 비짓부산", "올 겨울, 나에게 필요한 부산처방은?", "부산 온기 꾸러미 150명", "1/4"),
    ("4", "광주인재평생교육진흥원", "웹진 무돌씨 만족도 조사", "배달의민족 5만원권 10명 외", "1/5"),
    ("1·2", "LH · 국가교육위원회", "빌드업 감상평 · 참여패널 소문내기", "네이버페이 5천원·1만원권 각 20명", "1/3"),
]
cy = 232
for no, org, name, prize, due in cards:
    d.rounded_rectangle([56, cy, W - 56, cy + 92], radius=14, fill=(255, 255, 255), outline=(200, 220, 202), width=2)
    d.rounded_rectangle([76, cy + 20, 134, cy + 68], radius=10, fill=(30, 90, 54))
    d.text((105, cy + 44), no, font=f(23 if len(no) > 1 else 26), fill=(255, 255, 255), anchor="mm")
    d.text((154, cy + 28), f"{org} · {name}", font=f(22), fill=INK, anchor="lm")
    d.text((154, cy + 64), prize, font=f(21), fill=(170, 90, 10), anchor="lm")
    d.text((W - 78, cy + 46), f"{due} 마감", font=f(22), fill=(30, 90, 54), anchor="rm")
    cy += 100

d.rounded_rectangle([56, cy + 4, W - 56, cy + 78], radius=14, fill=GREEN)
d.text((80, cy + 41), "함께 보기: 인천교육청 편의점 5,000원 20명 · 경기도 추첨 · 수목원정원관리원 투썸 20명 · 광명시 커피 50명", font=f(19), fill=(255, 255, 255), anchor="lm")
d.text((56, H - 26), "매일 오늘의 무료 경품 정리 · 오늘뭐뿌려? · primefinder.tistory.com", font=f(18), fill=(100, 120, 104), anchor="lm")
img.save("work/primefinder_1224c/cover.png")
print("saved cover", img.size)
