# today-giveaway-data

`오늘뭐뿌려?` (토스 미니앱 `giveaway-finder`)가 앱을 열 때마다 자동으로 불러오는 공개 이벤트 목록입니다.

- 공개 주소(앱이 실제로 읽는 주소): <https://raw.githubusercontent.com/primefinderno1-design/today-giveaway-data/main/events.json>
- 웹사이트 주소(GitHub Pages — 저장소 Settings → Pages 에서 `main`/root 를 켜면 같은 파일이 열립니다): <https://primefinderno1-design.github.io/today-giveaway-data/events.json>

앱은 이 파일을 `fetch(url, { cache: 'no-store' })` 로 읽어 화면 목록을 그립니다. 파일만 바꿔 올리면 **새 버전을 올리거나 재심사를 받지 않고** 다음 실행 때 새 목록이 나옵니다. 못 불러오면 앱에 내장된 기본 목록(2026-12-07 · 22건)이 그대로 표시됩니다.

## 형식

```json
{
  "schema": 1,
  "updatedAt": "2026-12-07",
  "count": 22,
  "events": [
    {
      "id": "nps",
      "org": "국민연금공단",
      "title": "2026년 홈페이지 만족도 조사",
      "due": "2026-12-07",
      "dueTime": "24:00",
      "announce": "2026-12-09",
      "prize": "블루투스 무선 이어폰 **100명**",
      "meta": ["9문항 약 3분", "이름·휴대전화·주소", "주소는 경품 발송용"],
      "url": "https://www.nps.or.kr/comm/pop/getOHAH0096P1.do",
      "sourceUrl": "https://www.nps.or.kr/comm/pop/getOHAH0096P1.do"
    }
  ]
}
```

| 칸 | 설명 |
|---|---|
| `id` | 카드 고유값(영문·숫자). 바꾸면 앱의 '내가 했어요' 체크가 이어지지 않습니다 |
| `due` / `dueTime` | 마감일 `YYYY-MM-DD` / 마감 시각(없으면 `""`) |
| `announce` | 발표일 `YYYY-MM-DD` (모르면 `""`) |
| `prize` | 경품 줄. 인원수는 `**100명**` 처럼 별 두 개로 감싸면 굵게 표시 |
| `meta` | 카드 안 짧은 설명(최대 3개) |
| `url` / `sourceUrl` | 응모 페이지 / 원문 페이지. `http`·`https` 주소만 유효 |

- `due` 가 지난 카드는 앱에서 자동으로 '마감'으로 잠깁니다. 지난 이벤트는 지워도 되고 남겨도 됩니다.
- 개인정보·응모 완료 기록은 이 파일에 넣지 않습니다. (응모 기록은 각자 폰에만 저장)
