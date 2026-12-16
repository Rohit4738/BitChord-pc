import { connect, type Socket } from 'node:net';
import crypto from 'node:crypto';
import { join } from 'node:path';
import { discordButtonLabel, type DiscordNowPlaying, type DiscordPresenceOptions } from '@bitchord/shared/bridge';

export const APPLICATION_ID = '1543679166967193620';
const PROJECT_URL = 'https://github.com/Rohit4738/BitChord-pc';
const DEFAULT_BUTTON_1 = 'Listen on YouTube Music';
const DEFAULT_BUTTON_2 = 'BitChord PC';

const OP = {
  HANDSHAKE: 0,
  FRAME: 1,
  CLOSE: 2,
  PING: 3,
  PONG: 4,
} as const;

const ACTIVITY_TYPES: Record<DiscordPresenceOptions['activityType'], number> = {
  playing: 0,
  listening: 2,
  watching: 3,
  competing: 5,
};

export interface DesktopDiscordUser {
  id: string;
  username: string;
  globalName: string | null;
}

export interface DesktopDiscordState {
  available: boolean;
  enabled: boolean;
  connected: boolean;
  connecting: boolean;
  user: DesktopDiscordUser | null;
  lastError: string | null;
}

export function encodeIpcFrame(opcode: number, payload: unknown): Buffer {
  const json = Buffer.from(JSON.stringify(payload), 'utf8');
  const packet = Buffer.allocUnsafe(8 + json.length);
  packet.writeInt32LE(opcode, 0);
  packet.writeInt32LE(json.length, 4);
  json.copy(packet, 8);
  return packet;
}

export function decodeIpcFrames(buffer: Buffer): { frames: Array<{ opcode: number; data: unknown }>; rest: Buffer } {
  const frames: Array<{ opcode: number; data: unknown }> = [];
  let offset = 0;
  while (offset + 8 <= buffer.length) {
    const opcode = buffer.readInt32LE(offset);
    const length = buffer.readInt32LE(offset + 4);
    if (length < 0 || length > 4 * 1024 * 1024) {
      // Corrupt frame header: drop buffer cleanly.
      return { frames, rest: Buffer.alloc(0) };
    }
    if (offset + 8 + length > buffer.length) break;
    const raw = buffer.subarray(offset + 8, offset + 8 + length).toString('utf8');
    offset += 8 + length;
    try {
      frames.push({ opcode, data: JSON.parse(raw) });
    } catch {
      frames.push({ opcode, data: raw });
    }
  }
  return { frames, rest: offset > 0 ? buffer.subarray(offset) : buffer };
}

function clampRpcText(text: string | null | undefined, fallback: string, maxLen = 128): string {
  const trimmed = (text ?? '').trim() || fallback;
  const padded = trimmed.length < 2 ? `${trimmed} ` : trimmed;
  return padded.length > maxLen ? `${padded.slice(0, maxLen - 1)}…` : padded;
}

export function buildRpcActivity(
  track: DiscordNowPlaying,
  options: DiscordPresenceOptions,
  nowMs = Date.now(),
): Record<string, unknown> {
  const rate = track.playbackRate > 0 ? track.playbackRate : 1;
  const titleText = rate !== 1 ? `${track.title} [${rate.toFixed(2)}x]` : track.title;
  const isYtVideo = /^[A-Za-z0-9_-]{11}$/.test(track.videoId);
  const watchUrl = isYtVideo ? `https://music.youtube.com/watch?v=${track.videoId}` : null;

  const buttons: Array<{ label: string; url: string }> = [];
  if (options.button1Visible && watchUrl) {
    const label = discordButtonLabel(options.button1Text, DEFAULT_BUTTON_1, track).slice(0, 32);
    if (label) buttons.push({ label, url: watchUrl });
  }
  if (options.button2Visible) {
    const label = discordButtonLabel(options.button2Text, DEFAULT_BUTTON_2, track).slice(0, 32);
    if (label) buttons.push({ label, url: PROJECT_URL });
  }

  const art = track.artworkUrl?.startsWith('https://') || track.artworkUrl?.startsWith('http://') ? track.artworkUrl : null;
  const partSuffix = track.partLabel ? ` · ${track.partLabel}` : '';
  const stateLine = `${track.artist}${partSuffix}`;
  const largeText = track.album ? `${track.title} · ${track.album}` : track.title;
  const hasSessionStart = typeof track.sessionStartedAt === 'number' && track.sessionStartedAt > 0;
  const timestamps = hasSessionStart
    ? { start: Math.round(track.sessionStartedAt as number) }
    : {
        start: Math.round(nowMs - track.positionMs / rate),
        ...(track.durationMs > 0
          ? { end: Math.round(nowMs + Math.max(0, track.durationMs - track.positionMs) / rate) }
          : {}),
      };
  const activity: Record<string, unknown> = {
    type: ACTIVITY_TYPES[options.activityType] ?? 2,
    details: clampRpcText(titleText, 'BitChord'),
    state: clampRpcText(stateLine, 'Music'),
    timestamps,
    assets: {
      large_image: art ?? 'bitchord',
      large_text: clampRpcText(largeText, track.title),
    },
  };
  if (buttons.length > 0) activity.buttons = buttons.slice(0, 2);
  return activity;
}

