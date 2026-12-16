export type LyricEffectStyle = 'auto' | 'scroll' | 'popup' | 'kinetic' | 'typewriter' | 'spotlight' | 'glitch';
export type ConcreteLyricEffectStyle = Exclude<LyricEffectStyle, 'auto'>;

export type LyricPlacement = 'auto' | 'right' | 'center' | 'bottom' | 'split';
export type ConcreteLyricPlacement = Exclude<LyricPlacement, 'auto'>;

export function resolveLyricStyle(pref: LyricEffectStyle, bpm?: number | null): ConcreteLyricEffectStyle {
  if (pref !== 'auto') return pref;
  if (bpm && bpm >= 126) return 'kinetic';
  if (bpm && bpm > 0 && bpm < 92) return 'spotlight';
  return 'scroll';
}

export function resolveLyricPlacement(pref: LyricPlacement): ConcreteLyricPlacement {
  if (pref !== 'auto') return pref;
  return 'right';
}
