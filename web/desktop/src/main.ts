// First: the `browser` global the extension's lib code expects.
import { chromeUserAgent, EXTENSION_ORIGIN, extensionStorage, setTabsHost } from './browserShim';

import { app, BrowserWindow, ipcMain, net, protocol, screen, session } from 'electron';
import { existsSync, statSync } from 'node:fs';
import { join, normalize, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { errorResponse, isBridgeRequest, type BridgeEvent, type Capability } from '@bitchord/shared/bridge';
import { handleAddonRequest, isAddonRequest, mediaScheme, serveAddonMedia } from './addons';
import * as discord from '../../extension/lib/discord';
import { createCookieWatcher, createDispatcher } from '../../extension/lib/dispatch';
import { LYRIC_ORIGINS } from '../../extension/lib/lyricHosts';
import { installRules } from '../../extension/lib/rules';
import { installEngine, type RequestContext } from './dnr';
import { DiscordLocalRpc } from './discordRpc';
import { getMemoryStats, releaseMemoryWhileHidden, trimAppMemory } from './memory';
import { closeToTray, flushDesktopSettings, onSessionEnd, settingsNow, setUpTray } from './tray';
import { setUpThumbar, type ThumbarController } from './thumbar';
import { ensureAppFolders } from './appPaths';
import { deleteDownload, listDownloads, revealDownload, saveDownload } from './downloads';
import {
  getLocalFolders,
  listLocalTracks,
  localScheme,
  pickAndAddLocalFolder,
  removeLocalFolder,
  scanLocalLibrary,
  serveLocalMedia,
} from './localMusic';
import { configFlush, configGet, configSet } from './configStore';
import { MediaKeysController } from './mediaKeys';
import { playbackFlush, playbackGet, playbackSaveNow, playbackSet } from './playbackStore';
import { applyProxySettings, getProxySettings } from './proxyConfig';
import { clearAppCaches, getStorageBreakdown } from './storageStats';
import {
  MINI_MIN_HEIGHT,
  MINI_MIN_WIDTH,
  NORMAL_MIN_HEIGHT,
  NORMAL_MIN_WIDTH,
  resolveInitialBounds,
  resolveMiniBounds,
  type PersistedWindowState,
  type Rect,
} from './windowState';
import { browserWindows, closeBrowserWindow, openBrowserWindow, openExternally, opensInApp } from './windows';


/**
 * BitChord's desktop app: the web player (web/app's build) in a window, with
 * the companion extension's work done here instead of in a browser
 * extension. The page finds it as it finds the Firefox extension, through
 * window messages (preload.ts relays them over IPC), so the site's code is
 * the same.
 */

const APP_SCHEME = 'app';
const APP_ORIGIN = `${APP_SCHEME}://bitchord`;
const DEV_ORIGIN = 'http://localhost:5173';
const DEV = process.argv.includes('--dev');
const PAGE_ORIGIN = DEV ? DEV_ORIGIN : APP_ORIGIN;

const RENDERER_DIR = join(__dirname, '..', 'renderer');

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
  },
  // Addon audio, fetched without an Origin (addons.ts).
  mediaScheme,
  // Local files and offline downloads, streamed safely with HTTP Range.
  localScheme,
]);

// Sites see Chrome; Google's sign-in windows keep Electron's own agent (windows.ts).
app.userAgentFallback = chromeUserAgent();

// A music player works while it's behind other windows or in the tray. Left
// to itself, Chromium treats a window that isn't in front as backgrounded and
// runs it at a lower priority (on Windows 11, in efficiency mode): Automix's
// analysis of a song took 172 s instead of 70 s, and its memory stayed up
// for as long.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-background-timer-throttling');

// `gc()` + capped old-space keeps V8 memory tight (~320 MB ceiling) and caps disk/media caches.
app.commandLine.appendSwitch('js-flags', '--expose-gc --max-old-space-size=320 --optimize-for-size');
app.commandLine.appendSwitch('disk-cache-size', String(64 * 1024 * 1024));
app.commandLine.appendSwitch('media-cache-size', String(48 * 1024 * 1024));
app.commandLine.appendSwitch(
  'disable-features',
  'MediaRouter,OptimizationHints,LensStandalone,AutofillServerCommunication',
);

