export interface PolyfillStatus {
  available: boolean;
  reason?: string;
}

let cachedStatus: PolyfillStatus | null = null;

export function ensureBluelinesPolyfills(): PolyfillStatus {
  if (cachedStatus) return cachedStatus;

  const hasWebRtc = typeof globalThis.RTCPeerConnection !== 'undefined';
  const hasCrypto =
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.subtle !== 'undefined' &&
    typeof globalThis.crypto.getRandomValues === 'function';

  if (!hasWebRtc) {
    cachedStatus = {
      available: false,
      reason: 'この環境では WebRTC がサポートされていません。',
    };
    return cachedStatus;
  }

  if (!hasCrypto) {
    cachedStatus = {
      available: false,
      reason: 'この環境では WebCrypto が利用できません（HTTPS または localhost で開いてください）。',
    };
    return cachedStatus;
  }

  cachedStatus = { available: true };
  return cachedStatus;
}
