import { shell } from 'electron';
import crypto from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, normalize, relative, resolve, sep } from 'node:path';
import { ensureAppFolders } from './appPaths';
import { parseAudioFileTags } from './audioTags';
import { localStreamUrlFor, registerStreamPath, unregisterStreamPath } from './localMusic';

/**
 * Downloads land in the app's own folder (Music/BitChord/downloads). The page
 * sends a name and the bytes; the name is cleaned here, never trusted as a path,
 * and only files inside that folder can be revealed, streamed offline, or removed.
 */
const MAX_BYTES = 1024 * 1024 * 1024;
const AUDIO_EXTENSIONS = new Set(['.flac', '.m4a', '.mp3', '.opus', '.ogg', '.webm', '.wav', '.aac', '.alac', '.mp4']);

export interface DownloadMetaInput {
  videoId?: string;
  title?: string;
  artist?: string;
  album?: string | null;
  durationSec?: number | null;
  thumbnailUrl?: string | null;
  format?: string | null;
}

export interface DownloadedTrackRecord {
  id: string; // "dl:<videoIdOrHash>"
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

function downloadsDir(): string {
  return join(ensureAppFolders(), 'downloads');
}

function indexFile(): string {
  return join(downloadsDir(), 'index.json');
}

/** "AC/DC: Back in Black?" → "AC-DC- Back in Black", trimmed of what Windows refuses. */
function cleanName(name: string): string {
  const cleaned = name
    .replace(/[\u0000-\u001f<>:"/\|?*]+/g, '-')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 150);
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(cleaned) || !cleaned ? 'Track' : cleaned;
}

function streamIdFor(videoId: string): string {
  return `dl:${videoId}`;
}

function readIndex(): DownloadedTrackRecord[] {
  const file = indexFile();
  let entries: DownloadedTrackRecord[] = [];
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    if (Array.isArray(raw)) {
      entries = raw.filter(
        (x): x is DownloadedTrackRecord =>
          !!x && typeof x === 'object' && typeof (x as DownloadedTrackRecord).filePath === 'string' && existsSync((x as DownloadedTrackRecord).filePath),
      );
    }
  } catch {
    entries = [];
  }

  // Reconcile any audio files in Music/BitChord/downloads not yet indexed.
  const dir = downloadsDir();
  const knownPaths = new Set(entries.map((e) => resolve(e.filePath).toLowerCase()));
  let changed = false;
  try {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      const ext = extname(name).toLowerCase();
      if (!AUDIO_EXTENSIONS.has(ext)) continue;
      const canon = resolve(full).toLowerCase();
      if (knownPaths.has(canon)) continue;
      try {
        const st = statSync(full);
        if (!st.isFile()) continue;
        const hash = crypto.createHash('sha1').update(canon).digest('hex').slice(0, 12);
        const videoId = `offline-${hash}`;
        const tags = parseAudioFileTags(full);
        const id = streamIdFor(videoId);
        entries.push({
          id,
          videoId,
          title: tags.title,
          artist: tags.artist,
          album: tags.album,
          durationSec: tags.durationSec,
          thumbnailUrl: null,
          format: tags.codec,
          filePath: full,
          sizeBytes: st.size,
          downloadedAt: Math.round(st.mtimeMs),
          streamUrl: localStreamUrlFor(id),
        });
        changed = true;
      } catch {
        // ignore unreadable entry
      }
    }
  } catch {
    // downloadsDir might be newly created
  }

  for (const e of entries) {
    e.id = e.id || streamIdFor(e.videoId);
    e.streamUrl = localStreamUrlFor(e.id);
    registerStreamPath(e.id, e.filePath);
  }
  if (changed) writeIndex(entries);
  return entries.sort((a, b) => b.downloadedAt - a.downloadedAt);
}

function writeIndex(entries: DownloadedTrackRecord[]): void {
  const file = indexFile();
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  writeFileSync(temp, JSON.stringify(entries, null, 2));
  renameSync(temp, file);
}

export function listDownloads(): DownloadedTrackRecord[] {
  return readIndex();
}

export function getDownloadForVideoId(videoId: string): DownloadedTrackRecord | null {
  return readIndex().find((d) => d.videoId === videoId) ?? null;
}

/** Writes [bytes] as [name].[extension] (numbered when taken), updates index.json, and returns the path. */
export async function saveDownload(
  name: unknown,
  extension: unknown,
  bytes: unknown,
  meta?: unknown,
): Promise<string | null> {
  if (typeof name !== 'string' || typeof extension !== 'string' || !(bytes instanceof Uint8Array)) return null;
  const ext = `.${extension.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  if (!AUDIO_EXTENSIONS.has(ext) || bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return null;
  const dir = downloadsDir();
  const base = cleanName(name);
  let path = join(dir, base + ext);
  for (let n = 2; existsSync(path); n++) path = join(dir, `${base} (${n})${ext}`);
  await writeFile(path, bytes);

  const info = meta && typeof meta === 'object' ? (meta as DownloadMetaInput) : {};
  const videoId =
    typeof info.videoId === 'string' && info.videoId.trim()
      ? info.videoId.trim()
      : `dl-${crypto.createHash('sha1').update(resolve(path)).digest('hex').slice(0, 12)}`;
  const id = streamIdFor(videoId);
  const current = readIndex().filter((e) => e.videoId !== videoId && resolve(e.filePath) !== resolve(path));
  const record: DownloadedTrackRecord = {
    id,
    videoId,
    title: typeof info.title === 'string' && info.title.trim() ? info.title.trim() : basename(path, ext),
    artist: typeof info.artist === 'string' ? info.artist.trim() : '',
    album: typeof info.album === 'string' ? info.album : null,
    durationSec: typeof info.durationSec === 'number' && Number.isFinite(info.durationSec) ? info.durationSec : null,
    thumbnailUrl: typeof info.thumbnailUrl === 'string' ? info.thumbnailUrl : null,
    format: typeof info.format === 'string' && info.format ? info.format : ext.slice(1).toUpperCase(),
    filePath: path,
    sizeBytes: bytes.byteLength,
    downloadedAt: Date.now(),
    streamUrl: localStreamUrlFor(id),
  };
  registerStreamPath(id, path);
  writeIndex([record, ...current]);
  return path;
}

export function deleteDownload(videoIdOrPath: unknown): boolean {
  if (typeof videoIdOrPath !== 'string' || !videoIdOrPath) return false;
  const dir = downloadsDir();
  const list = readIndex();
  const found = list.find(
    (d) =>
      d.videoId === videoIdOrPath ||
      d.id === videoIdOrPath ||
      resolve(d.filePath).toLowerCase() === resolve(videoIdOrPath).toLowerCase(),
  );
  if (!found) return false;
  const rel = relative(dir, normalize(found.filePath));
  if (rel && !rel.startsWith('..') && !rel.includes(`..${sep}`) && existsSync(found.filePath)) {
    try {
      unlinkSync(found.filePath);
    } catch {
      return false;
    }
  }
  unregisterStreamPath(found.id);
  writeIndex(list.filter((d) => d.id !== found.id));
  return true;
}

/** Shows [path] in the file manager, if it's a download; otherwise opens the downloads folder. */
export function revealDownload(path: unknown): boolean {
  const dir = downloadsDir();
  if (typeof path === 'string') {
    const target = normalize(path);
    const rel = relative(dir, target);
    if (rel && !rel.startsWith('..') && !rel.includes(`..${sep}`) && AUDIO_EXTENSIONS.has(extname(target).toLowerCase()) && existsSync(target)) {
      shell.showItemInFolder(target);
      return true;
    }
  }
  void shell.openPath(dir);
  return false;
}
