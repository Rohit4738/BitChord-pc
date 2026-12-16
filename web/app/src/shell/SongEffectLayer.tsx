import { useEffect, useRef } from 'react';
import { mixVec3, rgbCss, type Vec3 } from '@/lib/meshPalette';
import { useReducedMotion } from './reducedMotion';
import type { SongThemePalette, SongThemePresetId, SongThemeSpec } from './songThemes';

export interface EffectColors {
  deep: Vec3;
  prim: Vec3;
  acc: Vec3;
}

const MAX_BACKING_DIM = 1600;
const WHITE: Vec3 = [1, 1, 1];
const VICE_PURPLE_A: Vec3 = [0.58, 0.24, 1];
const VICE_PURPLE_B: Vec3 = [0.88, 0.36, 1];

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const hi = (c: Vec3, amount = 0.5): Vec3 => mixVec3(c, WHITE, amount);
const hash01 = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

function rgba(c: Vec3, a: number): string {
  return `rgba(${Math.round(clamp01(c[0]) * 255)},${Math.round(clamp01(c[1]) * 255)},${Math.round(clamp01(c[2]) * 255)},${clamp01(a).toFixed(3)})`;
}

/** Boosts muted artwork colors cleanly so Liquid Glass elements glow smoothly in the cover's hue. */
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

// ---- HiDPI Luminous Liquid Glass Primitives (no squares, no coarse polygons) ----------------

function drawGlowPool(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: Vec3, alpha: number) {
  if (r <= 1 || alpha <= 0.004) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(hi(color, 0.45), alpha));
  g.addColorStop(0.38, rgba(color, alpha * 0.48));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawBokehGlass(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  tint: Vec3,
  rim: Vec3,
  alpha: number,
) {
  if (r <= 1 || alpha <= 0.004) return;
  ctx.save();
  // Soft inner refractive bokeh halo
  const g = ctx.createRadialGradient(x - r * 0.18, y - r * 0.18, r * 0.05, x, y, r);
  g.addColorStop(0, rgba(rim, alpha * 0.28));
  g.addColorStop(0.58, rgba(tint, alpha * 0.16));
  g.addColorStop(0.86, rgba(rim, alpha * 0.34));
  g.addColorStop(0.95, rgba(tint, alpha * 0.18));
  g.addColorStop(1, rgba(tint, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // Delicate curved Liquid Glass crescent highlight
  ctx.beginPath();
  ctx.arc(x, y, r * 0.82, -2.4, -1.05);
  ctx.strokeStyle = rgba(WHITE, alpha * 0.42);
  ctx.lineWidth = Math.max(0.8, r * 0.032);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawStarSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  tint: Vec3,
  alpha: number,
) {
  if (r <= 0.3 || alpha <= 0.005) return;
  ctx.save();
  drawGlowPool(ctx, x, y, r * 3.2, tint, alpha * 0.45);
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.7, r * 0.65), 0, Math.PI * 2);
  ctx.fillStyle = rgba(WHITE, Math.min(1, alpha * 1.15));
  ctx.fill();

  if (r >= 2.2) {
    ctx.translate(x, y);
    ctx.rotate(rot);
    const arm = r * 2.3;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, arm);
    g.addColorStop(0, rgba(WHITE, alpha * 0.9));
    g.addColorStop(0.35, rgba(hi(tint, 0.55), alpha * 0.5));
    g.addColorStop(1, rgba(tint, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    const c = r * 0.18;
    ctx.moveTo(0, -arm);
    ctx.quadraticCurveTo(c, -c, arm, 0);
    ctx.quadraticCurveTo(c, c, 0, arm);
    ctx.quadraticCurveTo(-c, c, -arm, 0);
    ctx.quadraticCurveTo(-c, -c, 0, -arm);
    ctx.fill();
  }
  ctx.restore();
}

function drawSilkRibbon(
  ctx: CanvasRenderingContext2D,
  w: number,
  yAt: (x: number) => number,
  coreW: number,
  tint: Vec3,
  rim: Vec3,
  alpha: number,
) {
  const steps = 80;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * w;
    const y = yAt(x);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Wide atmospheric glass aura
  ctx.strokeStyle = rgba(tint, alpha * 0.22);
  ctx.lineWidth = coreW * 9;
  ctx.stroke();
  // Mid translucent body
  ctx.strokeStyle = rgba(tint, alpha * 0.42);
  ctx.lineWidth = coreW * 3.2;
  ctx.stroke();
  // Crisp glass specular ridge
  ctx.strokeStyle = rgba(rim, alpha * 0.78);
  ctx.lineWidth = coreW;
  ctx.stroke();
  ctx.restore();
}

function drawAuroraCurtain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  amp: number,
  freq: number,
  phase: number,
  bandH: number,
  tint: Vec3,
  rim: Vec3,
  alpha: number,
) {
  const steps = 72;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * w;
    const y =
      baseY +
      Math.sin(x * freq + phase) * amp +
      Math.cos(x * freq * 1.7 - phase * 0.75) * amp * 0.4;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const x = (i / steps) * w;
    const y =
      baseY +
      bandH +
      Math.sin(x * freq + phase + 0.6) * amp * 0.8 +
      Math.cos(x * freq * 1.5 - phase * 0.65) * amp * 0.35;
    ctx.lineTo(x, y);
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, baseY - amp, 0, baseY + bandH + amp);
  grad.addColorStop(0, rgba(tint, 0));
  grad.addColorStop(0.28, rgba(rim, alpha * 0.48));
  grad.addColorStop(0.6, rgba(tint, alpha * 0.26));
  grad.addColorStop(1, rgba(tint, 0));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

function drawCurvedPetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  rot: number,
  tint: Vec3,
  rim: Vec3,
  alpha: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.55);
  ctx.bezierCurveTo(wid * 0.95, -len * 0.2, wid * 0.75, len * 0.35, 0, len * 0.55);
  ctx.bezierCurveTo(-wid * 0.75, len * 0.35, -wid * 0.95, -len * 0.2, 0, -len * 0.55);
  ctx.closePath();

  const g = ctx.createRadialGradient(-wid * 0.2, -len * 0.15, 0, 0, 0, len * 0.65);
  g.addColorStop(0, rgba(rim, alpha * 0.62));
  g.addColorStop(0.6, rgba(tint, alpha * 0.28));
  g.addColorStop(1, rgba(tint, alpha * 0.08));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rgba(rim, alpha * 0.48);
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();
}

function drawGlassRipple(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  tint: Vec3,
  rim: Vec3,
  alpha: number,
  lineW = 1.2,
  startA = 0,
  endA = Math.PI * 2,
) {
  if (rx <= 1 || ry <= 1 || alpha <= 0.004) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, startA, endA);
  ctx.strokeStyle = rgba(tint, alpha * 0.26);
  ctx.lineWidth = lineW * 5;
  ctx.stroke();
  ctx.strokeStyle = rgba(rim, alpha * 0.68);
  ctx.lineWidth = lineW;
  ctx.stroke();
  ctx.restore();
}

// ---- Theme Renderers (Artwork-Matched Atmospheric worlds + Vice Black Space Time-Warp) -----

type EffectDraw = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  phase: number,
  climax: number,
  energy: number,
  c: EffectColors,
) => void;

/**
 * Vice Cosmos (`vice_hurricane`):
 * Pitch-black space sky (`#020206`) with soft Vice purple & cover-matched nebula wisps,
 * a dense organic multi-depth starfield, and 3D hyperspace time-warp trails during Best Part.
 */
