import { useEffect, useRef } from 'react';
import { mixVec3, rgbCss, type Vec3 } from '@/lib/meshPalette';
import { useReducedMotion } from './reducedMotion';
import type { SongThemePalette, SongThemePresetId, SongThemeSpec } from './songThemes';

export interface EffectColors {
  deep: Vec3;
  prim: Vec3;
  acc: Vec3;
}

const MAX_BACKING_DIM = 960;
const WHITE: Vec3 = [1, 1, 1];

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const hi = (c: Vec3, amount = 0.5): Vec3 => mixVec3(c, WHITE, amount);

function rgba(c: Vec3, a: number): string {
  return `rgba(${Math.round(clamp01(c[0]) * 255)},${Math.round(clamp01(c[1]) * 255)},${Math.round(clamp01(c[2]) * 255)},${clamp01(a).toFixed(3)})`;
}

/** Boosts muted artwork colors cleanly so Liquid Glass elements always glow vividly in the cover's hue. */
function vividCoverColor(c: Vec3, fallback: Vec3): Vec3 {
  const max = Math.max(c[0], c[1], c[2]);
  const min = Math.min(c[0], c[1], c[2]);
  if (max < 0.08) return mixVec3(fallback, WHITE, 0.2);
  const scale = max < 0.58 ? 0.58 / Math.max(0.12, max) : 1;
  const satLift = max - min < 0.08 ? 0.14 : 0;
  return [
    clamp01(c[0] * scale + (c[0] >= max ? satLift : 0)),
    clamp01(c[1] * scale + (c[1] >= max ? satLift : 0)),
    clamp01(c[2] * scale + (c[2] >= max ? satLift : 0)),
  ];
}

// ---- Smooth Liquid Glass Drawing Primitives (zero squares, zero harsh edges) ----------------

function drawLiquidBloom(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: Vec3, alpha: number) {
  if (r <= 1 || alpha <= 0.005) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(hi(color, 0.4), alpha));
  g.addColorStop(0.45, rgba(color, alpha * 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawLiquidOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  tint: Vec3,
  rim: Vec3,
  alpha: number,
  rot = -0.65,
) {
  if (r <= 1 || alpha <= 0.005) return;
  ctx.save();
  ctx.translate(x, y);

  // Soft outer artwork-tinted glow
  const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.9);
  halo.addColorStop(0, rgba(tint, alpha * 0.38));
  halo.addColorStop(1, rgba(tint, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Translucent refractive sphere body
  const body = ctx.createRadialGradient(-r * 0.34, -r * 0.34, r * 0.08, 0, 0, r);
  body.addColorStop(0, rgba(rim, alpha * 0.56));
  body.addColorStop(0.45, rgba(tint, alpha * 0.22));
  body.addColorStop(0.85, rgba(tint, alpha * 0.1));
  body.addColorStop(1, rgba(rim, alpha * 0.36));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Crisp Liquid Glass outer rim + curved specular crescent highlight
  ctx.strokeStyle = rgba(rim, alpha * 0.58);
  ctx.lineWidth = Math.max(0.9, r * 0.045);
  ctx.stroke();

  ctx.rotate(rot);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, -2.35, -1.1);
  ctx.strokeStyle = rgba(WHITE, alpha * 0.55);
  ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawGlassCapsule(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rot: number,
  tint: Vec3,
  rim: Vec3,
  alpha: number,
) {
  const rad = Math.min(w, h) * 0.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  // Soft outer aura pill
  drawLiquidBloom(ctx, 0, 0, Math.max(w, h) * 0.85, tint, alpha * 0.32);

  const grad = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.5);
  grad.addColorStop(0, rgba(rim, alpha * 0.48));
  grad.addColorStop(0.5, rgba(tint, alpha * 0.2));
  grad.addColorStop(1, rgba(rim, alpha * 0.3));

  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(-w * 0.5, -h * 0.5, w, h, rad);
  } else {
    ctx.ellipse(0, 0, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = rgba(rim, alpha * 0.56);
  ctx.lineWidth = 1.15;
  ctx.stroke();
  ctx.restore();
}

function drawGlassPetal(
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
  ctx.bezierCurveTo(wid * 0.9, -len * 0.2, wid * 0.75, len * 0.35, 0, len * 0.55);
  ctx.bezierCurveTo(-wid * 0.75, len * 0.35, -wid * 0.9, -len * 0.2, 0, -len * 0.55);
  ctx.closePath();

  const grad = ctx.createLinearGradient(-wid * 0.5, -len * 0.5, wid * 0.5, len * 0.5);
  grad.addColorStop(0, rgba(rim, alpha * 0.62));
  grad.addColorStop(0.5, rgba(tint, alpha * 0.32));
  grad.addColorStop(1, rgba(rim, alpha * 0.45));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = rgba(rim, alpha * 0.55);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawGlassRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  tint: Vec3,
  rim: Vec3,
  lineW: number,
  alpha: number,
  startA = 0,
  endA = Math.PI * 2,
) {
  if (rx <= 1 || ry <= 1 || alpha <= 0.005) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.lineCap = 'round';

  // Soft outer glowing halo
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, startA, endA);
  ctx.strokeStyle = rgba(tint, alpha * 0.34);
  ctx.lineWidth = lineW * 4.2;
  ctx.stroke();

  // Crisp liquid glass edge core
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, startA, endA);
  ctx.strokeStyle = rgba(rim, alpha * 0.76);
  ctx.lineWidth = lineW;
  ctx.stroke();
  ctx.restore();
}

