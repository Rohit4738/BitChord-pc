import { dialog, protocol, type BrowserWindow, type CustomScheme } from 'electron';
import crypto from 'node:crypto';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, join, normalize, relative, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { ensureAppFolders } from './appPaths';
import { isSupportedAudioExtension, parseAudioFileTags } from './audioTags';
import { configGet, configSet } from './configStore';

export const LOCAL_SCHEME = 'bitchord-local';

export const localScheme: CustomScheme = {
  scheme: LOCAL_SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
};

export interface LocalTrackRecord {
  id: string; // "local:<sha1>"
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

const MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.wav': 'audio/wav',
  '.weba': 'audio/webm',
  '.webm': 'audio/webm',
};

const MAX_SCAN_FILES = 15_000;
const SKIP_DIRS = new Set(['node_modules', '.git', '$recycle.bin', 'system volume information']);

let cachedTracks: LocalTrackRecord[] | null = null;
/** Active file registry (both local tracks and offline downloads) resolved safely by ID. */
const streamRegistry = new Map<string, string>();

export function registerStreamPath(id: string, filePath: string): void {
  streamRegistry.set(id, resolve(filePath));
}

export function unregisterStreamPath(id: string): void {
  streamRegistry.delete(id);
}

export function localStreamUrlFor(id: string): string {
  return `${LOCAL_SCHEME}://media/${encodeURIComponent(id)}`;
}

function libraryIndexFile(): string {
  return join(ensureAppFolders(), 'config', 'local-library.json');
}

function thumbnailsDir(): string {
  return join(ensureAppFolders(), 'thumbnails');
}

function writeCoverThumbnail(id: string, art: { data: Uint8Array; mime: string }): string | null {
  try {
    const ext = /png/i.test(art.mime) ? 'png' : 'jpg';
    const hash = crypto.createHash('sha1').update(id).digest('hex').slice(0, 16);
    const filename = `local-${hash}.${ext}`;
    const fullPath = join(thumbnailsDir(), filename);
    if (!existsSync(fullPath)) {
      mkdirSync(dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, art.data);
    }
    return `${LOCAL_SCHEME}://thumb/${encodeURIComponent(filename)}`;
  } catch {
    return null;
  }
}

export function getLocalFolders(): string[] {
  const saved = configGet().localFolders;
  if (!Array.isArray(saved)) return [];
  return saved.filter((p): p is string => typeof p === 'string' && p.trim().length > 0).map((p) => normalize(p));
}

export function addLocalFolder(folderPath: string): string[] {
  const normalized = resolve(folderPath);
  if (!existsSync(normalized)) return getLocalFolders();
  const current = getLocalFolders();
  if (!current.some((f) => f.toLowerCase() === normalized.toLowerCase())) {
    const next = [...current, normalized];
    configSet({ localFolders: next });
    return next;
  }
  return current;
}

export function removeLocalFolder(folderPath: string): string[] {
  const normalized = resolve(folderPath).toLowerCase();
  const next = getLocalFolders().filter((f) => resolve(f).toLowerCase() !== normalized);
  configSet({ localFolders: next });
  // Prune removed folder tracks immediately
  const list = loadCachedLocalTracks().filter((t) => resolve(t.folder).toLowerCase() !== normalized);
  saveCachedLocalTracks(list);
  return next;
}

export async function pickAndAddLocalFolder(parent: BrowserWindow | null): Promise<{ folders: string[]; added: string | null }> {
  const opts = { properties: ['openDirectory'] as ('openDirectory')[] };
  const result = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts);
  if (result.canceled || !result.filePaths[0]) {
    return { folders: getLocalFolders(), added: null };
  }
  const chosen = resolve(result.filePaths[0]);
  return { folders: addLocalFolder(chosen), added: chosen };
}

function loadCachedLocalTracks(): LocalTrackRecord[] {
  if (cachedTracks) return cachedTracks;
  try {
    const raw = JSON.parse(readFileSync(libraryIndexFile(), 'utf8')) as unknown;
    if (Array.isArray(raw)) {
      cachedTracks = raw.filter((item): item is LocalTrackRecord => {
        if (!item || typeof item !== 'object') return false;
        const r = item as LocalTrackRecord;
        return typeof r.id === 'string' && typeof r.filePath === 'string' && existsSync(r.filePath);
      });
    } else {
      cachedTracks = [];
    }
  } catch {
    cachedTracks = [];
  }
  for (const t of cachedTracks) registerStreamPath(t.id, t.filePath);
  return cachedTracks;
}

function saveCachedLocalTracks(tracks: LocalTrackRecord[]): void {
  cachedTracks = tracks;
  const file = libraryIndexFile();
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  writeFileSync(temp, JSON.stringify(tracks, null, 2));
  renameSync(temp, file);
}

export function listLocalTracks(): LocalTrackRecord[] {
  return loadCachedLocalTracks();
}