const drawViceCosmos: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(cx, cy);
  const purpleA = mixVec3(c.prim, VICE_PURPLE_A, 0.52);
  const purpleB = mixVec3(c.acc, VICE_PURPLE_B, 0.55);
  const rim = hi(mixVec3(purpleA, purpleB, 0.5), 0.72);

  // Pure deep-space black canvas veil so the cosmos stays dark even on bright covers
  ctx.save();
  ctx.fillStyle = 'rgba(2, 2, 6, 0.86)';
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'lighter';

  // Soft drifting Vice purple nebula blooms
  for (let n = 0; n < 4; n++) {
    const ang = phase * (0.14 + n * 0.04) + n * 1.65;
    const rad = Math.min(w, h) * (0.36 + n * 0.07 + climax * 0.1 + energy * 0.05);
    const nx = cx + Math.cos(ang) * w * (0.18 + n * 0.04);
    const ny = cy + Math.sin(ang * 0.8) * h * (0.14 + n * 0.03);
    drawGlowPool(ctx, nx, ny, rad, n % 2 === 0 ? purpleA : purpleB, 0.16 + climax * 0.14 + energy * 0.05);
  }

  // Soft glowing hyperspace tunnel halo expanding softly during Best Part time-warp
  if (smoothWarpVisible(climax)) {
    drawGlowPool(ctx, cx, cy, Math.min(w, h) * (0.38 + energy * 0.1), purpleB, climax * 0.22);
    for (let ring = 0; ring < 3; ring++) {
      const rt = (phase * 0.75 + ring / 3) % 1;
      const rr = rt * rt * maxR * 0.92;
      drawGlassRipple(ctx, cx, cy, rr, rr * 0.75, 0, ring % 2 === 0 ? purpleA : purpleB, rim, (1 - rt) * climax * 0.24, 1.1);
    }
  }

  // Dense multi-depth 3D projected starfield: tranquil twinkling cosmos -> full Best Part space time-warp
  const starCount = 175;
  const warpSpeed = 0.045 + climax * 0.92 + energy * 0.06;
  const tailFactor = 0.015 + climax * 0.26;
  for (let i = 0; i < starCount; i++) {
    const h1 = hash01(i * 3.17 + 1.1);
    const h2 = hash01(i * 7.43 + 2.9);
    const h3 = hash01(i * 11.13 + 5.7);
    const angle = h1 * Math.PI * 2 + (climax < 0.05 ? Math.sin(phase * 0.15 + i) * 0.01 : 0);
    const radialSpread = 0.08 + Math.sqrt(h2) * 1.15;

    // Smooth continuous Z depth wrapping cleanly from far cosmos (1.0) toward camera (0.04)
    const zCur = 1 - ((h3 + phase * warpSpeed * (0.55 + h2 * 0.75)) % 0.96);
    const zPrev = Math.min(1.05, zCur + tailFactor * (0.5 + (1 - zCur) * 1.6));

    const sx = cx + Math.cos(angle) * (radialSpread * maxR) / Math.max(0.08, zCur * 1.35);
    const sy = cy + Math.sin(angle) * (radialSpread * maxR) / Math.max(0.08, zCur * 1.35);

    if (sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) continue;

    const px = cx + Math.cos(angle) * (radialSpread * maxR) / Math.max(0.08, zPrev * 1.35);
    const py = cy + Math.sin(angle) * (radialSpread * maxR) / Math.max(0.08, zPrev * 1.35);

    const depthAlpha = clamp01((1.02 - zCur) * 1.25);
    const twinkle = 0.58 + 0.42 * Math.sin(phase * (1.8 + h1 * 2.4) + i * 2.1);
    const alpha = depthAlpha * (climax > 0.15 ? 0.55 + 0.45 * twinkle : 0.35 + 0.65 * twinkle);
    const starHue = i % 5 === 0 ? WHITE : i % 2 === 0 ? purpleB : purpleA;

    const streakDist = Math.hypot(sx - px, sy - py);
    if (streakDist > 2.2) {
      // Hyperspace warp light streak tapering from glowing Vice purple tail to white-hot leading core
      const trail = ctx.createLinearGradient(px, py, sx, sy);
      trail.addColorStop(0, rgba(starHue, 0));
      trail.addColorStop(0.55, rgba(hi(starHue, 0.35), alpha * 0.65));
      trail.addColorStop(1, rgba(WHITE, Math.min(1, alpha * 1.05)));
      ctx.strokeStyle = trail;
      ctx.lineWidth = (0.9 + (1 - zCur) * 1.7) * (0.8 + climax * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      // Subtle glowing star head
      ctx.beginPath();
      ctx.arc(sx, sy, 0.9 + (1 - zCur) * 1.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(WHITE, alpha * 0.95);
      ctx.fill();
    } else {
      const starR = (0.75 + h2 * 1.65) * (0.7 + (1 - zCur) * 0.6);
      if (i % 19 === 0) {
        drawStarSpark(ctx, sx, sy, starR * 1.6, phase * 0.4 + i, starHue, alpha * 0.95);
      } else {
        if (starR > 1.3) drawGlowPool(ctx, sx, sy, starR * 3.8, starHue, alpha * 0.38);
        ctx.beginPath();
        ctx.arc(sx, sy, starR, 0, Math.PI * 2);
        ctx.fillStyle = rgba(mixVec3(starHue, WHITE, 0.65), alpha);
        ctx.fill();
      }
    }
  }

  // Calm occasional shooting star during verses (fades gently when in warp drive)
  if (climax < 0.4) {
    const meteorT = (phase * 0.18) % 1;
    if (meteorT < 0.32) {
      const m = meteorT / 0.32;
      const mx = w * (0.18 + m * 0.55);
      const my = h * (0.12 + m * 0.28);
      const tx = mx - 110;
      const ty = my - 56;
      const fade = Math.sin(m * Math.PI) * (1 - climax * 2);
      const mg = ctx.createLinearGradient(tx, ty, mx, my);
      mg.addColorStop(0, rgba(purpleB, 0));
      mg.addColorStop(1, rgba(WHITE, fade * 0.85));
      ctx.strokeStyle = mg;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(mx, my);
      ctx.stroke();
    }
  }

  ctx.restore();
};

const smoothWarpVisible = (climax: number) => climax > 0.04;

const drawPhantomSlash: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.38);
  const glowB = hi(c.acc, 0.44);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Flowing diagonal velvet-silk ribbons gliding softly across the stage
  for (let i = 0; i < 4; i++) {
    const yOff = h * (0.18 + i * 0.21);
    const speed = (i % 2 === 0 ? 1 : -1.1) * (0.9 + i * 0.2);
    drawSilkRibbon(
      ctx,
      w,
      (x) =>
        yOff +
        (x - w * 0.5) * -0.22 +
        Math.sin(x * 0.0038 + phase * speed + i * 1.3) * (26 + climax * 38 + energy * 18),
      1.35 + climax * 1.1,
      i % 2 === 0 ? glowA : glowB,
      rim,
      0.34 + climax * 0.34,
    );
  }

  // Organic glowing anamorphic star flares & crimson mist bokeh
  const sparks = climax > 0.1 ? 22 : 13;
  for (let i = 0; i < sparks; i++) {
    const x = ((hash01(i * 4.1) + phase * (0.06 + hash01(i * 2.3) * 0.05)) % 1.1 - 0.05) * w;
    const y = (hash01(i * 8.7) * 0.8 + 0.1 + Math.sin(phase * 1.1 + i) * 0.05) * h;
    const tw = 0.5 + 0.5 * Math.sin(phase * 2.2 + i * 1.7);
    drawStarSpark(ctx, x, y, (1.6 + hash01(i * 5.9) * 2.4) * (1 + climax * 0.45) * tw, phase * 0.5 + i, i % 2 === 0 ? glowA : glowB, 0.55 * tw + climax * 0.3);
  }
  ctx.restore();
};

