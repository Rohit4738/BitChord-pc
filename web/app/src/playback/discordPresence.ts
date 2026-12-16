import { useEffect, useState } from 'react';
import type { DiscordNowPlaying } from '@bitchord/shared/bridge';
import { desktop, type DesktopDiscordState } from '@/desktop';
import { getBridge } from '@/extension/bridge';
import { useDiscord, useDiscordOptions } from '@/extension/useDiscord';
import { sizedArtwork } from '@/lib/artwork';
import { resolveBestPartWindows } from '@/playback/bestPart';
import { getRecordedBestPartWindows, resolveSongPartLabel } from '@/playback/bestPartStore';
import { getAudio, usePlayer } from '@/state/player';

/**
 * Tells the extension what's playing, for the Discord card (prompt §7.2).
 * The same moments PlaybackService pushes on:
 * - a track change, or playback resuming: a new presence;
 * - a seek: new timestamps, since Discord draws the bar from them itself;
 * - a pause: the card comes down, or Discord would count on through a stopped song;
 * - a change to the card's options.
 * A buffering stall and the gap while the next track loads are not pauses.
 * Nothing in between: the countdown is Discord's own arithmetic.
 */

/** Discord draws the sleeve at about 96 dp; 480 px covers it on any density (DiscordRPC.ART_PX). */
const ART_PX = 480;

function nowPlaying(sessionStartedAt: number | null): DiscordNowPlaying | null {
  const { nowPlaying: np, queue, index } = usePlayer.getState();
  const audio = getAudio();
  if (!np) return null;
  const durationSec = audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : np.durationSec;
  const positionMs = Math.max(0, Math.round((audio?.currentTime ?? 0) * 1000));
  const durationMs = Math.max(0, Math.round(durationSec * 1000));
  const recorded = getRecordedBestPartWindows(np.videoId);
  const windows =
    recorded.length > 0
      ? recorded
      : resolveBestPartWindows({
          heatmap: null,
          lyrics: null,
          energyCurve: null,
          energyWindowSec: 1,
          durationMs,
        });
  const partLabel = resolveSongPartLabel(positionMs, durationMs, windows);
  return {
    videoId: np.videoId,
    title: np.title,
    artist: np.artist,
    album: queue[index]?.track.album?.name ?? null,
    artworkUrl: np.artworkUrl ? sizedArtwork(np.artworkUrl, ART_PX) : null,
    positionMs,
    durationMs,
    playbackRate: audio?.playbackRate || 1,
    partLabel,
    sessionStartedAt,
  };
}

export function startPublisher(transport: 'gateway' | 'ipc' = 'gateway'): () => void {
  /** What was last sent: a track (and the part/options it was pushed for), or a clear. */
  let sent: string | null = null;
  let lastVideoId: string | null = null;
  let lastPart: string | null = null;
  let sessionVideoId: string | null = null;
  let sessionStartedAt: number | null = null;
  let pausedAt: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** A push asked to be fresh (a seek, a resume) and not yet sent: a seek buffers before it plays again. */
  let forced = false;

  const publish = () => {
    const { status, nowPlaying: active } = usePlayer.getState();
    const options = useDiscordOptions.getState().options;

    const deliver = (track: DiscordNowPlaying | null) => {
      if (transport === 'ipc') {
        desktop?.discord?.setPresence(track, options);
        return;
      }
      const bridge = getBridge();
      if (!bridge) return;
      void bridge
        .call('discord.presence', { track, options }, track ? { timeoutMs: 30_000 } : undefined)
        .catch(() => (sent = null));
    };

    if (status === 'idle' || status === 'error' || !active) {
      sessionVideoId = null;
      sessionStartedAt = null;
      pausedAt = null;
      lastVideoId = null;
      lastPart = null;
      if (sent === 'clear') return;
      sent = 'clear';
      deliver(null);
      return;
    }

    if (status === 'paused') {
      if (pausedAt === null && sessionStartedAt !== null) {
        pausedAt = Date.now();
      }
      if (sent === 'clear') return;
      sent = 'clear';
      deliver(null);
      return;
    }

    if (status !== 'playing') return; // loading or buffering: wait for the music

    const now = Date.now();
    if (sessionVideoId !== active.videoId || sessionStartedAt === null) {
      sessionVideoId = active.videoId;
      sessionStartedAt = now;
      pausedAt = null;
    } else if (pausedAt !== null) {
      sessionStartedAt += Math.max(0, now - pausedAt);
      pausedAt = null;
    }

    const track = nowPlaying(sessionStartedAt);
    if (!track) return;
    const key = `${track.videoId}|${track.partLabel ?? ''}|${JSON.stringify(options)}`;
    if (!forced && sent === key) return;
    forced = false;
    sent = key;
    lastVideoId = track.videoId;
    lastPart = track.partLabel ?? null;
    deliver(track);
  };
  // Status flips in bursts (loading → buffering → playing); answer the last one,
  // keeping any forced push from earlier in the burst.
  const soon = (force = false) => {
    if (force) forced = true;
    clearTimeout(timer);
    timer = setTimeout(publish, 400);
  };

  let audio: HTMLMediaElement | null = null;
  const onSeeked = () => soon(true);
  const bindAudio = () => {
    audio?.removeEventListener('seeked', onSeeked);
    audio = getAudio();
    audio?.addEventListener('seeked', onSeeked);
  };
  bindAudio();

  const offPlayer = usePlayer.subscribe((state, before) => {
    // The decks are made on the first play, and a crossfade swaps them: follow the element, not the counter.
    if (getAudio() !== audio) bindAudio();
    if (state.nowPlaying?.videoId !== before.nowPlaying?.videoId || state.status !== before.status) {
      // Resuming after a pause is a fresh push: the old timestamps are stale.
      soon(before.status === 'paused' && state.status === 'playing');
    }
  });
  const offOptions = useDiscordOptions.subscribe(() => soon());
  const partWatch = setInterval(() => {
    if (usePlayer.getState().status !== 'playing') return;
    const current = nowPlaying(sessionStartedAt);
    if (!current) return;
    if (current.videoId === lastVideoId && (current.partLabel ?? null) !== lastPart) {
      publish();
    }
  }, 1500);
  soon(true);

  return () => {
    clearTimeout(timer);
    clearInterval(partWatch);
    offPlayer();
    offOptions();
    audio?.removeEventListener('seeked', onSeeked);
  };
}

/** Live state of desktop native Discord IPC connection, null on web. */
export function useDesktopDiscordState(): DesktopDiscordState | null {
  const [rpcState, setRpcState] = useState<DesktopDiscordState | null>(null);
  useEffect(() => {
    const api = desktop?.discord;
    if (!api) return;
    let alive = true;
    void api.state().then((st) => {
      if (alive && st) setRpcState(st);
    });
    const off = api.onStateChange((st) => setRpcState(st));
    return () => {
      alive = false;
      off();
    };
  }, []);
  return rpcState;
}

/** Mounted once in the shell: publishes via Gateway token if connected, else native Discord Desktop IPC. */
export function useDiscordPresence(): void {
  const status = useDiscord();
  const rpc = useDesktopDiscordState();
  const gatewayActive = status.state === 'ready' && status.discord.available && status.discord.connected && status.discord.enabled;
  const ipcActive = !gatewayActive && Boolean(rpc?.enabled);
  const mode = gatewayActive ? 'gateway' : ipcActive ? 'ipc' : null;
  useEffect(() => (mode ? startPublisher(mode) : undefined), [mode]);
}
