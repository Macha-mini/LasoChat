import * as expoAudio from 'expo-audio';
import {
  startIncomingRingFeedback,
  stopRingFeedback,
} from '@/src/services/bluelines/audioSession';

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
}));

describe('bluelines audioSession ringtone', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(() => {
    stopRingFeedback();
    jest.useRealTimers();
  });

  it('plays the bundled ringtone in a loop on incoming call and stops it cleanly', async () => {
    const setAudioModeAsync = expoAudio.setAudioModeAsync as unknown as jest.Mock;
    const createAudioPlayer = expoAudio.createAudioPlayer as unknown as jest.Mock;

    startIncomingRingFeedback();
    await Promise.resolve();
    await Promise.resolve();

    expect(setAudioModeAsync).toHaveBeenCalledWith({
      playsInSilentMode: true,
      allowsRecording: false,
      shouldRouteThroughEarpiece: false,
      interruptionMode: 'duckOthers',
    });
    expect(createAudioPlayer).toHaveBeenCalledTimes(1);

    const player = createAudioPlayer.mock.results[0]?.value as {
      loop: boolean;
      volume: number;
      play: jest.Mock;
      pause: jest.Mock;
      remove: jest.Mock;
    };
    expect(player.loop).toBe(true);
    expect(player.volume).toBe(1);
    expect(player.play).toHaveBeenCalledTimes(1);

    stopRingFeedback();
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(player.remove).toHaveBeenCalledTimes(1);
  });

  it('does not start ringtone playback if stopped before audio mode resolves', async () => {
    const setAudioModeAsync = expoAudio.setAudioModeAsync as unknown as jest.Mock;
    const createAudioPlayer = expoAudio.createAudioPlayer as unknown as jest.Mock;

    let resolveMode: (() => void) | undefined;
    setAudioModeAsync.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveMode = resolve;
        })
    );

    startIncomingRingFeedback();
    stopRingFeedback();
    resolveMode?.();
    await Promise.resolve();
    await Promise.resolve();

    expect(createAudioPlayer).not.toHaveBeenCalled();
  });
});