const drawVelvetArcana: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const glowA = hi(c.prim, 0.4);
  const glowB = hi(c.acc, 0.45);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);
  const baseR = Math.min(w, h) * (0.36 + energy * 0.05);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawGlowPool(ctx, cx, cy, baseR * 1.7, glowA, 0.22 + climax * 0.18);

  // Ethereal curved elliptical moonlight orbital wisps
  for (let r = 0; r < 3; r++) {
    const rad = baseR * (0.64 + r * 0.26);
    const tilt = phase * (r % 2 === 0 ? 0.28 : -0.22) + r * 0.8;
    const start = phase * (r % 2 === 0 ? 0.45 : -0.35) + r * 1.9;
    drawGlassRipple(ctx, cx, cy, rad, rad * 0.62, tilt, r % 2 === 0 ? glowA : glowB, rim, 0.34 + climax * 0.32, 1.3 + climax * 1, start, start + Math.PI * 1.35);
  }

  // Weightless ascending lunar dust motes
  for (let i = 0; i < 36; i++) {
    const hx = hash01(i * 5.3);
    const hy = hash01(i * 9.1);
    const x = ((hx + Math.sin(phase * 0.45 + i) * 0.04) % 1) * w;
    const y = (1 - ((phase * (0.1 + hy * 0.08) + hy) % 1)) * (h + 60) - 30;
    const tw = 0.5 + 0.5 * Math.sin(phase * 1.9 + i);
    drawStarSpark(ctx, x, y, 1 + hy * 2.2 + climax * 1.2, phase * 0.3 + i, i % 3 === 0 ? glowB : glowA, (0.42 + climax * 0.36) * tw);
  }
  ctx.restore();
};

const drawCyberGlitch: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.8);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Silky neon laser waves undulating smoothly
  for (let r = 0; r < 3; r++) {
    const yBase = h * (0.24 + r * 0.26);
    drawSilkRibbon(
      ctx,
      w,
      (x) => yBase + Math.sin(x * 0.0055 + phase * (1.7 + r * 0.45) + r * 2) * (18 + climax * 28 + energy * 18),
      1.3 + climax * 1,
      r % 2 === 0 ? glowA : glowB,
      rim,
      0.34 + climax * 0.32,
    );
  }

  // Tapered horizontal photon light streaks gliding smoothly (zero boxy rects)
  const streaks = climax > 0.1 ? 22 : 12;
  for (let i = 0; i < streaks; i++) {
    const h1 = hash01(i * 4.7);
    const h2 = hash01(i * 9.3);
    const dir = i % 2 === 0 ? 1 : -1;
    const x = (((phase * dir * (0.22 + h1 * 0.18) + h2) % 1.3 + 1.3) % 1.3 - 0.15) * w;
    const y = (0.08 + h1 * 0.84) * h;
    const len = 70 + h2 * 110 + climax * 90;
    const g = ctx.createLinearGradient(x - len * 0.5 * dir, y, x + len * 0.5 * dir, y);
    const hue = i % 2 === 0 ? glowA : glowB;
    g.addColorStop(0, rgba(hue, 0));
    g.addColorStop(0.7, rgba(rim, 0.42 + climax * 0.36));
    g.addColorStop(1, rgba(WHITE, 0));
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.6 + climax * 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - len * 0.5 * dir, y);
    ctx.lineTo(x + len * 0.5 * dir, y);
    ctx.stroke();
  }
  ctx.restore();
};

const drawRainNoir: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.38);
  const glowB = hi(c.acc, 0.44);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Creamy out-of-focus Liquid Glass bokeh lens orbs
  for (let i = 0; i < 12; i++) {
    const h1 = hash01(i * 3.7);
    const h2 = hash01(i * 8.3);
    const bx = (((h1 + phase * (0.03 + h2 * 0.025) + Math.sin(phase * 0.45 + i) * 0.04) % 1.1 + 1.1) % 1.1 - 0.05) * w;
    const by = (0.15 + h2 * 0.7 + Math.cos(phase * 0.55 + i * 1.3) * 0.04) * h;
    const r = 24 + h1 * 34 + energy * 12;
    drawBokehGlass(ctx, bx, by, r, i % 2 === 0 ? glowA : glowB, rim, 0.3 + climax * 0.24);
  }

  // Tapered silver-glowing raindrop filaments & soft ripple rings
  const drops = climax > 0.08 ? 42 : 24;
  for (let i = 0; i < drops; i++) {
    const h1 = hash01(i * 6.1);
    const h2 = hash01(i * 11.7);
    const t = (phase * (0.55 + h1 * 0.3) + h2) % 1;
    const x = ((h1 * 1.15 - 0.1) + t * 0.14) * w;
    const y = t * (h + 120) - 60;
    const len = 24 + h2 * 22 + climax * 26;
    const dx = len * 0.2;
    const g = ctx.createLinearGradient(x, y, x + dx, y + len);
    const hue = i % 3 === 0 ? glowB : glowA;
    g.addColorStop(0, rgba(hue, 0));
    g.addColorStop(0.75, rgba(rim, 0.4 + climax * 0.32));
    g.addColorStop(1, rgba(WHITE, 0.55));
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + len);
    ctx.stroke();
  }
  ctx.restore();
};

