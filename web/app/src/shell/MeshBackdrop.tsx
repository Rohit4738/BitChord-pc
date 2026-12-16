import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { artworkAtPixels } from '@/lib/artwork';
import {
  cachedBackdropTrio,
  cachedMeshPalette,
  FALLBACK_TRIO,
  GRID,
  loadBackdropTrio,
  mixVec3,
  rgbCss,
  trioFromCells,
  type BackdropTrio,
} from '@/lib/meshPalette';
import { useReducedMotion } from './reducedMotion';
import { resolveThemeColors } from './SongEffectLayer';
import type { SongThemePalette, SongThemePresetId, SongThemeSpec } from './songThemes';

const FRAME_MS = 1000 / 30;
const FADE_MS = 1400;
const MAX_BACKING_DIM = 960;

const BLACK_SPACE_TRIO: BackdropTrio = {
  deep: [0.008, 0.005, 0.02],
  prim: [0.36, 0.12, 0.68],
  acc: [0.64, 0.24, 0.88],
};

function themeShaderStyle(id: SongThemePresetId | undefined): number {
  switch (id) {
    case 'vice_hurricane':
      return 1;
    case 'p5_phantom':
    case 'crimson_inferno':
    case 'monolith_bass':
      return 2;
    case 'ocean_tide':
    case 'nordic_frost':
    case 'sakura_drift':
      return 3;
    case 'solar_eclipse':
    case 'p3_velvet':
    case 'synth_horizon':
      return 4;
    case 'rain_noir':
    case 'golden_record':
    case 'spotlight_concert':
      return 5;
    case 'cyber_glitch':
    case 'kinetic_prism':
    case 'anime_spark':
      return 6;
    default:
      return 0;
  }
}

function backdropTrioForTheme(
  trio: BackdropTrio,
  spec: SongThemeSpec | null,
  overridePalette?: SongThemePalette,
): BackdropTrio {
  if (!spec) return trio;
  if (spec.id === 'vice_hurricane') {
    const resolved = resolveThemeColors(spec, trio, overridePalette);
    return {
      deep: BLACK_SPACE_TRIO.deep,
      prim: mixVec3(BLACK_SPACE_TRIO.prim, resolved.prim, 0.35),
      acc: mixVec3(BLACK_SPACE_TRIO.acc, resolved.acc, 0.42),
    };
  }
  return resolveThemeColors(spec, trio, overridePalette);
}

/** Static multi-stop CSS gradient matching the Apple TV trio while the pill expands. */
function cssBaseGradient(trio: BackdropTrio): string {
  return [
    `radial-gradient(circle at 22% 28%, ${rgbCss(trio.prim, 0.85)} 0%, transparent 65%)`,
    `radial-gradient(circle at 78% 72%, ${rgbCss(trio.acc, 0.58)} 0%, transparent 62%)`,
    `linear-gradient(${rgbCss(trio.deep, 1)}, ${rgbCss(trio.deep, 1)})`,
  ].join(', ');
}