function drawRoundedCrystal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  sides: number,
  rot: number,
  tint: Vec3,
  rim: Vec3,
  alpha: number,
  fillBody = true,
) {
  if (r <= 1 || sides < 3) return;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * Math.PI * 2) / sides;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const cur = pts[i]!;
    const next = pts[(i + 1) % sides]!;
    const midX = (cur[0] + next[0]) * 0.5;
    const midY = (cur[1] + next[1]) * 0.5;
    if (i === 0) {
      const prev = pts[sides - 1]!;
      ctx.moveTo((prev[0] + cur[0]) * 0.5, (prev[1] + cur[1]) * 0.5);
    }
    ctx.quadraticCurveTo(cur[0], cur[1], midX, midY);
  }
  ctx.closePath();

  if (fillBody) {
    const g = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, 0, cx, cy, r);
    g.addColorStop(0, rgba(rim, alpha * 0.36));
    g.addColorStop(1, rgba(tint, alpha * 0.1));
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.strokeStyle = rgba(tint, alpha * 0.34);
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = rgba(rim, alpha * 0.72);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function drawSoftLensFlare(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rot: number,
  tint: Vec3,
  rim: Vec3,
  alpha: number,
) {
  ctx.save();
  drawLiquidBloom(ctx, cx, cy, r * 1.45, tint, alpha * 0.55);
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  const c = r * 0.16;
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(c, -c, r, 0);
  ctx.quadraticCurveTo(c, c, 0, r);
  ctx.quadraticCurveTo(-c, c, -r, 0);
  ctx.quadraticCurveTo(-c, -c, 0, -r);
  ctx.closePath();
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, rgba(WHITE, alpha * 0.85));
  g.addColorStop(0.35, rgba(rim, alpha * 0.55));
  g.addColorStop(1, rgba(tint, 0));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

function drawLiquidWave(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  yAt: (x: number) => number,
  tint: Vec3,
  rim: Vec3,
  alpha: number,
  lineW: number,
  fillDown = false,
) {
  const steps = 68;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * w;
    const y = yAt(x);
    if (i === 0) ctx.moveTo(x, y);
    else {
      const prevX = ((i - 1) / steps) * w;
      const midX = (prevX + x) * 0.5;
      ctx.quadraticCurveTo(prevX, yAt(prevX), midX, (yAt(prevX) + y) * 0.5);
      if (i === steps) ctx.lineTo(x, y);
    }
  }

  if (fillDown) {
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    const fillG = ctx.createLinearGradient(0, h * 0.32, 0, h);
    fillG.addColorStop(0, rgba(tint, alpha * 0.24));
    fillG.addColorStop(1, rgba(tint, alpha * 0.02));
    ctx.fillStyle = fillG;
    ctx.fill();

    // Redraw just top contour smoothly for glowing glass rim
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * w;
      const y = yAt(x);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba(tint, alpha * 0.32);
  ctx.lineWidth = lineW * 4.5;
  ctx.stroke();

  ctx.strokeStyle = rgba(rim, alpha * 0.72);
  ctx.lineWidth = lineW;
  ctx.stroke();
  ctx.restore();
}

// ---- Artwork-Matched Liquid Glass Presets (16 Distinct Choreographies) --------------------

