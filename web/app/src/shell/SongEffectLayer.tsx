import { mixVec3, type Vec3 } from '@/lib/meshPalette';
import type { SongThemePalette, SongThemeSpec } from './songThemes';

export interface EffectColors {
  deep: Vec3;
  prim: Vec3;
  acc: Vec3;
}

const WHITE: Vec3 = [1, 1, 1];
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** Boosts muted artwork colors cleanly so atmospheric shaders glow smoothly in the cover's hue. */
function vividCoverColor(c: Vec3, fallback: Vec3): Vec3 {
  const max = Math.max(c[0], c[1], c[2]);
  const min = Math.min(c[0], c[1], c[2]);
  if (max < 0.08) return mixVec3(fallback, WHITE, 0.2);
  const scale = max < 0.62 ? 0.62 / Math.max(0.12, max) : 1;
  const satLift = max - min < 0.08 ? 0.14 : 0;
  return [
    clamp01(c[0] * scale + (c[0] >= max ? satLift : 0)),
    clamp01(c[1] * scale + (c[1] >= max ? satLift : 0)),
    clamp01(c[2] * scale + (c[2] >= max ? satLift : 0)),
  ];
}

/**
 * Derives background glow colors directly from the playing album artwork
 * so themes harmonize cleanly with the cover art rather than jarring random colors.
 */
export function resolveThemeColors(
  spec: SongThemeSpec,
  artColors: EffectColors,
  overridePalette?: SongThemePalette,
): EffectColors {
  const hint = overridePalette ?? spec.palette;
  const deep = hint ? mixVec3(artColors.deep, hint.deep, 0.12) : artColors.deep;
  const primBase = hint ? mixVec3(artColors.prim, hint.prim, 0.14) : artColors.prim;
  const accBase = hint ? mixVec3(artColors.acc, hint.acc, 0.14) : artColors.acc;
  return {
    deep,
    prim: vividCoverColor(primBase, hint?.prim ?? artColors.prim),
    acc: vividCoverColor(accBase, hint?.acc ?? artColors.acc),
  };
}
