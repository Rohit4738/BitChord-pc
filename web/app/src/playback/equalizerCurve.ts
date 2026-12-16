export const MANUAL_BANDS_HZ = [60, 150, 400, 1000, 2500, 6000, 14000] as const;
export const MANUAL_BAND_LABELS = ['60', '150', '400', '1K', '2.5K', '6K', '14K'] as const;
export const MANUAL_Q = 1.0;
export const MANUAL_RANGE_DB = 12;

export const TONE_STEPS = 5;
export const TONE_DB_PER_STEP = 1.2;
export const TONE_LOW_HZ = 250;
export const TONE_MID_HZ = 1000;
export const TONE_HIGH_HZ = 4000;

export type ToneCharacter = 'focused' | 'broad';

export type FilterKind = 'lowshelf' | 'peaking' | 'highshelf';

export interface EqFilterSpec {
  slot: number;
  type: FilterKind;
  frequency: number;
  q: number;
  gainDb: number;
}

export interface EqualizerPresetDef {
  id: string;
  label: string;
  bandsDb: readonly [number, number, number, number, number, number, number];
}

export const EQUALIZER_PRESETS: readonly EqualizerPresetDef[] = [
  { id: 'FLAT', label: 'Flat', bandsDb: [0, 0, 0, 0, 0, 0, 0] },
  { id: 'ACOUSTIC', label: 'Acoustic', bandsDb: [3, 1.5, 0, 1.5, 2.5, 2, 1] },
  { id: 'BASS_BOOST', label: 'Bass Boost', bandsDb: [6, 4, 1.5, 0, 0, 0, 0] },
  { id: 'BASS_CUT', label: 'Bass Cut', bandsDb: [-6, -4, -1.5, 0, 0, 0, 0] },
  { id: 'VOCAL', label: 'Vocal', bandsDb: [-3, -1.5, 1, 3.5, 3, 1, -1] },
  { id: 'TREBLE_BOOST', label: 'Treble Boost', bandsDb: [0, 0, 0, 0, 1.5, 3.5, 5] },
  { id: 'TREBLE_CUT', label: 'Treble Cut', bandsDb: [0, 0, 0, 0, -1.5, -3.5, -5] },
  { id: 'LOUDNESS', label: 'Loudness', bandsDb: [6, 3.5, 0, -1.5, -1, 2, 5] },
  { id: 'SPOKEN_WORD', label: 'Spoken Word', bandsDb: [-5, -2.5, 1.5, 4, 3.5, 1.5, -2] },
  { id: 'ELECTRONIC', label: 'Electronic', bandsDb: [5, 3, -1, 0, 1, 3, 4] },
  { id: 'ROCK', label: 'Rock', bandsDb: [4, 2.5, -1, -1.5, 1, 3, 3.5] },
  { id: 'HIP_HOP', label: 'Hip-Hop', bandsDb: [6, 4, 0.5, -1, 0.5, 2, 2.5] },
  { id: 'JAZZ', label: 'Jazz', bandsDb: [3, 1.5, 0, 1, 1.5, 2, 2.5] },
  { id: 'CLASSICAL', label: 'Classical', bandsDb: [3, 2, 0, 0, 1, 2.5, 3] },
  { id: 'SMALL_SPEAKERS', label: 'Small Speakers', bandsDb: [5, 4, 2, 0.5, 0, -1, -2] },
  { id: 'LATE_NIGHT', label: 'Late Night', bandsDb: [3, 1, 0, 1.5, 1, -1, -3] },
] as const;

export type EqualizerPresetId = (typeof EQUALIZER_PRESETS)[number]['id'] | 'CUSTOM';

export interface EqualizerState {
  enabled: boolean;
  preset: EqualizerPresetId;
  bandsDb: [number, number, number, number, number, number, number];
  toneX: number;
  toneY: number;
  toneCharacter: ToneCharacter;
}

export const DEFAULT_EQUALIZER: EqualizerState = {
  enabled: false,
  preset: 'FLAT',
  bandsDb: [0, 0, 0, 0, 0, 0, 0],
  toneX: 0,
  toneY: 0,
  toneCharacter: 'focused',
};

export function clampBandDb(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.max(-MANUAL_RANGE_DB, Math.min(MANUAL_RANGE_DB, Math.round(db * 2) / 2));
}

export function clampToneStep(step: number): number {
  if (!Number.isFinite(step)) return 0;
  return Math.max(-TONE_STEPS, Math.min(TONE_STEPS, Math.round(step)));
}

export function matchEqualizerPreset(bandsDb: readonly number[]): EqualizerPresetId {
  if (bandsDb.length !== MANUAL_BANDS_HZ.length) return 'CUSTOM';
  for (const preset of EQUALIZER_PRESETS) {
    if (preset.bandsDb.every((val, idx) => Math.abs(val - (bandsDb[idx] ?? 0)) < 0.05)) {
      return preset.id;
    }
  }
  return 'CUSTOM';
}

export function presetBandsFor(id: EqualizerPresetId): [number, number, number, number, number, number, number] | null {
  const found = EQUALIZER_PRESETS.find((p) => p.id === id);
  return found ? [...found.bandsDb] as [number, number, number, number, number, number, number] : null;
}

/**
 * Builds the 10-slot filter bank matching EqualizerCurve.kt:
 *  - 0..6: 7-band graphic EQ (lowshelf at 60Hz, bells at 150..6kHz, highshelf at 14kHz)
 *  - 7..9: 2D Dynamic Tone Pad (lowshelf 250Hz = -tilt, bell 1kHz = contour, highshelf 4kHz = +tilt)
 */
