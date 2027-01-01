// 설정은 app.json에 있다. 여기서는 공개 저장소에 두지 않을 Meta 클라이언트 토큰만 .env에서 넣는다.
module.exports = ({ config }) => {
  const clientToken = process.env.EXPO_PUBLIC_META_CLIENT_TOKEN;
  if (!clientToken) console.warn('[Meta] EXPO_PUBLIC_META_CLIENT_TOKEN이 비어 있어 광고 측정이 꺼진 채로 빌드됩니다 (.env 확인)');
  return {
    ...config,
    plugins: config.plugins.map((p) =>
      clientToken && Array.isArray(p) && p[0] === 'react-native-fbsdk-next' ? [p[0], { ...p[1], clientToken }] : p,
    ),
  };
};