type EffectDraw = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  phase: number,
  climax: number,
  energy: number,
  c: EffectColors,
) => void;

const drawViceHurricane: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.36);
  const glowB = hi(c.acc, 0.42);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.72);
  const cx = w * 0.5;
  const cy = h * 0.5;

  // Soft glowing sunset glass halo behind center stage
  drawLiquidBloom(ctx, cx, h * 0.62, Math.min(w, h) * (0.44 + energy * 0.08 + climax * 0.1), glowB, 0.3 + climax * 0.18);

  // Sweeping luminous Liquid Glass hurricane vortex ribbons
  for (let arm = 0; arm < 5; arm++) {
    ctx.save();
    ctx.beginPath();
    const baseTheta = phase * 0.85 + (arm * Math.PI * 2) / 5;
    const spiralR = Math.hypot(w, h) * 0.52;
    for (let s = 0; s <= 44; s++) {
      const t = s / 44;
      const r = t * spiralR;
      const theta = baseTheta + t * (2.6 + climax * 1.1);
      const x = cx + Math.cos(theta) * r;
      const y = cy + Math.sin(theta) * r * 0.68;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(arm % 2 === 0 ? glowA : glowB, 0.16 + climax * 0.24);
    ctx.lineWidth = 7 + climax * 5;
    ctx.stroke();
    ctx.strokeStyle = rgba(rim, 0.3 + climax * 0.36);
    ctx.lineWidth = 1.2 + climax * 1;
    ctx.stroke();
    ctx.restore();
  }

  // Translucent refractive glass wind-stream droplets drifting diagonally
  const count = climax > 0.1 ? 26 : 16;
  for (let i = 0; i < count; i++) {
    const t = (phase * (0.28 + (i % 4) * 0.08) + i * 0.17) % 1;
    const x = (((i * 0.193) % 1.18) - 0.09 + t * 0.2) * w;
    const y = t * (h + 110) - 55;
    const len = 24 + energy * 20 + climax * 28;
    drawGlassCapsule(ctx, x, y, 4 + (i % 2) * 2, len, -0.32, i % 2 === 0 ? glowA : glowB, rim, 0.34 + climax * 0.32);
  }
};

const drawPhantomSlash: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.4);
  const glowB = hi(c.acc, 0.45);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  // Smooth diagonal sweeping Liquid Glass silk ribbons
  for (let i = 0; i < 4; i++) {
    const yOff = h * (0.2 + i * 0.2);
    const speed = (i % 2 === 0 ? 1 : -1.15) * (1.1 + i * 0.25);
    drawLiquidWave(
      ctx,
      w,
      h,
      (x) =>
        yOff +
        (x - w * 0.5) * -0.24 +
        Math.sin(x * 0.004 + phase * speed + i) * (24 + climax * 34 + energy * 16),
      i % 2 === 0 ? glowA : glowB,
      rim,
      0.34 + climax * 0.34,
      1.6 + climax * 1.4,
    );
  }

  // Softly glowing smooth 4-point glass star flares & floating glass pearls
  const stars = climax > 0.1 ? 12 : 7;
  for (let i = 0; i < stars; i++) {
    const sx = (((i * 0.173 + phase * (0.09 + (i % 3) * 0.025)) % 1.15) - 0.075) * w;
    const sy = (0.14 + ((i * 0.29) % 0.72) + 0.07 * Math.sin(phase * 1.2 + i)) * h;
    const r = (18 + (i % 3) * 12) * (1 + climax * 0.4 + energy * 0.22);
    drawSoftLensFlare(ctx, sx, sy, r, phase * (i % 2 === 0 ? 0.55 : -0.55) + i, i % 2 === 0 ? glowA : glowB, rim, 0.45 + climax * 0.35);
  }
};

