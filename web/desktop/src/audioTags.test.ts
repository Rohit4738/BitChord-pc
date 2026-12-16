import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isSupportedAudioExtension, parseAudioFileTags } from './audioTags';

function buildId3TextFrame(id: string, text: string): Buffer {
  const payload = Buffer.concat([Buffer.from([0x03]), Buffer.from(text, 'utf8')]);
  const hdr = Buffer.alloc(10);
  hdr.write(id, 0, 4, 'ascii');
  hdr.writeUInt32BE(payload.length, 4);
  return Buffer.concat([hdr, payload]);
}

describe('audioTags', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length) {
      const dir = tempDirs.pop()!;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('recognizes supported desktop audio formats', () => {
    expect(isSupportedAudioExtension('.mp3')).toBe(true);
    expect(isSupportedAudioExtension('.FLAC')).toBe(true);
    expect(isSupportedAudioExtension('.opus')).toBe(true);
    expect(isSupportedAudioExtension('.txt')).toBe(false);
  });

  it('parses ID3v2 title, artist, album, and track number from an MP3 file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bc-tags-'));
    tempDirs.push(dir);
    const mp3 = join(dir, 'sample.mp3');
    const frames = Buffer.concat([
      buildId3TextFrame('TIT2', 'Midnight City'),
      buildId3TextFrame('TPE1', 'M83'),
      buildId3TextFrame('TALB', "Hurry Up, We're Dreaming"),
      buildId3TextFrame('TRCK', '2/10'),
    ]);
    const header = Buffer.alloc(10);
    header.write('ID3', 0, 3, 'ascii');
    header[3] = 3; // ID3v2.3
    const len = frames.length;
    header[6] = (len >> 21) & 0x7f;
    header[7] = (len >> 14) & 0x7f;
    header[8] = (len >> 7) & 0x7f;
    header[9] = len & 0x7f;
    writeFileSync(mp3, Buffer.concat([header, frames, Buffer.alloc(32)]));

    const parsed = parseAudioFileTags(mp3);
    expect(parsed.title).toBe('Midnight City');
    expect(parsed.artist).toBe('M83');
    expect(parsed.album).toBe("Hurry Up, We're Dreaming");
    expect(parsed.trackNumber).toBe(2);
    expect(parsed.codec).toBe('MP3');
  });

  it('falls back cleanly to Artist - Title filenames when no tags exist', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bc-tags-'));
    tempDirs.push(dir);
    const song = join(dir, 'Daft Punk - Instant Crush.opus');
    writeFileSync(song, Buffer.from('not-an-ogg-header'));

    const parsed = parseAudioFileTags(song);
    expect(parsed.artist).toBe('Daft Punk');
    expect(parsed.title).toBe('Instant Crush');
    expect(parsed.codec).toBe('Opus');
  });
});
