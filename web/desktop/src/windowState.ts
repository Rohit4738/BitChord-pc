export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PersistedWindowState {
  bounds?: Rect;
  maximized?: boolean;
}

export const NORMAL_MIN_WIDTH = 640;
export const NORMAL_MIN_HEIGHT = 480;
export const MINI_DEFAULT_WIDTH = 420;
export const MINI_DEFAULT_HEIGHT = 156;
export const MINI_MIN_WIDTH = 340;
export const MINI_MIN_HEIGHT = 128;

const IDEAL_WIDTH = 1280;
const IDEAL_HEIGHT = 820;
const EDGE_MARGIN = 24;

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes initial window bounds that never exceed the active monitor's
 * work area (important on 1280x720 / 1366x768 laptops and undocked displays).
 */
export function resolveInitialBounds(
  saved: Rect | undefined,
  workArea: Rect,
): Rect {
  const maxWidth = Math.max(320, workArea.width);
  const maxHeight = Math.max(240, workArea.height);
  const minW = Math.min(NORMAL_MIN_WIDTH, maxWidth);
  const minH = Math.min(NORMAL_MIN_HEIGHT, maxHeight);

  if (
    saved &&
    Number.isFinite(saved.width) &&
    Number.isFinite(saved.height) &&
    Number.isFinite(saved.x) &&
    Number.isFinite(saved.y)
  ) {
    const width = Math.round(clamp(saved.width, minW, maxWidth));
    const height = Math.round(clamp(saved.height, minH, maxHeight));
    const x = Math.round(clamp(saved.x, workArea.x, workArea.x + workArea.width - width));
    const y = Math.round(clamp(saved.y, workArea.y, workArea.y + workArea.height - height));
    return { x, y, width, height };
  }

  const targetMaxW = Math.max(minW, workArea.width - EDGE_MARGIN * 2);
  const targetMaxH = Math.max(minH, workArea.height - EDGE_MARGIN * 2);
  const width = Math.round(clamp(IDEAL_WIDTH, minW, targetMaxW));
  const height = Math.round(clamp(IDEAL_HEIGHT, minH, targetMaxH));
  const x = Math.round(workArea.x + (workArea.width - width) / 2);
  const y = Math.round(workArea.y + (workArea.height - height) / 2);
  return { x, y, width, height };
}

/** Computes compact mini-player bounds placed near the bottom-right corner of the display. */
export function resolveMiniBounds(
  savedMini: Rect | undefined,
  workArea: Rect,
): Rect {
  const width = Math.round(clamp(savedMini?.width ?? MINI_DEFAULT_WIDTH, MINI_MIN_WIDTH, workArea.width));
  const height = Math.round(clamp(savedMini?.height ?? MINI_DEFAULT_HEIGHT, MINI_MIN_HEIGHT, workArea.height));
  const defaultX = workArea.x + workArea.width - width - EDGE_MARGIN;
  const defaultY = workArea.y + workArea.height - height - EDGE_MARGIN;
  const x = Math.round(clamp(savedMini?.x ?? defaultX, workArea.x, workArea.x + workArea.width - width));
  const y = Math.round(clamp(savedMini?.y ?? defaultY, workArea.y, workArea.y + workArea.height - height));
  return { x, y, width, height };
}