const drawVelvetArcana: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);
  const baseR = Math.min(w, h) * (0.36 + energy * 0.05);

  drawLiquidBloom(ctx, cx, cy, baseR * 1.6, glowA, 0.22 + climax * 0.16);

  // Nested elliptical Liquid Glass orbital astrolabe rings
  for (let r = 0; r < 4; r++) {
    const rad = baseR * (0.58 + r * 0.24);
    const tilt = phase * (r % 2 === 0 ? 0.35 : -0.28) + r * 0.6;
    drawGlassRing(ctx, cx, cy, rad, rad * (0.56 + r * 0.08), tilt, r % 2 === 0 ? glowA : glowB, rim, 1.4 + climax * 1.2, 0.38 + climax * 0.32);
  }

  // Smooth rounded Tarot diamond glass shards rising gently
  for (let i = 0; i < 14; i++) {
    const x = ((i * 0.078 + 0.04 + Math.sin(phase * 0.55 + i) * 0.04) % 1) * w;
    const progress = 1 - ((phase * (0.16 + (i % 4) * 0.045) + i * 0.19) % 1);
    const y = progress * (h + 120) - 60;
    const sz = 14 + (i % 4) * 9 + climax * 10;
    drawRoundedCrystal(ctx, x, y, sz, 4, phase * 0.65 + i, i % 2 === 0 ? glowA : glowB, rim, 0.38 + climax * 0.32);
  }
};

const drawCyberGlitch: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.8);

  // Flowing translucent holographic Liquid Glass ribbons
  for (let r = 0; r < 3; r++) {
    const yBase = h * (0.24 + r * 0.26);
    drawLiquidWave(
      ctx,
      w,
      h,
      (x) => yBase + Math.sin(x * 0.006 + phase * (1.8 + r * 0.45) + r * 2) * (18 + climax * 26 + energy * 18),
      r % 2 === 0 ? glowA : glowB,
      rim,
      0.34 + climax * 0.3,
      1.6 + climax * 1.1,
    );
  }

  // Smoothly drifting pill capsules (zero harsh rectangular slices)
  const pills = climax > 0.1 ? 18 : 11;
  for (let i = 0; i < pills; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const speed = dir * (0.18 + (i % 4) * 0.06);
    const px = (((phase * speed + i * 0.23) % 1.3 + 1.3) % 1.3 - 0.15) * w;
    const py = ((i * 0.13 + Math.sin(phase * 0.9 + i) * 0.03) % 1) * h;
    const pw = 68 + (i % 4) * 38 + climax * 48;
    const ph = 7 + (i % 3) * 4 + energy * 4;
    drawGlassCapsule(ctx, px, py, pw, ph, 0, i % 2 === 0 ? glowA : glowB, rim, 0.32 + climax * 0.34);
  }
};

const drawRainNoir: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.4);
  const glowB = hi(c.acc, 0.45);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  // Floating refractive Liquid Glass bokeh orbs tinted by cover artwork
  for (let i = 0; i < 11; i++) {
    const bx = (((i * 0.137 + phase * (0.045 + (i % 3) * 0.015) + Math.sin(phase * 0.5 + i) * 0.05) % 1.1 + 1.1) % 1.1 - 0.05) * w;
    const by = h * (0.24 + ((i * 0.27) % 0.62)) + Math.cos(phase * 0.65 + i * 1.4) * 28;
    const r = 22 + (i % 4) * 14 + energy * 10;
    drawLiquidOrb(ctx, bx, by, r, i % 2 === 0 ? glowA : glowB, rim, 0.28 + climax * 0.22);
  }

  // Smooth liquid raindrop teardrops + soft surface splash glass rings
  const drops = climax > 0.08 ? 28 : 16;
  for (let i = 0; i < drops; i++) {
    const t = (phase * (0.48 + (i % 5) * 0.1) + i * 0.137) % 1;
    const x = (((i * 0.123) % 1.15) - 0.1 + t * 0.16) * w;
    const y = t * (h + 100) - 50;
    drawGlassCapsule(ctx, x, y, 2.8, 22 + climax * 22, -0.22, i % 3 === 0 ? glowB : glowA, rim, 0.36 + climax * 0.34);
  }
  for (let r = 0; r < 4; r++) {
    const t = (phase * 0.38 + r * 0.25) % 1;
    const rx = ((r * 0.27 + 0.14) % 1) * w;
    const ry = ((r * 0.31 + 0.58) % 0.9) * h;
    drawGlassRing(ctx, rx, ry, t * (48 + climax * 36), t * (16 + climax * 12), 0, glowA, rim, 1.2, (1 - t) * (0.36 + climax * 0.3));
  }
};

