import { describe, expect, it } from 'vitest';
import { resolveLyricPlacement, resolveLyricStyle } from './songThemes';

describe('songThemes lyric presets', () => {
  it('resolves lyric style and placement cleanly from preferences and BPM', () => {
    expect(resolveLyricStyle('auto')).toBe('scroll');
    expect(resolveLyricStyle('auto', 134)).toBe('kinetic');
    expect(resolveLyricStyle('auto', 82)).toBe('spotlight');
    expect(resolveLyricStyle('popup', 134)).toBe('popup');

    expect(resolveLyricPlacement('auto')).toBe('right');
    expect(resolveLyricPlacement('center')).toBe('center');
  });
});
