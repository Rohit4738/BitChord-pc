import { useMutation, useQuery } from '@tanstack/react-query';
import type { Track } from '@/data/music/types';
import type { QueueSource } from '@/playback/queue/timeline';
import { queryClient } from '@/lib/queryClient';

/**
 * The desktop app's own API (web/desktop/src/preload.ts), present only when
 * the site runs there. The bridge itself goes through window messages, as
 * with the extension; this is just the app's window behaviour.
 */
export interface DesktopSettings {
  /** Closing the window keeps BitChord running in the system tray (the menu bar on macOS). */
  closeToTray: boolean;
  /** Register hardware media keys (Play/Pause, Next, Previous, Stop) while in background. */
  globalMediaKeys?: boolean;
  /** Automatically publish listening activity directly to the local Discord desktop app over IPC. */
  discordRpc?: boolean;
  /** Aggressively release unused image caches & OS working sets while minimized or idle. */
  ecoMemory?: boolean;
}

export interface DesktopDiscordState {
  available: boolean;
  enabled: boolean;
  connected: boolean;
  connecting: boolean;
  user: { id: string; username: string; globalName: string | null } | null;
  lastError: string | null;
}

export interface DesktopMemoryStats {
  totalWorkingSetMb: number;
  processCount: number;
}

export interface SavedPlayback {
  accountId: string | null;
  track: Track;
  positionSec: number;
  durationSec: number;
  source: QueueSource | null;
  savedAt: number;
}

interface WindowControls {
  minimize(): void;
  maximize(): void;
  close(): void;
}

export interface DownloadMetaInput {
  videoId?: string;
  title?: string;
  artist?: string;
  album?: string | null;
  durationSec?: number | null;
  thumbnailUrl?: string | null;
  format?: string | null;
}

export interface DownloadedTrack {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  album: string | null;
  durationSec: number | null;
  thumbnailUrl: string | null;
  format: string;
  filePath: string;
  sizeBytes: number;
  downloadedAt: number;
  streamUrl: string;
}

export interface LocalTrack {
  id: string;
  title: string;
  artist: string;
  album: string | null;
  trackNumber: number | null;
  durationSec: number | null;
  sampleRateHz: number | null;
  channels: number | null;
  bitDepth: number | null;
  codec: string;
  folder: string;
  filePath: string;
  sizeBytes: number;
  mtimeMs: number;
  artworkUrl: string | null;
}

export type ProxyMode = 'system' | 'direct' | 'fixed_servers' | 'pac_script';

export interface ProxySettings {
  mode: ProxyMode;
  proxyRules: string;
  pacUrl: string;
  bypassList: string;
}

export interface StorageBreakdown {
  downloadsBytes: number;
  thumbnailsBytes: number;
  lyricsBytes: number;
  cacheBytes: number;
  httpCacheBytes: number;
  totalBytes: number;
}

interface DesktopWindow {
  state(): Promise<{ maximized: boolean; fullscreen: boolean; mini?: boolean }>;
  setFullScreen(on: boolean): Promise<boolean>;
  setMini?(on: boolean, alwaysOnTop?: boolean): Promise<boolean>;
  onStateChange?(callback: (state: { maximized: boolean; fullscreen: boolean; mini?: boolean }) => void): () => void;
}

export type ThumbarAction = 'toggleShuffle' | 'previous' | 'togglePlay' | 'next' | 'cycleRepeat' | 'stop';

export interface ThumbarState {
  hasTrack: boolean;
  playing: boolean;
  hasNext: boolean;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
}

interface DesktopApi {
  platform: string;
  settings: {
    get(): Promise<DesktopSettings>;
    set(change: Partial<DesktopSettings>): Promise<DesktopSettings>;
  };
  paths?: {
    root(): Promise<string>;
  };
  downloads?: {
    /** Saves into Music/BitChord/downloads; the full path, or null when refused. */
    save(name: string, extension: string, bytes: Uint8Array, meta?: DownloadMetaInput): Promise<string | null>;
    list?(): Promise<DownloadedTrack[]>;
    delete?(target: string): Promise<boolean>;
    /** Shows a saved file in the file manager (the folder, given null). */
    reveal(path: string | null): Promise<boolean>;
  };
  localMusic?: {
    folders(): Promise<string[]>;
    pickFolder(): Promise<{ folders: string[]; added: string | null }>;
    removeFolder(folder: string): Promise<string[]>;
    tracks(): Promise<LocalTrack[]>;
    scan(): Promise<LocalTrack[]>;
  };
  network?: {
    getProxy(): Promise<ProxySettings>;
    setProxy(settings: ProxySettings): Promise<ProxySettings>;
  };
  storage?: {
    stats(): Promise<StorageBreakdown>;
    clearCache(): Promise<StorageBreakdown>;
  };
  config?: {
    get(): Promise<Record<string, unknown>>;
    set(patch: Record<string, unknown>): Promise<Record<string, unknown>>;
  };
  playback?: {
    get(): Promise<SavedPlayback | null>;
    set(state: SavedPlayback): Promise<SavedPlayback | null>;
    saveNow(state: SavedPlayback): void;
    updateThumbar?(state: ThumbarState): void;
    onThumbarAction?(callback: (action: ThumbarAction) => void): () => void;
  };
  windowControls?: WindowControls;
  window?: DesktopWindow;
  deepLink?: {
    take(): Promise<string | null>;
    on(callback: (url: string) => void): () => void;
  };
  discord?: {
    state(): Promise<DesktopDiscordState>;
    setEnabled(on: boolean): Promise<DesktopDiscordState>;
    reconnect(): Promise<DesktopDiscordState>;
    setPresence(track: unknown, options: unknown): void;
    onStateChange(callback: (state: DesktopDiscordState) => void): () => void;
  };
  memory?: {
    stats(): Promise<DesktopMemoryStats>;
    trim(): Promise<DesktopMemoryStats>;
  };
}

export const desktop: DesktopApi | null =
  typeof window !== 'undefined' ? ((window as { bitchordDesktop?: DesktopApi }).bitchordDesktop ?? null) : null;

const settingsKey = ['desktop', 'settings'] as const;

export function useDesktopSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => desktop!.settings.get(), enabled: !!desktop, staleTime: Infinity });
}

export function useSetDesktopSettings() {
  return useMutation({
    mutationFn: (change: Partial<DesktopSettings>) => desktop!.settings.set(change),
    onMutate: (change) => {
      const before = queryClient.getQueryData<DesktopSettings>(settingsKey);
      if (before) queryClient.setQueryData(settingsKey, { ...before, ...change });
      return before;
    },
    onSuccess: (settings) => queryClient.setQueryData(settingsKey, settings),
    onError: (_error, _change, before) => before && queryClient.setQueryData(settingsKey, before),
  });
}
