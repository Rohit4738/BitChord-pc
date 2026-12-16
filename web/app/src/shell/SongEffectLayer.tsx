import { useEffect, useRef } from 'react';
import { mixVec3, rgbCss, type Vec3 } from '@/lib/meshPalette';
import { useReducedMotion } from './reducedMotion';
import type { SongThemePresetId, SongThemeSpec } from './songThemes';

export interface EffectColors {
  deep: Vec3;
  prim: Vec3;
  acc: Vec3;
}

const FRAME_MS = 1000 / 30;
const MAX_BACKING_DIM = 1440;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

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

type EffectDraw = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  phase: number,
  climax: number,
  energy: number,
  c: EffectColors,
) => void;

const drawPhantomSlash: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const diag = Math.hypot(w, h);
  const pulse = energy * 0.35 + climax * 0.65;

  // Ben-Day halftone comic grid scrolling slowly on a diagonal
  ctx.save();
  const spacing = Math.max(28, Math.round(diag * 0.032));
  const driftX = (phase * 18) % spacing;
  const driftY = (phase * 12) % spacing;
  ctx.fillStyle = rgba(c.acc, 0.035 + climax * 0.055);
  for (let y = -spacing; y < h + spacing; y += spacing) {
    for (let x = -spacing; x < w + spacing; x += spacing) {
      const distNorm = Math.hypot(x + driftX - w * 0.5, y + driftY - h * 0.5) / (diag * 0.6);
      const radius = Math.max(0.8, (1.1 - Math.min(1, distNorm) * 0.65) * (1.8 + climax * 1.4));
      ctx.beginPath();
      ctx.arc(x + driftX, y + driftY, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Floating P5 rebel stars in the background
  ctx.save();
  for (let i = 0; i < 8; i++) {
    const seed = i * 1.73;
    const sx = ((seed * 0.618 + phase * (0.04 + (i % 3) * 0.015)) % 1.2 - 0.1) * w;
    const sy = ((0.18 + ((seed * 1.31) % 0.68)) + 0.05 * Math.sin(phase * 0.8 + i)) * h;
    const r = (18 + (i % 4) * 14) * (1 + climax * 0.4 + energy * 0.18);
    drawStar(ctx, sx, sy, r, r * 0.42, 5, phase * (i % 2 === 0 ? 0.45 : -0.45) + seed);
    ctx.strokeStyle = rgba(i % 2 === 0 ? c.prim : c.acc, 0.14 + climax * 0.22);
    ctx.lineWidth = 1.6 + climax * 1.4;
    ctx.stroke();
    if (climax > 0.25 && i % 3 === 0) {
      ctx.fillStyle = rgba(c.prim, climax * 0.12);
      ctx.fill();
    }
  }
  ctx.restore();

  // Kinetic diagonal comic slashes that tear across rapidly at the Best Part
  const slashCount = climax > 0.05 ? 6 : 2;
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(-0.34);
  for (let i = 0; i < slashCount; i++) {
    const speed = (i % 2 === 0 ? 1 : -1.25) * (110 + i * 35);
    const span = diag * 1.3;
    const rawOffset = ((phase * speed + i * 240) % span) - span * 0.5;
    const bandY = (i - slashCount * 0.5) * (h * 0.14);
    const len = diag * (0.48 + climax * 0.45);
    const thickness = (6 + (i % 3) * 7) * (0.45 + climax * 1.15 + energy * 0.3);

    ctx.beginPath();
    ctx.moveTo(rawOffset - len * 0.5, bandY - thickness * 0.2);
    ctx.lineTo(rawOffset + len * 0.5, bandY - thickness);
    ctx.lineTo(rawOffset + len * 0.42, bandY + thickness * 0.55);
    ctx.closePath();

    ctx.fillStyle = i % 3 === 0 ? rgba(c.acc, 0.06 + pulse * 0.16) : rgba(c.prim, 0.12 + pulse * 0.26);
    ctx.fill();
  }
  ctx.restore();

  if (climax > 0.08) {
    // High-contrast kinetic speed lines framing the edges during the chorus drop
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const y = (((i * 0.137 + phase * 0.32) % 1) * h);
      const lineLen = w * (0.14 + climax * 0.22);
      const x = side > 0 ? 0 : w - lineLen;
      ctx.fillStyle = rgba(i % 4 === 0 ? c.acc : c.prim, climax * (0.12 + energy * 0.12));
      ctx.fillRect(x, y, lineLen, 1.5 + (i % 2));
    }
    ctx.restore();
  }
};

const drawVelvetArcana: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  // Concentric arcane timepiece rings
  ctx.save();
  const cx = w * 0.5;
  const cy = h * 0.5;
  const baseR = Math.min(w, h) * (0.32 + energy * 0.04);
  for (let ring = 0; ring < 3; ring++) {
    const r = baseR * (0.65 + ring * 0.34);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.setLineDash([12 + ring * 10, 16 + ring * 8]);
    ctx.lineDashOffset = -phase * (36 + ring * 24) * (ring % 2 === 0 ? 1 : -1);
    ctx.strokeStyle = rgba(ring === 2 ? c.acc : c.prim, 0.12 + climax * 0.22);
    ctx.lineWidth = 1.4 + climax * 1.2;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Rising sapphire prism shards
  ctx.save();
  for (let i = 0; i < 16; i++) {
    const x = ((i * 0.071 + 0.04 + Math.sin(phase * 0.4 + i) * 0.025) % 1) * w;
    const progress = (1 - ((phase * (0.14 + (i % 4) * 0.05) + i * 0.19) % 1));
    const y = progress * (h + 120) - 60;
    const sz = 10 + (i % 5) * 9 + climax * 10;
    drawPolygon(ctx, x, y, sz, 4, phase * 0.6 + i);
    ctx.fillStyle = rgba(i % 4 === 0 ? c.acc : c.prim, 0.08 + climax * 0.16);
    ctx.fill();
  }
  ctx.restore();
};

const drawSynthGrid: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const horizonY = h * 0.56;

  // Horizon retro synth aura
  ctx.save();
  const sunR = Math.min(w, h) * (0.19 + climax * 0.04 + energy * 0.02);
  const sunGrad = ctx.createRadialGradient(w * 0.5, horizonY - sunR * 0.15, 0, w * 0.5, horizonY, sunR * 1.8);
  sunGrad.addColorStop(0, rgba(c.prim, 0.24 + climax * 0.22));
  sunGrad.addColorStop(0.55, rgba(c.acc, 0.1 + climax * 0.12));
  sunGrad.addColorStop(1, rgba(c.deep, 0));
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, horizonY - sunR * 2, w, sunR * 2.5);

  // Perspective wireframe grid
  ctx.strokeStyle = rgba(c.acc, 0.18 + climax * 0.28);
  ctx.lineWidth = 1 + climax * 0.9;
  const vanishX = w * 0.5;
  const rays = 14;
  for (let i = -rays; i <= rays; i++) {
    const spread = i / rays;
    ctx.beginPath();
    ctx.moveTo(vanishX + spread * w * 0.09, horizonY);
    ctx.lineTo(vanishX + spread * w * 1.45, h);
    ctx.stroke();
  }

  // Scrolling horizontal grid lines
  const rows = 11;
  for (let i = 0; i < rows; i++) {
    const t = ((i / rows) + (phase * 0.42)) % 1;
    const eased = t * t;
    const y = horizonY + eased * (h - horizonY);
    ctx.strokeStyle = rgba(c.prim, (0.14 + climax * 0.32) * (0.3 + eased * 0.7));
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Overdrive laser streaks on Best Part
  if (climax > 0.08) {
    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const t = ((phase * 0.95 + i * 0.17) % 1);
      const sx = vanishX + side * (w * 0.08 + t * w * 0.65);
      const sy = horizonY + (i % 3 - 1) * 18 + side * (t * h * 0.12);
      ctx.strokeStyle = rgba(i % 2 === 0 ? c.acc : c.prim, climax * (1 - t) * 0.45);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - side * 55 * climax, sy);
      ctx.stroke();
    }
  }
  ctx.restore();
};

