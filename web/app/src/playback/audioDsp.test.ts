import { beforeEach, describe, expect, it } from 'vitest';
import {
  clampBalance,
  clampSpeed,
  computeLoudnessGainDb,
  needsWebAudioDsp,
  useAudioDsp,
} from './audioDsp';
import { DEFAULT_EQUALIZER } from './equalizerCurve';

describe('audioDsp', () => {
  beforeEach(() => {
    useAudioDsp.getState().replaceSettings({
      equalizer: { ...DEFAULT_EQUALIZER, bandsDb: [...DEFAULT_EQUALIZER.bandsDb] },
      balance: 0,
      speed: 1,
      loudnessNorm: false,
      skipSilence: false,
      outputDeviceId: 'default',
    });
  });

  it('clamps balance with center deadband and clamps playback speed', () => {
    expect(clampBalance(0.01)).toBe(0);
    expect(clampBalance(-0.015)).toBe(0);
    expect(clampBalance(1.8)).toBe(1);
    expect(clampBalance(-2)).toBe(-1);
    expect(clampBalance(0.354)).toBe(0.35);

    expect(clampSpeed(0.1)).toBe(0.5);
    expect(clampSpeed(3.0)).toBe(2.0);
    expect(clampSpeed(1.23)).toBe(1.25);
  });

  it('computes safe loudness normalization gain from YouTube loudnessDb', () => {
    expect(computeLoudnessGainDb(4.5, false)).toBe(0);
    expect(computeLoudnessGainDb(4.5, true)).toBe(-4.5);
    expect(computeLoudnessGainDb(18, true)).toBe(-10);
    expect(computeLoudnessGainDb(-9, true)).toBe(4);
    expect(computeLoudnessGainDb(null, true)).toBe(0);
  });

  it('updates preset matching when a single manual band is edited', () => {
    const store = useAudioDsp.getState();
    store.setEqPreset('ROCK');
    expect(useAudioDsp.getState().equalizer.preset).toBe('ROCK');

    store.setEqBand(0, 10);
    expect(useAudioDsp.getState().equalizer.bandsDb[0]).toBe(10);
    expect(useAudioDsp.getState().equalizer.preset).toBe('CUSTOM');
  });

  it('activates Web Audio DSP flag when EQ, balance, norm, or skipSilence is active', () => {
    expect(needsWebAudioDsp(useAudioDsp.getState())).toBe(false);
    useAudioDsp.getState().setBalance(0.4);
    expect(needsWebAudioDsp(useAudioDsp.getState())).toBe(true);
  });
});
