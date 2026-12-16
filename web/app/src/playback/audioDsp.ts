import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import {
  buildEqFilters,
  clampBandDb,
  clampToneStep,
  dbToLinear,
  DEFAULT_EQUALIZER,
  evaluateEqCurve,
  matchEqualizerPreset,
  presetBandsFor,
  type EqualizerPresetId,
  type EqualizerState,
  type ToneCharacter,
} from './equalizerCurve';

export const MIN_SPEED = 0.5;
export const MAX_SPEED = 2.0;

export interface AudioDspSettings {
  equalizer: EqualizerState;
  /** Stereo balance: -1 (full left) to +1 (full right), 0 centered. */
  balance: number;
  /** Pitch-preserved playback speed: 0.5x to 2.0x. */
  speed: number;
  /** Normalize track loudness toward YouTube's target loudness reference. */
  loudnessNorm: boolean;
  /** Gently accelerate across long digital silence passages (>450ms below -48 dBFS). */
  skipSilence: boolean;
  /** Selected Web Audio / HTMLAudioElement sinkId ('default' for system default). */
  outputDeviceId: string;
}

interface AudioDspStore extends AudioDspSettings {
  setEqEnabled: (enabled: boolean) => void;
  setEqPreset: (preset: EqualizerPresetId) => void;
  setEqBand: (index: number, gainDb: number) => void;
  setTonePad: (x: number, y: number) => void;
  setToneCharacter: (character: ToneCharacter) => void;
  resetEqualizer: () => void;
  setBalance: (balance: number) => void;
  setSpeed: (speed: number) => void;
  setLoudnessNorm: (on: boolean) => void;
  setSkipSilence: (on: boolean) => void;
  setOutputDeviceId: (deviceId: string) => void;
  replaceSettings: (patch: Partial<AudioDspSettings>) => void;
}

export function clampBalance(balance: number): number {
  if (!Number.isFinite(balance)) return 0;
  const clamped = Math.max(-1, Math.min(1, Math.round(balance * 100) / 100));
  return Math.abs(clamped) < 0.02 ? 0 : clamped;
}

export function clampSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return 1;
  return Math.max(MIN_SPEED, Math.min(MAX_SPEED, Math.round(speed * 20) / 20));
}

export function computeLoudnessGainDb(loudnessDb: number | null | undefined, enabled: boolean): number {
  if (!enabled || typeof loudnessDb !== 'number' || !Number.isFinite(loudnessDb)) return 0;
  // Positive loudnessDb means source masters hotter than reference: attenuate.
  return Math.max(-10, Math.min(4, Math.round(-loudnessDb * 10) / 10));
}

export function needsWebAudioDsp(state: AudioDspSettings): boolean {
  return (
    state.equalizer.enabled ||
    Math.abs(state.balance) >= 0.02 ||
    state.loudnessNorm ||
    state.skipSilence
  );
}

const memoryFallbackStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

function dspPersistStorage(): StateStorage {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted environments.
  }
  return memoryFallbackStorage;
}

export const useAudioDsp = create<AudioDspStore>()(
  persist(
    (set) => ({
      equalizer: { ...DEFAULT_EQUALIZER, bandsDb: [...DEFAULT_EQUALIZER.bandsDb] },
      balance: 0,
      speed: 1,
      loudnessNorm: false,
      skipSilence: false,
      outputDeviceId: 'default',

      setEqEnabled: (enabled) =>
        set((s) => ({ equalizer: { ...s.equalizer, enabled } })),

      setEqPreset: (preset) =>
        set((s) => {
          const bands = presetBandsFor(preset);
          return {
            equalizer: {
              ...s.equalizer,
              preset,
              bandsDb: bands ?? s.equalizer.bandsDb,
            },
          };
        }),

      setEqBand: (index, gainDb) =>
        set((s) => {
          if (index < 0 || index >= 7) return s;
          const bandsDb = [...s.equalizer.bandsDb] as EqualizerState['bandsDb'];
          bandsDb[index] = clampBandDb(gainDb);
          return {
            equalizer: {
              ...s.equalizer,
              bandsDb,
              preset: matchEqualizerPreset(bandsDb),
            },
          };
        }),

      setTonePad: (x, y) =>
        set((s) => ({
          equalizer: {
            ...s.equalizer,
            toneX: clampToneStep(x),
            toneY: clampToneStep(y),
          },
        })),

      setToneCharacter: (toneCharacter) =>
        set((s) => ({ equalizer: { ...s.equalizer, toneCharacter } })),

      resetEqualizer: () =>
        set((s) => ({
          equalizer: {
            ...DEFAULT_EQUALIZER,
            enabled: s.equalizer.enabled,
            bandsDb: [...DEFAULT_EQUALIZER.bandsDb],
          },
        })),

      setBalance: (balance) => set({ balance: clampBalance(balance) }),
      setSpeed: (speed) => set({ speed: clampSpeed(speed) }),
      setLoudnessNorm: (loudnessNorm) => set({ loudnessNorm }),
      setSkipSilence: (skipSilence) => set({ skipSilence }),
      setOutputDeviceId: (outputDeviceId) => set({ outputDeviceId: outputDeviceId || 'default' }),
      replaceSettings: (patch) =>
        set((s) => ({
          ...s,
          ...patch,
          balance: patch.balance !== undefined ? clampBalance(patch.balance) : s.balance,
          speed: patch.speed !== undefined ? clampSpeed(patch.speed) : s.speed,
        })),
    }),
    {
      name: 'bitchord:dsp',
      version: 1,
      storage: createJSONStorage(dspPersistStorage),
    },
  ),
);

