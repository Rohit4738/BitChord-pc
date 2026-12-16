import { openSync, readSync, closeSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';

export interface ParsedAudioTags {
  title: string;
  artist: string;
  album: string | null;
  trackNumber: number | null;
  durationSec: number | null;
  sampleRateHz: number | null;
  channels: number | null;
  bitDepth: number | null;
  codec: string;
  artwork?: { data: Uint8Array; mime: string } | null;
}

const AUDIO_EXTENSIONS: Record<string, string> = {
  '.mp3': 'MP3',
  '.flac': 'FLAC',
  '.m4a': 'AAC / M4A',
  '.aac': 'AAC',
  '.ogg': 'Vorbis',
  '.opus': 'Opus',
  '.wav': 'WAV PCM',
  '.weba': 'WebM',
  '.webm': 'WebM',
};

export function isSupportedAudioExtension(ext: string): boolean {
  return ext.toLowerCase() in AUDIO_EXTENSIONS;
}

function readSlice(fd: number, offset: number, length: number): Buffer {
  const buf = Buffer.allocUnsafe(length);
  const bytesRead = readSync(fd, buf, 0, length, offset);
  return bytesRead === length ? buf : buf.subarray(0, bytesRead);
}

function decodeTextFrame(buf: Buffer): string {
  if (buf.length < 2) return '';
  const enc = buf[0];
  const payload = buf.subarray(1);
  let text = '';
  if (enc === 0) text = payload.toString('latin1');
  else if (enc === 1) {
    // UTF-16 with BOM
    if (payload.length >= 2 && payload[0] === 0xff && payload[1] === 0xfe) {
      text = payload.subarray(2).toString('utf16le');
    } else if (payload.length >= 2 && payload[0] === 0xfe && payload[1] === 0xff) {
      const swapped = Buffer.from(payload.subarray(2));
      swapped.swap16();
      text = swapped.toString('utf16le');
    } else {
      text = payload.toString('utf16le');
    }
  } else if (enc === 2) {
    const swapped = Buffer.from(payload);
    swapped.swap16();
    text = swapped.toString('utf16le');
  } else {
    text = payload.toString('utf8');
  }
  return text.replace(/\0+$/g, '').trim();
}

function parseSynchsafe(buf: Buffer, offset: number): number {
  return (
    ((buf[offset]! & 0x7f) << 21) |
    ((buf[offset + 1]! & 0x7f) << 14) |
    ((buf[offset + 2]! & 0x7f) << 7) |
    (buf[offset + 3]! & 0x7f)
  );
}

function parseId3v2(fd: number, fileSize: number): Partial<ParsedAudioTags> {
  const header = readSlice(fd, 0, 10);
  if (header.length < 10 || header.toString('ascii', 0, 3) !== 'ID3') return {};
  const major = header[3]!;
  if (major < 2 || major > 4) return {};
  const tagSize = Math.min(fileSize - 10, parseSynchsafe(header, 6));
  if (tagSize <= 0) return {};

  const body = readSlice(fd, 10, Math.min(tagSize, 2 * 1024 * 1024));
  const out: Partial<ParsedAudioTags> = {};
  let pos = 0;

  while (pos + (major === 2 ? 6 : 10) <= body.length) {
    if (body[pos] === 0) break;
    const frameId = body.toString('ascii', pos, pos + (major === 2 ? 3 : 4));
    let frameSize = 0;
    if (major === 2) {
      frameSize = (body[pos + 3]! << 16) | (body[pos + 4]! << 8) | body[pos + 5]!;
      pos += 6;
    } else {
      frameSize = major === 4 ? parseSynchsafe(body, pos + 4) : body.readUInt32BE(pos + 4);
      pos += 10;
    }
    if (frameSize <= 0 || pos + frameSize > body.length) break;
    const frameData = body.subarray(pos, pos + frameSize);
    pos += frameSize;

    if (frameId === 'TIT2' || frameId === 'TT2') out.title = decodeTextFrame(frameData);
    else if (frameId === 'TPE1' || frameId === 'TP1') out.artist = decodeTextFrame(frameData);
    else if (frameId === 'TALB' || frameId === 'TAL') out.album = decodeTextFrame(frameData);
    else if (frameId === 'TRCK' || frameId === 'TRK') {
      const n = Number.parseInt(decodeTextFrame(frameData).split('/')[0] ?? '', 10);
      if (Number.isFinite(n) && n > 0) out.trackNumber = n;
    } else if (frameId === 'APIC' && !out.artwork && frameData.length > 10) {
      const enc = frameData[0]!;
      let cursor = 1;
      const mimeEnd = frameData.indexOf(0, cursor);
      if (mimeEnd > cursor) {
        const mime = frameData.toString('latin1', cursor, mimeEnd) || 'image/jpeg';
        cursor = mimeEnd + 2; // skip null + picture type byte
        if (enc === 1 || enc === 2) {
          while (cursor + 1 < frameData.length && !(frameData[cursor] === 0 && frameData[cursor + 1] === 0)) {
            cursor += 2;
          }
          cursor += 2;
        } else {
          const descEnd = frameData.indexOf(0, cursor);
          cursor = descEnd >= 0 ? descEnd + 1 : cursor;
        }
        if (cursor < frameData.length) {
          out.artwork = { mime, data: new Uint8Array(frameData.subarray(cursor)) };
        }
      }
    }
  }
  return out;
}

function parseFlac(fd: number, fileSize: number): Partial<ParsedAudioTags> {
  const sig = readSlice(fd, 0, 4);
  if (sig.toString('ascii') !== 'fLaC') return {};
  const out: Partial<ParsedAudioTags> = { codec: 'FLAC' };
  let pos = 4;
  let lastBlock = false;

  while (!lastBlock && pos + 4 <= fileSize) {
    const hdr = readSlice(fd, pos, 4);
    if (hdr.length < 4) break;
    lastBlock = (hdr[0]! & 0x80) !== 0;
    const type = hdr[0]! & 0x7f;
    const size = (hdr[1]! << 16) | (hdr[2]! << 8) | hdr[3]!;
    pos += 4;
    if (size <= 0 || pos + size > fileSize) break;

    if (type === 0 && size >= 18) {
      const info = readSlice(fd, pos, 18);
      const sampleRateHz = (info[10]! << 12) | (info[11]! << 4) | (info[12]! >> 4);
      const channels = ((info[12]! >> 1) & 0x07) + 1;
      const bitDepth = (((info[12]! & 0x01) << 4) | (info[13]! >> 4)) + 1;
      const totalSamplesHigh = info[13]! & 0x0f;
      const totalSamplesLow = info.readUInt32BE(14);
      const totalSamples = totalSamplesHigh * 2 ** 32 + totalSamplesLow;
      if (sampleRateHz > 0) {
        out.sampleRateHz = sampleRateHz;
        out.channels = channels;
        out.bitDepth = bitDepth;
        if (totalSamples > 0) out.durationSec = Math.round(totalSamples / sampleRateHz);
      }
    } else if (type === 4 && size <= 1024 * 1024) {
      const block = readSlice(fd, pos, size);
      let cursor = 0;
      if (cursor + 4 <= block.length) {
        const vendorLen = block.readUInt32LE(cursor);
        cursor += 4 + vendorLen;
        if (cursor + 4 <= block.length) {
          const count = block.readUInt32LE(cursor);
          cursor += 4;
          for (let i = 0; i < count && cursor + 4 <= block.length; i++) {
            const len = block.readUInt32LE(cursor);
            cursor += 4;
            if (cursor + len > block.length) break;
            const entry = block.toString('utf8', cursor, cursor + len);
            cursor += len;
            const eq = entry.indexOf('=');
            if (eq > 0) {
              const k = entry.slice(0, eq).toUpperCase();
              const v = entry.slice(eq + 1).trim();
              if (k === 'TITLE' && !out.title) out.title = v;
              else if (k === 'ARTIST' && !out.artist) out.artist = v;
              else if (k === 'ALBUM' && !out.album) out.album = v;
              else if (k === 'TRACKNUMBER' && !out.trackNumber) {
                const n = Number.parseInt(v.split('/')[0] ?? '', 10);
                if (Number.isFinite(n) && n > 0) out.trackNumber = n;
              }
            }
          }
        }
      }
    } else if (type === 6 && !out.artwork && size <= 4 * 1024 * 1024) {
      const pic = readSlice(fd, pos, size);
      let cursor = 4;
      if (cursor + 4 <= pic.length) {
        const mimeLen = pic.readUInt32BE(cursor);
        cursor += 4;
        const mime = pic.toString('ascii', cursor, cursor + mimeLen) || 'image/jpeg';
        cursor += mimeLen;
        if (cursor + 4 <= pic.length) {
          const descLen = pic.readUInt32BE(cursor);
          cursor += 4 + descLen + 16; // width, height, depth, colors (4*4)
          if (cursor + 4 <= pic.length) {
            const dataLen = pic.readUInt32BE(cursor);
            cursor += 4;
            if (dataLen > 0 && cursor + dataLen <= pic.length) {
              out.artwork = { mime, data: new Uint8Array(pic.subarray(cursor, cursor + dataLen)) };
            }
          }
        }
      }
    }
    pos += size;
  }
  return out;
}

/** Reads ID3v2 / FLAC Vorbis metadata from an audio file with smart filename fallback. */
export function parseAudioFileTags(filePath: string): ParsedAudioTags {
  const ext = extname(filePath).toLowerCase();
  const base = basename(filePath, ext).trim();
  const codec = AUDIO_EXTENSIONS[ext] ?? ext.slice(1).toUpperCase();

  let fallbackArtist = 'Unknown Artist';
  let fallbackTitle = base || 'Untitled Track';
  const dashSplit = base.match(/^(.+?)\s+[-–]\s+(.+)$/);
  if (dashSplit) {
    fallbackArtist = dashSplit[1]!.trim();
    fallbackTitle = dashSplit[2]!.trim();
  }

  let parsed: Partial<ParsedAudioTags> = {};
  let fd: number | null = null;
  try {
    const stat = statSync(filePath);
    fd = openSync(filePath, 'r');
    if (ext === '.flac') parsed = parseFlac(fd, stat.size);
    else if (ext === '.mp3' || ext === '.wav' || ext === '.aiff') parsed = parseId3v2(fd, stat.size);
  } catch {
    // Use clean filename fallbacks.
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore
      }
    }
  }

  return {
    title: parsed.title?.trim() || fallbackTitle,
    artist: parsed.artist?.trim() || fallbackArtist,
    album: parsed.album?.trim() || null,
    trackNumber: parsed.trackNumber ?? null,
    durationSec: parsed.durationSec ?? null,
    sampleRateHz: parsed.sampleRateHz ?? null,
    channels: parsed.channels ?? null,
    bitDepth: parsed.bitDepth ?? null,
    codec: parsed.codec ?? codec,
    artwork: parsed.artwork ?? null,
  };
}