if (!app.requestSingleInstanceLock()) app.quit();

let mainWindow: BrowserWindow | null = null;
let thumbar: ThumbarController | null = null;
let mediaKeys: MediaKeysController | null = null;
let discordRpc: DiscordLocalRpc | null = null;
let miniMode = false;
let windowSaveTimer: ReturnType<typeof setTimeout> | undefined;

function extractDeepLink(argv: readonly string[]): string | null {
  return argv.find((arg) => typeof arg === 'string' && arg.toLowerCase().startsWith('bitchord://')) ?? null;
}

let pendingDeepLink: string | null = extractDeepLink(process.argv);

function deliverDeepLink(url: string): void {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isLoading()) {
    pendingDeepLink = url;
    return;
  }
  pendingDeepLink = null;
  mainWindow.webContents.send('bitchord-desktop:deep-link', url);
}

// ---- The site, from the app's own files ------------------------------------------

/** app://bitchord/<path> → renderer/<path>; anything that isn't a file is the SPA's index.html. */
function serveRenderer(): void {
  protocol.handle(APP_SCHEME, (request) => {
    const { pathname } = new URL(request.url);
    const relative = normalize(decodeURIComponent(pathname)).replace(/^[\\/]+/, '');
    let file = join(RENDERER_DIR, relative);
    if (!file.startsWith(RENDERER_DIR + sep) || !existsSync(file) || statSync(file).isDirectory()) {
      file = join(RENDERER_DIR, 'index.html');
    }
    return net.fetch(pathToFileURL(file).toString(), { bypassCustomProtocolHandlers: true });
  });
}

// ---- Header rules ----------------------------------------------------------------

const appHost = () => new URL(PAGE_ORIGIN).hostname;

/** `scheme://host[:port]`. Node's URL calls a custom scheme's origin "null", so it's built by hand. */
function originOf(url: string | undefined): string | null {
  try {
    const { protocol, host } = new URL(url ?? '');
    return `${protocol}//${host}`;
  } catch {
    return null;
  }
}

/** BitChord's Listen Together and presence API, on whichever server the user picked. */
const PARTY_PATH = /^\/(api\/(time|parties|presence|stats\/live)|ws\/parties)(\/|$)/;

function isPartyRequest(request: RequestContext): boolean {
  if (request.own || request.initiator !== appHost()) return false;
  try {
    return PARTY_PATH.test(new URL(request.url).pathname);
  } catch {
    return false;
  }
}

const LYRIC_HOSTS = new Set<string>(LYRIC_ORIGINS);
const SCROBBLE_HOSTS = new Set<string>([
  'https://ws.audioscrobbler.com',
  'https://libre.fm',
  'https://www.libre.fm',
  'https://api.listenbrainz.org',
]);

function isScrobbleRequest(request: RequestContext): boolean {
  if (request.own || request.initiator !== appHost()) return false;
  try {
    return SCROBBLE_HOSTS.has(new URL(request.url).origin);
  } catch {
    return false;
  }
}

/**
 * The page asking a lyric provider directly. Some answer only the origins they
 * list (BetterLyrics, PaxSenix), so from app:// they'd fail CORS and fall back
 * to the bridge, with an error in the console each time; their replies get
 * `Access-Control-Allow-Origin: *` instead. The requests carry no cookies.
 */
function isLyricRequest(request: RequestContext): boolean {
  if (request.own || request.initiator !== appHost()) return false;
  try {
    return LYRIC_HOSTS.has(new URL(request.url).origin);
  } catch {
    return false;
  }
}

function deleteHeader(headers: Record<string, unknown>, name: string): void {
  for (const key of Object.keys(headers)) if (key.toLowerCase() === name) delete headers[key];
}

