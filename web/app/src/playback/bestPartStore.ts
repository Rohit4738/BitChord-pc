import { climaxLevelAt, type BestPartWindow } from './bestPart';

const windowsByTrack = new Map<string, BestPartWindow[]>();

/** Record resolved Best Part windows for non-React consumers (e.g. Discord Rich Presence). */
export function recordBestPartWindows(videoId: string, windows: BestPartWindow[]): void {
  if (!videoId) return;
  if (windows.length === 0) {
    windowsByTrack.delete(videoId);
    return;
  }
  windowsByTrack.set(videoId, windows);
  // Keep cache tiny for Eco Memory.
  if (windowsByTrack.size > 16) {
    const oldest = windowsByTrack.keys().next().value;
    if (oldest) windowsByTrack.delete(oldest);
  }
}

export function getRecordedBestPartWindows(videoId: string): BestPartWindow[] {
  return windowsByTrack.get(videoId) ?? [];
}

/** Human-readable section label for the active playhead position. */
export function resolveSongPartLabel(
  positionMs: number,
  durationMs: number,
  windows: BestPartWindow[],
): string {
  if (climaxLevelAt(positionMs, windows) >= 0.45) {
    return 'Best Part';
  }
  if (durationMs <= 0) return 'Playing';

  const introEnd = Math.min(20_000, durationMs * 0.12);
  if (positionMs < introEnd) return 'Intro';

  const outroStart = Math.max(durationMs - 22_000, durationMs * 0.86);
  if (positionMs >= outroStart) return 'Outro';

  const firstBest = windows[0];
  if (firstBest && positionMs > firstBest.endMs) return 'Bridge';

  return 'Verse';
}
