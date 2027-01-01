# Meta 광고 측정 (1.1.0부터)

- 라이브러리: `react-native-fbsdk-next` 13.4.3 (Meta iOS SDK 18), `expo-tracking-transparency`
- 설정: `app.json`의 플러그인. 클라이언트 토큰만 `.env`의 `EXPO_PUBLIC_META_CLIENT_TOKEN`에서 `app.config.js`가 넣는다.
  토큰을 바꾸면 `npx expo prebuild -p ios --clean`을 다시 해야 한다. 앱 시크릿은 넣지 않는다.
- 시작: `src/lib/meta.ts`. 인트로가 끝나면 추적 권한을 묻고, 답한 뒤에 SDK를 한 번 켠다.
  토큰이 없거나 실패하면 측정만 꺼지고 앱은 그대로 동작한다.
- 이벤트: SDK가 자동으로 보내는 설치(`MOBILE_APP_INSTALL`, 기기당 한 번)와 앱 활성화만. 직접 보내는 이벤트는 없다.
- 추적 거부: IDFA 없이, 거부 표시와 함께 설치·활성화만 전송된다.

## 패치가 있는 이유

`patches/react-native-fbsdk-next+13.4.3.patch` — 원래 라이브러리는 `isAutoInitEnabled: false`여도 앱이 켜지자마자
SDK를 시작해 동의 전에 Meta로 요청을 보낸다 (라이브러리 이슈 #704). 그래서 자동 시작을 막았다.
`npm install` 때 자동 적용된다. 라이브러리 버전을 올리면 패치를 다시 확인한다.
그 대신 Meta 로그인과 광고 딥링크는 동작하지 않는다 (지금은 쓰지 않음).

## Meta 쪽 설정

- 앱 설정 → 기본 → iOS: 번들 ID, App Store ID가 맞는지
- 자동 이벤트 기록은 **켜짐**이어야 설치가 잡힌다. 앱 코드보다 이 설정이 우선한다.
- iOS **인앱 구매 자동 기록은 끔**. 켜져 있으면 구매 이벤트까지 SDK가 보낸다.
