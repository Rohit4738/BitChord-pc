import {
  applyListeningSample,
  loadBucket,
  monthKeyOf,
  playThresholdMs,
  saveBucket,
  type RecordedTrackInfo,
  type StoredBucket,
} from './listeningStats';

const SAMPLE_INTERVAL_MS = 2_000;
const FLUSH_EVERY_SAMPLES = 6;

export interface ActiveSession {
  videoId: string;
  track: RecordedTrackInfo;
  accumulatedMs: number;
  playCounted: boolean;
  thresholdMs: number;
  lastTickMs: number;
}

let session: ActiveSession | null = null;
let openBucket: StoredBucket | null = null;
let pendingSamples = 0;
let timer: number | null = null;
const listeners = new Set<() => void>();

export function onStatsUpdated(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  listeners.forEach((fn) => fn());
}

async function flushBucket(): Promise<void> {
  if (!openBucket || pendingSamples === 0) return;
  const toWrite = openBucket;
  pendingSamples = 0;
  await saveBucket(toWrite);
  notify();
}

async function ensureBucketFor(month: string): Promise<StoredBucket> {
  if (openBucket && openBucket.month === month) return openBucket;
  await flushBucket();
  openBucket = await loadBucket(month);
  return openBucket;
}

export async function recordDelta(track: RecordedTrackInfo, rawDeltaMs: number): Promise<void> {
  const now = new Date();
  const month = monthKeyOf(now);
  const bucket = await ensureBucketFor(month);

  if (!session || session.videoId !== track.videoId) {
    session = {
      videoId: track.videoId,
      track,
      accumulatedMs: 0,
      playCounted: false,
      thresholdMs: playThresholdMs(track.durationSec),
      lastTickMs: now.getTime(),
    };
  } else {
    session.track = track;
  }

  const bounded = Math.max(0, Math.min(8_000, rawDeltaMs));
  session.accumulatedMs += bounded;
  let shouldCountPlay = false;
  if (!session.playCounted && session.accumulatedMs >= session.thresholdMs) {
    session.playCounted = true;
    shouldCountPlay = true;
  }

  applyListeningSample(bucket, track, bounded, shouldCountPlay, now);
  pendingSamples += 1;
  if (pendingSamples >= FLUSH_EVERY_SAMPLES || shouldCountPlay) {
    await flushBucket();
  }
}

export interface PlaybackSnapshot {
  playing: boolean;
  track: RecordedTrackInfo | null;
}

/**
 * Starts the background Replay listening recorder using a getter so it has zero
 * circular coupling with `player.ts` or tests.
 */
export function startListeningRecorder(getSnapshot: () => PlaybackSnapshot): () => void {
  let lastTick = performance.now();

  const tick = () => {
    const nowPerf = performance.now();
    const deltaMs = nowPerf - lastTick;
    lastTick = nowPerf;
    const snap = getSnapshot();
    if (!snap.playing || !snap.track?.videoId) {
      if (pendingSamples > 0) void flushBucket();
      return;
    }
    void recordDelta(snap.track, deltaMs);
  };

  timer = window.setInterval(tick, SAMPLE_INTERVAL_MS);
  const onUnload = () => {
    void flushBucket();
  };
  window.addEventListener('beforeunload', onUnload);

  return () => {
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
    window.removeEventListener('beforeunload', onUnload);
    void flushBucket();
  };
}
