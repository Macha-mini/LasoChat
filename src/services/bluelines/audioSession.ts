import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

type InCallManagerModule = {
  start: (options: { media?: 'audio' | 'video'; ringback?: string }) => void;
  stop: (options?: { busytone?: string }) => void;
  setSpeakerphoneOn: (enabled: boolean) => void;
  setForceSpeakerphoneOn?: (flag: boolean | null) => void;
};

let inCallStarted = false;
let ringTimer: ReturnType<typeof setInterval> | null = null;

function getInCallManager(): InCallManagerModule | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-incall-manager') as
      | InCallManagerModule
      | { default?: InCallManagerModule };
    const resolved =
      mod && 'default' in mod && mod.default ? mod.default : (mod as InCallManagerModule);
    if (resolved && typeof resolved.start === 'function') {
      return resolved;
    }
    return null;
  } catch {
    return null;
  }
}

export async function startCallAudioSession(speakerOn = false): Promise<void> {
  try {
    if (Platform.OS !== 'web') {
      // Ensure Expo Audio mode allows recording & playback during VoIP
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const expoAudio = require('expo-audio') as {
        setAudioModeAsync?: (opts: Record<string, unknown>) => Promise<void>;
      };
      if (typeof expoAudio?.setAudioModeAsync === 'function') {
        await expoAudio
          .setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
          })
          .catch(() => undefined);
      }
    }
  } catch {
    // Ignore if expo-audio native module is unavailable
  }

  const manager = getInCallManager();
  if (!manager) return;

  try {
    if (!inCallStarted) {
      manager.start({ media: 'audio' });
      inCallStarted = true;
    }
    manager.setSpeakerphoneOn(speakerOn);
    manager.setForceSpeakerphoneOn?.(speakerOn);
  } catch {
    // Safe no-op on simulators or unsupported environments
  }
}

export function setSpeakerEnabled(enabled: boolean): void {
  const manager = getInCallManager();
  if (!manager) return;
  try {
    manager.setSpeakerphoneOn(enabled);
    manager.setForceSpeakerphoneOn?.(enabled);
  } catch {
    // Safe no-op
  }
}

export function stopCallAudioSession(): void {
  stopRingFeedback();
  const manager = getInCallManager();
  if (!manager || !inCallStarted) return;
  try {
    manager.stop();
  } catch {
    // Safe no-op
  } finally {
    inCallStarted = false;
  }
}

export function startIncomingRingFeedback(): void {
  stopRingFeedback();
  if (Platform.OS === 'web') return;

  const pulse = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => undefined
    );
  };
  pulse();
  ringTimer = setInterval(pulse, 1800);
}

export function stopRingFeedback(): void {
  if (ringTimer) {
    clearInterval(ringTimer);
    ringTimer = null;
  }
}

export function triggerLimitWarningFeedback(): void {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}
