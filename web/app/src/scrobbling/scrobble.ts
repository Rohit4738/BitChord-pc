import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { md5Hex } from './md5';

export const DEFAULT_LASTFM_ENDPOINT = 'https://ws.audioscrobbler.com/2.0/';
export const DEFAULT_LISTENBRAINZ_ENDPOINT = 'https://api.listenbrainz.org';

export interface ScrobbleTrackMeta {
  videoId: string;
  title: string;
  artist: string;
  album?: string | null;
  durationSec?: number | null;
}

export interface ScrobbleSettings {
  lastFmEnabled: boolean;
  lastFmEndpoint: string;
  lastFmApiKey: string;
  lastFmApiSecret: string;
  lastFmSessionKey: string;
  lastFmUsername: string;

  listenBrainzEnabled: boolean;
  listenBrainzEndpoint: string;
  listenBrainzToken: string;
  listenBrainzUsername: string;

  setLastFm: (patch: Partial<Pick<ScrobbleSettings, 'lastFmEnabled' | 'lastFmEndpoint' | 'lastFmApiKey' | 'lastFmApiSecret' | 'lastFmSessionKey' | 'lastFmUsername'>>) => void;
  disconnectLastFm: () => void;
  setListenBrainz: (patch: Partial<Pick<ScrobbleSettings, 'listenBrainzEnabled' | 'listenBrainzEndpoint' | 'listenBrainzToken' | 'listenBrainzUsername'>>) => void;
  disconnectListenBrainz: () => void;
}

const memoryFallback: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

function scrobbleStorage(): StateStorage {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted environments.
  }
  return memoryFallback;
}

export const useScrobbleSettings = create<ScrobbleSettings>()(
  persist(
    (set) => ({
      lastFmEnabled: false,
      lastFmEndpoint: DEFAULT_LASTFM_ENDPOINT,
      lastFmApiKey: '',
      lastFmApiSecret: '',
      lastFmSessionKey: '',
      lastFmUsername: '',

      listenBrainzEnabled: false,
      listenBrainzEndpoint: DEFAULT_LISTENBRAINZ_ENDPOINT,
      listenBrainzToken: '',
      listenBrainzUsername: '',

      setLastFm: (patch) => set(patch),
      disconnectLastFm: () =>
        set({
          lastFmEnabled: false,
          lastFmSessionKey: '',
          lastFmUsername: '',
        }),

      setListenBrainz: (patch) => set(patch),
      disconnectListenBrainz: () =>
        set({
          listenBrainzEnabled: false,
          listenBrainzToken: '',
          listenBrainzUsername: '',
        }),
    }),
    {
      name: 'bitchord:scrobble',
      version: 1,
      storage: createJSONStorage(scrobbleStorage),
    },
  ),
);

/** Builds canonical Last.fm `api_sig` according to AudioScrobbler v2.0 spec. */
export function signLastFmParams(params: Record<string, string>, apiSecret: string): string {
  const keys = Object.keys(params)
    .filter((k) => k !== 'format' && k !== 'callback')
    .sort();
  const base = keys.map((k) => `${k}${params[k]}`).join('') + apiSecret;
  return md5Hex(base);
}

function normalizedLastFmUrl(endpoint: string): string {
  const clean = endpoint.trim() || DEFAULT_LASTFM_ENDPOINT;
  return clean.endsWith('/') ? clean : clean;
}

function normalizedLbUrl(endpoint: string): string {
  return (endpoint.trim() || DEFAULT_LISTENBRAINZ_ENDPOINT).replace(/\/+$/, '');
}

async function lastFmPost(
  endpoint: string,
  params: Record<string, string>,
  apiSecret: string,
): Promise<Record<string, unknown>> {
  const body = new URLSearchParams({
    ...params,
    api_sig: signLastFmParams(params, apiSecret),
    format: 'json',
  });
  const res = await fetch(normalizedLastFmUrl(endpoint), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: body.toString(),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || data.error) {
    throw new Error(String(data.message ?? `Last.fm error ${String(data.error ?? res.status)}`));
  }
  return data;
}

export async function fetchLastFmAuthToken(
  endpoint: string,
  apiKey: string,
  apiSecret: string,
): Promise<string> {
  const data = await lastFmPost(endpoint, { method: 'auth.getToken', api_key: apiKey }, apiSecret);
  if (typeof data.token !== 'string' || !data.token) {
    throw new Error('Did not receive Last.fm auth token');
  }
  return data.token;
}

export async function exchangeLastFmSession(
  endpoint: string,
  apiKey: string,
  apiSecret: string,
  token: string,
): Promise<{ key: string; name: string }> {
  const data = await lastFmPost(
    endpoint,
    { method: 'auth.getSession', api_key: apiKey, token },
    apiSecret,
  );
  const sess = data.session as { key?: string; name?: string } | undefined;
  if (!sess?.key || !sess?.name) throw new Error('Authorization not completed yet on Last.fm');
  return { key: sess.key, name: sess.name };
}