const drawSakuraDrift: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.44);
  const glowB = hi(c.acc, 0.48);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  // Warm floating translucent glass lantern orbs
  for (let i = 0; i < 9; i++) {
    const lx = ((i * 0.19 + Math.sin(phase * 0.38 + i) * 0.06) % 1) * w;
    const ly = h * (0.18 + ((i * 0.23) % 0.66)) + Math.cos(phase * 0.52 + i) * 24;
    drawLiquidOrb(ctx, lx, ly, 18 + (i % 3) * 11 + climax * 8, i % 2 === 0 ? glowB : glowA, rim, 0.32 + climax * 0.25);
  }

  // Smooth organic glass petals drifting & tumbling softly
  const petals = climax > 0.08 ? 28 : 17;
  for (let i = 0; i < petals; i++) {
    const t = (phase * (0.16 + (i % 4) * 0.045) + i * 0.13) % 1;
    const x = (((i * 0.11 + t * 0.42 + Math.sin(phase + i) * 0.06) % 1.2) - 0.1) * w;
    const y = (((i * 0.17 + t) % 1.15) - 0.05) * h;
    const len = 14 + (i % 4) * 5 + climax * 5 + energy * 3;
    drawGlassPetal(ctx, x, y, len, len * 0.62, phase * (1.2 + (i % 3) * 0.35) + i, i % 3 === 0 ? glowB : glowA, rim, 0.48 + climax * 0.34);
  }
};

const drawSolarEclipse: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.48);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.8);
  const r = Math.min(w, h) * (0.24 + Math.sin(phase * 1.3) * 0.015 + climax * 0.03 + energy * 0.025);

  drawLiquidBloom(ctx, cx, cy, r * (2.6 + climax * 0.5), glowB, 0.36 + climax * 0.28);

  // Smooth glass corona lens & rotating solar flare arcs
  drawLiquidOrb(ctx, cx, cy, r, glowA, rim, 0.3 + climax * 0.25, phase * 0.4);
  for (let f = 0; f < 5; f++) {
    const a = phase * (f % 2 === 0 ? 0.65 : -0.45) + (f * Math.PI * 2) / 5;
    drawGlassRing(ctx, cx, cy, r * (1.14 + f * 0.18), r * (1.06 + f * 0.18), a, f % 2 === 0 ? glowB : glowA, rim, 1.5 + climax * 1.4, 0.42 + climax * 0.34, 0, 1.75);
  }

  // Smooth orbiting glowing stars around the corona
  const stars = climax > 0.1 ? 26 : 16;
  for (let i = 0; i < stars; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2) + phase * 0.16;
    const progress = (phase * (0.22 + (i % 4) * 0.05) + i * 0.13) % 1;
    const dist = r * 1.15 + progress * Math.hypot(w, h) * 0.48;
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist;
    drawGlassCapsule(ctx, sx, sy, 14 + progress * (18 + climax * 24), 2.5, ang, i % 2 === 0 ? glowB : glowA, rim, (1 - progress * 0.35) * (0.4 + climax * 0.38));
  }
};

const drawSpotlightConcert: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.44);
  const glowB = hi(c.acc, 0.48);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  // Softly feathered radial volumetric light pools sweeping gently across the stage
  for (let i = 0; i < 4; i++) {
    const sway = Math.sin(phase * (0.95 + i * 0.22) + i * 1.4) * 0.28;
    const lx = w * (0.2 + i * 0.2 + sway * 0.35);
    const ly = h * (0.35 + Math.cos(phase * 0.8 + i) * 0.18);
    drawLiquidBloom(ctx, lx, ly, Math.min(w, h) * (0.42 + climax * 0.14 + energy * 0.08), i % 2 === 0 ? glowA : glowB, 0.22 + climax * 0.18);
  }

  // Floating glowing Liquid Glass lens pearls + soft 4-point stage sparkles
  const orbs = climax > 0.1 ? 22 : 14;
  for (let i = 0; i < orbs; i++) {
    const ox = ((i * 0.14 + phase * 0.07 + Math.sin(phase * 1.1 + i) * 0.04) % 1) * w;
    const oy = (1 - ((phase * (0.14 + (i % 4) * 0.04 + climax * 0.12) + i * 0.19) % 1)) * (h + 60) - 30;
    if (i % 3 === 0) {
      drawSoftLensFlare(ctx, ox, oy, 11 + (i % 3) * 5 + climax * 6, phase * 0.6 + i, glowB, rim, 0.48 + climax * 0.35);
    } else {
      drawLiquidOrb(ctx, ox, oy, 8 + (i % 4) * 5 + climax * 4, i % 2 === 0 ? glowA : glowB, rim, 0.38 + climax * 0.3);
    }
  }
};