const drawKineticPrism: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(w, h) * 0.55;

  // Expanding beat shockwave rings
  ctx.save();
  const rings = climax > 0.08 ? 6 : 3;
  for (let i = 0; i < rings; i++) {
    const t = (phase * 0.35 + i / rings) % 1;
    const r = t * maxR * (0.75 + climax * 0.3);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(i % 2 === 0 ? c.prim : c.acc, (1 - t) * (0.16 + climax * 0.34 + energy * 0.12));
    ctx.lineWidth = 1.5 + (1 - t) * (2 + climax * 4);
    ctx.stroke();
  }

  // Sweeping angular light beams
  const beams = climax > 0.1 ? 8 : 4;
  for (let i = 0; i < beams; i++) {
    const angle = phase * (i % 2 === 0 ? 0.55 : -0.45) + (i * Math.PI * 2) / beams;
    const spread = 0.06 + climax * 0.08;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle - spread) * maxR, cy + Math.sin(angle - spread) * maxR);
    ctx.lineTo(cx + Math.cos(angle + spread) * maxR, cy + Math.sin(angle + spread) * maxR);
    ctx.closePath();
    ctx.fillStyle = rgba(i % 2 === 0 ? c.prim : c.acc, 0.035 + climax * 0.075);
    ctx.fill();
  }
  ctx.restore();
};

