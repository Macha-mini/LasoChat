import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

type InCallManagerModule = {
  start: (options: { media?: 'audio' | 'video'; ringback?: string }) => void;
  stop: (options?: { busytone?: string }) => void;
  setSpeakerphoneOn: (enabled: boolean) => void;
  setForceSpeakerphoneOn?: (flag: boolean | null) => void;
};

type ExpoAudioPlayer = {
  loop: boolean;
  volume: number;
  play: () => void;
  pause: () => void;
  remove?: () => void;
};

type ExpoAudioModule = {
  setAudioModeAsync?: (opts: Record<string, unknown>) => Promise<void>;
  createAudioPlayer?: (source: unknown) => ExpoAudioPlayer;
};

const BLUELINES_RINGTONE_SOURCE = require('@/assets/audio/bluelines-ringtone.mp3');

let inCallStarted = false;
let ringTimer: ReturnType<typeof setInterval> | null = null;
let ringPlayer: ExpoAudioPlayer | null = null;
let ringSessionToken = 0;

function getExpoAudio(): ExpoAudioModule | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-audio') as ExpoAudioModule;
  } catch {
    return null;
  }
}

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
  const expoAudio = getExpoAudio();
  if (typeof expoAudio?.setAudioModeAsync === 'function') {
    await expoAudio
      .setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      })
      .catch(() => undefined);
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

async function startRingtonePlayback(token: number): Promise<void> {
  const expoAudio = getExpoAudio();
  if (!expoAudio || typeof expoAudio.createAudioPlayer !== 'function') return;

  try {
    if (typeof expoAudio.setAudioModeAsync === 'function') {
      await expoAudio
        .setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: false,
          shouldRouteThroughEarpiece: false,
          interruptionMode: 'duckOthers',
        })
        .catch(() => undefined);
    }

    if (token !== ringSessionToken) return;

    const player = expoAudio.createAudioPlayer(BLUELINES_RINGTONE_SOURCE);
    player.loop = true;
    player.volume = 1;
    player.play();
    ringPlayer = player;
  } catch {
    // Safe no-op if audio playback is unavailable
  }
}

export function startIncomingRingFeedback(): void {
  stopRingFeedback();
  if (Platform.OS === 'web') return;

  const token = ++ringSessionToken;
  const pulse = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => undefined
    );
  };
  pulse();
  ringTimer = setInterval(pulse, 1800);
  void startRingtonePlayback(token);
}

export function stopRingFeedback(): void {
  ringSessionToken += 1;
  if (ringTimer) {
    clearInterval(ringTimer);
    ringTimer = null;
  }
  if (ringPlayer) {
    try {
      ringPlayer.pause();
      ringPlayer.remove?.();
    } catch {
      // Safe no-op
    } finally {
      ringPlayer = null;
    }
  }
}

export function triggerLimitWarningFeedback(): void {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}
