import type { PolyfillStatus } from './polyfills';

export type { PolyfillStatus };

let cachedStatus: PolyfillStatus | null = null;

export function ensureBluelinesPolyfills(): PolyfillStatus {
  if (cachedStatus) return cachedStatus;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const quickCrypto = require('react-native-quick-crypto') as {
      install?: () => void;
    };
    if (typeof quickCrypto?.install === 'function') {
      quickCrypto.install();
    } else {
      throw new Error('react-native-quick-crypto install() が見つかりません');
    }

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const webrtc = require('react-native-webrtc') as {
      registerGlobals?: () => void;
    };
    if (typeof webrtc?.registerGlobals === 'function') {
      webrtc.registerGlobals();
    } else {
      throw new Error('react-native-webrtc registerGlobals() が見つかりません');
    }

    cachedStatus = { available: true };
    return cachedStatus;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isExpoGoOrMissingNative =
      msg.includes('NativeModule') ||
      msg.includes('Nitro') ||
      msg.includes('WebRTCModule') ||
      msg.includes('Cannot find module');

    cachedStatus = {
      available: false,
      reason: isExpoGoOrMissingNative
        ? '音声通話（WebRTC）には Development Build が必要です。Expo Go では通話以外の機能をご利用いただけます。'
        : `通話モジュールの初期化に失敗しました: ${msg}`,
    };
    return cachedStatus;
  }
}
