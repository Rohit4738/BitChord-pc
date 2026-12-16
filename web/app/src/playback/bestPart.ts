import { isGap, type LyricLine } from '@/lyrics/model';

/**
 * Port of Android BitChord's `BestPart.kt` (YouTube "Most replayed" heatmap + synced-lyrics chorus
 * detector + energy-curve peak & fallback), extended with `[startMs, endMs]` windows so fullscreen
 * background visuals smoothly shift into high-energy looping mode during the best part(s) of a song.
 */

export interface Heatmap {
  segmentMs: number;
  intensity: number[];
}

export type BestPartSource = 'heatmap' | 'lyrics' | 'energy' | 'fallback';

export interface BestPartWindow {
  startMs: number;
  endMs: number;
  source: BestPartSource;
}

const SKIP_HEAD_MS = 5_000;
const SKIP_TAIL_MS = 30_000;
const MIN_SONG_MS = 60_000;
const MIN_MARKERS = 10;
const MIN_RISE = 0.08;
const MIN_LIFT = 0.03;
const SMOOTH_HALF_MS = 4_500;
const TREND_HALF_MS = 45_000;
const TREND_FLOOR = 0.05;
const FALLBACK_SHARE = 0.3;
const FALLBACK_MIN_MS = 20_000;
const FALLBACK_UNKNOWN_MS = 45_000;
const DEFAULT_CLIP_MS = 26_000;

function findNamedObjects(root: unknown, targetKey: string, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (!root || typeof root !== 'object') return out;
  if (Array.isArray(root)) {
    for (const item of root) findNamedObjects(item, targetKey, out);
    return out;
  }
  const obj = root as Record<string, unknown>;
  if (targetKey in obj && obj[targetKey] && typeof obj[targetKey] === 'object') {
    out.push(obj[targetKey] as Record<string, unknown>);
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') findNamedObjects(val, targetKey, out);
  }
  return out;
}

/** Extracts YouTube's "Most replayed" `MARKER_TYPE_HEATMAP` markers from a YouTube `/next` answer. */
export function parseHeatmap(answer: unknown): Heatmap | null {
  const entities = findNamedObjects(answer, 'macroMarkersListEntity');
  const entity = entities.find((e) => {
    const ml = e.markersList as Record<string, unknown> | undefined;
    return ml?.markerType === 'MARKER_TYPE_HEATMAP';
  });
  if (!entity) return null;

  const markersList = entity.markersList as Record<string, unknown> | undefined;
  const rawMarkers = markersList?.markers;
  if (!Array.isArray(rawMarkers)) return null;

  const parsed: Array<{ start: number; length: number; heat: number }> = [];
  for (const el of rawMarkers) {
    if (!el || typeof el !== 'object') continue;
    const m = el as Record<string, unknown>;
    const start = Number(m.startMillis);
    const length = Number(m.durationMillis);
    const heat = Number(m.intensityScoreNormalized);
    if (!Number.isFinite(start) || !Number.isFinite(length) || !Number.isFinite(heat)) continue;
    parsed.push({ start, length, heat: Math.min(1, Math.max(0, heat)) });
  }
  parsed.sort((a, b) => a.start - b.start);
  if (parsed.length < MIN_MARKERS) return null;

  const lengths = parsed.map((p) => p.length).sort((a, b) => a - b);
  const segmentMs = lengths[Math.floor(lengths.length / 2)] ?? 0;
  if (segmentMs <= 0) return null;

  return { segmentMs, intensity: parsed.map((p) => p.heat) };
}

