import { describe, expect, it } from 'vitest';
import { SONG_THEME_SPECS } from './songThemes';
import { resolveThemeColors } from './SongEffectLayer';

describe('resolveThemeColors', () => {
  it('keeps background theme glow colors anchored to the album cover art palette', () => {
    const artColors = {
      deep: [0.05, 0.08, 0.22] as [number, number, number],
      prim: [0.1, 0.45, 0.92] as [number, number, number],
      acc: [0.35, 0.85, 0.95] as [number, number, number],
    };
    const resolved = resolveThemeColors(SONG_THEME_SPECS.crimson_inferno, artColors);
    expect(resolved.prim[2]).toBeGreaterThan(resolved.prim[0]);
    expect(resolved.acc[2]).toBeGreaterThan(resolved.acc[0]);
  });

  it('lifts very dark cover palettes so nocturnal themes remain visible', () => {
    const darkArt = {
      deep: [0.01, 0.01, 0.02] as [number, number, number],
      prim: [0.12, 0.06, 0.22] as [number, number, number],
      acc: [0.18, 0.08, 0.28] as [number, number, number],
    };
    const resolved = resolveThemeColors(SONG_THEME_SPECS.vice_hurricane, darkArt);
    expect(Math.max(...resolved.prim)).toBeGreaterThanOrEqual(0.55);
    expect(Math.max(...resolved.acc)).toBeGreaterThanOrEqual(0.55);
  });
});
