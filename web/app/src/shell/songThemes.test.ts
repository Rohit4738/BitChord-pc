import { describe, expect, it } from 'vitest';
import { resolveSongTheme } from './songThemes';

describe('songThemes', () => {
  it('matches "Last Surprise" / "You never see it coming" to Persona 5 Phantom Slash theme', () => {
    const byLine = resolveSongTheme({ title: 'You Never See It Coming', artist: 'Lyn' });
    expect(byLine?.spec.id).toBe('p5_phantom');
    expect(byLine?.matchedBy).toBe('song');

    const byTitle = resolveSongTheme({ title: 'Last Surprise', artist: 'Persona 5 OST' });
    expect(byTitle?.spec.id).toBe('p5_phantom');
  });

  it('matches signature popular songs and genre/BPM fallbacks cleanly', () => {
    expect(resolveSongTheme({ title: 'Blinding Lights', artist: 'The Weeknd' })?.spec.id).toBe('synth_grid');
    expect(resolveSongTheme({ title: 'Idol', artist: 'YOASOBI' })?.spec.id).toBe('anime_spark');
    expect(resolveSongTheme({ title: 'Space Song', artist: 'Beach House' })?.spec.id).toBe('cosmic_aurora');
    expect(resolveSongTheme({ title: 'In the End', artist: 'Linkin Park' })?.spec.id).toBe('ember_storm');
    expect(resolveSongTheme({ title: 'HUMBLE.', artist: 'Kendrick Lamar' })?.spec.id).toBe('monolith_pulse');
    expect(resolveSongTheme({ title: 'Track X', artist: 'Artist Y', bpm: 145 })?.spec.id).toBe('kinetic_prism');
    expect(resolveSongTheme({ title: 'Track X', artist: 'Artist Y', selection: 'off' })).toBeNull();
    expect(resolveSongTheme({ title: 'Track X', artist: 'Artist Y', selection: 'p5_phantom' })?.matchedBy).toBe('manual');
  });
});
