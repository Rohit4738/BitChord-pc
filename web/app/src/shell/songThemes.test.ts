import { describe, expect, it } from 'vitest';
import { resolveLyricPlacement, resolveLyricStyle, resolveSongTheme } from './songThemes';

describe('songThemes', () => {
  it('matches signature popular songs like Flower In A Hurricane (GTAVI) and Last Surprise', () => {
    const gta = resolveSongTheme({
      title: 'Flower In A Hurricane [From GTAVI: Original Score]',
      artist: 'Justice, Tame Impala, SZA, Grand Theft Auto VI',
    });
    expect(gta?.spec.id).toBe('vice_hurricane');
    expect(gta?.matchedBy).toBe('song');
    expect(gta?.overridePalette).toBeDefined();

    const p5 = resolveSongTheme({ title: 'You Never See It Coming', artist: 'Lyn' });
    expect(p5?.spec.id).toBe('p5_phantom');
  });

  it('resolves distinct themes plus default lyric style & placement per song type', () => {
    const synth = resolveSongTheme({ title: 'Blinding Lights', artist: 'The Weeknd' });
    expect(synth?.spec.id).toBe('synth_horizon');
    expect(resolveLyricStyle('auto', synth)).toBe('glitch');

    const idol = resolveSongTheme({ title: 'Idol', artist: 'YOASOBI' });
    expect(idol?.spec.id).toBe('anime_spark');
    expect(resolveLyricPlacement('auto', idol)).toBe('bottom');

    const rock = resolveSongTheme({ title: 'In the End', artist: 'Linkin Park' });
    expect(rock?.spec.id).toBe('crimson_inferno');
    expect(resolveLyricStyle('auto', rock)).toBe('kinetic');

    expect(resolveLyricStyle('popup', rock)).toBe('popup');
    expect(resolveLyricPlacement('split', rock)).toBe('split');
    expect(resolveSongTheme({ title: 'X', artist: 'Y', selection: 'off' })).toBeNull();
  });
});
