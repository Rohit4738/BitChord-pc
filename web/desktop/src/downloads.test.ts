import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  sandboxRoot: '',
  registeredStreams: new Map<string, string>(),
  showItemMock: vi.fn(),
}));

vi.mock('electron', () => ({
  shell: {
    showItemInFolder: state.showItemMock,
    openPath: vi.fn(),
  },
}));

vi.mock('./appPaths', () => ({
  ensureAppFolders: () => {
    mkdirSync(join(state.sandboxRoot, 'downloads'), { recursive: true });
    return state.sandboxRoot;
  },
}));

vi.mock('./localMusic', () => ({
  localStreamUrlFor: (id: string) => `bitchord-local://track/${encodeURIComponent(id)}`,
  registerStreamPath: (id: string, filePath: string) => {
    state.registeredStreams.set(id, filePath);
  },
  unregisterStreamPath: (id: string) => {
    state.registeredStreams.delete(id);
  },
}));

import { deleteDownload, getDownloadForVideoId, listDownloads, revealDownload, saveDownload } from './downloads';

describe('downloads store', () => {
  beforeEach(() => {
    state.sandboxRoot = mkdtempSync(join(tmpdir(), 'bitchord-dl-'));
    state.registeredStreams.clear();
    state.showItemMock.mockClear();
  });

  afterEach(() => {
    rmSync(state.sandboxRoot, { recursive: true, force: true });
  });

  it('saves, indexes, streams, reveals, and deletes offline audio files', async () => {
    const bytes = new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0x00, 0x01]);
    const savedPath = await saveDownload('AC/DC: Back in Black?', 'flac', bytes, {
      videoId: 'vid-123',
      title: 'Back In Black',
      artist: 'AC/DC',
      album: 'Back In Black',
      durationSec: 255,
      format: 'FLAC',
    });

    expect(savedPath).toBeTruthy();
    expect(existsSync(savedPath!)).toBe(true);
    expect(savedPath!.startsWith(join(state.sandboxRoot, 'downloads'))).toBe(true);

    const list = listDownloads();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: 'dl:vid-123',
      videoId: 'vid-123',
      title: 'Back In Black',
      artist: 'AC/DC',
      format: 'FLAC',
      sizeBytes: bytes.byteLength,
      streamUrl: 'bitchord-local://track/dl%3Avid-123',
    });
    expect(state.registeredStreams.get('dl:vid-123')).toBe(savedPath);
    expect(getDownloadForVideoId('vid-123')?.filePath).toBe(savedPath);

    expect(revealDownload(savedPath)).toBe(true);
    expect(state.showItemMock).toHaveBeenCalledWith(savedPath);

    expect(deleteDownload('vid-123')).toBe(true);
    expect(existsSync(savedPath!)).toBe(false);
    expect(state.registeredStreams.has('dl:vid-123')).toBe(false);
    expect(listDownloads()).toEqual([]);
  });

  it('rejects unsupported extensions and empty buffers', async () => {
    expect(await saveDownload('script', 'exe', new Uint8Array([1, 2, 3]))).toBeNull();
    expect(await saveDownload('empty', 'flac', new Uint8Array([]))).toBeNull();
  });
});
