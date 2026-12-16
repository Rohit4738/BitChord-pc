import { useEffect, useRef } from 'react';
import { mixVec3, rgbCss, type Vec3 } from '@/lib/meshPalette';
import { useReducedMotion } from './reducedMotion';
import type { SongThemePalette, SongThemePresetId, SongThemeSpec } from './songThemes';

export interface EffectColors {
  deep: Vec3;
  prim: Vec3;
  acc: Vec3;
}

const FRAME_MS = 1000 / 30;
const MAX_BACKING_DIM = 960;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function rgba(c: Vec3, a: number): string {
  return `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  rot: number,
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = rot + (i * Math.PI) / points;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawPolygon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, sides: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawPalmSilhouette(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  trunkH: number,
  bend: number,
  scale: number,
  sway: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  const tipX = bx + bend + sway * 16;
  const tipY = by - trunkH;
  ctx.lineWidth = Math.max(4, 11 * scale);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.quadraticCurveTo(bx + bend * 0.45, by - trunkH * 0.55, tipX, tipY);
  ctx.stroke();

  const fronds = [-2.5, -1.7, -0.8, 0.15, 0.95, 1.85, 2.55];
  for (const baseAng of fronds) {
    const ang = baseAng + sway * 0.08;
    const len = (72 + Math.abs(Math.cos(baseAng)) * 42) * scale;
    const fx = tipX + Math.cos(ang) * len;
    const fy = tipY + Math.sin(ang) * len * 0.65 + len * 0.25;
    ctx.lineWidth = Math.max(2, 4.5 * scale);
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.quadraticCurveTo(tipX + Math.cos(ang) * len * 0.55, tipY + Math.sin(ang) * len * 0.2, fx, fy);
    ctx.stroke();
  }
  ctx.restore();
}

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
  const pulse = energy * 0.35 + climax * 0.65;
  const cx = w * 0.5;
  const horizonY = h * 0.68;

  // Sunset Vice sun bars behind horizon
  ctx.save();
  const sunR = Math.min(w, h) * (0.21 + climax * 0.04);
  const sunY = horizonY - sunR * 0.12;
  const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sunGrad.addColorStop(0, rgba(c.acc, 0.46 + climax * 0.28));
  sunGrad.addColorStop(0.55, rgba(c.prim, 0.44 + climax * 0.28));
  sunGrad.addColorStop(1, rgba(c.deep, 0.05));
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(cx, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();
  // Horizon cut stripes across lower sun
  ctx.fillStyle = rgba(c.deep, 0.65);
  for (let s = 0; s < 5; s++) {
    const sy = sunY + sunR * (0.1 + s * 0.16);
    ctx.fillRect(cx - sunR, sy, sunR * 2, 3 + s * 2.2);
  }
  ctx.restore();

  // Spinning Hurricane spiral arms centered calmly, whipping fast during Best Part
  ctx.save();
  const arms = 5;
  const spiralR = Math.hypot(w, h) * 0.48;
  for (let a = 0; a < arms; a++) {
    ctx.beginPath();
    const baseTheta = phase * 0.7 + (a * Math.PI * 2) / arms;
    for (let step = 0; step <= 26; step++) {
      const t = step / 26;
      const r = t * spiralR;
      const theta = baseTheta + t * (2.6 + climax * 1.4);
      const x = cx + Math.cos(theta) * r;
      const y = h * 0.48 + Math.sin(theta) * r * 0.65;
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(a % 2 === 0 ? c.prim : c.acc, 0.16 + climax * 0.34);
    ctx.lineWidth = 2.2 + climax * 2.8;
    ctx.stroke();
  }
  ctx.restore();

  // Swaying neon-lit Vice palm tree silhouettes at corners
  const sway = Math.sin(phase * (1.2 + climax * 1.5)) * (0.6 + climax * 1.2);
  const scale = Math.min(w, h) / 720;
  drawPalmSilhouette(ctx, w * 0.05, h + 12, h * 0.46, w * 0.05, scale, sway, rgba(c.deep, 0.84));
  drawPalmSilhouette(ctx, w * 0.95, h + 12, h * 0.52, -w * 0.06, scale * 1.05, -sway, rgba(c.deep, 0.84));

  // Diagonal GTAVI glass raindrops & wind streaks
  ctx.save();
  const drops = climax > 0.1 ? 46 : 22;
  for (let i = 0; i < drops; i++) {
    const t = (phase * (0.45 + (i % 5) * 0.12) + i * 0.17) % 1;
    const x = (((i * 0.193) % 1.15) - 0.1 + t * 0.18) * w;
    const y = t * (h + 100) - 50;
    const len = 18 + pulse * 36;
    ctx.strokeStyle = rgba(i % 3 === 0 ? c.acc : c.prim, 0.24 + climax * 0.38);
    ctx.lineWidth = 1.6 + (i % 2) * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len * 0.35, y + len);
    ctx.stroke();
  }
  ctx.restore();
};

const drawPhantomSlash: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const diag = Math.hypot(w, h);
  const pulse = energy * 0.35 + climax * 0.65;

  // Bold Persona 5 Ben-Day comic halftone grid
  ctx.save();
  const spacing = Math.max(26, Math.round(diag * 0.03));
  const driftX = (phase * 24) % spacing;
  const driftY = (phase * 16) % spacing;
  ctx.fillStyle = rgba(c.acc, 0.08 + climax * 0.12);
  for (let y = -spacing; y < h + spacing; y += spacing) {
    for (let x = -spacing; x < w + spacing; x += spacing) {
      const distNorm = Math.hypot(x + driftX - w * 0.5, y + driftY - h * 0.5) / (diag * 0.58);
      const radius = Math.max(1.2, (1.15 - Math.min(1, distNorm) * 0.6) * (2.6 + climax * 2.2));
      ctx.beginPath();
      ctx.arc(x + driftX, y + driftY, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Sharp Persona stars
  ctx.save();
  for (let i = 0; i < 9; i++) {
    const seed = i * 1.73;
    const sx = ((seed * 0.618 + phase * (0.06 + (i % 3) * 0.02)) % 1.2 - 0.1) * w;
    const sy = (0.14 + ((seed * 1.31) % 0.72) + 0.06 * Math.sin(phase * 0.9 + i)) * h;
    const r = (22 + (i % 4) * 16) * (1 + climax * 0.45 + energy * 0.18);
    drawStar(ctx, sx, sy, r, r * 0.4, 5, phase * (i % 2 === 0 ? 0.65 : -0.65) + seed);
    ctx.strokeStyle = rgba(i % 2 === 0 ? c.prim : c.acc, 0.28 + climax * 0.4);
    ctx.lineWidth = 2.2 + climax * 1.8;
    ctx.stroke();
    if (i % 2 === 0) {
      ctx.fillStyle = rgba(c.prim, 0.12 + climax * 0.22);
      ctx.fill();
    }
  }
  ctx.restore();

  // Fast jagged diagonal P5 cut-in ribbons
  const slashCount = climax > 0.05 ? 7 : 3;
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(-0.34);
  for (let i = 0; i < slashCount; i++) {
    const speed = (i % 2 === 0 ? 1 : -1.25) * (140 + i * 38);
    const span = diag * 1.35;
    const rawOffset = ((phase * speed + i * 230) % span) - span * 0.5;
    const bandY = (i - slashCount * 0.5) * (h * 0.13);
    const len = diag * (0.52 + climax * 0.48);
    const thickness = (8 + (i % 3) * 9) * (0.6 + climax * 1.15 + energy * 0.3);

    ctx.beginPath();
    ctx.moveTo(rawOffset - len * 0.5, bandY - thickness * 0.25);
    ctx.lineTo(rawOffset + len * 0.5, bandY - thickness);
    ctx.lineTo(rawOffset + len * 0.4, bandY + thickness * 0.6);
    ctx.closePath();

    ctx.fillStyle = i % 3 === 0 ? rgba(c.acc, 0.16 + pulse * 0.28) : rgba(c.prim, 0.28 + pulse * 0.36);
    ctx.fill();
  }
  ctx.restore();
};

const drawVelvetArcana: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  const cx = w * 0.5;
  const cy = h * 0.5;
  const baseR = Math.min(w, h) * (0.34 + energy * 0.05);
  for (let ring = 0; ring < 4; ring++) {
    const r = baseR * (0.52 + ring * 0.28);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.setLineDash([16 + ring * 10, 14 + ring * 8]);
    ctx.lineDashOffset = -phase * (42 + ring * 26) * (ring % 2 === 0 ? 1 : -1);
    ctx.strokeStyle = rgba(ring === 2 ? c.acc : c.prim, 0.24 + climax * 0.34);
    ctx.lineWidth = 2 + climax * 1.6;
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Rotating Dark Hour clock hands
  for (let hand = 0; hand < 2; hand++) {
    const a = phase * (hand === 0 ? 0.25 : 1.1) * (1 + climax * 1.5);
    const len = baseR * (hand === 0 ? 0.72 : 1.05);
    ctx.strokeStyle = rgba(c.acc, 0.22 + climax * 0.35);
    ctx.lineWidth = hand === 0 ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();
  }

  for (let i = 0; i < 18; i++) {
    const x = ((i * 0.071 + 0.04 + Math.sin(phase * 0.45 + i) * 0.025) % 1) * w;
    const progress = 1 - ((phase * (0.16 + (i % 4) * 0.05) + i * 0.19) % 1);
    const y = progress * (h + 120) - 60;
    const sz = 12 + (i % 5) * 10 + climax * 12;
    drawPolygon(ctx, x, y, sz, 4, phase * 0.7 + i);
    ctx.fillStyle = rgba(i % 4 === 0 ? c.acc : c.prim, 0.18 + climax * 0.26);
    ctx.fill();
  }
  ctx.restore();
};

const drawCyberGlitch: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  // Horizontal RGB holographic glitch scan slices
  const slices = climax > 0.08 ? 16 : 7;
  for (let i = 0; i < slices; i++) {
    const tick = Math.floor(phase * (climax > 0.08 ? 9 : 3) + i * 3.1);
    const pseudo = Math.abs(Math.sin(tick * 12.9898 + i * 78.233));
    const y = ((i * 0.141 + pseudo * 0.18 + phase * 0.12) % 1) * h;
    const bh = 2 + (pseudo * (climax > 0.08 ? 18 : 7));
    const bw = w * (0.16 + pseudo * (0.35 + climax * 0.35));
    const bx = ((pseudo * 1.7 + phase * 0.22) % 1) * (w - bw * 0.5);

    ctx.fillStyle = rgba(c.prim, 0.16 + climax * 0.28 + energy * 0.12);
    ctx.fillRect(bx, y, bw, bh);
    ctx.fillStyle = rgba(c.acc, 0.14 + climax * 0.26);
    ctx.fillRect(bx + 6 * (1 + climax * 2), y + 1.5, bw * 0.85, bh * 0.7);
  }

  // Matrix / Telemetry data ticks along edges
  const cols = 12;
  for (let i = 0; i < cols; i++) {
    const x = ((i + 0.5) / cols) * w;
    const y = ((phase * (0.28 + (i % 3) * 0.1) + i * 0.31) % 1) * h;
    const barH = 18 + climax * 48;
    ctx.fillStyle = rgba(i % 2 === 0 ? c.prim : c.acc, 0.22 + climax * 0.34);
    ctx.fillRect(x, y, 2.2, barH);
  }
  ctx.restore();
};

const drawRainNoir: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  // Distant blurred city streetlamp bokeh
  for (let i = 0; i < 10; i++) {
    const bx = ((i * 0.137 + 0.05) % 1) * w;
    const by = h * (0.42 + ((i * 0.29) % 0.48));
    const r = 44 + (i % 3) * 28 + energy * 12;
    const grad = ctx.createRadialGradient(bx, by, 0, bx, by, r);
    grad.addColorStop(0, rgba(i % 2 === 0 ? c.acc : c.prim, 0.2 + climax * 0.16));
    grad.addColorStop(1, rgba(c.deep, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Diagonal shimmering rain streaks
  const drops = climax > 0.08 ? 85 : 45;
  for (let i = 0; i < drops; i++) {
    const t = (phase * (0.55 + (i % 5) * 0.14) + i * 0.113) % 1;
    const x = (((i * 0.083) % 1.15) - 0.15 + t * 0.22) * w;
    const y = t * (h + 120) - 60;
    const len = 26 + (i % 4) * 14 + climax * 32;
    ctx.strokeStyle = rgba(i % 5 === 0 ? c.acc : c.prim, 0.22 + climax * 0.32);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len * 0.24, y + len);
    ctx.stroke();
  }

  // Subtle lightning sheet pulse on Best Part
  const flash = climax > 0.2 ? Math.max(0, Math.sin(phase * 5.2)) ** 8 : 0;
  if (flash > 0.05) {
    ctx.fillStyle = rgba(c.acc, flash * 0.16 * climax);
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
};

const drawSakuraDrift: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  // Warm floating fireflies / lanterns
  for (let i = 0; i < 12; i++) {
    const lx = ((i * 0.19 + Math.sin(phase * 0.3 + i) * 0.05) % 1) * w;
    const ly = h * (0.2 + ((i * 0.23) % 0.65)) + Math.cos(phase * 0.5 + i) * 18;
    const gr = 14 + (i % 3) * 10 + climax * 10;
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, gr);
    g.addColorStop(0, rgba(c.acc, 0.34 + climax * 0.28));
    g.addColorStop(1, rgba(c.acc, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Swirling cherry blossom petals
  const petals = climax > 0.08 ? 38 : 20;
  for (let i = 0; i < petals; i++) {
    const t = (phase * (0.14 + (i % 4) * 0.045) + i * 0.13) % 1;
    const x = (((i * 0.11 + t * 0.45 + Math.sin(phase + i) * 0.06) % 1.2) - 0.1) * w;
    const y = (((i * 0.17 + t) % 1.15) - 0.05) * h;
    const sz = 6 + (i % 4) * 3.5 + climax * 3 + energy * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(phase * (1.2 + (i % 3) * 0.4) + i);
    ctx.scale(1, 0.55 + 0.35 * Math.sin(phase * 2 + i));
    ctx.beginPath();
    ctx.ellipse(0, 0, sz, sz * 0.65, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba(i % 4 === 0 ? c.acc : c.prim, 0.38 + climax * 0.38);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
};

const drawSolarEclipse: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = Math.min(w, h) * (0.2 + climax * 0.03 + energy * 0.02);

  // Corona halo
  const halo = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * (2.1 + climax * 0.6));
  halo.addColorStop(0, rgba(c.acc, 0.52 + climax * 0.35));
  halo.addColorStop(0.28, rgba(c.prim, 0.36 + climax * 0.3));
  halo.addColorStop(1, rgba(c.deep, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 2.7, 0, Math.PI * 2);
  ctx.fill();

  // Eclipsing obsidian core
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
  ctx.fillStyle = rgba(c.deep, 0.94);
  ctx.fill();
  ctx.strokeStyle = rgba(c.acc, 0.42 + climax * 0.45);
  ctx.lineWidth = 2.5 + climax * 2;
  ctx.stroke();

  // Warp-speed orbital star streaks radiating outward
  const stars = climax > 0.1 ? 52 : 30;
  for (let i = 0; i < stars; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2) + phase * 0.05;
    const progress = (phase * (0.12 + (i % 4) * 0.04) + i * 0.13) % 1;
    const dist = r * 1.05 + progress * Math.hypot(w, h) * 0.5;
    const streak = 6 + progress * (18 + climax * 55);
    ctx.strokeStyle = rgba(i % 2 === 0 ? c.acc : c.prim, (0.25 + climax * 0.45) * (1 - progress * 0.3));
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist);
    ctx.lineTo(cx + Math.cos(ang) * (dist + streak), cy + Math.sin(ang) * (dist + streak));
    ctx.stroke();
  }
  ctx.restore();
};

const drawSpotlightConcert: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  // Sweeping arena volumetric spotlight beams from top corners
  const beams = 5;
  for (let i = 0; i < beams; i++) {
    const originX = (w * (i + 0.5)) / beams;
    const sweep = Math.sin(phase * (0.9 + i * 0.22) + i) * (0.38 + climax * 0.28);
    const len = h * 1.45;
    const halfSpread = 0.08 + climax * 0.06;
    ctx.beginPath();
    ctx.moveTo(originX, -20);
    ctx.lineTo(originX + Math.sin(sweep - halfSpread) * len, Math.cos(sweep - halfSpread) * len);
    ctx.lineTo(originX + Math.sin(sweep + halfSpread) * len, Math.cos(sweep + halfSpread) * len);
    ctx.closePath();
    ctx.fillStyle = rgba(i % 2 === 0 ? c.prim : c.acc, 0.09 + climax * 0.14 + energy * 0.05);
    ctx.fill();
  }

  // Arena dust & burst confetti during Best Part
  const specks = climax > 0.1 ? 36 : 16;
  for (let i = 0; i < specks; i++) {
    const sx = ((i * 0.13 + phase * 0.04) % 1) * w;
    const sy = ((i * 0.21 + phase * (0.1 + climax * 0.18)) % 1) * h;
    const sz = 2.5 + (i % 4) * 1.8 + climax * 2;
    ctx.fillStyle = rgba(i % 2 === 0 ? c.prim : c.acc, 0.28 + climax * 0.45);
    ctx.fillRect(sx, sy, sz, sz * (climax > 0.15 ? 1.8 : 1));
  }
  ctx.restore();
};

const drawCrimsonInferno: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  // Roaring molten embers shooting upward
  const count = climax > 0.08 ? 55 : 24;
  for (let i = 0; i < count; i++) {
    const lane = (i * 0.137) % 1;
    const sway = Math.sin(phase * (2.1 + (i % 3) * 0.6) + i * 2.1) * (28 + climax * 48);
    const progress = 1 - ((phase * (0.24 + (i % 5) * 0.08) + i * 0.11) % 1);
    const x = lane * w + sway;
    const y = progress * (h + 90) - 45;
    const streak = 10 + climax * 38 + energy * 14;
    ctx.strokeStyle = rgba(i % 3 === 0 ? c.acc : c.prim, 0.34 + climax * 0.46);
    ctx.lineWidth = 2 + (i % 3);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - sway * 0.16, y + streak);
    ctx.stroke();
  }

  // Jagged electric storm lightning bolt arcs on chorus peaks
  if (climax > 0.12) {
    const boltPhase = Math.floor(phase * 7);
    for (let b = 0; b < 2; b++) {
      let lx = w * (b === 0 ? 0.22 : 0.78) + Math.sin(boltPhase + b) * 90;
      let ly = 0;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      for (let seg = 1; seg <= 7; seg++) {
        lx += Math.sin(boltPhase * 19.3 + seg * 7.1 + b) * 65;
        ly = (seg / 7) * h;
        ctx.lineTo(lx, ly);
      }
      ctx.strokeStyle = rgba(c.acc, climax * 0.45);
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }
  ctx.restore();
};

const drawOceanTide: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  // Layered glowing ocean caustic waves
  for (let layer = 0; layer < 5; layer++) {
    ctx.beginPath();
    const baseY = h * (0.36 + layer * 0.13);
    const amp = h * (0.045 + climax * 0.05 + energy * 0.03);
    ctx.moveTo(0, h);
    ctx.lineTo(0, baseY);
    for (let x = 0; x <= w; x += Math.max(20, w / 30)) {
      const y =
        baseY +
        Math.sin(x * (0.004 + layer * 0.0008) + phase * (1.1 + layer * 0.25) + layer) * amp +
        Math.cos(x * 0.007 - phase * 0.8) * amp * 0.4;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = rgba(layer % 2 === 0 ? c.prim : c.acc, 0.09 + climax * 0.12);
    ctx.fill();
    ctx.strokeStyle = rgba(c.acc, 0.22 + climax * 0.28);
    ctx.lineWidth = 1.6 + climax * 1.4;
    ctx.stroke();
  }
  ctx.restore();
};

const drawGoldenRecord: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.46;

  // Warm vinyl turntable grooves spinning calmly
  for (let g = 0; g < 6; g++) {
    const r = maxR * (0.36 + g * 0.11);
    const start = phase * (0.45 + g * 0.12) + g * 1.7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + Math.PI * (0.65 + climax * 0.55));
    ctx.strokeStyle = rgba(g % 2 === 0 ? c.acc : c.prim, 0.22 + climax * 0.34);
    ctx.lineWidth = 2 + climax * 1.6;
    ctx.stroke();
  }

  // Soft sunlit dust bokeh drifting softly
  const orbs = climax > 0.1 ? 18 : 11;
  for (let i = 0; i < orbs; i++) {
    const px = ((i * 0.173 + Math.sin(phase * 0.32 + i) * 0.07) % 1) * w;
    const py = ((i * 0.241 + Math.cos(phase * 0.27 + i * 1.5) * 0.08) % 1) * h;
    const r = (34 + (i % 4) * 26) * (1 + climax * 0.3 + energy * 0.12);
    const gr = ctx.createRadialGradient(px, py, 0, px, py, r);
    gr.addColorStop(0, rgba(i % 2 === 0 ? c.acc : c.prim, 0.22 + climax * 0.24));
    gr.addColorStop(1, rgba(c.prim, 0));
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

const drawSynthHorizon: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const horizonY = h * 0.56;
  ctx.save();
  const sunR = Math.min(w, h) * (0.21 + climax * 0.04 + energy * 0.02);
  const sunGrad = ctx.createRadialGradient(w * 0.5, horizonY - sunR * 0.2, 0, w * 0.5, horizonY, sunR * 1.7);
  sunGrad.addColorStop(0, rgba(c.acc, 0.38 + climax * 0.3));
  sunGrad.addColorStop(0.55, rgba(c.prim, 0.32 + climax * 0.25));
  sunGrad.addColorStop(1, rgba(c.deep, 0));
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(w * 0.5, horizonY, sunR * 1.7, 0, Math.PI * 2);
  ctx.fill();

  // Wireframe mountain peaks silhouette on horizon
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  const peaks = 14;
  for (let i = 0; i <= peaks; i++) {
    const mx = (i / peaks) * w;
    const mh = Math.abs(Math.sin(i * 1.9 + 0.7)) * h * (0.1 + climax * 0.03);
    ctx.lineTo(mx, horizonY - mh);
  }
  ctx.lineTo(w, horizonY);
  ctx.closePath();
  ctx.fillStyle = rgba(c.deep, 0.8);
  ctx.fill();
  ctx.strokeStyle = rgba(c.acc, 0.4 + climax * 0.4);
  ctx.lineWidth = 2;
  ctx.stroke();

  // Outrun perspective laser grid
  ctx.strokeStyle = rgba(c.prim, 0.3 + climax * 0.4);
  ctx.lineWidth = 1.3 + climax;
  const vanishX = w * 0.5;
  for (let i = -14; i <= 14; i++) {
    const spread = i / 14;
    ctx.beginPath();
    ctx.moveTo(vanishX + spread * w * 0.09, horizonY);
    ctx.lineTo(vanishX + spread * w * 1.45, h);
    ctx.stroke();
  }
  for (let i = 0; i < 11; i++) {
    const t = (i / 11 + phase * 0.48) % 1;
    const eased = t * t;
    const y = horizonY + eased * (h - horizonY);
    ctx.strokeStyle = rgba(c.acc, (0.28 + climax * 0.42) * (0.3 + eased * 0.7));
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
};

const drawKineticPrism: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(w, h) * 0.55;
  ctx.save();

  // Nested orbiting wireframe crystals
  for (let k = 0; k < 3; k++) {
    const r = Math.min(w, h) * (0.24 + k * 0.14) * (1 + energy * 0.08);
    drawPolygon(ctx, cx, cy, r, 6, phase * (k % 2 === 0 ? 0.55 : -0.45));
    ctx.strokeStyle = rgba(k % 2 === 0 ? c.acc : c.prim, 0.26 + climax * 0.36);
    ctx.lineWidth = 2 + climax * 1.5;
    ctx.stroke();
  }

  // Shockwave rings
  const rings = climax > 0.08 ? 6 : 3;
  for (let i = 0; i < rings; i++) {
    const t = (phase * 0.38 + i / rings) % 1;
    const r = t * maxR * (0.78 + climax * 0.3);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(i % 2 === 0 ? c.prim : c.acc, (1 - t) * (0.28 + climax * 0.46 + energy * 0.14));
    ctx.lineWidth = 2 + (1 - t) * (2.5 + climax * 4.5);
    ctx.stroke();
  }
  ctx.restore();
};

const drawAnimeSpark: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    const base = h * (0.22 + r * 0.28);
    const amp = h * (0.06 + climax * 0.09 + energy * 0.04);
    for (let x = 0; x <= w; x += Math.max(20, w / 30)) {
      const y = base + Math.sin(x * 0.0055 + phase * (1.8 + r * 0.55) + r * 2) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(r % 2 === 0 ? c.prim : c.acc, 0.28 + climax * 0.38);
    ctx.lineWidth = 2.6 + climax * 2.8;
    ctx.stroke();
  }

  const count = climax > 0.1 ? 30 : 16;
  for (let i = 0; i < count; i++) {
    const px = ((i * 0.147 + phase * (0.06 + (i % 4) * 0.025)) % 1.05 - 0.025) * w;
    const py = ((i * 0.293 + Math.sin(phase * 1.15 + i) * 0.06) % 1) * h;
    const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(phase * 2.5 + i * 1.9));
    const sz = (10 + (i % 4) * 8) * twinkle * (1 + climax * 0.55);
    drawStar(ctx, px, py, sz, sz * 0.24, 4, phase * 0.7 + i);
    ctx.fillStyle = rgba(i % 3 === 0 ? c.acc : c.prim, (0.3 + climax * 0.48) * twinkle);
    ctx.fill();
  }
  ctx.restore();
};

const drawMonolithBass: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  const cx = w * 0.5;
  const cy = h * 0.5;
  const bars = 28;
  const stepW = w / bars;
  const maxBarH = h * (0.18 + climax * 0.28 + energy * 0.22);

  for (let i = 0; i < bars; i++) {
    const wave =
      Math.abs(Math.sin(phase * 2.1 + i * 0.44)) * 0.65 +
      Math.abs(Math.cos(phase * 1.35 - i * 0.25)) * 0.35;
    const bh = 12 + wave * maxBarH;
    const x = i * stepW + stepW * 0.25;
    ctx.fillStyle = rgba(i % 3 === 0 ? c.prim : c.acc, 0.18 + climax * 0.3);
    ctx.fillRect(x, cy - bh * 0.5, Math.max(3, stepW * 0.44), bh);
  }

  if (climax > 0.08) {
    for (let r = 0; r < 2; r++) {
      const t = (phase * 0.7 + r * 0.5) % 1;
      const rad = t * Math.min(w, h) * 0.7;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(r === 0 ? c.prim : c.acc, (1 - t) * climax * 0.52);
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.restore();
};

const drawNordicFrost: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  // Soft Arctic Aurora curtains across upper canvas
  for (let b = 0; b < 3; b++) {
    ctx.beginPath();
    const y0 = h * (0.22 + b * 0.18);
    const amp = h * (0.06 + climax * 0.07 + energy * 0.03);
    for (let x = 0; x <= w; x += Math.max(24, w / 28)) {
      const y = y0 + Math.sin(x * 0.004 + phase * (0.9 + b * 0.35) + b) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(b % 2 === 0 ? c.prim : c.acc, 0.2 + climax * 0.26);
    ctx.lineWidth = 30 + climax * 26;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Rotating crystalline hexagons drifting calmly
  const crystals = climax > 0.1 ? 26 : 15;
  for (let i = 0; i < crystals; i++) {
    const cx = (((i * 0.13 + Math.sin(phase * 0.4 + i) * 0.04) % 1) * w);
    const cy = ((phase * (0.08 + (i % 3) * 0.03) + i * 0.17) % 1) * h;
    const rad = 7 + (i % 4) * 5 + climax * 5;
    drawPolygon(ctx, cx, cy, rad, 6, phase * 0.5 + i);
    ctx.strokeStyle = rgba(c.acc, 0.3 + climax * 0.4);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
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

export function resolveThemeColors(
  spec: SongThemeSpec,
  artColors: EffectColors,
  overridePalette?: SongThemePalette,
): EffectColors {
  const target = overridePalette ?? spec.palette;
  if (!target) return artColors;
  const blend = overridePalette ? 0.15 : spec.artBlend;
  return {
    deep: mixVec3(target.deep, artColors.deep, blend),
    prim: mixVec3(target.prim, artColors.prim, blend),
    acc: mixVec3(target.acc, artColors.acc, blend),
  };
}

/**
 * Hardware-friendly 30fps Canvas kinetic overlay synchronized with `climaxRef` (Best Part)
 * and live audio RMS energy, with radial vignette contrast behind text.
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
    let phase = 0;
    let smoothClimax = climaxRef.current ?? 0;
    let frame = 0;
    let timer = 0;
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

      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const targetClimax = climaxRef.current ?? 0;
      smoothClimax = lerp(smoothClimax, targetClimax, cur.playing ? Math.min(1, dt * 3.5) : 0.08);
      if (cur.playing && !cur.reduced) {
        const speed = lerp(cur.spec.baseSpeed, cur.spec.climaxSpeed, smoothClimax);
        phase += dt * speed;
      }

      const cssW = parent?.clientWidth || window.innerWidth;
      const cssH = parent?.clientHeight || window.innerHeight;
      ctx.clearRect(0, 0, cssW, cssH);

      const resolved = resolveThemeColors(cur.spec, cur.colors, cur.overridePalette);
      const energy = energyRef?.current ?? 0;
      EFFECT_RENDERERS[cur.spec.id](ctx, cssW, cssH, phase, smoothClimax, energy, resolved);

      if (cur.playing && !cur.reduced && !document.hidden) {
        timer = window.setTimeout(
          () => {
            timer = 0;
            if (!document.hidden) frame = requestAnimationFrame(drawFrame);
          },
          Math.max(0, now + FRAME_MS - 4 - performance.now()),
        );
      }
    };

    const wake = () => {
      if (!frame && !timer && !document.hidden && stateRef.current.active) {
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
      clearTimeout(timer);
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
          background: `radial-gradient(ellipse at 50% 50%, rgb(0 0 0 / 0.14) 0%, ${rgbCss(colors.deep, 0.36)} 100%)`,
        }}
      />
    </div>
  );
}