export async function validateListenBrainzToken(
  endpoint: string,
  token: string,
): Promise<{ valid: boolean; username: string | null }> {
  const cleanToken = token.trim();
  if (!cleanToken) throw new Error('Enter a ListenBrainz user token');
  const res = await fetch(`${normalizedLbUrl(endpoint)}/1/validate-token`, {
    headers: { Authorization: `Token ${cleanToken}` },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { valid?: boolean; user_name?: string };
  return { valid: data.valid === true, username: data.user_name ?? null };
}

export function buildListenBrainzPayload(
  listenType: 'playing_now' | 'single',
  track: ScrobbleTrackMeta,
  listenedAtSec?: number,
) {
  const primaryArtist = (track.artist.split(',')[0] ?? track.artist).trim();
  const trackMetadata: Record<string, unknown> = {
    artist_name: primaryArtist || 'Unknown Artist',
    track_name: track.title,
  };
  if (track.album) trackMetadata.release_name = track.album;
  const additionalInfo: Record<string, unknown> = {
    media_player: 'BitChord PC',
    submission_client: 'BitChord PC',
  };
  if (track.durationSec && track.durationSec > 0) {
    additionalInfo.duration_ms = Math.round(track.durationSec * 1000);
  }
  trackMetadata.additional_info = additionalInfo;

  const entry: Record<string, unknown> = { track_metadata: trackMetadata };
  if (listenType === 'single') {
    entry.listened_at = listenedAtSec ?? Math.floor(Date.now() / 1000);
  }
  return { listen_type: listenType, payload: [entry] };
}

async function sendNowPlaying(track: ScrobbleTrackMeta): Promise<void> {
  const s = useScrobbleSettings.getState();
  const primaryArtist = (track.artist.split(',')[0] ?? track.artist).trim();
  if (!track.title || !primaryArtist) return;

  if (s.lastFmEnabled && s.lastFmSessionKey && s.lastFmApiKey && s.lastFmApiSecret) {
    const params: Record<string, string> = {
      method: 'track.updateNowPlaying',
      api_key: s.lastFmApiKey,
      sk: s.lastFmSessionKey,
      artist: primaryArtist,
      track: track.title,
    };
    if (track.album) params.album = track.album;
    if (track.durationSec && track.durationSec > 0) params.duration = String(Math.round(track.durationSec));
    void lastFmPost(s.lastFmEndpoint, params, s.lastFmApiSecret).catch(() => {});
  }

  if (s.listenBrainzEnabled && s.listenBrainzToken) {
    void fetch(`${normalizedLbUrl(s.listenBrainzEndpoint)}/1/submit-listens`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${s.listenBrainzToken}`,
      },
      body: JSON.stringify(buildListenBrainzPayload('playing_now', track)),
    }).catch(() => {});
  }
}

async function sendScrobble(track: ScrobbleTrackMeta, startedAtSec: number): Promise<void> {
  const s = useScrobbleSettings.getState();
  const primaryArtist = (track.artist.split(',')[0] ?? track.artist).trim();
  if (!track.title || !primaryArtist) return;

  if (s.lastFmEnabled && s.lastFmSessionKey && s.lastFmApiKey && s.lastFmApiSecret) {
    const params: Record<string, string> = {
      method: 'track.scrobble',
      api_key: s.lastFmApiKey,
      sk: s.lastFmSessionKey,
      'artist[0]': primaryArtist,
      'track[0]': track.title,
      'timestamp[0]': String(startedAtSec),
    };
    if (track.album) params['album[0]'] = track.album;
    if (track.durationSec && track.durationSec > 0) params['duration[0]'] = String(Math.round(track.durationSec));
    void lastFmPost(s.lastFmEndpoint, params, s.lastFmApiSecret).catch(() => {});
  }

  if (s.listenBrainzEnabled && s.listenBrainzToken) {
    void fetch(`${normalizedLbUrl(s.listenBrainzEndpoint)}/1/submit-listens`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${s.listenBrainzToken}`,
      },
      body: JSON.stringify(buildListenBrainzPayload('single', track, startedAtSec)),
    }).catch(() => {});
  }
}

/** Reports Now Playing & Scrobbles to Last.fm and ListenBrainz automatically. */
export function startScrobbleReporter(
  getSnapshot: () => { playing: boolean; track: ScrobbleTrackMeta | null },
): () => void {
  let active: {
    videoId: string;
    track: ScrobbleTrackMeta;
    startedAtSec: number;
    accumulatedMs: number;
    nowPlayingSent: boolean;
    scrobbled: boolean;
    thresholdMs: number;
  } | null = null;
  let lastTick = performance.now();

  const timer = window.setInterval(() => {
    const now = performance.now();
    const delta = Math.max(0, Math.min(8_000, now - lastTick));
    lastTick = now;

    const snap = getSnapshot();
    if (!snap.playing || !snap.track?.videoId) return;

    if (!active || active.videoId !== snap.track.videoId) {
      const lenMs = snap.track.durationSec && snap.track.durationSec > 0 ? snap.track.durationSec * 1000 : 0;
      const thresholdMs = lenMs > 0 ? Math.max(30_000, Math.min(Math.round(lenMs / 2), 240_000)) : 30_000;
      active = {
        videoId: snap.track.videoId,
        track: snap.track,
        startedAtSec: Math.floor(Date.now() / 1000),
        accumulatedMs: 0,
        nowPlayingSent: false,
        scrobbled: false,
        thresholdMs,
      };
    }

    active.accumulatedMs += delta;
    if (!active.nowPlayingSent && active.accumulatedMs >= 4_000) {
      active.nowPlayingSent = true;
      void sendNowPlaying(active.track);
    }
    if (!active.scrobbled && active.accumulatedMs >= active.thresholdMs) {
      active.scrobbled = true;
      void sendScrobble(active.track, active.startedAtSec);
    }
  }, 2_000);

  return () => window.clearInterval(timer);
}