const drawSakuraDrift: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Warm floating soft-focus firefly orbs
  for (let i = 0; i < 10; i++) {
    const h1 = hash01(i * 4.3);
    const h2 = hash01(i * 7.9);
    const lx = ((h1 + Math.sin(phase * 0.36 + i) * 0.06) % 1) * w;
    const ly = (0.16 + h2 * 0.68 + Math.cos(phase * 0.48 + i) * 0.04) * h;
    drawBokehGlass(ctx, lx, ly, 16 + h1 * 20 + climax * 8, i % 2 === 0 ? glowB : glowA, rim, 0.3 + climax * 0.24);
  }

  // Smooth organic curved petals tumbling in gentle currents
  const petals = climax > 0.08 ? 30 : 18;
  for (let i = 0; i < petals; i++) {
    const h1 = hash01(i * 5.7);
    const h2 = hash01(i * 12.1);
    const t = (phase * (0.14 + h1 * 0.08) + h2) % 1;
    const x = (((h1 + t * 0.4 + Math.sin(phase * 0.8 + i) * 0.06) % 1.2) - 0.1) * w;
    const y = (((h2 + t) % 1.15) - 0.05) * h;
    const len = 12 + h1 * 10 + climax * 5 + energy * 3;
    drawCurvedPetal(ctx, x, y, len, len * 0.58, phase * (1.1 + h2 * 0.7) + i, i % 3 === 0 ? glowB : glowA, rim, 0.44 + climax * 0.32);
  }
  ctx.restore();
};

const drawSolarEclipse: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const glowA = hi(c.prim, 0.4);
  const glowB = hi(c.acc, 0.48);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.8);
  const r = Math.min(w, h) * (0.24 + Math.sin(phase * 1.2) * 0.014 + climax * 0.03 + energy * 0.025);

  ctx.save();
  ctx.fillStyle = 'rgba(3, 3, 8, 0.42)';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';

  drawGlowPool(ctx, cx, cy, r * (2.5 + climax * 0.5), glowB, 0.36 + climax * 0.26);
  for (let f = 0; f < 4; f++) {
    const a = phase * (f % 2 === 0 ? 0.5 : -0.36) + (f * Math.PI) / 2;
    drawGlassRipple(ctx, cx, cy, r * (1.1 + f * 0.16), r * (1.02 + f * 0.16), a, f % 2 === 0 ? glowB : glowA, rim, 0.38 + climax * 0.32, 1.4 + climax * 1.2, 0, 1.65);
  }

  for (let i = 0; i < 85; i++) {
    const h1 = hash01(i * 4.1);
    const h2 = hash01(i * 9.7);
    const ang = h1 * Math.PI * 2 + phase * 0.08;
    const dist = r * 1.15 + ((h2 + phase * (0.06 + climax * 0.25)) % 1) * Math.hypot(cx, cy);
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist;
    const tw = 0.5 + 0.5 * Math.sin(phase * 2 + i);
    drawStarSpark(ctx, sx, sy, 0.9 + h1 * 1.8 + climax * 1.2, phase * 0.4 + i, i % 2 === 0 ? glowB : glowA, (0.5 + climax * 0.35) * tw);
  }
  ctx.restore();
};

const drawSpotlightConcert: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Softly feathered radial stage haze blooms sweeping smoothly
  for (let i = 0; i < 4; i++) {
    const sway = Math.sin(phase * (0.9 + i * 0.2) + i * 1.4) * 0.26;
    const lx = w * (0.2 + i * 0.2 + sway * 0.32);
    const ly = h * (0.34 + Math.cos(phase * 0.75 + i) * 0.16);
    drawGlowPool(ctx, lx, ly, Math.min(w, h) * (0.44 + climax * 0.15 + energy * 0.08), i % 2 === 0 ? glowA : glowB, 0.24 + climax * 0.18);
  }

  // Rising optical bokeh pearls & shimmering lens flares
  const orbs = climax > 0.1 ? 28 : 16;
  for (let i = 0; i < orbs; i++) {
    const h1 = hash01(i * 3.9);
    const h2 = hash01(i * 10.3);
    const ox = ((h1 + phase * 0.05 + Math.sin(phase + i) * 0.04) % 1) * w;
    const oy = (1 - ((phase * (0.12 + h2 * 0.1 + climax * 0.12) + h2) % 1)) * (h + 60) - 30;
    if (i % 4 === 0) {
      drawStarSpark(ctx, ox, oy, 2.2 + h1 * 2 + climax * 1.5, phase * 0.5 + i, glowB, 0.55 + climax * 0.35);
    } else {
      drawBokehGlass(ctx, ox, oy, 10 + h1 * 18 + climax * 6, i % 2 === 0 ? glowA : glowB, rim, 0.32 + climax * 0.26);
    }
  }
  ctx.restore();
};