const VERTEX = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAGMENT = `
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform float uStyle;
uniform float uClimax;
uniform float uEnergy;
uniform vec3 uDeep;
uniform vec3 uPrim;
uniform vec3 uAcc;
uniform vec4 uOrbit;
uniform vec2 uRot;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 a = fract(p.xyx * vec3(123.34, 234.34, 345.65));
  a += dot(a, a + 34.45);
  return fract(vec2(a.x * a.y, a.y * a.z));
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

vec2 rotVec(vec2 cs, vec2 v) {
  return vec2(cs.x * v.x - cs.y * v.y, cs.y * v.x + cs.x * v.y);
}

// Analytical sub-pixel pinpoint star layer (zero blurry blobs or polygon artifacts).
float starGrid(vec2 uv, float scale, float t, float seedOffset) {
  vec2 st = uv * scale;
  vec2 id = floor(st);
  vec2 gv = fract(st) - 0.5;
  vec2 rnd = hash22(id + seedOffset);
  vec2 pos = (rnd - 0.5) * 0.72;
  float d = length(gv - pos);
  float size = mix(0.012, 0.042, pow(rnd.x, 3.0));
  float twinkle = 0.55 + 0.45 * sin(t * (1.8 + rnd.y * 2.6) + rnd.x * 6.2831);
  float core = 1.0 - smoothstep(0.0, size, d);
  float halo = exp(-d * 48.0) * 0.35;
  return (core + halo) * twinkle * step(0.42, rnd.y);
}

// Seamless 360-degree radial hyperspace warp streaks for Best Part time-warp.
float warpStreaks(vec2 p, float t, float climax) {
  float r = length(p);
  float ang = atan(p.y, p.x);
  float sector = (ang / 6.28318530718 + 0.5) * 112.0;
  float laneId = floor(mod(sector, 112.0));
  float laneFx = fract(sector) - 0.5;
  float h = hash21(vec2(laneId, 17.3));
  float h2 = hash21(vec2(laneId, 53.7));

  float radialLog = log(max(r, 0.018)) * (2.6 - climax * 0.8) - t * (1.6 + climax * 4.4) * (0.7 + h2 * 0.7) + h * 12.0;
  float segPos = fract(radialLog);
  float segId = floor(radialLog);
  float segHash = hash21(vec2(laneId, segId));

  float streakLen = mix(0.18, 0.78, climax);
  float along = smoothstep(1.0 - streakLen, 0.96, segPos) * (1.0 - smoothstep(0.96, 1.0, segPos));
  float width = 1.0 - smoothstep(0.0, 0.28 + climax * 0.14, abs(laneFx));
  float centerMask = smoothstep(0.03, 0.24, r);
  return along * width * centerMask * step(0.42, segHash);
}

vec3 baseSilkMesh(vec2 p, float t) {
  vec2 warp = vec2(
    fbm(p * 1.4 + vec2(t * 0.06, -t * 0.04)),
    fbm(p * 1.4 + vec2(-t * 0.05, t * 0.07) + 4.3)
  ) - 0.5;
  vec2 wp = p + warp * 0.22;

  vec2 d1 = wp - uOrbit.xy;
  vec2 d2 = wp - uOrbit.zw;
  vec2 d3 = wp + uOrbit.xy * 0.65;
  float pool1 = exp(-dot(d1, d1) * 1.35);
  float pool2 = exp(-dot(d2, d2) * 1.65);
  float pool3 = exp(-dot(d3, d3) * 1.15);

  vec3 color = uDeep;
  color = mix(color, uPrim, clamp(pool1 * 0.76 + pool3 * 0.32, 0.0, 0.86));
  color = mix(color, uAcc * 0.88, clamp(pool2 * 0.46, 0.0, 0.56));

  vec2 rp = rotVec(uRot, wp);
  float curve = 0.17 * sin(rp.x * 1.85 + t * 0.22) + 0.07 * cos(rp.x * 1.1 - t * 0.16);
  float dist = rp.y - curve;
  float halo = exp(-dist * dist * 6.5);
  float core = exp(-dist * dist * 22.0);
  vec3 lineTint = mix(uPrim, uAcc, 0.68);
  color = mix(color, lineTint, halo * 0.4);
  color += lineTint * (core * 0.22);
  return color;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  uv.y = 1.0 - uv.y;
  float aspect = clamp(uRes.x / max(uRes.y, 1.0), 0.7, 2.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  float t = uTime;
  vec3 color = vec3(0.0);

  if (uStyle > 0.5 && uStyle < 1.5) {
    // Style 1: Vice Cosmos — Obsidian all-black space, drifting Vice purple nebulae,
    // crisp parallax starfield, and seamless polar space time-warp on Best Part.
    vec3 abyss = vec3(0.005, 0.004, 0.014);
    vec3 viceViolet = mix(uPrim, vec3(0.48, 0.14, 0.92), 0.55);
    vec3 viceMagenta = mix(uAcc, vec3(0.76, 0.22, 0.96), 0.55);

    vec2 q = vec2(fbm(p * 1.3 + t * 0.045), fbm(p * 1.3 - t * 0.038 + 3.1));
    float neb1 = fbm(p * 1.65 + q * 1.4 + vec2(t * 0.03, -t * 0.02));
    float neb2 = fbm(p * 2.4 - q * 1.1 + vec2(-t * 0.04, t * 0.03));

    float radialMask = 1.0 - smoothstep(0.08, 1.25, length(p));
    color = abyss;
    color += viceViolet * pow(neb1, 2.2) * (0.28 + uClimax * 0.28 + uEnergy * 0.08) * (0.45 + 0.55 * radialMask);
    color += viceMagenta * pow(neb2, 2.8) * (0.18 + uClimax * 0.24) * radialMask;

    // Fine 3-depth analytical stars (cross-fades smoothly into Best Part time-warp)
    float drift = t * (0.018 + uClimax * 0.04);
    float starsA = starGrid(p + vec2(drift * 0.35, drift * 0.15), 9.5, t, 1.0);
    float starsB = starGrid(p + vec2(-drift * 0.22, drift * 0.28), 15.0, t * 1.2, 19.0);
    float starsC = starGrid(p + vec2(drift * 0.12, -drift * 0.18), 23.0, t * 1.4, 47.0);
    float calmWeight = 1.0 - smoothstep(0.15, 0.78, uClimax);

    vec3 starTintA = mix(vec3(0.95, 0.94, 1.0), viceMagenta, 0.35);
    vec3 starTintB = mix(vec3(0.9, 0.88, 1.0), viceViolet, 0.45);
    color += starTintA * starsA * (0.85 * calmWeight + 0.25);
    color += starTintB * (starsB * 0.72 + starsC * 0.55) * calmWeight;

    // Best Part Space Time-Warp Streaks & Cosmic Tunnel Horizon
    if (uClimax > 0.01) {
      float w1 = warpStreaks(p, t, uClimax);
      float w2 = warpStreaks(rotVec(vec2(0.96, 0.28), p) * 1.18, t * 1.22 + 3.7, uClimax);
      vec3 warpColor = mix(viceMagenta, vec3(0.96, 0.93, 1.0), 0.55);
      color += warpColor * w1 * uClimax * 1.25;
      color += viceViolet * w2 * uClimax * 0.95;

      // Subtle purple hyperspace core depth glow
      float tunnel = exp(-length(p) * 3.4) * uClimax;
      color += viceViolet * tunnel * 0.22;
    }
  } else if (uStyle > 1.5 && uStyle < 2.5) {
    // Style 2: Velvet Noir — Cinema chiaroscuro diagonal volumetric light shafts & rising haze.
    vec3 base = uDeep * 0.42;
    vec2 beamDir = normalize(vec2(0.76, 0.65));
    vec2 ortho = vec2(-beamDir.y, beamDir.x);
    float beamCoord = dot(p, beamDir);
    float crossCoord = dot(p, ortho);

    float n = fbm(vec2(crossCoord * 2.2 - t * 0.18, beamCoord * 0.9 + t * 0.08));
    float n2 = fbm(p * 2.1 - vec2(0.0, t * (0.22 + uClimax * 0.35)));
    float shaft = pow(clamp(sin(crossCoord * 3.8 + n * 2.6 - t * 0.24) * 0.5 + 0.5, 0.0, 1.0), 2.8);
    float falloff = 1.0 - smoothstep(-0.3, 1.1, beamCoord);

    color = base;
    color += uPrim * shaft * falloff * (0.48 + uClimax * 0.35 + uEnergy * 0.12);
    color += uAcc * pow(n2, 2.4) * (1.0 - smoothstep(-0.55, 0.65, p.y)) * (0.42 + uClimax * 0.36);
  } else if (uStyle > 2.5 && uStyle < 3.5) {
    // Style 3: Borealis & Mist — Domain-warped nocturnal aurora curtains & atmospheric depth.
    vec3 night = mix(uDeep * 0.55, vec3(0.015, 0.025, 0.05), 0.35);
    float shift = fbm(vec2(p.x * 1.9 + t * 0.11, p.y * 0.6 - t * 0.06));
    float curtain1 = exp(-pow((p.y + 0.08 - (shift - 0.5) * 0.55), 2.0) * 14.0);
    float curtain2 = exp(-pow((p.y - 0.14 + (fbm(p * 2.3 - t * 0.09) - 0.5) * 0.5), 2.0) * 11.0);
    float shimmer = fbm(vec2(p.x * 5.2 + t * 0.22, p.y * 1.4));

    color = night;
    color += uPrim * curtain1 * (0.45 + shimmer * 0.65) * (0.72 + uClimax * 0.45);
    color += uAcc * curtain2 * (0.4 + (1.0 - shimmer) * 0.6) * (0.58 + uClimax * 0.45 + uEnergy * 0.14);
    color += mix(uPrim, uAcc, 0.5) * 0.08 * starGrid(p + vec2(t * 0.008, 0.0), 14.0, t, 7.0);
  } else if (uStyle > 3.5 && uStyle < 4.5) {
    // Style 4: Eclipse Horizon — Obsidian void, organic FBM solar corona & pinpoint starfield.
    vec3 abyss = mix(uDeep * 0.28, vec3(0.012, 0.012, 0.024), 0.5);
    float r = length(p);
    float rad0 = 0.27 + uEnergy * 0.02 + uClimax * 0.03;
    float flareNoise = fbm(p * 3.4 + vec2(t * 0.12, -t * 0.09));
    float ringDist = abs(r - rad0 + (flareNoise - 0.5) * 0.05);
    float corona = exp(-ringDist * (16.0 - uClimax * 5.0)) * smoothstep(rad0 * 0.72, rad0 * 1.02, r);
    float outerBloom = exp(-max(0.0, r - rad0) * 3.2) * (0.35 + uClimax * 0.35);

    color = abyss;
    color += mix(uPrim, uAcc, flareNoise) * outerBloom * 0.55;
    color += mix(uAcc, vec3(1.0, 0.96, 0.9), 0.35) * corona * (0.72 + uClimax * 0.45);
    color += mix(uAcc, vec3(1.0), 0.65) * starGrid(p, 12.0, t, 31.0) * smoothstep(rad0, rad0 + 0.18, r) * 0.75;
  } else if (uStyle > 4.5 && uStyle < 5.5) {
    // Style 5: Cinema Lens Haze — Moody A24 depth-of-field studio bokeh & anamorphic sweep.
    vec3 colorBase = baseSilkMesh(p, t * 0.85) * 0.78;
    float drift = t * 0.12;
    float flare = exp(-abs(p.y * 0.9 - 0.08 * sin(p.x * 2.0 + t * 0.25)) * (8.5 - uClimax * 2.5));
    float dust = fbm(p * 3.6 + vec2(drift, -drift * 0.6));
    color = colorBase;
    color += mix(uPrim, uAcc, dust) * flare * (0.28 + uClimax * 0.32 + uEnergy * 0.12);
    color += uAcc * pow(dust, 3.2) * (0.24 + uClimax * 0.22);
  } else if (uStyle >= 5.5) {
    // Style 6: Optical Prism Caustics — Smooth continuous interference refraction field.
    vec3 bg = mix(uDeep * 0.58, baseSilkMesh(p, t), 0.48);
    vec2 w1 = p * 2.3 + vec2(fbm(p * 1.8 + t * 0.14), fbm(p * 1.8 - t * 0.12 + 5.2));
    float c1 = 1.0 - abs(sin(w1.x * 2.6 + w1.y * 2.1 + t * (0.45 + uClimax * 0.55)));
    float c2 = 1.0 - abs(cos(w1.x * 2.1 - w1.y * 2.8 - t * (0.38 + uClimax * 0.48)));
    float caustic = pow(clamp(c1 * c2, 0.0, 1.0), 3.6);

    color = bg;
    color += mix(uPrim, uAcc, 0.5 + 0.5 * sin(w1.x + t * 0.2)) * caustic * (0.65 + uClimax * 0.55 + uEnergy * 0.18);
  } else {
    // Style 0: Standard Apple TV Silk Mesh
    color = baseSilkMesh(p, t);
  }

  // Filmic luminance protection so lyrics & controls stay effortlessly legible.
  color = clamp(color, 0.0, 1.0);
  if (uStyle < 0.5 || uStyle > 1.5) {
    color = mix(color, color * color * (3.0 - 2.0 * color), 0.18);
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    if (luma > 0.42) {
      float target = 0.42 + (luma - 0.42) * 0.26;
      color *= target / luma;
    }
    float vig = 1.0 - 0.26 * dot(uv - 0.5, uv - 0.5) * 2.2;
    color *= clamp(vig, 0.66, 1.0);
  } else {
    // Subtle dark vignette for Vice Cosmos without brightening pitch-black edges.
    float vig = 1.0 - 0.18 * dot(uv - 0.5, uv - 0.5) * 2.0;
    color *= clamp(vig, 0.78, 1.0);
  }

  // Ultra-fine 35mm micro film grain eliminates gradient banding cleanly.
  float grain = (hash21(gl_FragCoord.xy + fract(t * 17.3) * 100.0) - 0.5) * 0.018;
  color = clamp(color + grain, 0.0, 1.0);

  gl_FragColor = vec4(color, 1.0);
}`;