function ipcSocketPaths(): string[] {
  if (process.platform === 'win32') {
    return Array.from({ length: 10 }, (_, i) => `\\\\.\\pipe\\discord-ipc-${i}`);
  }
  const baseDirs = [
    process.env.XDG_RUNTIME_DIR,
    process.env.TMPDIR,
    process.env.TMP,
    process.env.TEMP,
    '/tmp',
  ].filter((x): x is string => Boolean(x));
  const candidates: string[] = [];
  for (const dir of baseDirs) {
    for (let i = 0; i < 6; i++) {
      candidates.push(join(dir, `discord-ipc-${i}`));
      candidates.push(join(dir, 'app/com.discordapp.Discord', `discord-ipc-${i}`));
      candidates.push(join(dir, 'snap.discord', `discord-ipc-${i}`));
    }
  }
  return [...new Set(candidates)];
}

function tryOpenPipe(path: string, timeoutMs = 600): Promise<Socket | null> {
  return new Promise((resolve) => {
    let settled = false;
    const sock = connect(path);
    const done = (result: Socket | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      sock.removeListener('error', onErr);
      sock.removeListener('connect', onConn);
      if (!result) sock.destroy();
      resolve(result);
    };
    const onConn = () => done(sock);
    const onErr = () => done(null);
    const timer = setTimeout(() => done(null), timeoutMs);
    sock.once('connect', onConn);
    sock.once('error', onErr);
  });
}

/**
 * Native local Discord Desktop IPC client (`\\.\pipe\discord-ipc-0..9`).
 * Connects directly to the running Discord desktop app with zero login or user token required.
 */
export class DiscordLocalRpc {
  private enabled = true;
  private socket: Socket | null = null;
  private buffer: Buffer = Buffer.alloc(0);
  private connected = false;
  private connecting = false;
  private user: DesktopDiscordUser | null = null;
  private lastError: string | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryDelayMs = 4_000;
  private lastPayload: { track: DiscordNowPlaying | null; options: DiscordPresenceOptions } | null = null;
  private listeners = new Set<(state: DesktopDiscordState) => void>();
  private disposed = false;

  constructor(initialEnabled = true) {
    this.enabled = initialEnabled;
    if (this.enabled) void this.connectLoop();
  }

  state(): DesktopDiscordState {
    return {
      available: true,
      enabled: this.enabled,
      connected: this.connected,
      connecting: this.connecting,
      user: this.user,
      lastError: this.lastError,
    };
  }