function installHeaderRules(): void {
  installEngine(session.defaultSession, {
    isAppContents: (id) => id !== undefined && mainWindow !== null && !mainWindow.isDestroyed() && mainWindow.webContents.id === id,
    appHost,
    // The party server accepts the browser origins it lists and native
    // clients, which send no Origin. The desktop app is the latter, as the
    // Android app is; its replies then get the CORS headers the page needs.
    extraRequestHeaders(request, headers) {
      if (isPartyRequest(request) || isScrobbleRequest(request)) deleteHeader(headers, 'origin');
    },
    extraResponseHeaders(request, headers) {
      if (isLyricRequest(request)) {
        deleteHeader(headers, 'access-control-allow-origin');
        headers['Access-Control-Allow-Origin'] = ['*'];
        return;
      }
      if (isScrobbleRequest(request)) {
        deleteHeader(headers, 'access-control-allow-origin');
        headers['Access-Control-Allow-Origin'] = ['*'];
        headers['Access-Control-Allow-Methods'] = ['GET, POST, OPTIONS'];
        headers['Access-Control-Allow-Headers'] = ['Content-Type, Authorization'];
        return;
      }
      if (!isPartyRequest(request) || request.resourceType === 'webSocket') return;
      deleteHeader(headers, 'access-control-allow-origin');
      headers['Access-Control-Allow-Origin'] = ['*'];
      headers['Access-Control-Allow-Methods'] = ['GET, POST, OPTIONS'];
      headers['Access-Control-Allow-Headers'] = ['Content-Type, Authorization'];
    },
  });
  void installRules([APP_ORIGIN, DEV_ORIGIN]);
}

// ---- The bridge ------------------------------------------------------------------

const CAPABILITIES: Capability[] = [
  'yt',
  'yt.auth',
  'yt.stats',
  'addon',
  'lyrics',
  'spotify',
  ...(discord.AVAILABLE ? (['discord'] as const) : []),
];

function broadcast(event: BridgeEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('bitchord-bridge:event', event);
}

const dispatch = createDispatcher({
  version: __BRIDGE_VERSION__,
  browser: 'chromium',
  capabilities: CAPABILITIES,
  broadcast,
});

/** Only the app's own page, at its own origin, talks to the bridge. */
function fromPage(event: { sender: Electron.WebContents; senderFrame?: Electron.WebFrameMain | null }): boolean {
  if (!mainWindow || event.sender !== mainWindow.webContents) return false;
  return originOf(event.senderFrame?.url) === PAGE_ORIGIN;
}

function serveBridge(): void {
  ipcMain.handle('bitchord-bridge:call', async (event, message: unknown) => {
    if (!isBridgeRequest(message)) return null;
    if (!fromPage(event)) return errorResponse(message.id, 'forbidden', 'Only the BitChord page may use the bridge.');
    return (isAddonRequest(message) ? handleAddonRequest(message) : dispatch(message)).catch((error: unknown) => errorResponse(message.id, 'internal', String(error)));
  });

  const onCookie = createCookieWatcher(broadcast);
  browser.cookies.onChanged.addListener(({ cookie }) => onCookie(cookie));

  discord.onDiscordState((data) => broadcast({ event: 'discord.state', data }));
  extensionStorage().onChanged((changes) => {
    if (!Object.keys(changes).some((key) => key.startsWith('discord.'))) return;
    void discord.discordState().then((data) => broadcast({ event: 'discord.state', data }));
  });

  setTabsHost({
    async open(url) {
      return openBrowserWindow(url, mainWindow).webContents.id;
    },
    list: browserWindows,
    close: closeBrowserWindow,
    async openExtensionPage(path) {
      // The extension's connect page asks for discord.com and then reads the
      // session; a desktop app has nothing to ask, so it goes straight on.
      if (path.startsWith('/discord.html')) {
        discord.connectFromTab(() => {}).catch((error: unknown) => console.warn('BitChord: connecting Discord failed', error));
        return;
      }
      console.warn(`BitChord: no desktop page for ${EXTENSION_ORIGIN}${path}`);
    },
  });
}

// ---- The window ------------------------------------------------------------------