interface ShaderRenderer {
  isWebGL: boolean;
  draw: (
    seconds: number,
    trioA: BackdropTrio,
    trioB: BackdropTrio,
    mixK: number,
    style: number,
    climax: number,
    energy: number,
  ) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

function webglRenderer(canvas: HTMLCanvasElement): ShaderRenderer | null {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const compile = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vertex || !fragment) return null;

  const program = gl.createProgram()!;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, 'uRes');
  const uTime = gl.getUniformLocation(program, 'uTime');
  const uStyle = gl.getUniformLocation(program, 'uStyle');
  const uClimax = gl.getUniformLocation(program, 'uClimax');
  const uEnergy = gl.getUniformLocation(program, 'uEnergy');
  const uDeep = gl.getUniformLocation(program, 'uDeep');
  const uPrim = gl.getUniformLocation(program, 'uPrim');
  const uAcc = gl.getUniformLocation(program, 'uAcc');
  const uOrbit = gl.getUniformLocation(program, 'uOrbit');
  const uRot = gl.getUniformLocation(program, 'uRot');

  let width = 1280;
  let height = 720;

  const resize = (cssW: number, cssH: number) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const cap = MAX_BACKING_DIM / Math.max(cssW * dpr, cssH * dpr, MAX_BACKING_DIM);
    const scale = dpr * cap;
    width = Math.max(1, Math.round(cssW * scale));
    height = Math.max(1, Math.round(cssH * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
  };
  resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);

  return {
    isWebGL: true,
    draw(seconds, trioA, trioB, mixK, style, climax, energy) {
      const deep = mixK > 0.001 ? mixVec3(trioA.deep, trioB.deep, mixK) : trioA.deep;
      const prim = mixK > 0.001 ? mixVec3(trioA.prim, trioB.prim, mixK) : trioA.prim;
      const acc = mixK > 0.001 ? mixVec3(trioA.acc, trioB.acc, mixK) : trioA.acc;

      const energyBoost = Math.min(1, climax * 0.85 + energy * 0.3);
      const motion = seconds * (0.22 + energyBoost * 0.42);
      const angle = -0.24 + (0.2 + energyBoost * 0.16) * Math.sin(motion * 0.72);
      const amp = 1 + energyBoost * 0.32;

      gl.uniform2f(uRes, width, height);
      gl.uniform1f(uTime, seconds * (1.25 + climax * 1.4));
      gl.uniform1f(uStyle, style);
      gl.uniform1f(uClimax, climax);
      gl.uniform1f(uEnergy, energy);
      gl.uniform3f(uDeep, deep[0], deep[1], deep[2]);
      gl.uniform3f(
        uPrim,
        Math.min(1, prim[0] * (1 + energyBoost * 0.18)),
        Math.min(1, prim[1] * (1 + energyBoost * 0.18)),
        Math.min(1, prim[2] * (1 + energyBoost * 0.18)),
      );
      gl.uniform3f(
        uAcc,
        Math.min(1, acc[0] * (1 + energyBoost * 0.14)),
        Math.min(1, acc[1] * (1 + energyBoost * 0.14)),
        Math.min(1, acc[2] * (1 + energyBoost * 0.14)),
      );
      gl.uniform4f(
        uOrbit,
        -0.38 + 0.24 * amp * Math.sin(motion * 0.85),
        -0.16 + 0.19 * amp * Math.cos(motion * 0.68),
        0.4 + 0.22 * amp * Math.cos(motion * 0.76),
        0.15 + 0.2 * amp * Math.sin(motion * 0.62),
      );
      gl.uniform2f(uRot, Math.cos(angle), Math.sin(angle));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    resize,
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    },
  };
}

