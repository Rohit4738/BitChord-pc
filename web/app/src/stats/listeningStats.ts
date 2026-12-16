export type ReplayPeriod = 'week' | 'month' | 'year' | 'all';

export interface DayStats {
  ms: number;
  plays: number;
}

export interface TrackEntry {
  id: string;
  title: string;
  artist: string;
  album?: string | null;
  albumId?: string | null;
  artistId?: string | null;
  art?: string | null;
  ms: number;
  plays: number;
  last: number;
  days: Record<string, DayStats>;
  podcast?: boolean;
}

export interface NameEntry {
  name: string;
  sub?: string | null;
  art?: string | null;
  id?: string | null;
  ms: number;
  plays: number;
  key?: string | null;
  days: Record<string, DayStats>;
}

export interface StoredBucket {
  version: number;
  month: string; // "YYYY-MM"
  tracks: TrackEntry[];
  artists: NameEntry[];
  albums: NameEntry[];
  hours: number[]; // length 24
  days: Record<string, number>; // key = day-of-month string ("1".."31") -> ms
}

export interface RecordedTrackInfo {
  videoId: string;
  title: string;
  artist: string;
  album?: string | null;
  albumId?: string | null;
  artistId?: string | null;
  art?: string | null;
  durationSec?: number | null;
}

export interface ReplaySummary {
  period: ReplayPeriod;
  totalMs: number;
  totalPlays: number;
  uniqueSongs: number;
  uniqueArtists: number;
  uniqueAlbums: number;
  activeDays: number;
  longestStreakDays: number;
  biggestDay: { date: string; ms: number } | null;
  peakHour: number | null;
  hours: number[];
  topTracks: TrackEntry[];
  topArtists: NameEntry[];
  topAlbums: NameEntry[];
}

export const MAX_STEP_MS = 8_000;
const DB_NAME = 'bitchord-replay';
const STORE_NAME = 'buckets';

/** Threshold in ms before a session counts as a play (Android ListeningRecorder.kt rule). */
export function playThresholdMs(durationSec: number | null | undefined): number {
  const lengthMs = durationSec && Number.isFinite(durationSec) && durationSec > 0 ? durationSec * 1000 : 0;
  if (lengthMs <= 0) return 30_000;
  return Math.max(30_000, Math.min(Math.round(lengthMs / 2), 4 * 60_000));
}

export function monthKeyOf(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function dateKeyOf(date: Date): string {
  return `${monthKeyOf(date)}-${String(date.getDate()).padStart(2, '0')}`;
}

export function emptyBucket(month: string): StoredBucket {
  return {
    version: 1,
    month,
    tracks: [],
    artists: [],
    albums: [],
    hours: Array.from({ length: 24 }, () => 0),
    days: {},
  };
}

function addDay(days: Record<string, DayStats>, dayKey: string, deltaMs: number, countPlay: boolean) {
  const existing = days[dayKey] ?? { ms: 0, plays: 0 };
  existing.ms += deltaMs;
  if (countPlay) existing.plays += 1;
  days[dayKey] = existing;
}

/** Mutates (and returns) `bucket` with one listening sample. */
export function applyListeningSample(
  bucket: StoredBucket,
  track: RecordedTrackInfo,
  deltaMs: number,
  countPlay: boolean,
  at = new Date(),
): StoredBucket {
  const step = Math.max(0, Math.min(MAX_STEP_MS, Math.round(deltaMs)));
  if (step === 0 && !countPlay) return bucket;
  const dayKey = dateKeyOf(at);
  const dayOfMonth = String(at.getDate());
  const hour = at.getHours();
  const nowMs = at.getTime();

  // Hours & day total
  while (bucket.hours.length < 24) bucket.hours.push(0);
  bucket.hours[hour] = (bucket.hours[hour] ?? 0) + step;
  bucket.days[dayOfMonth] = (bucket.days[dayOfMonth] ?? 0) + step;

  // Track
  let t = bucket.tracks.find((x) => x.id === track.videoId);
  if (!t) {
    t = {
      id: track.videoId,
      title: track.title,
      artist: track.artist,
      album: track.album ?? null,
      albumId: track.albumId ?? null,
      artistId: track.artistId ?? null,
      art: track.art ?? null,
      ms: 0,
      plays: 0,
      last: nowMs,
      days: {},
    };
    bucket.tracks.push(t);
  } else {
    if (track.art && !t.art) t.art = track.art;
    if (track.album && !t.album) t.album = track.album;
    if (track.albumId && !t.albumId) t.albumId = track.albumId;
    if (track.artistId && !t.artistId) t.artistId = track.artistId;
  }
  t.ms += step;
  if (countPlay) t.plays += 1;
  t.last = Math.max(t.last, nowMs);
  addDay(t.days, dayKey, step, countPlay);

  // Artist
  const primaryArtist = (track.artist.split(',')[0] ?? track.artist).trim() || 'Unknown Artist';
  let artEntry = bucket.artists.find(
    (a) => (track.artistId && a.id === track.artistId) || a.name.toLowerCase() === primaryArtist.toLowerCase(),
  );
  if (!artEntry) {
    artEntry = {
      name: primaryArtist,
      id: track.artistId ?? null,
      art: track.art ?? null,
      ms: 0,
      plays: 0,
      days: {},
    };
    bucket.artists.push(artEntry);
  }
  artEntry.ms += step;
  if (countPlay) artEntry.plays += 1;
  addDay(artEntry.days, dayKey, step, countPlay);

  // Album (optional)
  if (track.album) {
    const albumKey = track.albumId || `${track.album.toLowerCase()}::${primaryArtist.toLowerCase()}`;
    let albEntry = bucket.albums.find(
      (a) => (track.albumId && a.id === track.albumId) || a.key === albumKey || a.name.toLowerCase() === track.album!.toLowerCase(),
    );
    if (!albEntry) {
      albEntry = {
        name: track.album,
        sub: primaryArtist,
        id: track.albumId ?? null,
        art: track.art ?? null,
        key: albumKey,
        ms: 0,
        plays: 0,
        days: {},
      };
      bucket.albums.push(albEntry);
    }
    albEntry.ms += step;
    if (countPlay) albEntry.plays += 1;
    addDay(albEntry.days, dayKey, step, countPlay);
  }

  return bucket;
}

function mergeDayMap(target: Record<string, DayStats>, source: Record<string, DayStats>) {
  for (const [day, stats] of Object.entries(source)) {
    const cur = target[day] ?? { ms: 0, plays: 0 };
    cur.ms += stats.ms;
    cur.plays += stats.plays;
    target[day] = cur;
  }
}

function weekStartDate(now: Date): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - 6);
  return start;
}