function createMainWindow(): void {
  const cfg = configGet();
  const savedWindow = cfg.windowState as PersistedWindowState | undefined;
  const display = savedWindow?.bounds
    ? screen.getDisplayMatching(savedWindow.bounds)
    : screen.getPrimaryDisplay();
  const initialBounds = resolveInitialBounds(savedWindow?.bounds, display.workArea);

  mainWindow = new BrowserWindow({
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    minWidth: NORMAL_MIN_WIDTH,
    minHeight: NORMAL_MIN_HEIGHT,
    title: 'BitChord',
    show: false,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    frame: false,
    titleBarStyle: 'hidden',
    icon: join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // Playback keeps going, and its timers keep their pace, while minimised.
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  if (savedWindow?.maximized) mainWindow.maximize();
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  thumbar?.attach(mainWindow);

  const scheduleBoundsSave = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (windowSaveTimer) clearTimeout(windowSaveTimer);
    windowSaveTimer = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (miniMode) {
        if (!mainWindow.isFullScreen()) configSet({ miniBounds: mainWindow.getBounds() });
        return;
      }
      const maximized = mainWindow.isMaximized();
      const prev = configGet().windowState as PersistedWindowState | undefined;
      const bounds = maximized || mainWindow.isFullScreen() ? prev?.bounds : mainWindow.getNormalBounds();
      configSet({ windowState: { bounds, maximized } });
    }, 250);
  };

  // Tell the page when the window enters or leaves OS full screen, so the
  // full-screen player can show or hide its own toggle accordingly.
  // The page needs both flags: a maximized window already fills the screen (so
  // the in-app full-screen button is redundant there), while OS full screen is
  // the state the button itself enters and exits.
  const broadcastWindowState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send('bitchord-desktop:window-state', {
      maximized: mainWindow.isMaximized(),
      fullscreen: mainWindow.isFullScreen(),
      mini: miniMode,
    });
  };
  mainWindow.on('enter-full-screen', broadcastWindowState);
  mainWindow.on('leave-full-screen', broadcastWindowState);
  mainWindow.on('maximize', () => {
    broadcastWindowState();
    scheduleBoundsSave();
  });
  mainWindow.on('unmaximize', () => {
    broadcastWindowState();
    scheduleBoundsSave();
  });
  mainWindow.on('resize', scheduleBoundsSave);
  mainWindow.on('move', scheduleBoundsSave);

  // Sign-ins open in the app's own browser; every other link in the system's.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (opensInApp(url)) openBrowserWindow(url, mainWindow);
    else openExternally(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (originOf(url) === PAGE_ORIGIN) return;
    event.preventDefault();
    if (opensInApp(url)) openBrowserWindow(url, mainWindow);
    else openExternally(url);
  });

  // With the tray on, closing hides the window and the music keeps playing (tray.ts).
  mainWindow.on('close', (event) => mainWindow && closeToTray(mainWindow, event));
  // Windows: logging off or shutting down closes it for real.
  mainWindow.on('session-end', onSessionEnd);
  // Minimised, occluded, or blurred: trim decoded image cache & OS working sets.
  releaseMemoryWhileHidden(mainWindow, () => settingsNow().ecoMemory);
  let startupTrimmed = false;
  mainWindow.webContents.on('did-finish-load', () => {
    if (startupTrimmed) return;
    startupTrimmed = true;
    const w = mainWindow;
    setTimeout(() => {
      if (settingsNow().ecoMemory && w && !w.isDestroyed()) trimAppMemory(w);
    }, 8_000);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    discord.allPagesClosed();
    discordRpc?.clearNow();
    // Sign-in windows don't outlive the player (macOS keeps the app itself running).
    for (const { id } of browserWindows()) closeBrowserWindow(id);
  });

  void mainWindow.loadURL(`${PAGE_ORIGIN}/`);
  if (DEV) mainWindow.webContents.openDevTools({ mode: 'detach' });
}