function canvasRenderer(canvas: HTMLCanvasElement): ShaderRenderer | null {
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return null;
  const sw = 64;
  const sh = 40;
  canvas.width = sw;
  canvas.height = sh;
  return {
    isWebGL: false,
    draw(seconds, trioA, trioB, mixK) {
      const deep = mixK > 0.001 ? mixVec3(trioA.deep, trioB.deep, mixK) : trioA.deep;
      const prim = mixK > 0.001 ? mixVec3(trioA.prim, trioB.prim, mixK) : trioA.prim;
      const acc = mixK > 0.001 ? mixVec3(trioA.acc, trioB.acc, mixK) : trioA.acc;
      context.fillStyle = rgbCss(deep, 1);
      context.fillRect(0, 0, sw, sh);
      const count = GRID * GRID;
      const side = Math.max(sw, sh);
      for (let i = 0; i < count; i++) {
        const col = i % GRID;
        const row = Math.floor(i / GRID);
        const cx = ((col + 0.5) / GRID + 0.18 * Math.sin(seconds * 0.24 + i)) * sw;
        const cy = ((row + 0.5) / GRID + 0.18 * Math.cos(seconds * 0.19 + i)) * sh;
        const tint = (col + row) % 2 === 0 ? prim : acc;
        const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, 0.7 * side);
        gradient.addColorStop(0, rgbCss(tint, 0.85));
        gradient.addColorStop(1, rgbCss(tint, 0));
        context.fillStyle = gradient;
        context.fillRect(0, 0, sw, sh);
      }
    },
    resize() {},
    dispose() {},
  };
}