const drawAnimeSpark: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  // Twin neon synth ribbons looping across screen
  ctx.save();
  for (let r = 0; r < 2; r++) {
    ctx.beginPath();
    const base = h * (r === 0 ? 0.32 : 0.68);
    const amp = h * (0.06 + climax * 0.08 + energy * 0.04);
    for (let x = 0; x <= w; x += Math.max(24, w / 28)) {
      const y = base + Math.sin(x * 0.005 + phase * (1.8 + r * 0.5) + r * 2) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(r === 0 ? c.prim : c.acc, 0.14 + climax * 0.22);
    ctx.lineWidth = 2 + climax * 2.5;
    ctx.stroke();
  }

  // Twinkling 4-point idol sparkles
  const count = climax > 0.1 ? 26 : 14;
  for (let i = 0; i < count; i++) {
    const px = ((i * 0.147 + phase * (0.05 + (i % 4) * 0.02)) % 1.05 - 0.025) * w;
    const py = ((i * 0.293 + Math.sin(phase * 1.1 + i) * 0.06) % 1) * h;
    const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(phase * 2.4 + i * 1.9));
    const sz = (8 + (i % 4) * 7) * twinkle * (1 + climax * 0.55);
    drawStar(ctx, px, py, sz, sz * 0.24, 4, phase * 0.6 + i);
    ctx.fillStyle = rgba(i % 3 === 0 ? c.acc : c.prim, (0.16 + climax * 0.34) * twinkle);
    ctx.fill();
  }
  ctx.restore();
};

const drawCosmicAurora: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  // Drifting starfield
  ctx.save();
  const stars = climax > 0.1 ? 42 : 26;
  for (let i = 0; i < stars; i++) {
    const angle = (i * 2.399) % (Math.PI * 2);
    const speed = 0.08 + (i % 5) * 0.035;
    const radial = ((phase * speed + i * 0.13) % 1);
    const cx = w * 0.5 + Math.cos(angle) * radial * w * 0.65;
    const cy = h * 0.5 + Math.sin(angle) * radial * h * 0.65;
    const len = climax > 0.15 ? 4 + radial * 24 * climax : 2;
    ctx.strokeStyle = rgba(i % 2 === 0 ? c.acc : c.prim, (0.14 + climax * 0.35) * (1 - radial * 0.4));
    ctx.lineWidth = 1.2 + (i % 2) * 0.7;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - Math.cos(angle) * len, cy - Math.sin(angle) * len);
    ctx.stroke();
  }

  // Flowing undulating aurora ribbon waves
  const bands = 3;
  for (let b = 0; b < bands; b++) {
    ctx.beginPath();
    const y0 = h * (0.28 + b * 0.22);
    const amp = h * (0.07 + climax * 0.06 + energy * 0.03);
    for (let x = 0; x <= w; x += Math.max(24, w / 26)) {
      const y = y0 + Math.sin(x * 0.004 + phase * (0.9 + b * 0.35) + b) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(b % 2 === 0 ? c.prim : c.acc, 0.1 + climax * 0.16);
    ctx.lineWidth = 28 + climax * 24;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
};

const drawEmberStorm: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  const count = climax > 0.1 ? 42 : 20;
  for (let i = 0; i < count; i++) {
    const lane = (i * 0.137) % 1;
    const sway = Math.sin(phase * (1.8 + (i % 3) * 0.5) + i * 2.1) * (24 + climax * 38);
    const progress = 1 - ((phase * (0.18 + (i % 5) * 0.07) + i * 0.11) % 1);
    const x = lane * w + sway;
    const y = progress * (h + 80) - 40;
    const streak = 6 + climax * 26 + energy * 10;

    ctx.strokeStyle = rgba(i % 3 === 0 ? c.acc : c.prim, 0.18 + climax * 0.42);
    ctx.lineWidth = 1.6 + (i % 3) * 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - sway * 0.14, y + streak);
    ctx.stroke();
  }
  ctx.restore();
};

