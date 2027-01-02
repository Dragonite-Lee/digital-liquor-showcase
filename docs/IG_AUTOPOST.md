# 인스타 자동 게시

텔레그램 단톡방에서 술 추천 → 사진 → 코멘트 2개 → 미리보기 → 승인하면, 평일(월~금) 저녁 8시에 @rest_in_bottle 에 4장짜리 글이 올라간다. 승인 없이 올라가는 글은 없다.

## 설치

Node 20.11 이상이 필요하다.

```bash
npx supabase@latest login      # 처음 한 번
node scripts/ig-setup.mjs      # 토큰 2개를 붙여 넣는다 (화면에 안 보임)
```

끝나면 나오는 `/start@봇이름 코드`를 단톡방에 보내고, 각자 Her·His를 누른다. `/new`로 첫 글을 만든다.
`ANTHROPIC_API_KEY`, `CF_ACCOUNT_ID`, `CF_API_TOKEN`은 앱이 쓰던 시크릿을 그대로 쓴다.

## 명령

- `/new` 새 술 추천 · `/status` 진행 상황, 멈춘 곳에서 이어 하기 · `/start` Her·His 다시 정하기

## 예약 (pg_cron)

pg_cron은 매시 정각에 부르기만 하고, 한국 시각으로 할 때인지는 함수(`isDue`)가 정한다.

- `ig-publish` 평일(월~금) 20시: 승인된 글 중 가장 오래된 것 1개 게시. 없으면 알리고 쉰다.
- `ig-daily` 평일 12시 (주말에는 알림 없음): 만드는 글이 없고 대기 글이 2개보다 적으면 새 술 추천. 게시일 전날·당일에 승인된 글이 없으면 재촉.

멈추기: SQL 편집기에서 `select cron.unschedule('ig-publish'); select cron.unschedule('ig-daily');`

## 저장 공간

카드 이미지는 게시되거나 버리면 바로 지운다. 못 지운 것은 `ig-daily`가 다음 날 지운다. 카드 재료(`ig/assets`)만 계속 남는다.

## 구조

- `supabase/functions/ig-bot` 봇과 흐름(`flow.ts`), 글쓰기(`writer.ts`), 게시(`instagram.ts`)
- `supabase/functions/ig-render` 카드 그리기. 함수 CPU 한도(2초) 때문에 한 번에 한 장
- `marketing/ig-assets` 카드 밑판·폰트·wasm. 템플릿이 바뀌면 `marketing/build-ig-assets.mjs`로 다시 만들고 설치 스크립트를 다시 돌린다
- 테스트(비용 없음): `deno test -A supabase/functions/_tests`

선택 시크릿: `IG_WRITER_MODEL`(기본 claude-sonnet-5-6), `IG_USERNAME`, `IG_API_VERSION`

폰트: 신야르체(디셋, SIL OFL 1.1). 제목의 송글손글 흘림체는 그림으로만 들어 있고 폰트 파일은 넣지 않았다.