interface SharedShader {
  canvas: HTMLCanvasElement;
  renderer: ShaderRenderer;
  seconds: number;
  smoothClimax: number;
  lastWidth: number;
  lastHeight: number;
}

/** Kept alive across mounts so the shader only compiles once per tab. */
let shared: SharedShader | null = null;

function ensureSharedShader(): SharedShader | null {
  if (shared) return shared;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.className = 'absolute inset-0 size-full';
  const w = Math.max(1, window.innerWidth || 1280);
  const h = Math.max(1, window.innerHeight || 720);
  const renderer = webglRenderer(canvas) ?? canvasRenderer(canvas);
  if (!renderer) return null;
  renderer.resize(w, h);
  shared = { canvas, renderer, seconds: 0, smoothClimax: 0, lastWidth: w, lastHeight: h };
  return shared;
}

/** Pre-caches only the tiny cover trio before full-screen opens; WebGL allocates lazily on mount. */
export function warmMeshBackdrop(artworkUrl?: string | null): void {
  if (!artworkUrl) return;
  const run = () => {
    void loadBackdropTrio(artworkUrl).catch(() => undefined);
  };
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(run, { timeout: 600 });
  } else {
    setTimeout(run, 120);
  }
}

function initialTrioFor(artworkUrl: string | null): BackdropTrio {
  return cachedBackdropTrio(artworkUrl) ?? trioFromCells(cachedMeshPalette(artworkUrl));
}