/** Brings the window back: from the tray, the dock, or launching BitChord again. */
function showMainWindow(): void {
  if (!mainWindow) return createMainWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

app.on('second-instance', (_event, argv) => {
  showMainWindow();
  const url = extractDeepLink(argv);
  if (url) deliverDeepLink(url);
});

app.on('open-url', (event, url) => {
  event.preventDefault();
  showMainWindow();
  deliverDeepLink(url);
});

/** The page's Settings → Desktop section (web/app/src/desktop.ts, through preload.ts). */
async function serveDesktopSettings(): Promise<void> {
  const update = await setUpTray(() => mainWindow, createMainWindow);
  mediaKeys = new MediaKeysController(() => mainWindow, settingsNow().globalMediaKeys);
  discordRpc = new DiscordLocalRpc(settingsNow().discordRpc);
  discordRpc.onState((state) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('bitchord-discord:state', state);
  });

  ipcMain.handle('bitchord-desktop:settings', (event) => (fromPage(event) ? settingsNow() : null));
  ipcMain.handle('bitchord-desktop:set-settings', async (event, change: unknown) => {
    if (!fromPage(event) || !change || typeof change !== 'object') return null;
    const next = await update(change);
    mediaKeys?.setEnabled(next.globalMediaKeys);
    discordRpc?.setEnabled(next.discordRpc);
    return next;
  });

  ipcMain.handle('bitchord-discord:state', (event) => (fromPage(event) ? discordRpc?.state() ?? null : null));
  ipcMain.handle('bitchord-discord:set-enabled', async (event, on: unknown) => {
    if (!fromPage(event)) return null;
    const next = await update({ discordRpc: !!on });
    return discordRpc?.setEnabled(next.discordRpc) ?? null;
  });
  ipcMain.handle('bitchord-discord:reconnect', (event) => {
    if (!fromPage(event)) return null;
    discordRpc?.reconnectNow();
    return discordRpc?.state() ?? null;
  });
  ipcMain.on('bitchord-discord:set-presence', (event, track: unknown, options: unknown) => {
    if (!fromPage(event) || !discordRpc) return;
    discordRpc.setPresence((track ?? null) as never, options as never);
  });

  ipcMain.handle('bitchord-memory:stats', (event) => (fromPage(event) ? getMemoryStats() : null));
  ipcMain.handle('bitchord-memory:trim-now', (event) => {
    if (!fromPage(event)) return null;
    trimAppMemory(mainWindow);
    return getMemoryStats();
  });
}

