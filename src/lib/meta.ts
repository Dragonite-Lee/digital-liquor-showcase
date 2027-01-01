import { AppState, Platform } from 'react-native';
import { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } from 'expo-tracking-transparency';

// Meta 광고로 설치됐는지 재는 곳. 설치·활성화 이벤트는 SDK가 알아서 보내므로 여기서 따로 보내지 않는다.
// SDK는 추적 권한에 답한 뒤에만 켠다 (그 전에는 Meta로 아무 요청도 나가지 않는다 — patches/ 참고).
// 거부하면 광고 식별자 없이, '추적 거부' 표시와 함께 설치·활성화만 전송된다.

const enabled = Platform.OS === 'ios' && !!process.env.EXPO_PUBLIC_META_CLIENT_TOKEN;
let started = false;

/** 앱을 켤 때 한 번 부른다. 어떤 이유로 실패해도 앱은 그대로 쓴다 */
export async function startAdMeasurement() {
  if (!enabled || started) return;
  started = true;
  try {
    await untilActive();
    // 권한 창은 아직 답하지 않았을 때만 뜬다
    let { status } = await getTrackingPermissionsAsync();
    if (status === 'undetermined') ({ status } = await requestTrackingPermissionsAsync());
    // 창을 띄우지 못했으면 켜지 않고 다음 실행 때 다시 묻는다
    if (status === 'undetermined') return;
    const { Settings } = await import('react-native-fbsdk-next');
    Settings.initializeSDK();
    if (__DEV__) console.log(`[Meta] SDK 시작 (추적 ${status})`);
  } catch (e) {
    if (__DEV__) console.warn('[Meta] SDK를 시작하지 못함', e);
  }
}

/** iOS는 앱이 화면에 떠 있을 때만 권한 창을 보여 준다 */
function untilActive() {
  if (AppState.currentState === 'active') return Promise.resolve();
  return new Promise<void>((resolve) => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      sub.remove();
      resolve();
    });
  });
}