export interface AudioOutputDevice {
  deviceId: string;
  label: string;
}

export async function listAudioOutputDevices(): Promise<AudioOutputDevice[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [{ deviceId: 'default', label: 'System Default Output' }];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const outputs = devices.filter((d) => d.kind === 'audiooutput');
    const mapped = outputs.map((d, i) => ({
      deviceId: d.deviceId || 'default',
      label: d.label || (d.deviceId === 'default' ? 'System Default Output' : `Audio Output ${i + 1}`),
    }));
    return mapped.length ? mapped : [{ deviceId: 'default', label: 'System Default Output' }];
  } catch {
    return [{ deviceId: 'default', label: 'System Default Output' }];
  }
}

export async function applySinkToTarget(
  target: AudioContext | HTMLAudioElement | null | undefined,
  deviceId: string,
): Promise<boolean> {
  if (!target || !('setSinkId' in target)) return false;
  const setSink = (target as { setSinkId?: (id: string) => Promise<void> }).setSinkId;
  if (typeof setSink !== 'function') return false;
  try {
    await setSink.call(target, deviceId === 'default' ? '' : deviceId);
    return true;
  } catch {
    return false;
  }
}

/**
 * Web Audio master processing stage sitting between player `master` GainNode
 * and `ctx.destination`:
 *  master -> makeupGain -> 10 BiquadFilters -> StereoPanner -> Limiter -> Analyser -> destination
 */
export class MasterDspChain {
  readonly input: GainNode;
  readonly makeupGain: GainNode;
  readonly filters: BiquadFilterNode[];
  readonly panner: StereoPannerNode;
  readonly limiter: DynamicsCompressorNode;
  readonly analyser: AnalyserNode;
  readonly output: GainNode;
  private readonly pcmBuffer = new Float32Array(1024);

  constructor(private readonly ctx: AudioContext) {
    this.input = new GainNode(ctx, { gain: 1 });
    this.makeupGain = new GainNode(ctx, { gain: 1 });
    const specs = buildEqFilters(DEFAULT_EQUALIZER);
    this.filters = specs.map(
      (spec) =>
        new BiquadFilterNode(ctx, {
          type: spec.type,
          frequency: spec.frequency,
          Q: spec.q,
          gain: 0,
        }),
    );
    this.panner = new StereoPannerNode(ctx, { pan: 0 });
    this.limiter = new DynamicsCompressorNode(ctx, {
      threshold: -1.5,
      knee: 6,
      ratio: 12,
      attack: 0.002,
      release: 0.1,
    });
    this.analyser = new AnalyserNode(ctx, { fftSize: 1024 });
    this.output = new GainNode(ctx, { gain: 1 });

    let node: AudioNode = this.input.connect(this.makeupGain);
    for (const filter of this.filters) {
      node = node.connect(filter);
    }
    node
      .connect(this.panner)
      .connect(this.limiter)
      .connect(this.analyser)
      .connect(this.output)
      .connect(ctx.destination);
  }

  apply(settings: AudioDspSettings, trackLoudnessDb: number | null | undefined): void {
    const now = this.ctx.currentTime;
    const eq = settings.equalizer;
    const specs = buildEqFilters(eq);
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i]!;
      const node = this.filters[i]!;
      if (node.type !== spec.type) node.type = spec.type;
      node.frequency.setTargetAtTime(spec.frequency, now, 0.015);
      node.Q.setTargetAtTime(spec.q, now, 0.015);
      node.gain.setTargetAtTime(spec.gainDb, now, 0.015);
    }
    const { preampDb } = evaluateEqCurve(eq, this.ctx.sampleRate);
    const normDb = computeLoudnessGainDb(trackLoudnessDb, settings.loudnessNorm);
    this.makeupGain.gain.setTargetAtTime(dbToLinear(preampDb + normDb), now, 0.03);
    this.panner.pan.setTargetAtTime(clampBalance(settings.balance), now, 0.015);
  }

  /** Instantaneous digital RMS level in linear amplitude (0..1+) from analyser. */
  measureRms(): number {
    this.analyser.getFloatTimeDomainData(this.pcmBuffer);
    let sum = 0;
    for (let i = 0; i < this.pcmBuffer.length; i++) {
      const sample = this.pcmBuffer[i]!;
      sum += sample * sample;
    }
    return Math.sqrt(sum / this.pcmBuffer.length);
  }

  dispose(): void {
    this.input.disconnect();
    this.makeupGain.disconnect();
    for (const f of this.filters) f.disconnect();
    this.panner.disconnect();
    this.limiter.disconnect();
    this.analyser.disconnect();
    this.output.disconnect();
  }
}
