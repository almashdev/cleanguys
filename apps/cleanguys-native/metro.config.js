// The Expo defaults. For the web only (the preview that scripts/walk.mjs opens, never a store build), the packages that
// exist only on a phone are replaced by the small stand-ins in scripts/web-stubs. iPhone and Android builds resolve as usual.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const config = getDefaultConfig(__dirname);
const stub = (f) => path.join(__dirname, 'scripts/web-stubs', f);
const WEB = {
  'expo-secure-store': stub('secure-store.ts'),
  'expo-local-authentication': stub('local-authentication.ts'),
  'expo-notifications': stub('notifications.ts'),
  '@react-native-firebase/messaging': stub('messaging.ts'),
  'expo-audio': stub('audio.ts'),
  '@expo/app-integrity': stub('app-integrity.ts')
};
const base = config.resolver.resolveRequest;
config.resolver.resolveRequest = (ctx, name, platform) =>
  platform === 'web' && WEB[name] ? { type: 'sourceFile', filePath: WEB[name] } : (base ?? ctx.resolveRequest)(ctx, name, platform);
module.exports = config;