const drawCrimsonInferno: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.48);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  // Flowing smooth radiant plasma silk waves at lower canvas
  for (let layer = 0; layer < 3; layer++) {
    const baseY = h * (0.64 + layer * 0.12);
    drawLiquidWave(
      ctx,
      w,
      h,
      (x) => baseY + Math.sin(x * 0.005 + phase * (1.5 + layer * 0.4) + layer * 1.8) * (24 + climax * 32 + energy * 18),
      layer % 2 === 0 ? glowA : glowB,
      rim,
      0.34 + climax * 0.32,
      1.6 + climax * 1.2,
      true,
    );
  }

  // Rising smooth glowing ember droplets & fluid sparks
  const count = climax > 0.08 ? 30 : 18;
  for (let i = 0; i < count; i++) {
    const lane = (i * 0.137) % 1;
    const sway = Math.sin(phase * (1.6 + (i % 3) * 0.5) + i * 2.1) * (26 + climax * 40);
    const progress = 1 - ((phase * (0.24 + (i % 5) * 0.07) + i * 0.11) % 1);
    const x = lane * w + sway;
    const y = progress * (h + 90) - 45;
    drawGlassPetal(ctx, x, y, 14 + climax * 14 + energy * 8, 5 + (i % 3) * 2, Math.atan2(-40, sway) * 0.25, i % 2 === 0 ? glowB : glowA, rim, 0.44 + climax * 0.38);
  }
};

const drawOceanTide: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.38);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  // Silky 68-segment Liquid Glass caustic wave curtains (zero jagged corners!)
  for (let layer = 0; layer < 5; layer++) {
    const baseY = h * (0.38 + layer * 0.12);
    const amp = h * (0.042 + climax * 0.04 + energy * 0.03);
    drawLiquidWave(
      ctx,
      w,
      h,
      (x) =>
        baseY +
        Math.sin(x * (0.0038 + layer * 0.0006) + phase * (1.05 + layer * 0.24) + layer * 1.4) * amp +
        Math.cos(x * 0.0062 - phase * 0.78 + layer) * amp * 0.42,
      layer % 2 === 0 ? glowA : glowB,
      rim,
      0.34 + climax * 0.3,
      1.5 + climax * 1.1,
      true,
    );
  }

  // Rising translucent ocean glass bubbles glowing in the cover hue
  for (let b = 0; b < 10; b++) {
    const bx = ((b * 0.13 + Math.sin(phase * 0.8 + b) * 0.04) % 1) * w;
    const by = (1 - ((phase * (0.14 + (b % 3) * 0.05) + b * 0.17) % 1)) * (h + 60) - 30;
    drawLiquidOrb(ctx, bx, by, 7 + (b % 4) * 5 + climax * 4, b % 2 === 0 ? glowB : glowA, rim, 0.36 + climax * 0.28);
  }
};

const drawGoldenRecord: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(w, h) * 0.46;
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  // Concentric spinning refractive glass turntable halo arcs
  for (let g = 0; g < 6; g++) {
    const r = maxR * (0.34 + g * 0.11);
    const start = phase * (0.65 + g * 0.16) + g * 1.7;
    drawGlassRing(ctx, cx, cy, r, r, 0, g % 2 === 0 ? glowB : glowA, rim, 1.5 + climax * 1.4, 0.36 + climax * 0.32, start, start + Math.PI * (0.72 + climax * 0.5));
  }

  // Flowing warm sunlit glass bokeh orbs
  const orbs = climax > 0.1 ? 14 : 9;
  for (let i = 0; i < orbs; i++) {
    const px = ((i * 0.173 + phase * 0.04 + Math.sin(phase * 0.6 + i) * 0.08) % 1) * w;
    const py = ((i * 0.241 + Math.cos(phase * 0.52 + i * 1.5) * 0.1) % 1) * h;
    drawLiquidOrb(ctx, px, py, 20 + (i % 4) * 14 + climax * 10 + energy * 8, i % 2 === 0 ? glowB : glowA, rim, 0.34 + climax * 0.25);
  }
};