export function scanLocalLibrary(): LocalTrackRecord[] {
  const folders = getLocalFolders();
  const prevByPath = new Map<string, LocalTrackRecord>();
  for (const item of loadCachedLocalTracks()) {
    prevByPath.set(resolve(item.filePath).toLowerCase(), item);
  }

  const nextTracks: LocalTrackRecord[] = [];
  const seenPaths = new Set<string>();

  const walk = (dir: string, rootFolder: string) => {
    if (nextTracks.length >= MAX_SCAN_FILES) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (nextTracks.length >= MAX_SCAN_FILES) break;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name.toLowerCase())) continue;
        walk(full, rootFolder);
      } else if (entry.isFile() && isSupportedAudioExtension(extname(entry.name))) {
        const canonical = resolve(full);
        const key = canonical.toLowerCase();
        if (seenPaths.has(key)) continue;
        seenPaths.add(key);

        let stat;
        try {
          stat = statSync(canonical);
        } catch {
          continue;
        }
        const existing = prevByPath.get(key);
        if (existing && Math.abs(existing.mtimeMs - stat.mtimeMs) < 10 && existing.sizeBytes === stat.size) {
          const updated: LocalTrackRecord = { ...existing, folder: rootFolder };
          nextTracks.push(updated);
          registerStreamPath(updated.id, updated.filePath);
          continue;
        }

        const hash = crypto.createHash('sha1').update(canonical).digest('hex').slice(0, 16);
        const id = `local:${hash}`;
        const tags = parseAudioFileTags(canonical);
        const parentAlbum = basename(dirname(canonical));
        const artworkUrl = tags.artwork ? writeCoverThumbnail(id, tags.artwork) : null;
        const record: LocalTrackRecord = {
          id,
          title: tags.title,
          artist: tags.artist,
          album: tags.album ?? (parentAlbum && parentAlbum !== basename(rootFolder) ? parentAlbum : null),
          trackNumber: tags.trackNumber,
          durationSec: tags.durationSec,
          sampleRateHz: tags.sampleRateHz,
          channels: tags.channels,
          bitDepth: tags.bitDepth,
          codec: tags.codec,
          folder: rootFolder,
          filePath: canonical,
          sizeBytes: stat.size,
          mtimeMs: stat.mtimeMs,
          artworkUrl,
        };
        nextTracks.push(record);
        registerStreamPath(record.id, record.filePath);
      }
    }
  };

  for (const folder of folders) {
    if (existsSync(folder)) walk(folder, folder);
  }

  nextTracks.sort((a, b) => a.artist.localeCompare(b.artist) || (a.album ?? '').localeCompare(b.album ?? '') || a.title.localeCompare(b.title));
  saveCachedLocalTracks(nextTracks);
  return nextTracks;
}

/**
 * Serves registered local music files & downloaded tracks via `bitchord-local://media/<id>`
 * and extracted cover art via `bitchord-local://thumb/<filename>` with full HTTP Range
 * support and strict path allowlisting so arbitrary files on disk are never exposed.
 */
export function serveLocalMedia(pageOrigin: string): void {
  loadCachedLocalTracks();
  protocol.handle(LOCAL_SCHEME, (request) => {
    const origin = request.headers.get('origin');
    if (origin && origin !== pageOrigin) return new Response(null, { status: 403 });
    const cors = {
      'Access-Control-Allow-Origin': origin ?? pageOrigin,
      'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Content-Type, Accept-Ranges',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, HEAD', 'Access-Control-Allow-Headers': 'Range' },
      });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: cors });
    }

    const url = new URL(request.url);
    const kind = url.host;
    const rawParam = decodeURIComponent(url.pathname.replace(/^\/+/, ''));

    if (kind === 'thumb') {
      const safeName = basename(rawParam);
      const thumbs = thumbnailsDir();
      const target = resolve(join(thumbs, safeName));
      const rel = relative(thumbs, target);
      if (!safeName || rel.startsWith('..') || !existsSync(target)) {
        return new Response(null, { status: 404, headers: cors });
      }
      const mime = /\.png$/i.test(target) ? 'image/png' : 'image/jpeg';
      const data = readFileSync(target);
      return new Response(request.method === 'HEAD' ? null : data, {
        status: 200,
        headers: { ...cors, 'Content-Type': mime, 'Content-Length': String(data.byteLength) },
      });
    }

    if (kind !== 'media') {
      return new Response(null, { status: 404, headers: cors });
    }

    const filePath = streamRegistry.get(rawParam);
    if (!filePath || !existsSync(filePath)) {
      return new Response(null, { status: 404, headers: cors });
    }

    const stat = statSync(filePath);
    const total = stat.size;
    const mime = MIME_BY_EXT[extname(filePath).toLowerCase()] ?? 'application/octet-stream';
    const rangeHeader = request.headers.get('range');

    if (rangeHeader) {
      const m = rangeHeader.match(/^bytes=(\d+)-(\d*)$/i);
      if (m) {
        const start = Number.parseInt(m[1]!, 10);
        const end = m[2] ? Math.min(total - 1, Number.parseInt(m[2], 10)) : total - 1;
        if (start >= 0 && start <= end && end < total) {
          const chunkSize = end - start + 1;
          const body =
            request.method === 'HEAD'
              ? null
              : (Readable.toWeb(createReadStream(filePath, { start, end })) as unknown as ReadableStream);
          return new Response(body, {
            status: 206,
            headers: {
              ...cors,
              'Content-Type': mime,
              'Accept-Ranges': 'bytes',
              'Content-Length': String(chunkSize),
              'Content-Range': `bytes ${start}-${end}/${total}`,
            },
          });
        }
        return new Response(null, {
          status: 416,
          headers: { ...cors, 'Content-Range': `bytes */${total}` },
        });
      }
    }

    const body =
      request.method === 'HEAD'
        ? null
        : (Readable.toWeb(createReadStream(filePath)) as unknown as ReadableStream);
    return new Response(body, {
      status: 200,
      headers: {
        ...cors,
        'Content-Type': mime,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(total),
      },
    });
  });
}