  onState(cb: (state: DesktopDiscordState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit(): void {
    const snap = this.state();
    for (const cb of this.listeners) cb(snap);
  }

  setEnabled(on: boolean): DesktopDiscordState {
    if (this.enabled === on) return this.state();
    this.enabled = on;
    clearTimeout(this.retryTimer);
    if (!on) {
      this.clearNow();
      this.disconnect();
    } else {
      this.retryDelayMs = 4_000;
      void this.connectLoop();
    }
    this.emit();
    return this.state();
  }

  reconnectNow(): void {
    if (!this.enabled || this.disposed) return;
    clearTimeout(this.retryTimer);
    this.retryDelayMs = 4_000;
    if (!this.connected && !this.connecting) void this.connectLoop();
  }

  setPresence(track: DiscordNowPlaying | null, options: DiscordPresenceOptions): void {
    this.lastPayload = { track, options };
    if (!this.enabled || this.disposed) return;
    if (!this.connected) {
      if (!this.connecting) {
        clearTimeout(this.retryTimer);
        this.retryDelayMs = 4_000;
        void this.connectLoop();
      }
      return;
    }
    this.sendPresence(track, options);
  }

  private sendPresence(track: DiscordNowPlaying | null, options: DiscordPresenceOptions): void {
    if (!this.socket || !this.connected) return;
    const activity = track ? buildRpcActivity(track, options) : undefined;
    try {
      this.socket.write(
        encodeIpcFrame(OP.FRAME, {
          cmd: 'SET_ACTIVITY',
          args: activity ? { pid: process.pid, activity } : { pid: process.pid },
          nonce: crypto.randomUUID(),
        }),
      );
    } catch {
      this.handleDrop('Failed to send Discord RPC activity');
    }
  }

  clearNow(): void {
    if (this.socket && this.connected) {
      try {
        this.socket.write(
          encodeIpcFrame(OP.FRAME, {
            cmd: 'SET_ACTIVITY',
            args: { pid: process.pid },
            nonce: crypto.randomUUID(),
          }),
        );
      } catch {
        // Ignore socket write errors on teardown.
      }
    }
  }

  private async connectLoop(): Promise<void> {
    if (this.disposed || !this.enabled || this.connected || this.connecting) return;
    this.connecting = true;
    this.emit();

    let sock: Socket | null = null;
    for (const path of ipcSocketPaths()) {
      if (this.disposed || !this.enabled) break;
      sock = await tryOpenPipe(path);
      if (sock) break;
    }

    if (!sock || this.disposed || !this.enabled) {
      sock?.destroy();
      this.connecting = false;
      this.connected = false;
      this.user = null;
      this.emit();
      this.scheduleRetry();
      return;
    }

    this.socket = sock;
    this.buffer = Buffer.alloc(0);

    sock.on('data', (chunk) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      this.buffer = this.buffer.length ? Buffer.concat([this.buffer, buf]) : buf;
      const { frames, rest } = decodeIpcFrames(this.buffer);
      this.buffer = Buffer.from(rest);
      for (const frame of frames) {
        if (frame.opcode === OP.PING) {
          sock.write(encodeIpcFrame(OP.PONG, frame.data));
          continue;
        }
        if (frame.opcode === OP.CLOSE) {
          this.handleDrop('Discord closed the RPC pipe');
          return;
        }
        const msg = frame.data as { cmd?: string; evt?: string; data?: { user?: Record<string, unknown>; message?: string } } | null;
        if (msg?.cmd === 'DISPATCH' && msg.evt === 'READY') {
          const u = msg.data?.user;
          this.connected = true;
          this.connecting = false;
          this.lastError = null;
          this.retryDelayMs = 4_000;
          this.user =
            u && typeof u.username === 'string'
              ? {
                  id: String(u.id ?? ''),
                  username: u.username,
                  globalName: typeof u.global_name === 'string' ? u.global_name : null,
                }
              : null;
          this.emit();
          if (this.lastPayload) {
            this.sendPresence(this.lastPayload.track, this.lastPayload.options);
          }
        } else if (msg?.evt === 'ERROR') {
          this.lastError = typeof msg.data?.message === 'string' ? msg.data.message : 'Discord RPC error';
          this.emit();
        }
      }
    });

    sock.on('close', () => this.handleDrop());
    sock.on('error', () => this.handleDrop());

    try {
      sock.write(encodeIpcFrame(OP.HANDSHAKE, { v: 1, client_id: APPLICATION_ID }));
    } catch {
      this.handleDrop('Handshake write failed');
    }
  }

  private handleDrop(reason?: string): void {
    const wasConnected = this.connected || this.connecting;
    this.disconnect();
    if (reason) this.lastError = reason;
    if (wasConnected) this.emit();
    if (this.enabled && !this.disposed) this.scheduleRetry();
  }

  private scheduleRetry(): void {
    if (this.disposed || !this.enabled) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => void this.connectLoop(), this.retryDelayMs);
    this.retryDelayMs = Math.min(30_000, Math.round(this.retryDelayMs * 1.8));
  }

  private disconnect(): void {
    clearTimeout(this.retryTimer);
    this.connected = false;
    this.connecting = false;
    this.user = null;
    this.buffer = Buffer.alloc(0);
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.destroy();
      this.socket = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.clearNow();
    this.disconnect();
    this.listeners.clear();
  }
}