app.whenReady().then(async () => {
  try {
    if (process.defaultApp && process.argv.length >= 2) {
      app.setAsDefaultProtocolClient('bitchord', process.execPath, [resolve(process.argv[1]!)]);
    } else {
      app.setAsDefaultProtocolClient('bitchord');
    }
  } catch {
    // Non-fatal on restricted environments.
  }
  ensureAppFolders();
  void applyProxySettings(getProxySettings());
  serveRenderer();
  serveAddonMedia(PAGE_ORIGIN);
  serveLocalMedia(PAGE_ORIGIN);
  installHeaderRules();
  serveBridge();
  await serveDesktopSettings();

  // The app's own folder in the user's Music directory, and its JSON config.
  ipcMain.handle('bitchord-app:get-root', (event) => (fromPage(event) ? ensureAppFolders() : null));
  ipcMain.handle('bitchord-app:take-deep-link', (event) => {
    if (!fromPage(event)) return null;
    const url = pendingDeepLink;
    pendingDeepLink = null;
    return url;
  });
  ipcMain.handle('bitchord-downloads:save', (event, name: unknown, extension: unknown, bytes: unknown, meta: unknown) =>
    fromPage(event) ? saveDownload(name, extension, bytes, meta) : null,
  );
  ipcMain.handle('bitchord-downloads:list', (event) => (fromPage(event) ? listDownloads() : []));
  ipcMain.handle('bitchord-downloads:delete', (event, target: unknown) => (fromPage(event) ? deleteDownload(target) : false));
  ipcMain.handle('bitchord-downloads:reveal', (event, path: unknown) => (fromPage(event) ? revealDownload(path) : false));
  ipcMain.handle('bitchord-local:folders', (event) => (fromPage(event) ? getLocalFolders() : []));
  ipcMain.handle('bitchord-local:pick-folder', (event) => (fromPage(event) ? pickAndAddLocalFolder(mainWindow) : { folders: [], added: null }));
  ipcMain.handle('bitchord-local:remove-folder', (event, folder: unknown) =>
    fromPage(event) && typeof folder === 'string' ? removeLocalFolder(folder) : getLocalFolders(),
  );
  ipcMain.handle('bitchord-local:tracks', (event) => (fromPage(event) ? listLocalTracks() : []));
  ipcMain.handle('bitchord-local:scan', (event) => (fromPage(event) ? scanLocalLibrary() : []));
  ipcMain.handle('bitchord-network:get-proxy', (event) => (fromPage(event) ? getProxySettings() : null));
  ipcMain.handle('bitchord-network:set-proxy', async (event, settings: unknown) =>
    fromPage(event) ? applyProxySettings(settings) : null,
  );
  ipcMain.handle('bitchord-storage:stats', async (event) => (fromPage(event) ? getStorageBreakdown() : null));
  ipcMain.handle('bitchord-storage:clear-cache', async (event) => (fromPage(event) ? clearAppCaches() : null));
  ipcMain.handle('bitchord-config:get', (event) => (fromPage(event) ? configGet() : null));
  ipcMain.handle('bitchord-config:set', (event, patch: unknown) => {
    if (!fromPage(event)) return null;
    if (patch && typeof patch === 'object' && !Array.isArray(patch)) configSet(patch as Record<string, unknown>);
    return configGet();
  });

  // Dedicated config/playback.json for resuming the last played song and its timestamp.
  ipcMain.handle('bitchord-playback:get', (event) => (fromPage(event) ? playbackGet() : null));
  ipcMain.handle('bitchord-playback:set', (event, state: unknown) => (fromPage(event) ? playbackSet(state) : null));
  ipcMain.on('bitchord-playback:save-now', (event, state: unknown) => {
    if (fromPage(event)) playbackSaveNow(state);
  });

  // Windows taskbar hover controls (Previous / Play-Pause / Next).
  thumbar = setUpThumbar(() => mainWindow);
  ipcMain.on('bitchord-playback:thumbar', (event, state: unknown) => {
    if (fromPage(event)) thumbar?.update(state);
  });

  // Window full screen, backed by the OS (Windows API) rather than the page's
  // document.fullscreenElement, so it remembers and restores the windowed bounds.
  ipcMain.handle('bitchord-window:state', (event) => (!fromPage(event) ? null : {
    maximized: mainWindow?.isMaximized() ?? false,
    fullscreen: mainWindow?.isFullScreen() ?? false,
    mini: miniMode,
  }));
  ipcMain.handle('bitchord-window:set-fullscreen', (event, on: unknown) => {
    if (!fromPage(event) || !mainWindow) return null;
    mainWindow.setFullScreen(!!on);
    return mainWindow.isFullScreen();
  });
  ipcMain.handle('bitchord-window:set-mini', (event, on: unknown, alwaysOnTop: unknown) => {
    if (!fromPage(event) || !mainWindow) return false;
    const wantMini = !!on;
    if (wantMini === miniMode) return miniMode;
    const cfg = configGet();
    if (wantMini) {
      if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      const prev = cfg.windowState as PersistedWindowState | undefined;
      configSet({ windowState: { bounds: mainWindow.getNormalBounds(), maximized: prev?.maximized ?? false } });
      miniMode = true;
      const display = screen.getDisplayMatching(mainWindow.getBounds());
      const miniBounds = resolveMiniBounds(cfg.miniBounds as Rect | undefined, display.workArea);
      mainWindow.setMinimumSize(MINI_MIN_WIDTH, MINI_MIN_HEIGHT);
      mainWindow.setBounds(miniBounds);
      mainWindow.setAlwaysOnTop(alwaysOnTop !== false, 'floating');
    } else {
      configSet({ miniBounds: mainWindow.getBounds() });
      miniMode = false;
      mainWindow.setAlwaysOnTop(false);
      mainWindow.setMinimumSize(NORMAL_MIN_WIDTH, NORMAL_MIN_HEIGHT);
      const saved = cfg.windowState as PersistedWindowState | undefined;
      const display = saved?.bounds ? screen.getDisplayMatching(saved.bounds) : screen.getPrimaryDisplay();
      mainWindow.setBounds(resolveInitialBounds(saved?.bounds, display.workArea));
      if (saved?.maximized) mainWindow.maximize();
    }
    mainWindow.webContents.send('bitchord-desktop:window-state', {
      maximized: mainWindow.isMaximized(),
      fullscreen: mainWindow.isFullScreen(),
      mini: miniMode,
    });
    return miniMode;
  });

  // Window control IPC for the frameless custom title bar.
  ipcMain.on('window:minimize', (event) => {
    if (fromPage(event)) mainWindow?.minimize();
  });
  ipcMain.on('window:maximize', (event) => {
    if (!fromPage(event) || !mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', (event) => {
    if (fromPage(event)) mainWindow?.close();
  });

  createMainWindow();
  app.on('activate', showMainWindow);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  discordRpc?.dispose();
  mediaKeys?.unregister();
  thumbar?.dispose();
  playbackFlush();
  extensionStorage().flush();
  flushDesktopSettings();
  configFlush();
});
