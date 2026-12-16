import { describe, expect, it } from 'vitest';
import {
  buildEqFilters,
  DEFAULT_EQUALIZER,
  EQUALIZER_PRESETS,
  evaluateEqCurve,
  matchEqualizerPreset,
  TONE_DB_PER_STEP,
} from './equalizerCurve';

describe('equalizerCurve', () => {
  it('evaluates flat response and zero preamp when disabled or flat', () => {
    const flat = evaluateEqCurve({ ...DEFAULT_EQUALIZER, enabled: true });
    expect(flat.points).toHaveLength(96);
    expect(flat.peakBoostDb).toBe(0);
    expect(flat.preampDb).toBe(0);
    for (const pt of flat.points) {
      expect(Math.abs(pt.db)).toBeLessThan(1e-6);
    }

    const disabledBoost = evaluateEqCurve({
      ...DEFAULT_EQUALIZER,
      enabled: false,
      bandsDb: [8, 6, 0, 0, 0, 0, 0],
      toneX: -4,
      toneY: 3,
    });
    expect(disabledBoost.preampDb).toBe(0);
    expect(disabledBoost.points.every((p) => p.db === 0)).toBe(true);
  });

  it('builds 10 slots matching Android EqualizerCurve geometry and Qs', () => {
    const focused = buildEqFilters({
      enabled: true,
      bandsDb: [6, 0, 0, 0, 0, 0, -3],
      toneX: 3,
      toneY: -2,
      toneCharacter: 'focused',
    });
    expect(focused).toHaveLength(10);
    expect(focused[0]).toMatchObject({ type: 'lowshelf', frequency: 60, gainDb: 6 });
    expect(focused[6]).toMatchObject({ type: 'highshelf', frequency: 14000, gainDb: -3 });
    expect(focused[7]).toMatchObject({ type: 'lowshelf', frequency: 250, gainDb: -3 * TONE_DB_PER_STEP, q: 0.9 });
    expect(focused[8]).toMatchObject({ type: 'peaking', frequency: 1000, gainDb: -2 * TONE_DB_PER_STEP, q: 2.2 });
    expect(focused[9]).toMatchObject({ type: 'highshelf', frequency: 4000, gainDb: 3 * TONE_DB_PER_STEP, q: 0.9 });

    const broad = buildEqFilters({
      enabled: true,
      bandsDb: [0, 0, 0, 0, 0, 0, 0],
      toneX: 1,
      toneY: 1,
      toneCharacter: 'broad',
    });
    expect(broad[7]!.q).toBe(0.5);
    expect(broad[8]!.q).toBe(0.7);
  });

  it('applies negative makeup preamp proportionally to peak boost', () => {
    const bassBoost = evaluateEqCurve({
      ...DEFAULT_EQUALIZER,
      enabled: true,
      bandsDb: [6, 4, 1.5, 0, 0, 0, 0],
    });
    expect(bassBoost.peakBoostDb).toBeGreaterThan(5);
    expect(bassBoost.preampDb).toBeLessThan(0);
    expect(bassBoost.preampDb).toBeCloseTo(-bassBoost.peakBoostDb * 0.5, 0);
  });

  it('matches all 16 named Android presets and falls back to CUSTOM', () => {
    expect(EQUALIZER_PRESETS).toHaveLength(16);
    for (const preset of EQUALIZER_PRESETS) {
      expect(matchEqualizerPreset(preset.bandsDb)).toBe(preset.id);
    }
    expect(matchEqualizerPreset([1, 2, 3, 4, 5, 6, 7])).toBe('CUSTOM');
  });
});
