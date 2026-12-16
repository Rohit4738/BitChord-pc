import { describe, expect, it } from 'vitest';
import {
  MINI_DEFAULT_HEIGHT,
  MINI_DEFAULT_WIDTH,
  NORMAL_MIN_HEIGHT,
  NORMAL_MIN_WIDTH,
  resolveInitialBounds,
  resolveMiniBounds,
} from './windowState';

describe('windowState', () => {
  it('fits default bounds cleanly inside a 1366x768 laptop taskbar work area', () => {
    const bounds = resolveInitialBounds(undefined, { x: 0, y: 0, width: 1366, height: 720 });
    expect(bounds.width).toBe(1280);
    expect(bounds.height).toBeLessThanOrEqual(720 - 48);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(1366);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(720);
  });

  it('fits default bounds inside a 1280x720 laptop work area without overflow', () => {
    const bounds = resolveInitialBounds(undefined, { x: 0, y: 0, width: 1280, height: 672 });
    expect(bounds.width).toBe(1232);
    expect(bounds.height).toBe(624);
    expect(bounds.x).toBe(24);
    expect(bounds.y).toBe(24);
  });

  it('clamps oversized restored bounds from an external monitor back onto the laptop screen', () => {
    const bounds = resolveInitialBounds(
      { x: 2400, y: 1200, width: 1800, height: 1100 },
      { x: 0, y: 0, width: 1366, height: 720 },
    );
    expect(bounds).toEqual({ x: 0, y: 0, width: 1366, height: 720 });
  });

  it('respects minimum window size on valid saved bounds', () => {
    const bounds = resolveInitialBounds(
      { x: 100, y: 50, width: 300, height: 300 },
      { x: 0, y: 0, width: 1920, height: 1040 },
    );
    expect(bounds.width).toBe(NORMAL_MIN_WIDTH);
    expect(bounds.height).toBe(NORMAL_MIN_HEIGHT);
    expect(bounds.x).toBe(100);
    expect(bounds.y).toBe(50);
  });

  it('anchors mini-player bounds inside secondary monitor offsets', () => {
    const mini = resolveMiniBounds(undefined, { x: 1920, y: 0, width: 1280, height: 680 });
    expect(mini).toEqual({
      x: 1920 + 1280 - MINI_DEFAULT_WIDTH - 24,
      y: 680 - MINI_DEFAULT_HEIGHT - 24,
      width: MINI_DEFAULT_WIDTH,
      height: MINI_DEFAULT_HEIGHT,
    });
  });
});
