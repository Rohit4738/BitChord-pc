// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SONG_THEME_SPECS } from './songThemes';
import { resolveThemeColors, SongEffectLayer } from './SongEffectLayer';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let clears = 0;

const COLORS = {
  deep: [0.08, 0.04, 0.14] as const,
  prim: [1, 0.2, 0.55] as const,
  acc: [1, 0.72, 0.25] as const,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) =>
    kind === '2d'
      ? {
          clearRect: () => clears++,
          setTransform: () => {},
          save: () => {},
          restore: () => {},
          beginPath: () => {},
          closePath: () => {},
          moveTo: () => {},
          lineTo: () => {},
          quadraticCurveTo: () => {},
          bezierCurveTo: () => {},
          arc: () => {},
          ellipse: () => {},
          stroke: () => {},
          fill: () => {},
          fillRect: () => {},
          translate: () => {},
          rotate: () => {},
          scale: () => {},
          setLineDash: () => {},
          createLinearGradient: () => ({ addColorStop() {} }),
          createRadialGradient: () => ({ addColorStop() {} }),
          set fillStyle(_: unknown) {},
          set strokeStyle(_: unknown) {},
          set lineWidth(_: unknown) {},
          set lineCap(_: unknown) {},
          set lineJoin(_: unknown) {},
          set lineDashOffset(_: unknown) {},
          set globalCompositeOperation(_: unknown) {},
        }
      : null) as never);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  clears = 0;
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('SongEffectLayer', () => {
  it('animates continuously via requestAnimationFrame when active and playing', () => {
    const climaxRef = { current: 0 };
    act(() =>
      root.render(
        <SongEffectLayer
          spec={SONG_THEME_SPECS.vice_hurricane}
          colors={{ deep: [...COLORS.deep], prim: [...COLORS.prim], acc: [...COLORS.acc] }}
          playing
          active
          climaxRef={climaxRef}
        />,
      ),
    );
    clears = 0;
    act(() => vi.advanceTimersByTime(500));
    expect(clears).toBeGreaterThanOrEqual(20);
  });

  it('keeps gentle ambient motion when paused instead of freezing at frame zero', () => {
    const climaxRef = { current: 0 };
    act(() =>
      root.render(
        <SongEffectLayer
          spec={SONG_THEME_SPECS.cyber_glitch}
          colors={{ deep: [...COLORS.deep], prim: [...COLORS.prim], acc: [...COLORS.acc] }}
          playing={false}
          active
          climaxRef={climaxRef}
        />,
      ),
    );
    clears = 0;
    act(() => vi.advanceTimersByTime(500));
    expect(clears).toBeGreaterThanOrEqual(15);
  });

  it('shrinks canvas backing allocation when unmounted', () => {
    const climaxRef = { current: 0 };
    act(() =>
      root.render(
        <SongEffectLayer
          spec={SONG_THEME_SPECS.synth_horizon}
          colors={{ deep: [...COLORS.deep], prim: [...COLORS.prim], acc: [...COLORS.acc] }}
          playing
          active
          climaxRef={climaxRef}
        />,
      ),
    );
    const canvas = host.querySelector('canvas');
    expect(canvas).not.toBeNull();
    act(() => root.unmount());
    expect(canvas?.width).toBe(1);
    expect(canvas?.height).toBe(1);
  });

  it('keeps background theme glow colors anchored to the album cover art palette', () => {
    const artColors = {
      deep: [0.05, 0.08, 0.22] as [number, number, number],
      prim: [0.1, 0.45, 0.92] as [number, number, number],
      acc: [0.35, 0.85, 0.95] as [number, number, number],
    };
    const resolved = resolveThemeColors(SONG_THEME_SPECS.crimson_inferno, artColors);
    expect(resolved.prim[2]).toBeGreaterThan(resolved.prim[0]);
    expect(resolved.acc[2]).toBeGreaterThan(resolved.acc[0]);
  });
});