/**
 * The full-screen player's background: a lightweight CSS gradient while the
 * pill expands, then a cinematic GPU WebGL shader driven by cover art colours
 * and song-theme atmospheres (including obsidian purple space time-warp).
 */
export function MeshBackdrop({
  artworkUrl,
  playing,
  active = true,
  paused = false,
  variant = 'simple',
  themeSpec = null,
  themeOverridePalette,
  climaxRef,
  energyRef,
}: {
  artworkUrl: string | null;
  playing: boolean;
  /** Activates the WebGL shader and fades it in (defer until after expand settles). */
  active?: boolean;
  paused?: boolean;
  /** 'simple' (default animated WebGL colour mesh) or 'glassy' (full-bleed blurred album cover + frosted scrim). */
  variant?: 'simple' | 'glassy';
  /** Active custom song/genre theme preset driving atmospheric WebGL shader & artwork harmony. */
  themeSpec?: SongThemeSpec | null;
  /** Optional curated per-song palette hint. */
  themeOverridePalette?: SongThemePalette;
  /** Ref holding normalized 0..1 Best Part climax level for smooth GPU speed-up / warp. */
  climaxRef?: React.RefObject<number>;
  /** Ref holding live normalized 0..1 audio RMS pulse. */
  energyRef?: React.RefObject<number>;
}) {
  const glassy = variant === 'glassy';
  const shaderHostRef = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const animate = !glassy && active && playing && !still && !paused;
  const animateRef = useRef(animate);
  animateRef.current = animate;
  const activeRef = useRef(active && !paused && !still && !glassy);
  activeRef.current = active && !paused && !still && !glassy;
  const themeSpecRef = useRef(themeSpec);
  themeSpecRef.current = themeSpec;
  const overrideRef = useRef(themeOverridePalette);
  overrideRef.current = themeOverridePalette;

  const [trio, setTrio] = useState<BackdropTrio>(() => initialTrioFor(artworkUrl));
  const [generation, setGeneration] = useState(0);
  const [shaderVisible, setShaderVisible] = useState(false);

  const initialTrio = initialTrioFor(artworkUrl);
  const state = useRef<{
    trioA: BackdropTrio;
    trioB: BackdropTrio;
    fadeStart: number;
    url: string | null;
    wake: () => void;
  }>({
    trioA: initialTrio,
    trioB: initialTrio,
    fadeStart: -Infinity,
    url: cachedBackdropTrio(artworkUrl) ? artworkUrl : null,
    wake: () => {},
  });

  // Extract the reduced, properly saturated Apple TV trio for the current cover.
  useEffect(() => {
    if (glassy) return;
    if (!artworkUrl) {
      setTrio(FALLBACK_TRIO);
      return;
    }
    let live = true;
    const apply = (next: BackdropTrio) => {
      if (!live) return;
      setTrio(next);
      const s = state.current;
      if (s.url === artworkUrl && s.trioB === next) return;
      const hadTrack = s.url !== null;
      s.trioA = hadTrack ? s.trioB : next;
      s.trioB = next;
      s.url = artworkUrl;
      s.fadeStart = hadTrack ? performance.now() : -Infinity;
      s.wake();
    };
    const cached = cachedBackdropTrio(artworkUrl);
    if (cached) {
      apply(cached);
    } else {
      void loadBackdropTrio(artworkUrl)
        .then(apply)
        .catch(() => {
          if (live) apply(trioFromCells(cachedMeshPalette(artworkUrl)));
        });
    }
    return () => {
      live = false;
    };
  }, [artworkUrl, glassy]);

  useEffect(() => {
    if (animate || activeRef.current) state.current.wake();
  }, [animate, themeSpec?.id]);

  // Attach and fade in the WebGL shader once `active` becomes true (after expand settles).
  useLayoutEffect(() => {
    if (glassy || !active) {
      setShaderVisible(false);
      return;
    }
    const host = shaderHostRef.current;
    if (!host) return;
    const gpu = ensureSharedShader();
    if (!gpu) return;
    if (gpu.canvas.parentElement !== host) host.append(gpu.canvas);

    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    if (w > 0 && h > 0 && (w !== gpu.lastWidth || h !== gpu.lastHeight)) {
      gpu.renderer.resize(w, h);
      gpu.lastWidth = w;
      gpu.lastHeight = h;
    }

    const s = state.current;
    const initialMix = s.fadeStart === -Infinity ? 0 : Math.min(1, (performance.now() - s.fadeStart) / FADE_MS);
    const spec0 = themeSpecRef.current;
    const ov0 = overrideRef.current;
    gpu.renderer.draw(
      gpu.seconds,
      backdropTrioForTheme(s.trioA, spec0, ov0),
      backdropTrioForTheme(s.trioB, spec0, ov0),
      initialMix,
      themeShaderStyle(spec0?.id),
      gpu.smoothClimax,
      0,
    );

    const revealRaf = requestAnimationFrame(() => setShaderVisible(true));
    let frame = 0;
    let timer = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame = 0;
      if (document.hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      const playingNow = animateRef.current;
      const canRun = gpu.renderer.isWebGL ? activeRef.current : playingNow;
      if (gpu.renderer.isWebGL && activeRef.current) {
        gpu.seconds += dt * (playingNow ? 1 : 0.22);
      } else if (playingNow) {
        gpu.seconds += dt;
      }

      const rawFade = s.fadeStart === -Infinity ? 1 : Math.min(1, (now - s.fadeStart) / FADE_MS);
      const finishedFade = rawFade >= 1 && s.fadeStart !== -Infinity;
      const mixK = rawFade < 1 ? 1 - (1 - rawFade) ** 3 : 0;
      if (finishedFade) {
        s.trioA = s.trioB;
        s.fadeStart = -Infinity;
      }

      const spec = themeSpecRef.current;
      const ov = overrideRef.current;
      const drawA = backdropTrioForTheme(s.trioA, spec, ov);
      const drawB = backdropTrioForTheme(s.trioB, spec, ov);
      const targetClimax = climaxRef?.current ?? 0;
      gpu.smoothClimax = gpu.smoothClimax + (targetClimax - gpu.smoothClimax) * Math.min(1, dt * 4);
      const energy = energyRef?.current ?? 0;
      gpu.renderer.draw(gpu.seconds, drawA, drawB, mixK, themeShaderStyle(spec?.id), gpu.smoothClimax, energy);

      if (canRun || rawFade < 1) {
        if (gpu.renderer.isWebGL) {
          frame = requestAnimationFrame(tick);
        } else {
          timer = window.setTimeout(
            () => {
              timer = 0;
              if (!document.hidden) frame = requestAnimationFrame(tick);
            },
            Math.max(0, now + FRAME_MS - 4 - performance.now()),
          );
        }
      }
    };

    s.wake = () => {
      if (!frame && !timer && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && (activeRef.current || s.fadeStart !== -Infinity)) s.wake();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const resized = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box || box.width <= 0 || box.height <= 0) return;
      const rw = Math.round(box.width);
      const rh = Math.round(box.height);
      if (rw === gpu.lastWidth && rh === gpu.lastHeight) return;
      gpu.renderer.resize(rw, rh);
      gpu.lastWidth = rw;
      gpu.lastHeight = rh;
      const sp = themeSpecRef.current;
      const o = overrideRef.current;
      gpu.renderer.draw(
        gpu.seconds,
        backdropTrioForTheme(s.trioA, sp, o),
        backdropTrioForTheme(s.trioB, sp, o),
        0,
        themeShaderStyle(sp?.id),
        gpu.smoothClimax,
        0,
      );
    });
    resized.observe(host);

    const lost = (e: Event) => {
      e.preventDefault();
      if (shared === gpu) {
        gpu.renderer.dispose();
        shared = null;
      }
      setGeneration((g) => g + 1);
    };
    gpu.canvas.addEventListener('webglcontextlost', lost);
    if (animateRef.current || activeRef.current) s.wake();

    return () => {
      cancelAnimationFrame(revealRaf);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      resized.disconnect();
      gpu.canvas.removeEventListener('webglcontextlost', lost);
      if (gpu.canvas.parentElement === host) gpu.canvas.remove();
      gpu.canvas.width = 1;
      gpu.canvas.height = 1;
      gpu.lastWidth = 1;
      gpu.lastHeight = 1;
      s.wake = () => {};
    };
  }, [active, generation]);

  if (glassy) {
    return (
      <div className="absolute inset-0 -z-1 overflow-hidden bg-[#121212]" aria-hidden="true">
        <GlassyArtworkBackdrop artworkUrl={artworkUrl} playing={playing && !paused} />
      </div>
    );
  }

  const effectiveTrio = backdropTrioForTheme(trio, themeSpec, themeOverridePalette);

  return (
    <div
      className="absolute inset-0 -z-1 overflow-hidden bg-[#040408]"
      style={{ background: cssBaseGradient(effectiveTrio) }}
      aria-hidden="true"
    >
      <div
        ref={shaderHostRef}
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
          shaderVisible ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}

