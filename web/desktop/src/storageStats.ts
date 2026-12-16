import { session } from 'electron';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ensureAppFolders } from './appPaths';

export interface StorageBreakdown {
  downloadsBytes: number;
  thumbnailsBytes: number;
  lyricsBytes: number;
  cacheBytes: number;
  httpCacheBytes: number;
  totalBytes: number;
}

function folderBytes(dir: string): number {
  if (!existsSync(dir)) return 0;
  let total = 0;
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) total += folderBytes(full);
      else if (entry.isFile()) total += statSync(full).size;
    }
  } catch {
    return total;
  }
  return total;
}

export async function getStorageBreakdown(): Promise<StorageBreakdown> {
  const root = ensureAppFolders();
  const downloadsBytes = folderBytes(join(root, 'downloads'));
  const thumbnailsBytes = folderBytes(join(root, 'thumbnails'));
  const lyricsBytes = folderBytes(join(root, 'lyrics'));
  const cacheBytes = folderBytes(join(root, 'cache'));
  const httpCacheBytes = await session.defaultSession.getCacheSize().catch(() => 0);
  return {
    downloadsBytes,
    thumbnailsBytes,
    lyricsBytes,
    cacheBytes,
    httpCacheBytes,
    totalBytes: downloadsBytes + thumbnailsBytes + lyricsBytes + cacheBytes + httpCacheBytes,
  };
}

export async function clearAppCaches(): Promise<StorageBreakdown> {
  const root = ensureAppFolders();
  for (const sub of ['cache', 'lyrics']) {
    const dir = join(root, sub);
    try {
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
    } catch {
      // Ignore locked temporary files.
    }
  }
  await session.defaultSession.clearCache().catch(() => {});
  return getStorageBreakdown();
}