export function buildEqFilters(state: Pick<EqualizerState, 'enabled' | 'bandsDb' | 'toneX' | 'toneY' | 'toneCharacter'>): EqFilterSpec[] {
  const active = state.enabled;
  const focused = state.toneCharacter === 'focused';
  const tilt = active ? clampToneStep(state.toneX) * TONE_DB_PER_STEP : 0;
  const contour = active ? clampToneStep(state.toneY) * TONE_DB_PER_STEP : 0;
  const shelfQ = focused ? 0.9 : 0.5;
  const bellQ = focused ? 2.2 : 0.7;

  const manual: EqFilterSpec[] = MANUAL_BANDS_HZ.map((hz, i) => ({
    slot: i,
    type: i === 0 ? 'lowshelf' : i === MANUAL_BANDS_HZ.length - 1 ? 'highshelf' : 'peaking',
    frequency: hz,
    q: MANUAL_Q,
    gainDb: active ? clampBandDb(state.bandsDb[i] ?? 0) : 0,
  }));

  return [
    ...manual,
    { slot: 7, type: 'lowshelf', frequency: TONE_LOW_HZ, q: shelfQ, gainDb: -tilt },
    { slot: 8, type: 'peaking', frequency: TONE_MID_HZ, q: bellQ, gainDb: contour },
    { slot: 9, type: 'highshelf', frequency: TONE_HIGH_HZ, q: shelfQ, gainDb: tilt },
  ];
}

/** Evaluates a single RBJ biquad filter's magnitude response (in dB) at `atHz`. */
export function filterMagnitudeDb(spec: EqFilterSpec, atHz: number, sampleRateHz = 48000): number {
  if (Math.abs(spec.gainDb) < 1e-4) return 0;
  const nyquist = sampleRateHz / 2;
  const f0 = Math.min(nyquist * 0.98, Math.max(10, spec.frequency));
  const f = Math.min(nyquist * 0.99, Math.max(10, atHz));
  const w0 = (2 * Math.PI * f0) / sampleRateHz;
  const w = (2 * Math.PI * f) / sampleRateHz;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const A = Math.pow(10, spec.gainDb / 40);

  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a0 = 1;
  let a1 = 0;
  let a2 = 0;

  if (spec.type === 'peaking') {
    const alpha = sinW0 / (2 * Math.max(0.1, spec.q));
    b0 = 1 + alpha * A;
    b1 = -2 * cosW0;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cosW0;
    a2 = 1 - alpha / A;
  } else {
    // Match Web Audio BiquadFilterNode lowshelf/highshelf fixed slope S = 1.
    const alpha = (sinW0 / 2) * Math.SQRT2;
    const sqrtA2Alpha = 2 * Math.sqrt(A) * alpha;
    if (spec.type === 'lowshelf') {
      b0 = A * (A + 1 - (A - 1) * cosW0 + sqrtA2Alpha);
      b1 = 2 * A * (A - 1 - (A + 1) * cosW0);
      b2 = A * (A + 1 - (A - 1) * cosW0 - sqrtA2Alpha);
      a0 = A + 1 + (A - 1) * cosW0 + sqrtA2Alpha;
      a1 = -2 * (A - 1 + (A + 1) * cosW0);
      a2 = A + 1 + (A - 1) * cosW0 - sqrtA2Alpha;
    } else {
      b0 = A * (A + 1 + (A - 1) * cosW0 + sqrtA2Alpha);
      b1 = -2 * A * (A - 1 + (A + 1) * cosW0);
      b2 = A * (A + 1 + (A - 1) * cosW0 - sqrtA2Alpha);
      a0 = A + 1 - (A - 1) * cosW0 + sqrtA2Alpha;
      a1 = 2 * (A - 1 - (A + 1) * cosW0);
      a2 = A + 1 - (A - 1) * cosW0 - sqrtA2Alpha;
    }
  }

  // Evaluate |H(e^{jw})| via trig expansion.
  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cos2W = Math.cos(2 * w);
  const sin2W = Math.sin(2 * w);

  const numRe = b0 + b1 * cosW + b2 * cos2W;
  const numIm = -(b1 * sinW + b2 * sin2W);
  const denRe = a0 + a1 * cosW + a2 * cos2W;
  const denIm = -(a1 * sinW + a2 * sin2W);

  const magSq = (numRe * numRe + numIm * numIm) / Math.max(1e-18, denRe * denRe + denIm * denIm);
  return 10 * Math.log10(Math.max(1e-12, magSq));
}

export interface CurveEvaluation {
  points: { hz: number; db: number }[];
  peakBoostDb: number;
  preampDb: number;
}

/** Evaluates combined response across 96 log-spaced points from 20 Hz to 20 kHz. */
export function evaluateEqCurve(
  state: Pick<EqualizerState, 'enabled' | 'bandsDb' | 'toneX' | 'toneY' | 'toneCharacter'>,
  sampleRateHz = 48000,
  pointCount = 96,
): CurveEvaluation {
  const filters = buildEqFilters(state);
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  const points: { hz: number; db: number }[] = [];
  let peakBoostDb = 0;

  for (let i = 0; i < pointCount; i++) {
    const t = pointCount === 1 ? 0 : i / (pointCount - 1);
    const hz = Math.pow(10, minLog + t * (maxLog - minLog));
    let db = 0;
    for (const f of filters) {
      db += filterMagnitudeDb(f, hz, sampleRateHz);
    }
    if (db > peakBoostDb) peakBoostDb = db;
    points.push({ hz, db });
  }

  // Match Android's half-peak negative makeup preamp to avoid clipping boosted bands.
  const preampDb = state.enabled && peakBoostDb > 0 ? -Math.round(peakBoostDb * 0.5 * 10) / 10 : 0;
  return { points, peakBoostDb, preampDb };
}

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}