/**
 * Blurred full-bleed album artwork backdrop matching Android's FullArtworkBlurBackdrop,
 * crossfading smoothly with a slow ambient drift beneath the contrast scrim.
 */
function GlassyArtworkBackdrop({ artworkUrl, playing = true }: { artworkUrl: string | null; playing?: boolean }) {
  const src = artworkUrl ? artworkAtPixels(artworkUrl, 226) : null;
  const [layer, setLayer] = useState<{ current: string | null; prev: string | null; ready: boolean }>(() => ({
    current: src,
    prev: null,
    ready: false,
  }));

  useEffect(() => {
    setLayer((state) => {
      if (state.current === src) return state;
      return {
        current: src,
        prev: state.ready ? state.current : state.prev,
        ready: false,
      };
    });
  }, [src]);

  useEffect(() => {
    if (!layer.ready || !layer.prev) return;
    const id = setTimeout(() => {
      setLayer((state) => (state.ready ? { ...state, prev: null } : state));
    }, 340);
    return () => clearTimeout(id);
  }, [layer.ready, layer.prev]);

  const blurClass =
    'pointer-events-none absolute -inset-24 size-[calc(100%+12rem)] max-w-none object-cover [filter:blur(46px)_saturate(1.22)]';
  const driftStyle: React.CSSProperties = {
    animation: 'bc-backdrop-drift 22s ease-in-out infinite alternate',
    animationPlayState: playing ? 'running' : 'paused',
  };

  return (
    <>
      {layer.prev && <img src={layer.prev} alt="" decoding="async" className={blurClass} style={driftStyle} />}
      {layer.current && (
        <img
          key={layer.current}
          ref={(el) => {
            if (el?.complete && el.naturalWidth > 0 && !layer.ready && layer.current === src) {
              setLayer((state) => (state.current === src && !state.ready ? { ...state, ready: true } : state));
            }
          }}
          src={layer.current}
          alt=""
          decoding="async"
          onLoad={() => setLayer((state) => (state.current === src ? { ...state, ready: true } : state))}
          onTransitionEnd={() => setLayer((state) => (state.ready ? { ...state, prev: null } : state))}
          style={driftStyle}
          className={`${blurClass} transition-opacity duration-300 ease-out ${
            layer.ready ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.34)_0%,rgba(0,0,0,0.48)_55%,rgba(0,0,0,0.64)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(115%_55%_at_50%_0%,rgba(255,255,255,0.08)_0%,transparent_60%)]" />
    </>
  );
}
