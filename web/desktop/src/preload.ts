import { contextBridge, ipcRenderer, webFrame } from 'electron';
import {
  BRIDGE_CHANNEL,
  errorResponse,
  isBridgeRequest,
  type BridgeEvent,
  type BridgeEventMessage,
} from '@bitchord/shared/bridge';

/**
 * The desktop app's half of the bridge's relay transport, the one the
 * Firefox extension's content script (web/extension/entrypoints/relay.content.ts)
 * provides: the page's window messages go to the main process over IPC, and
 * the answers and pushes come back as window messages. The page's own code
 * (detectExtension, relayBridge) is unchanged.
 *
 * It runs in an isolated world, so the page can't reach ipcRenderer.
 */

/**
 * Tells the site it's the desktop app (web/app/src/config.ts), so it doesn't
 * ask for the extension, and gives its Settings page the app's own settings
 * (web/app/src/desktop.ts).
 */
contextBridge.exposeInMainWorld('bitchordDesktop', {
  platform: process.platform,
  settings: {
    get: () => ipcRenderer.invoke('bitchord-desktop:settings'),
    set: (change: unknown) => ipcRenderer.invoke('bitchord-desktop:set-settings', change),
  },
  paths: {
    root: () => ipcRenderer.invoke('bitchord-app:get-root'),
  },
  downloads: {
    save: (name: string, extension: string, bytes: Uint8Array, meta?: unknown) =>
      ipcRenderer.invoke('bitchord-downloads:save', name, extension, bytes, meta),
    list: () => ipcRenderer.invoke('bitchord-downloads:list'),
    delete: (target: string) => ipcRenderer.invoke('bitchord-downloads:delete', target),
    reveal: (path: string | null) => ipcRenderer.invoke('bitchord-downloads:reveal', path),
  },
  localMusic: {
    folders: () => ipcRenderer.invoke('bitchord-local:folders'),
    pickFolder: () => ipcRenderer.invoke('bitchord-local:pick-folder'),
    removeFolder: (folder: string) => ipcRenderer.invoke('bitchord-local:remove-folder', folder),
    tracks: () => ipcRenderer.invoke('bitchord-local:tracks'),
    scan: () => ipcRenderer.invoke('bitchord-local:scan'),
  },
  network: {
    getProxy: () => ipcRenderer.invoke('bitchord-network:get-proxy'),
    setProxy: (settings: unknown) => ipcRenderer.invoke('bitchord-network:set-proxy', settings),
  },
  storage: {
    stats: () => ipcRenderer.invoke('bitchord-storage:stats'),
    clearCache: () => ipcRenderer.invoke('bitchord-storage:clear-cache'),
  },
  config: {
    get: () => ipcRenderer.invoke('bitchord-config:get'),
    set: (patch: unknown) => ipcRenderer.invoke('bitchord-config:set', patch),
  },
  playback: {
    get: () => ipcRenderer.invoke('bitchord-playback:get'),
    set: (state: unknown) => ipcRenderer.invoke('bitchord-playback:set', state),
    saveNow: (state: unknown) => ipcRenderer.send('bitchord-playback:save-now', state),
    updateThumbar: (state: {
      hasTrack: boolean;
      playing: boolean;
      hasNext: boolean;
      shuffle: boolean;
      repeat: 'off' | 'all' | 'one';
    }) => ipcRenderer.send('bitchord-playback:thumbar', state),
    onThumbarAction: (callback: (action: 'toggleShuffle' | 'previous' | 'togglePlay' | 'next' | 'cycleRepeat') => void) => {
      const handler = (_event: unknown, action: 'toggleShuffle' | 'previous' | 'togglePlay' | 'next' | 'cycleRepeat') =>
        callback(action);
      ipcRenderer.on('bitchord-playback:thumbar-action', handler);
      return () => ipcRenderer.removeListener('bitchord-playback:thumbar-action', handler);
    },
  },
  windowControls: {
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
  },
  window: {
    state: () => ipcRenderer.invoke('bitchord-window:state'),
    setFullScreen: (on: boolean) => ipcRenderer.invoke('bitchord-window:set-fullscreen', on),
    setMini: (on: boolean, alwaysOnTop?: boolean) => ipcRenderer.invoke('bitchord-window:set-mini', on, alwaysOnTop),
    onStateChange: (callback: (state: { maximized: boolean; fullscreen: boolean; mini: boolean }) => void) => {
      const handler = (_event: unknown, value: { maximized: boolean; fullscreen: boolean; mini: boolean }) => callback(value);
      ipcRenderer.on('bitchord-desktop:window-state', handler);
      return () => ipcRenderer.removeListener('bitchord-desktop:window-state', handler);
    },
  },
  deepLink: {
    take: () => ipcRenderer.invoke('bitchord-app:take-deep-link'),
    on: (callback: (url: string) => void) => {
      const handler = (_event: unknown, url: string) => callback(url);
      ipcRenderer.on('bitchord-desktop:deep-link', handler);
      return () => ipcRenderer.removeListener('bitchord-desktop:deep-link', handler);
    },
  },
  discord: {
    state: () => ipcRenderer.invoke('bitchord-discord:state'),
    setEnabled: (on: boolean) => ipcRenderer.invoke('bitchord-discord:set-enabled', on),
    reconnect: () => ipcRenderer.invoke('bitchord-discord:reconnect'),
    setPresence: (track: unknown, options: unknown) =>
      ipcRenderer.send('bitchord-discord:set-presence', track, options),
    onStateChange: (callback: (state: unknown) => void) => {
      const handler = (_event: unknown, value: unknown) => callback(value);
      ipcRenderer.on('bitchord-discord:state', handler);
      return () => ipcRenderer.removeListener('bitchord-discord:state', handler);
    },
  },
  memory: {
    stats: () => ipcRenderer.invoke('bitchord-memory:stats'),
    trim: () => ipcRenderer.invoke('bitchord-memory:trim-now'),
  },
});

ipcRenderer.on('bitchord-memory:trim', () => {
  try {
    webFrame.clearCache();
    (globalThis as { gc?: () => void }).gc?.();
  } catch {
    // Best-effort memory release.
  }
});

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window || event.origin !== location.origin) return;
  if (!isBridgeRequest(event.data)) return;
  const request = event.data;
  ipcRenderer
    .invoke('bitchord-bridge:call', request)
    .then((response: unknown) => {
      if (response) window.postMessage(response, location.origin);
    })
    .catch((error: unknown) => window.postMessage(errorResponse(request.id, 'internal', String(error)), location.origin));
});

ipcRenderer.on('bitchord-bridge:event', (_event, payload: BridgeEvent) => {
  const message: BridgeEventMessage = { channel: BRIDGE_CHANNEL, direction: 'event', payload };
  window.postMessage(message, location.origin);
});