const drawMonolithPulse: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  const cx = w * 0.5;
  const cy = h * 0.5;
  const bars = 24;
  const stepW = w / bars;
  const maxBarH = h * (0.14 + climax * 0.24 + energy * 0.18);

  // Sleek reflective monolith equalizer horizon
  for (let i = 0; i < bars; i++) {
    const wave = Math.abs(Math.sin(phase * 1.9 + i * 0.42)) * 0.65 + Math.abs(Math.cos(phase * 1.2 - i * 0.23)) * 0.35;
    const bh = 8 + wave * maxBarH;
    const x = i * stepW + stepW * 0.25;
    ctx.fillStyle = rgba(i % 4 === 0 ? c.prim : c.acc, 0.08 + climax * 0.16);
    ctx.fillRect(x, cy - bh * 0.5, Math.max(2, stepW * 0.42), bh);
  }

  if (climax > 0.08) {
    // Sub-bass horizon pulse ring
    const t = (phase * 0.65) % 1;
    const r = t * Math.min(w, h) * 0.65;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(c.prim, (1 - t) * climax * 0.38);
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();
};

const drawAmberVinyl: EffectDraw = (ctx, w, h, phase, climax, energy, c) => {
  ctx.save();
  // Warm out-of-focus bokeh circles
  const orbs = climax > 0.1 ? 16 : 10;
  for (let i = 0; i < orbs; i++) {
    const px = ((i * 0.173 + Math.sin(phase * 0.32 + i) * 0.07) % 1) * w;
    const py = ((i * 0.241 + Math.cos(phase * 0.27 + i * 1.5) * 0.08) % 1) * h;
    const r = (36 + (i % 4) * 28) * (1 + climax * 0.28 + energy * 0.12);
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, rgba(i % 2 === 0 ? c.acc : c.prim, 0.11 + climax * 0.14));
    g.addColorStop(1, rgba(c.prim, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle rotating vinyl groove arc centered calmly
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.42;
  for (let g = 0; g < 3; g++) {
    const r = maxR * (0.58 + g * 0.18);
    const start = phase * (0.45 + g * 0.15) + g * 2.1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + Math.PI * (0.55 + climax * 0.35));
    ctx.strokeStyle = rgba(c.acc, 0.08 + climax * 0.18);
    ctx.lineWidth = 1.5 + climax * 1.2;
    ctx.stroke();
  }
  ctx.restore();
};

const EFFECT_RENDERERS: Record<SongThemePresetId, EffectDraw> = {
  p5_phantom: drawPhantomSlash,
  p3_velvet: drawVelvetArcana,
  synth_grid: drawSynthGrid,
  kinetic_prism: drawKineticPrism,
  anime_spark: drawAnimeSpark,
  cosmic_aurora: drawCosmicAurora,
  ember_storm: drawEmberStorm,
  monolith_pulse: drawMonolithPulse,
  amber_vinyl: drawAmberVinyl,
};

export function resolveThemeColors(spec: SongThemeSpec, artColors: EffectColors): EffectColors {
  if (!spec.palette) return artColors;
  return {
    deep: mixVec3(spec.palette.deep, artColors.deep, spec.artBlend),
    prim: mixVec3(spec.palette.prim, artColors.prim, spec.artBlend),
    acc: mixVec3(spec.palette.acc, artColors.acc, spec.artBlend),
  };
}

/**
 * Hardware-friendly 30fps Canvas kinetic overlay synchronized with `climaxLevelRef` (Best Part)
 * and live audio RMS energy, maintaining lyric legibility via a soft contrast mask.
 */
export function SongEffectLayer({
  spec,
  colors,
  playing,
  active,
  climaxRef,
  energyRef,
}: {
  spec: SongThemeSpec;
  colors: EffectColors;
  playing: boolean;
  active: boolean;
  climaxRef: React.RefObject<number>;
  energyRef?: React.RefObject<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const stateRef = useRef({ spec, colors, playing, active, reduced });
  stateRef.current = { spec, colors, playing, active, reduced };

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
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * cap;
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

      const resolved = resolveThemeColors(cur.spec, cur.colors);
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
    };
  }, [active, playing, reduced, spec.id, climaxRef, energyRef]);

  if (!active) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-1 overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} className="size-full opacity-90" />
      {/* Protect lyric & text contrast during bright climax streaks */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse at 50% 50%, transparent 25%, ${rgbCss(colors.deep, 0.34)} 100%)`,
        }}
      />
    </div>
  );
}
