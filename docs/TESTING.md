# 테스트 체크리스트

## 1·2단계: 재시도, 모델 분리, 익명 로그인, 테이블

### 서버에 올리기 (순서 지키기)

1. 대시보드 Authentication → Sign In / Providers → **Allow anonymous sign-ins** 켜기
2. `git pull` → `npm install`
3. `npx supabase db push --remote` (테이블·저장소 생성)
4. `npx supabase functions deploy classify-bottle illustrate-bottle`
5. `npx expo start` 다시 켜기 (네이티브 변경 없음, 다시 빌드할 필요 없음)

1번 전에 4번을 하면 앱이 로그인하지 못해 분류·그림이 실패하고 직접 입력으로 넘어갑니다.

### 확인할 것

| 확인 | 방법 | 정상 |
|---|---|---|
| 익명 로그인 | 앱 실행 → 대시보드 Authentication → Users | 익명 사용자 1명. Table Editor `profiles`에도 같은 id 한 줄 |
| 로그인 유지 | 앱을 완전히 껐다 켜기 | 사용자 수가 늘지 않음 |
| 분류 | 병 1장 촬영 | 이름이 채워짐. 라벨이 안 보이는 병도 브랜드는 나오는지 |
| 그림 | 같은 촬영 → 수채화 카드 → "수채화로 그리기" | 찍은 직후엔 누끼만. 버튼을 눌러야 수채화가 나옴 |
| 함수 보호 | 아래 curl | `{"error":"login required"}` |
| 로그 | 대시보드 Edge Functions → illustrate-bottle → Logs | `art <user id> watercolor cloudflare drawn` 줄 (같은 요청 반복이면 `cached`) |

```bash
curl -X POST https://ieafmosojnvcveqawnmz.supabase.co/functions/v1/classify-bottle \
  -H "apikey: sb_publishable_4xKs90tdu-7yzxr5kbmf4w__RvdC5T3" -d '{}'
```

촬영은 1~2장이면 충분합니다. 비용은 "그리기"를 누를 때만 듭니다(장당 약 65원). 오류가 나면 촬영 화면 아래 디버그 줄을 캡처합니다.

### 비용 없이 돌리는 자동 테스트

```bash
deno test -A supabase/functions/_tests   # 재시도·응답 파싱·모델 선택·토큰 확인 (가짜 fetch)
npx tsc --noEmit
```

## 테마 크레딧 (테마 모두 열림, 그림 한 장 = 1장)

### 서버에 올리기
```bash
npx supabase db push --remote          # credits 테이블·함수 (예전 하루 10장 함수는 지워짐)
npx supabase functions deploy illustrate-bottle
npx supabase functions deploy credits
npx supabase functions deploy delete-account
```
결제 웹훅(`revenuecat-webhook`)은 RevenueCat 가입 뒤에 올린다.

### 확인할 것
- [ ] 찍은 직후 누끼만 보이고, 테마 카드에 잠금·"한 번 무료"가 없다
- [ ] 로그인 전: 그리기를 누르면 충전 화면이 뜨고 "로그인하면 테마 크레딧 10장" 안내가 있다
- [ ] 로그인하면 계정 화면에 "테마 크레딧 10장을 받았어요", 잔액 10장
- [ ] 로그아웃 없이 다시 열어도 10장이 또 들어오지 않는다
- [ ] 그리기 → 잔액 9장, 견본 옆 "(남은 9장)"
- [ ] 다른 테마를 그렸다가 돌아오면 바로 바뀌고 잔액이 줄지 않는다
- [ ] Table Editor `credit_events`: welcome +10, spend -1 줄
- [ ] (선택) `credits.balance`를 0으로 바꾸고 그리기 → 충전 화면

## 진열장 동기화

### 서버에 올리기
```bash
npx supabase db push --remote                    # cellar_bottles 표, cellar 저장소
npx supabase functions deploy delete-account     # 계정 삭제 때 cellar도 지움
```

### 확인할 것
- [ ] 로그인한 상태에서 병을 담고 몇 초 뒤 Table Editor `cellar_bottles`에 한 줄, Storage `cellar/{user_id}/`에 이미지
- [ ] 이름·메모를 고치거나 자리를 옮기면 그 줄의 `updated_at`이 바뀐다
- [ ] 병을 지우면 그 줄이 `deleted = true`, 이미지가 지워진다
- [ ] 앱을 지우고 다시 깔아 같은 계정으로 로그인하면 진열장이 돌아온다 (그림 포함)
- [ ] 로그인 전에 담은 병이 로그인 직후 올라간다
- [ ] 익명 상태에서는 아무것도 올라가지 않는다

## 결제 (샌드박스)
- 폰 설정 → App Store → 맨 아래 **샌드박스 계정**에 테스터 계정 로그인 (안 하면 "Sandbox에서 이 앱 구입을 하도록 인증되지 않았습니다")
- [x] 충전 화면 가격이 스토어 가격으로 나온다
- [x] 10회 결제 → 몇 초 안에 장수 +10 (RevenueCat 웹훅 → `credit_events` purchase 줄)
- [ ] 환불 회수: 샌드박스에서는 실제 환불이 없어 RevenueCat 웹훅의 테스트 이벤트로만 확인

## 로그인 (설정은 README "로그인" 참고)

| 확인 | 정상 |
|---|---|
| 첫 실행 | 인트로 다음에 로그인 화면이 한 번 뜸. "나중에 할게요"로 넘어가면 다시 안 뜸 |
| Apple로 계속하기 | 로그인 후 대시보드 Users에서 **같은 사용자 id**에 apple이 붙음 (새 사용자가 생기지 않음) |
| Google로 계속하기 | 브라우저 창 → 계정 선택 → 앱으로 돌아와 "Google에 연결돼 있어요" |
| 다른 기기에서 같은 계정 | 그 계정의 사용자로 로그인됨 (사용자 수 늘지 않음) |
| 홈 오른쪽 위 계정 버튼 | 연결 상태·계정 삭제 |
| 계정 삭제 | 대시보드 Users에서 사라지고, 앱은 새 익명 사용자로 계속 |

첫 실행을 다시 보려면 앱을 지웠다 다시 설치합니다.

## 디자인 에셋 교체 후

`app.json`의 스플래시 색이 바뀌어서 **네이티브 다시 빌드**가 필요합니다: `npx expo run:ios --device`

| 확인 | 정상 |
|---|---|
| 앱 실행 | 종이 배경 스플래시 → 문구가 한 줄씩 써짐 → 홈으로 넘어감. 화면을 누르면 바로 넘어감 |
| 스플래시 병 | 라벨 글자가 알아볼 수 없게 뭉개져 있음 |
| 홈 (빈 상태) | "호가술병" 제목, 안내 문구, 왼쪽 아래 진열장 아이콘, 가운데 카메라 버튼 |
| 홈 (병 있음) | 병이 종이 배경 위에 떠다님 |
| 진열장 | 수채화 진열장이 옆으로 이어짐, 병이 유리 선반 위에 서 있고 메모지가 병 아래에 겹치지 않게 붙음 |
| 진열장 확대·이동 | 확대해도 진열장 그림이 흐려 보이지 않음 |