const drawCrimsonInferno: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.4);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Smooth radiant heat haze waves near lower frame
  for (let layer = 0; layer < 3; layer++) {
    const baseY = h * (0.64 + layer * 0.12);
    drawSilkRibbon(
      ctx,
      w,
      (x) => baseY + Math.sin(x * 0.0048 + phase * (1.4 + layer * 0.38) + layer * 1.8) * (22 + climax * 32 + energy * 18),
      1.3 + climax * 1.2,
      layer % 2 === 0 ? glowA : glowB,
      rim,
      0.32 + climax * 0.32,
    );
  }

  // Swirling glowing ember spark trails rising naturally
  const count = climax > 0.08 ? 36 : 22;
  for (let i = 0; i < count; i++) {
    const h1 = hash01(i * 4.7);
    const h2 = hash01(i * 8.9);
    const sway = Math.sin(phase * (1.5 + h2 * 0.8) + i * 2.1) * (24 + climax * 36);
    const progress = 1 - ((phase * (0.22 + h1 * 0.12) + h2) % 1);
    const x = h1 * w + sway;
    const y = progress * (h + 90) - 45;
    drawStarSpark(ctx, x, y, 1.4 + h2 * 1.8 + climax * 1.3, phase + i, i % 2 === 0 ? glowB : glowA, 0.52 + climax * 0.36);
  }
  ctx.restore();
};

const drawOceanTide: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.38);
  const glowB = hi(c.acc, 0.45);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Silky bioluminescent aurora-water curtains undulating effortlessly (zero right-edge creases)
  for (let layer = 0; layer < 4; layer++) {
    const baseY = h * (0.28 + layer * 0.15);
    const amp = h * (0.042 + climax * 0.04 + energy * 0.03);
    drawAuroraCurtain(
      ctx,
      w,
      h,
      baseY,
      amp,
      0.0035 + layer * 0.0005,
      phase * (0.9 + layer * 0.22) + layer * 1.5,
      h * 0.18,
      layer % 2 === 0 ? glowA : glowB,
      rim,
      0.34 + climax * 0.28,
    );
  }

  // Rising translucent ocean glass bubbles catching cover glow
  for (let b = 0; b < 14; b++) {
    const h1 = hash01(b * 5.1);
    const h2 = hash01(b * 9.3);
    const bx = ((h1 + Math.sin(phase * 0.75 + b) * 0.04) % 1) * w;
    const by = (1 - ((phase * (0.12 + h2 * 0.08) + h2) % 1)) * (h + 60) - 30;
    drawBokehGlass(ctx, bx, by, 8 + h1 * 16 + climax * 5, b % 2 === 0 ? glowB : glowA, rim, 0.34 + climax * 0.28);
  }
  ctx.restore();
};

const drawGoldenRecord: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.4);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Dreamy golden-hour sunlit rays drifting diagonally
  for (let s = 0; s < 3; s++) {
    const sx = w * (0.25 + s * 0.25 + Math.sin(phase * 0.45 + s) * 0.08);
    const sy = h * (0.3 + Math.cos(phase * 0.4 + s) * 0.1);
    drawGlowPool(ctx, sx, sy, Math.min(w, h) * (0.48 + climax * 0.12 + energy * 0.06), s % 2 === 0 ? glowB : glowA, 0.22 + climax * 0.16);
  }

  // Warm floating soft-focus dust bokeh
  for (let i = 0; i < 16; i++) {
    const h1 = hash01(i * 3.3);
    const h2 = hash01(i * 7.7);
    const px = ((h1 + phase * 0.03 + Math.sin(phase * 0.55 + i) * 0.07) % 1) * w;
    const py = ((h2 + Math.cos(phase * 0.48 + i * 1.4) * 0.08) % 1) * h;
    drawBokehGlass(ctx, px, py, 16 + h1 * 26 + climax * 10, i % 2 === 0 ? glowB : glowA, rim, 0.32 + climax * 0.24);
  }
  ctx.restore();
};