/** Finds top peak windows (`[startMs, endMs]`) in YouTube's "Most replayed" heatmap curve. */
export function findHeatmapPeakWindows(heat: Heatmap, durationMs = 0): BestPartWindow[] {
  const duration = durationMs > 0 ? durationMs : heat.segmentMs * heat.intensity.length;
  const n = heat.intensity.length;
  if (duration < MIN_SONG_MS || n < MIN_MARKERS) return [];
  const seg = heat.segmentMs;

  const half = Math.max(1, Math.round(SMOOTH_HALF_MS / seg));
  const smooth = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(n - 1, i + half); j++) {
      sum += heat.intensity[j] ?? 0;
      count++;
    }
    smooth[i] = sum / Math.max(1, count);
  }

  const wide = Math.max(3, Math.round(TREND_HALF_MS / seg));
  const trend = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const from = Math.max(1, i - wide);
    const to = Math.min(n - 1, i + wide);
    const win: number[] = [];
    for (let j = from; j <= to; j++) win.push(smooth[j] ?? 0);
    win.sort((a, b) => a - b);
    trend[i] = win[Math.floor(win.length / 2)] ?? 0;
  }

  const rise = (i: number) => (smooth[i] ?? 0) / Math.max(TREND_FLOOR, trend[i] ?? 0) - 1;
  const head = Math.max(SKIP_HEAD_MS, 2 * seg);
  const candidates: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i * seg;
    if (t >= head && t <= duration - SKIP_TAIL_MS) candidates.push(i);
  }
  if (candidates.length === 0) return [];

  let primaryPeak = candidates[0]!;
  for (const idx of candidates) {
    if (rise(idx) > rise(primaryPeak)) primaryPeak = idx;
  }
  const topRise = rise(primaryPeak);
  if (topRise < MIN_RISE || (smooth[primaryPeak] ?? 0) - (trend[primaryPeak] ?? 0) < MIN_LIFT) return [];

  const minGapSegments = Math.max(1, Math.round(35_000 / seg));
  const peaks = [primaryPeak];
  const sortedCandidates = [...candidates].sort((a, b) => rise(b) - rise(a));
  for (const idx of sortedCandidates) {
    if (peaks.length >= 3) break;
    if (rise(idx) < topRise * 0.65 || (smooth[idx] ?? 0) - (trend[idx] ?? 0) < MIN_LIFT) break;
    if (peaks.every((p) => Math.abs(p - idx) >= minGapSegments)) {
      peaks.push(idx);
    }
  }

  const windows: BestPartWindow[] = peaks
    .sort((a, b) => a - b)
    .map((peak) => {
      const floor = rise(peak) * 0.5;
      let startIdx = peak;
      while (startIdx - 1 >= 0 && startIdx - 1 >= candidates[0]! && rise(startIdx - 1) >= floor) {
        startIdx--;
      }
      let jumpIdx = startIdx;
      for (let i = startIdx; i <= peak; i++) {
        if ((heat.intensity[i] ?? 0) / Math.max(TREND_FLOOR, trend[i] ?? 0) - 1 >= floor) {
          jumpIdx = i;
          break;
        }
      }
      let endIdx = peak;
      const tailCap = candidates[candidates.length - 1] ?? n - 1;
      while (endIdx + 1 <= tailCap && rise(endIdx + 1) >= floor * 0.85) {
        endIdx++;
      }
      const startMs = jumpIdx * seg;
      const endMs = Math.min(startMs + 34_000, Math.max(startMs + 14_000, (endIdx + 1) * seg));
      return { startMs, endMs: Math.min(duration, endMs), source: 'heatmap' as const };
    });

  return mergeOverlappingWindows(windows);
}