function filterDayEntries<T extends { ms: number; plays: number; days: Record<string, DayStats> }>(
  items: T[],
  minDateKey: string,
  maxDateKey: string,
): T[] {
  const out: T[] = [];
  for (const item of items) {
    let ms = 0;
    let plays = 0;
    const filteredDays: Record<string, DayStats> = {};
    for (const [k, v] of Object.entries(item.days ?? {})) {
      if (k >= minDateKey && k <= maxDateKey) {
        ms += v.ms;
        plays += v.plays;
        filteredDays[k] = v;
      }
    }
    if (ms > 0 || plays > 0) {
      out.push({ ...item, ms, plays, days: filteredDays });
    }
  }
  return out;
}

function computeLongestStreak(dayKeys: string[]): number {
  if (!dayKeys.length) return 0;
  const sorted = [...new Set(dayKeys)].sort();
  let best = 1;
  let cur = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prevMs = Date.parse(`${sorted[i - 1]}T00:00:00Z`);
    const nextMs = Date.parse(`${sorted[i]}T00:00:00Z`);
    if (Math.round((nextMs - prevMs) / 86_400_000) === 1) {
      cur += 1;
      if (cur > best) best = cur;
    } else {
      cur = 1;
    }
  }
  return best;
}

export function summarizeListeningBuckets(
  buckets: readonly StoredBucket[],
  period: ReplayPeriod,
  now = new Date(),
): ReplaySummary {
  const currentMonth = monthKeyOf(now);
  const currentYear = String(now.getFullYear());
  const minWeekKey = dateKeyOf(weekStartDate(now));
  const maxWeekKey = dateKeyOf(now);

  const selected = buckets.filter((b) => {
    if (period === 'all') return true;
    if (period === 'year') return b.month.startsWith(`${currentYear}-`);
    if (period === 'month') return b.month === currentMonth;
    // Week can span two calendar months.
    return b.month === currentMonth || b.month === monthKeyOf(weekStartDate(now));
  });

  const trackMap = new Map<string, TrackEntry>();
  const artistMap = new Map<string, NameEntry>();
  const albumMap = new Map<string, NameEntry>();
  const hours = Array.from({ length: 24 }, () => 0);
  const dayTotals = new Map<string, number>();

  for (const bucket of selected) {
    const tracks = period === 'week' ? filterDayEntries(bucket.tracks, minWeekKey, maxWeekKey) : bucket.tracks;
    const artists = period === 'week' ? filterDayEntries(bucket.artists, minWeekKey, maxWeekKey) : bucket.artists;
    const albums = period === 'week' ? filterDayEntries(bucket.albums, minWeekKey, maxWeekKey) : bucket.albums;

    for (const tr of tracks) {
      const existing = trackMap.get(tr.id);
      if (!existing) {
        trackMap.set(tr.id, { ...tr, days: { ...tr.days } });
      } else {
        existing.ms += tr.ms;
        existing.plays += tr.plays;
        existing.last = Math.max(existing.last, tr.last);
        if (tr.art && !existing.art) existing.art = tr.art;
        if (tr.album && !existing.album) existing.album = tr.album;
        mergeDayMap(existing.days, tr.days);
      }
    }

    for (const ar of artists) {
      const key = ar.id || ar.name.toLowerCase();
      const existing = artistMap.get(key);
      if (!existing) {
        artistMap.set(key, { ...ar, days: { ...ar.days } });
      } else {
        existing.ms += ar.ms;
        existing.plays += ar.plays;
        if (ar.art && !existing.art) existing.art = ar.art;
        mergeDayMap(existing.days, ar.days);
      }
    }

    for (const al of albums) {
      const key = al.id || al.key || al.name.toLowerCase();
      const existing = albumMap.get(key);
      if (!existing) {
        albumMap.set(key, { ...al, days: { ...al.days } });
      } else {
        existing.ms += al.ms;
        existing.plays += al.plays;
        if (al.art && !existing.art) existing.art = al.art;
        mergeDayMap(existing.days, al.days);
      }
    }

    if (period === 'week') {
      for (const tr of tracks) {
        for (const [dKey, st] of Object.entries(tr.days)) {
          dayTotals.set(dKey, (dayTotals.get(dKey) ?? 0) + st.ms);
        }
      }
    } else {
      for (let h = 0; h < 24; h++) {
        hours[h] = (hours[h] ?? 0) + (bucket.hours[h] ?? 0);
      }
      for (const [dom, ms] of Object.entries(bucket.days ?? {})) {
        const padded = String(dom).padStart(2, '0');
        const fullKey = `${bucket.month}-${padded}`;
        if (ms > 0) dayTotals.set(fullKey, (dayTotals.get(fullKey) ?? 0) + ms);
      }
    }
  }

  const topTracks = [...trackMap.values()].sort((a, b) => b.ms - a.ms || b.plays - a.plays).slice(0, 50);
  const topArtists = [...artistMap.values()].sort((a, b) => b.ms - a.ms || b.plays - a.plays).slice(0, 30);
  const topAlbums = [...albumMap.values()].sort((a, b) => b.ms - a.ms || b.plays - a.plays).slice(0, 30);

  const totalMs = [...trackMap.values()].reduce((acc, t) => acc + t.ms, 0);
  const totalPlays = [...trackMap.values()].reduce((acc, t) => acc + t.plays, 0);

  let biggestDay: { date: string; ms: number } | null = null;
  for (const [date, ms] of dayTotals.entries()) {
    if (!biggestDay || ms > biggestDay.ms) biggestDay = { date, ms };
  }

  let peakHour: number | null = null;
  let peakHourMs = 0;
  for (let h = 0; h < 24; h++) {
    if ((hours[h] ?? 0) > peakHourMs) {
      peakHourMs = hours[h]!;
      peakHour = h;
    }
  }

  return {
    period,
    totalMs,
    totalPlays,
    uniqueSongs: trackMap.size,
    uniqueArtists: artistMap.size,
    uniqueAlbums: albumMap.size,
    activeDays: dayTotals.size,
    longestStreakDays: computeLongestStreak([...dayTotals.keys()]),
    biggestDay,
    peakHour,
    hours,
    topTracks,
    topArtists,
    topAlbums,
  };
}

// ---- IndexedDB / Memory Storage -------------------------------------------------

function openReplayDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'month' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const memoryBuckets = new Map<string, StoredBucket>();

export async function loadAllBuckets(): Promise<StoredBucket[]> {
  if (typeof indexedDB === 'undefined') {
    return [...memoryBuckets.values()].map((b) => structuredClone(b));
  }
  const db = await openReplayDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as StoredBucket[] | undefined) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBucket(bucket: StoredBucket): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    memoryBuckets.set(bucket.month, structuredClone(bucket));
    return;
  }
  const db = await openReplayDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(bucket);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function replaceAllBuckets(buckets: StoredBucket[]): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    memoryBuckets.clear();
    for (const b of buckets) memoryBuckets.set(b.month, structuredClone(b));
    return;
  }
  const db = await openReplayDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const b of buckets) store.put(b);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadBucket(month: string): Promise<StoredBucket> {
  if (typeof indexedDB === 'undefined') {
    return structuredClone(memoryBuckets.get(month) ?? emptyBucket(month));
  }
  const db = await openReplayDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(month);
    req.onsuccess = () => resolve((req.result as StoredBucket | undefined) ?? emptyBucket(month));
    req.onerror = () => reject(req.error);
  });
}