const drawSynthHorizon: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const horizonY = h * 0.56;
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.48);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.8);

  // Smooth glowing Liquid Glass sun sphere + atmospheric halo rings
  const sunR = Math.min(w, h) * (0.2 + Math.sin(phase * 1.3) * 0.012 + climax * 0.035 + energy * 0.025);
  drawLiquidBloom(ctx, w * 0.5, horizonY - sunR * 0.12, sunR * 2.1, glowB, 0.32 + climax * 0.22);
  drawLiquidOrb(ctx, w * 0.5, horizonY - sunR * 0.12, sunR, glowA, rim, 0.38 + climax * 0.26);

  // Soft 4-point twilight star flares above the horizon
  for (let s = 0; s < 10; s++) {
    const sx = ((s * 0.147 + phase * 0.03) % 1) * w;
    const sy = (0.08 + ((s * 0.17) % 0.38)) * h;
    const tw = 0.55 + 0.45 * Math.sin(phase * 2.1 + s * 1.6);
    drawSoftLensFlare(ctx, sx, sy, (8 + (s % 3) * 4) * tw, phase * 0.35 + s, glowB, rim, 0.45 * tw + climax * 0.25);
  }

  // Rolling curved Liquid Glass synth horizon ridges & scrolling glass wave arcs (zero jagged lines!)
  for (let k = 0; k < 4; k++) {
    const t = (k / 4 + phase * 0.42) % 1;
    const eased = t * t;
    const yBase = horizonY + eased * (h - horizonY);
    drawLiquidWave(
      ctx,
      w,
      h,
      (x) => yBase + Math.sin(x * 0.004 + phase * 1.2 + k) * (8 + eased * 18 + energy * 10),
      k % 2 === 0 ? glowA : glowB,
      rim,
      (0.28 + climax * 0.32) * (0.35 + eased * 0.65),
      1.3 + eased * 1.4,
      k === 0,
    );
  }
};

const drawKineticPrism: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(w, h) * 0.54;
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  // Smooth rounded corner Liquid Glass hexagon prisms orbiting gently
  for (let k = 0; k < 3; k++) {
    const r = Math.min(w, h) * (0.28 + k * 0.14) * (1 + energy * 0.09);
    drawRoundedCrystal(ctx, cx, cy, r, 6, phase * (k % 2 === 0 ? 0.65 : -0.52), k % 2 === 0 ? glowB : glowA, rim, 0.36 + climax * 0.34, false);
  }

  // Smooth expanding Liquid Glass shockwave rings
  const rings = climax > 0.08 ? 5 : 3;
  for (let i = 0; i < rings; i++) {
    const t = (phase * 0.46 + i / rings) % 1;
    const r = t * maxR * (0.82 + climax * 0.26);
    drawGlassRing(ctx, cx, cy, r, r, 0, i % 2 === 0 ? glowA : glowB, rim, 1.8 + (1 - t) * (2 + climax * 3), (1 - t) * (0.4 + climax * 0.42 + energy * 0.14));
  }
};

const drawAnimeSpark: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.44);
  const glowB = hi(c.acc, 0.48);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.8);

  for (let r = 0; r < 3; r++) {
    const base = h * (0.22 + r * 0.28);
    const amp = h * (0.06 + climax * 0.08 + energy * 0.045);
    drawLiquidWave(
      ctx,
      w,
      h,
      (x) => base + Math.sin(x * 0.005 + phase * (1.8 + r * 0.5) + r * 2) * amp,
      r % 2 === 0 ? glowA : glowB,
      rim,
      0.36 + climax * 0.32,
      1.6 + climax * 1.5,
    );
  }

  const count = climax > 0.1 ? 20 : 12;
  for (let i = 0; i < count; i++) {
    const px = ((i * 0.147 + phase * (0.09 + (i % 4) * 0.03)) % 1.05 - 0.025) * w;
    const py = ((i * 0.293 + Math.sin(phase * 1.3 + i) * 0.07) % 1) * h;
    const twinkle = 0.5 + 0.5 * Math.abs(Math.sin(phase * 2.5 + i * 1.9));
    const sz = (14 + (i % 4) * 8) * twinkle * (1 + climax * 0.45);
    drawSoftLensFlare(ctx, px, py, sz, phase * 0.75 + i, i % 2 === 0 ? glowB : glowA, rim, (0.42 + climax * 0.42) * twinkle);
  }
};