const drawSynthHorizon: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const horizonY = h * 0.56;
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.48);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.8);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const sunR = Math.min(w, h) * (0.22 + Math.sin(phase * 1.2) * 0.012 + climax * 0.04 + energy * 0.025);
  drawGlowPool(ctx, w * 0.5, horizonY - sunR * 0.1, sunR * 2.1, glowB, 0.34 + climax * 0.24);

  // Soft twinkling starlight field above horizon
  for (let s = 0; s < 48; s++) {
    const h1 = hash01(s * 4.1);
    const h2 = hash01(s * 8.9);
    const sx = ((h1 + phase * 0.02) % 1) * w;
    const sy = (0.04 + h2 * 0.48) * h;
    const tw = 0.5 + 0.5 * Math.sin(phase * 2 + s);
    drawStarSpark(ctx, sx, sy, 0.8 + h1 * 1.4, phase * 0.3 + s, s % 2 === 0 ? glowB : glowA, 0.55 * tw + climax * 0.25);
  }

  // Smooth gliding synth light waves beneath horizon
  for (let k = 0; k < 4; k++) {
    const t = (k / 4 + phase * 0.36) % 1;
    const eased = t * t;
    const yBase = horizonY + eased * (h - horizonY);
    drawSilkRibbon(
      ctx,
      w,
      (x) => yBase + Math.sin(x * 0.004 + phase * 1.2 + k) * (8 + eased * 18 + energy * 10),
      1.1 + eased * 1.1,
      k % 2 === 0 ? glowA : glowB,
      rim,
      (0.28 + climax * 0.32) * (0.35 + eased * 0.65),
    );
  }
  ctx.restore();
};

const drawKineticPrism: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(w, h) * 0.55;
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  drawGlowPool(ctx, cx, cy, maxR * 0.55, glowA, 0.2 + climax * 0.2 + energy * 0.08);

  // Smooth diffusing optical Liquid Glass refraction ripples
  const rings = climax > 0.08 ? 5 : 3;
  for (let i = 0; i < rings; i++) {
    const t = (phase * 0.42 + i / rings) % 1;
    const r = t * maxR * (0.85 + climax * 0.25);
    drawGlassRipple(ctx, cx, cy, r, r * 0.78, phase * 0.25 + i * 0.5, i % 2 === 0 ? glowA : glowB, rim, (1 - t) * (0.38 + climax * 0.38 + energy * 0.14), 1.4 + (1 - t) * 2.2);
  }
  ctx.restore();
};

const drawAnimeSpark: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.44);
  const glowB = hi(c.acc, 0.48);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.8);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let r = 0; r < 3; r++) {
    const base = h * (0.22 + r * 0.28);
    const amp = h * (0.06 + climax * 0.08 + energy * 0.045);
    drawSilkRibbon(
      ctx,
      w,
      (x) => base + Math.sin(x * 0.005 + phase * (1.7 + r * 0.5) + r * 2) * amp,
      1.4 + climax * 1.3,
      r % 2 === 0 ? glowA : glowB,
      rim,
      0.34 + climax * 0.32,
    );
  }

  const count = climax > 0.1 ? 30 : 18;
  for (let i = 0; i < count; i++) {
    const h1 = hash01(i * 4.3);
    const h2 = hash01(i * 9.1);
    const px = ((h1 + phase * (0.08 + h2 * 0.06)) % 1.05 - 0.025) * w;
    const py = (h2 + Math.sin(phase * 1.2 + i) * 0.06) * h;
    const twinkle = 0.5 + 0.5 * Math.abs(Math.sin(phase * 2.4 + i * 1.9));
    drawStarSpark(ctx, px, py, (1.5 + h1 * 2.5) * twinkle * (1 + climax * 0.45), phase * 0.7 + i, i % 2 === 0 ? glowB : glowA, (0.5 + climax * 0.4) * twinkle);
  }
  ctx.restore();
};

const drawMonolithBass: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const glowA = hi(c.prim, 0.4);
  const glowB = hi(c.acc, 0.45);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Deep pulsing sub-bass aura bloom & smooth concentric pressure rings (zero blocky bars!)
  drawGlowPool(ctx, cx, cy, Math.min(w, h) * (0.38 + energy * 0.18 + climax * 0.16), glowA, 0.24 + climax * 0.2 + energy * 0.16);
  for (let r = 0; r < 4; r++) {
    const t = (phase * (0.45 + climax * 0.3) + r / 4) % 1;
    const rad = t * Math.hypot(w, h) * 0.55;
    drawGlassRipple(ctx, cx, cy, rad, rad, 0, r % 2 === 0 ? glowA : glowB, rim, (1 - t) * (0.36 + climax * 0.38 + energy * 0.18), 1.6 + climax * 1.4);
  }
  ctx.restore();
};

const drawNordicFrost: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.8);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Tall feathered Northern Lights aurora curtains swaying gracefully
  for (let b = 0; b < 3; b++) {
    const y0 = h * (0.14 + b * 0.18);
    const amp = h * (0.06 + climax * 0.065 + energy * 0.035);
    drawAuroraCurtain(ctx, w, h, y0, amp, 0.004 + b * 0.0008, phase * (0.95 + b * 0.3) + b, h * 0.24, b % 2 === 0 ? glowA : glowB, rim, 0.36 + climax * 0.28);
  }

  // Soft drifting snowlight bokeh pearls
  const flakes = climax > 0.1 ? 36 : 22;
  for (let i = 0; i < flakes; i++) {
    const h1 = hash01(i * 3.7);
    const h2 = hash01(i * 10.9);
    const fx = (((h1 + Math.sin(phase * 0.55 + i) * 0.05) % 1.1 + 1.1) % 1.1 - 0.05) * w;
    const fy = ((phase * (0.12 + h2 * 0.06) + h2) % 1) * h;
    drawBokehGlass(ctx, fx, fy, 4 + h1 * 9 + climax * 4, i % 3 === 0 ? glowB : glowA, rim, 0.38 + climax * 0.28);
  }
  ctx.restore();
};

