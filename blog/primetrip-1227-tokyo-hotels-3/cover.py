#!/usr/bin/env python3
"""primetrip 1227 표지 (1200x800) + img2 — 도쿄 호텔 3곳 위치·가격 비교."""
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
NAVY = (14, 42, 74)
GOLD = (255, 205, 96)
BG = (240, 246, 252)
INK = (24, 34, 48)
GRAY = (96, 110, 126)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)
d.rectangle([0, 0, W, 210], fill=NAVY)
d.rectangle([0, 210, W, 218], fill=GOLD)
d.text((56, 18), "2026.12.27 조회 · 2027.01.17(일)~18(월) 1박 · 성인 2명 · 세금 포함 · 네이버 호텔", font=f(20), fill=(188, 206, 228))
t = "도쿄 호텔 3곳 위치·가격 비교"
d.text((54, 50), t, font=f(54), fill=(255, 255, 255))
sub = "신주쿠 워싱턴 호텔 · 썬샤인 시티 프린스 호텔 · 토부 호텔 레반트 도쿄"
d.text((56, 124), sub, font=f(27), fill=GOLD)
d.text((56, 164), "모두 4성급 · 체크인 14:00(신주쿠 워싱턴) / 15:00 · 1박 최저가 112,024원~159,424원", font=f(20), fill=(200, 216, 234))

cards = [
    ("신주쿠", "신주쿠 워싱턴 호텔", "도쿄도 신주쿠구 니시신주쿠 3-2-9", "112,024원~", "4성급 · 체크인 14:00 · 호텔스컴바인 7.9 · 부킹닷컴 7.6", "신주쿠 야경 · Casual Double Room"),
    ("이케부쿠로", "썬샤인 시티 프린스 호텔", "도쿄도 도시마구 히가시이케부쿠로 3-1-5", "114,702원~", "4성급 · 체크인 15:00 · 호텔스컴바인 8.7 · 부킹닷컴 8.3", "선샤인시티 연결 · 이코노미 트윈룸"),
    ("스미다구 긴시", "토부 호텔 레반트 도쿄", "도쿄도 스미다구 긴시 1-2-2", "159,424원~", "4성급 · 체크인 15:00 · 호텔스컴바인 9.0 · 부킹닷컴 8.7", "스카이트리 조망 · Travellers' Choice 2026"),
]
cy = 240
for tag, name, addr, price, meta, feat in cards:
    d.rounded_rectangle([56, cy, W - 56, cy + 150], radius=16, fill=(255, 255, 255), outline=(198, 214, 230), width=2)
    d.rounded_rectangle([76, cy + 18, 76 + 190, cy + 58], radius=10, fill=NAVY)
    tw = d.textlength(tag, font=f(20))
    d.text((76 + 95, cy + 38), tag, font=f(20), fill=(255, 255, 255), anchor="mm")
    d.text((286, cy + 38), name, font=f(30), fill=INK, anchor="lm")
    d.text((W - 80, cy + 38), price, font=f(34), fill=(18, 58, 94), anchor="rm")
    d.text((286, cy + 82), addr, font=f(20), fill=GRAY, anchor="lm")
    d.text((286, cy + 110), meta, font=f(19), fill=(70, 92, 116), anchor="lm")
    d.text((286, cy + 134), feat, font=f(19), fill=(150, 96, 20), anchor="lm")
    cy += 162

d.text((56, H - 24), "여행 특가 노트 · primetrip.tistory.com · 네이버 여행 커넥트 활동 시 수수료 지급", font=f(18), fill=(110, 124, 142), anchor="lm")
img.save("work/primetrip_1227/cover.jpg", quality=90)
print("saved cover", img.size)

# img2 — 일정별 추천 한 장
img2 = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img2)
d.rectangle([0, 0, W, 160], fill=NAVY)
d.rectangle([0, 160, W, 168], fill=GOLD)
d.text((56, 24), "도쿄 호텔 3곳 — 일정별 추천 & 예약 전 체크", font=f(42), fill=(255, 255, 255))
d.text((56, 100), "2027.01.17~18 1박 2인 세금 포함 최저가 · 2026.12.27 조회", font=f(22), fill=GOLD)

rows = [
    ("신주쿠·시부야·하라주쿠 (도쿄 서쪽)", "신주쿠 워싱턴 호텔 · 112,024원~", "가장 저렴 · 체크인 14:00 · 무료취소 1/15 23:59"),
    ("이케부쿠로 쇼핑 (쇼핑몰 연결)", "썬샤인 시티 프린스 호텔 · 114,702원~", "선샤인시티 연결 · 평점 8.7 · 무료취소 1/11 23:58"),
    ("아사쿠사·스카이트리·우에노 (도쿄 동쪽)", "토부 호텔 레반트 도쿄 · 159,424원~", "스카이트리 조망 · 평점 9.0 · 무료취소 1/14 19:29"),
]
cy = 200
for sit, pick, note in rows:
    d.rounded_rectangle([56, cy, W - 56, cy + 130], radius=16, fill=(255, 255, 255), outline=(198, 214, 230), width=2)
    d.text((80, cy + 34), sit, font=f(24), fill=GRAY, anchor="lm")
    d.text((80, cy + 74), pick, font=f(31), fill=INK, anchor="lm")
    d.text((80, cy + 108), note, font=f(20), fill=(150, 96, 20), anchor="lm")
    cy += 142

d.rounded_rectangle([56, 640, W - 56, 740], radius=16, fill=NAVY)
d.text((80, 672), "스카이트리 전망대는 마이리얼트립 E티켓(즉시확정·QR입장, 7,233원~, 평점 4.5·후기 293개)으로", font=f(21), fill=(255, 255, 255), anchor="lm")
d.text((80, 706), "미리 예약해 두면 도쿄 동쪽 일정이 수월합니다.", font=f(21), fill=(200, 216, 234), anchor="lm")
d.text((56, H - 24), "여행 특가 노트 · primetrip.tistory.com", font=f(18), fill=(110, 124, 142), anchor="lm")
img2.save("work/primetrip_1227/img2.jpg", quality=90)
print("saved img2", img2.size)