function normalizeLyric(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Finds all occurrences of the main repeated chorus block in synced lyrics. */
export function findChorusWindowsFromLyrics(lines: readonly LyricLine[], durationMs: number): BestPartWindow[] {
  if (durationMs > 0 && durationMs < MIN_SONG_MS) return [];
  const timed = lines.filter((l) => l.timeMs >= 0 && !isGap(l) && l.text.trim().length > 0);
  if (timed.length < 4) return [];

  const keys = timed.map((l) => normalizeLyric(l.text));
  const counts = new Map<string, number>();
  for (const k of keys) {
    if (k.length >= 4) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let most = 0;
  for (const c of counts.values()) if (c > most) most = c;
  if (most < 2) return [];

  const limit = durationMs > 0 ? durationMs - SKIP_TAIL_MS : Number.MAX_SAFE_INTEGER;
  const chorusAnchors: number[] = [];
  for (let i = 0; i < keys.length; i++) {
    const count = counts.get(keys[i]!) ?? 0;
    const t = timed[i]!.timeMs;
    if (count === most && t >= SKIP_HEAD_MS && t <= limit) {
      chorusAnchors.push(i);
    }
  }
  if (chorusAnchors.length === 0) return [];

  const windows: BestPartWindow[] = [];
  for (const anchor of chorusAnchors) {
    let start = anchor;
    while (start - 1 >= 0 && anchor - start < 4) {
      const prevCount = counts.get(keys[start - 1]!) ?? 0;
      if (prevCount < 2 || prevCount < most - 1) break;
      if (timed[start - 1]!.timeMs < SKIP_HEAD_MS) break;
      start--;
    }
    let end = anchor;
    while (end + 1 < timed.length && end - start < 10) {
      const nextCount = counts.get(keys[end + 1]!) ?? 0;
      if (nextCount < 2 || nextCount < most - 1) break;
      end++;
    }
    const startMs = timed[start]!.timeMs;
    const rawEnd = timed[end + 1]?.timeMs ?? timed[end]!.sungUntilMs ?? timed[end]!.timeMs + 4_500;
    const endMs = Math.min(startMs + 32_000, Math.max(startMs + 12_000, rawEnd));
    // Avoid overlapping a previous anchor inside the same chorus block
    const prev = windows[windows.length - 1];
    if (prev && startMs <= prev.endMs + 2_000) {
      prev.endMs = Math.min(prev.startMs + 34_000, Math.max(prev.endMs, endMs));
    } else {
      windows.push({ startMs, endMs, source: 'lyrics' });
    }
  }
  return windows;
}

/** Uses AutoMix's normalized RMS energy curve to detect high-energy drops/choruses when available. */
export function findEnergyPeakWindows(
  curve: readonly number[],
  windowSec: number,
  durationMs: number,
): BestPartWindow[] {
  if (curve.length < 12 || windowSec <= 0 || durationMs < MIN_SONG_MS) return [];
  const winMs = windowSec * 1000;
  const startMinIdx = Math.ceil((durationMs * 0.12) / winMs);
  const endMaxIdx = Math.floor((durationMs * 0.9) / winMs);
  const windows: BestPartWindow[] = [];

  let runStart = -1;
  for (let i = startMinIdx; i <= endMaxIdx && i < curve.length; i++) {
    const val = curve[i] ?? 0;
    if (val >= 0.78) {
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      const spanMs = (i - runStart) * winMs;
      if (spanMs >= 8_000) {
        const startMs = runStart * winMs;
        windows.push({
          startMs,
          endMs: Math.min(durationMs, Math.min(startMs + 32_000, i * winMs)),
          source: 'energy',
        });
      }
      runStart = -1;
    }
  }
  if (runStart >= 0) {
    const startMs = runStart * winMs;
    const spanMs = (Math.min(endMaxIdx + 1, curve.length) - runStart) * winMs;
    if (spanMs >= 8_000) {
      windows.push({
        startMs,
        endMs: Math.min(durationMs, startMs + 30_000),
        source: 'energy',
      });
    }
  }
  return mergeOverlappingWindows(windows).slice(0, 3);
}

/** Android `BestPart.fallbackMs` equivalent for songs with no heatmap, lyrics, or energy data. */
export function findFallbackWindows(durationMs: number): BestPartWindow[] {
  if (durationMs > 0 && durationMs < MIN_SONG_MS) return [];
  const startMs =
    durationMs <= 0
      ? FALLBACK_UNKNOWN_MS
      : Math.min(durationMs - SKIP_TAIL_MS, Math.max(FALLBACK_MIN_MS, Math.round(durationMs * FALLBACK_SHARE)));
  const endMs = durationMs > 0 ? Math.min(durationMs - 8_000, startMs + DEFAULT_CLIP_MS) : startMs + DEFAULT_CLIP_MS;
  return endMs > startMs ? [{ startMs: Math.max(0, startMs), endMs, source: 'fallback' }] : [];
}

function mergeOverlappingWindows(windows: readonly BestPartWindow[]): BestPartWindow[] {
  if (windows.length <= 1) return [...windows];
  const sorted = [...windows].sort((a, b) => a.startMs - b.startMs);
  const out: BestPartWindow[] = [{ ...sorted[0]! }];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]!;
    const prev = out[out.length - 1]!;
    if (cur.startMs <= prev.endMs + 2_500) {
      prev.endMs = Math.max(prev.endMs, cur.endMs);
    } else {
      out.push({ ...cur });
    }
  }
  return out;
}

export function resolveBestPartWindows(input: {
  heatmap?: Heatmap | null;
  lyrics?: readonly LyricLine[] | null;
  energyCurve?: readonly number[] | null;
  energyWindowSec?: number;
  durationMs: number;
}): BestPartWindow[] {
  const { heatmap, lyrics, energyCurve, energyWindowSec = 1, durationMs } = input;
  if (heatmap) {
    const peak = findHeatmapPeakWindows(heatmap, durationMs);
    if (peak.length > 0) return peak;
  }
  if (lyrics && lyrics.length > 0) {
    const chorus = findChorusWindowsFromLyrics(lyrics, durationMs);
    if (chorus.length > 0) return chorus;
  }
  if (energyCurve && energyCurve.length > 0) {
    const energy = findEnergyPeakWindows(energyCurve, energyWindowSec, durationMs);
    if (energy.length > 0) return energy;
  }
  return findFallbackWindows(durationMs);
}

/**
 * Returns `0..1` smooth attack/release climax factor at playback `positionMs`.
 * Ramps smoothly in ~650ms entering any best-part window so background shaders accelerate cleanly.
 */
export function climaxLevelAt(positionMs: number, windows: readonly BestPartWindow[]): number {
  if (!Number.isFinite(positionMs) || windows.length === 0) return 0;
  const RAMP_MS = 650;
  let best = 0;
  for (const w of windows) {
    if (positionMs >= w.startMs && positionMs <= w.endMs) return 1;
    if (positionMs >= w.startMs - RAMP_MS && positionMs < w.startMs) {
      best = Math.max(best, (positionMs - (w.startMs - RAMP_MS)) / RAMP_MS);
    } else if (positionMs > w.endMs && positionMs <= w.endMs + RAMP_MS) {
      best = Math.max(best, 1 - (positionMs - w.endMs) / RAMP_MS);
    }
  }
  return Math.min(1, Math.max(0, best));
}