const EFFECT_RENDERERS: Record<SongThemePresetId, EffectDraw> = {
  vice_hurricane: drawViceCosmos,
  p5_phantom: drawPhantomSlash,
  p3_velvet: drawVelvetArcana,
  cyber_glitch: drawCyberGlitch,
  rain_noir: drawRainNoir,
  sakura_drift: drawSakuraDrift,
  solar_eclipse: drawSolarEclipse,
  spotlight_concert: drawSpotlightConcert,
  crimson_inferno: drawCrimsonInferno,
  ocean_tide: drawOceanTide,
  golden_record: drawGoldenRecord,
  synth_horizon: drawSynthHorizon,
  kinetic_prism: drawKineticPrism,
  anime_spark: drawAnimeSpark,
  monolith_bass: drawMonolithBass,
  nordic_frost: drawNordicFrost,
};

/**
 * Derives background & Liquid Glass glow colors directly from the playing album artwork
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

/**
 * HiDPI 60fps Canvas atmospheric Liquid Glass overlay synchronized with `climaxRef` (Best Part)
 * and live audio RMS energy, glowing dynamically with the song's album artwork palette.
 */
export function SongEffectLayer({
  spec,
  colors,
  overridePalette,
  playing,
  active,
  climaxRef,
  energyRef,
}: {
  spec: SongThemeSpec;
  colors: EffectColors;
  overridePalette?: SongThemePalette;
  playing: boolean;
  active: boolean;
  climaxRef: React.RefObject<number>;
  energyRef?: React.RefObject<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const stateRef = useRef({ spec, colors, overridePalette, playing, active, reduced });
  stateRef.current = { spec, colors, overridePalette, playing, active, reduced };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let phase = 0.6;
    let smoothClimax = climaxRef.current ?? 0;
    let frame = 0;
    let last = performance.now();

    const resize = (cssW: number, cssH: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cap = MAX_BACKING_DIM / Math.max(cssW * dpr, cssH * dpr, MAX_BACKING_DIM);
      const scale = dpr * cap;
      const width = Math.max(1, Math.round(cssW * scale));
      const height = Math.max(1, Math.round(cssH * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };
    const parent = canvas.parentElement;
    resize(parent?.clientWidth || window.innerWidth, parent?.clientHeight || window.innerHeight);

    const drawFrame = (now: number) => {
      frame = 0;
      const cur = stateRef.current;
      if (!cur.active) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const targetClimax = climaxRef.current ?? 0;
      smoothClimax = lerp(smoothClimax, targetClimax, cur.playing ? Math.min(1, dt * 4.2) : 0.08);
      if (!cur.reduced) {
        const motionFactor = cur.playing ? 1 : 0.24;
        const speed = lerp(cur.spec.baseSpeed, cur.spec.climaxSpeed, smoothClimax) * motionFactor;
        phase += dt * speed;
      }

      const cssW = parent?.clientWidth || window.innerWidth;
      const cssH = parent?.clientHeight || window.innerHeight;
      ctx.clearRect(0, 0, cssW, cssH);

      const resolved = resolveThemeColors(cur.spec, cur.colors, cur.overridePalette);
      const measuredEnergy = energyRef?.current ?? 0;
      const energy =
        measuredEnergy > 0.02
          ? measuredEnergy
          : cur.playing
            ? 0.18 + 0.14 * Math.sin(phase * 2.2) ** 2
            : 0.05;
      EFFECT_RENDERERS[cur.spec.id](ctx, cssW, cssH, phase, smoothClimax, energy, resolved);

      if (!cur.reduced && !document.hidden) {
        frame = requestAnimationFrame(drawFrame);
      }
    };

    const wake = () => {
      if (!frame && !document.hidden && stateRef.current.active) {
        last = performance.now();
        frame = requestAnimationFrame(drawFrame);
      }
    };

    const ro = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box && box.width > 0 && box.height > 0) {
        resize(box.width, box.height);
        if (!frame) wake();
      }
    });
    if (parent) ro.observe(parent);

    const onVisibility = () => {
      if (!document.hidden) wake();
    };
    document.addEventListener('visibilitychange', onVisibility);
    wake();

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.width = 1;
      canvas.height = 1;
    };
  }, [active, playing, reduced, spec.id, climaxRef, energyRef]);

  if (!active) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-1 overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} className="size-full" />
      <div
        className="absolute inset-0"
        style={{
          background:
            spec.id === 'vice_hurricane'
              ? 'radial-gradient(ellipse at 50% 50%, transparent 0%, rgba(2,2,6,0.34) 100%)'
              : `radial-gradient(ellipse at 50% 50%, rgb(0 0 0 / 0.03) 0%, ${rgbCss(colors.deep, 0.2)} 100%)`,
        }}
      />
    </div>
  );
}