const drawMonolithBass: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const glowA = hi(c.prim, 0.42);
  const glowB = hi(c.acc, 0.46);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.78);

  // Smooth rounded vertical Liquid Glass equalizer capsules (pill shapes, zero squares!)
  const cols = 20;
  const stepW = w / cols;
  const maxBarH = h * (0.22 + climax * 0.28 + energy * 0.24);
  for (let i = 0; i < cols; i++) {
    const wave = Math.abs(Math.sin(phase * 2.2 + i * 0.48)) * 0.65 + Math.abs(Math.cos(phase * 1.4 - i * 0.26)) * 0.35;
    const bh = 28 + wave * maxBarH;
    const bw = Math.min(18, Math.max(8, stepW * 0.28));
    const x = (i + 0.5) * stepW;
    drawGlassCapsule(ctx, x, cy, bw, bh, 0, i % 2 === 0 ? glowA : glowB, rim, 0.28 + climax * 0.3 + energy * 0.14);
  }

  for (let r = 0; r < 3; r++) {
    const t = (phase * (0.5 + climax * 0.3) + r / 3) % 1;
    const rad = t * Math.hypot(w, h) * 0.56;
    drawGlassRing(ctx, cx, cy, rad, rad, 0, r % 2 === 0 ? glowA : glowB, rim, 1.8 + climax * 1.4, (1 - t) * (0.34 + climax * 0.38 + energy * 0.14));
  }
};

const drawNordicFrost: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const glowA = hi(c.prim, 0.44);
  const glowB = hi(c.acc, 0.48);
  const rim = hi(mixVec3(c.prim, c.acc, 0.5), 0.82);

  // Flowing translucent Liquid Glass Aurora curtains across upper stage
  for (let b = 0; b < 3; b++) {
    const y0 = h * (0.2 + b * 0.2);
    const amp = h * (0.07 + climax * 0.075 + energy * 0.04);
    drawLiquidWave(
      ctx,
      w,
      h,
      (x) => y0 + Math.sin(x * 0.0042 + phase * (1.1 + b * 0.36) + b) * amp,
      b % 2 === 0 ? glowA : glowB,
      rim,
      0.34 + climax * 0.28,
      2 + climax * 1.4,
      b === 0,
    );
  }

  // Floating rounded hexagonal frosted glass frost-crystals & luminous frost pearls
  const crystals = climax > 0.1 ? 20 : 12;
  for (let i = 0; i < crystals; i++) {
    const cx = (((i * 0.13 + Math.sin(phase * 0.6 + i) * 0.06) % 1.1 + 1.1) % 1.1 - 0.05) * w;
    const cy = ((phase * (0.14 + (i % 3) * 0.04) + i * 0.17) % 1) * h;
    const rad = 11 + (i % 4) * 6 + climax * 5;
    if (i % 2 === 0) {
      drawRoundedCrystal(ctx, cx, cy, rad, 6, phase * 0.75 + i, i % 4 === 0 ? glowB : glowA, rim, 0.4 + climax * 0.34);
    } else {
      drawLiquidOrb(ctx, cx, cy, rad * 0.65, glowB, rim, 0.38 + climax * 0.3);
    }
  }
};

const EFFECT_RENDERERS: Record<SongThemePresetId, EffectDraw> = {
  vice_hurricane: drawViceHurricane,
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
 * so themes always match the cover art rather than jarring random colors.
 */
export function resolveThemeColors(
  spec: SongThemeSpec,
  artColors: EffectColors,
  overridePalette?: SongThemePalette,
): EffectColors {
  const hint = overridePalette ?? spec.palette;
  // Blend at most 14% mood tint onto the extracted cover colors so the cover palette always dominates.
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
 * 60fps Canvas Liquid Glass overlay synchronized with `climaxRef` (Best Part)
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

    let width = 1280;
    let height = 720;
    let phase = 0.6;
    let smoothClimax = climaxRef.current ?? 0;
    let frame = 0;
    let last = performance.now();

    const resize = (cssW: number, cssH: number) => {
      const cap = MAX_BACKING_DIM / Math.max(cssW, cssH, MAX_BACKING_DIM);
      const scale = Math.min(window.devicePixelRatio || 1, 1) * cap;
      width = Math.max(1, Math.round(cssW * scale));
      height = Math.max(1, Math.round(cssH * scale));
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
          background: `radial-gradient(ellipse at 50% 50%, rgb(0 0 0 / 0.04) 0%, ${rgbCss(colors.deep, 0.22)} 100%)`,
        }}
      />
    </div>
  );
}
