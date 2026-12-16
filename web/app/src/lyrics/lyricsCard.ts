import { sizedArtwork } from '@/lib/artwork';
import { triggerBlobDownload } from '@/stats/replayPoster';

async function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = sizedArtwork(url, 512);
    setTimeout(() => resolve(null), 4000);
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const out: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) line = next;
    else {
      if (line) out.push(line);
      line = word;
    }
  }
  if (line) out.push(line);
  return out;
}

/** Generates a 1080x1920 9:16 frosted artwork mesh Lyrics Share Card PNG. */
export async function generateLyricsCardBlob(options: {
  title: string;
  artist: string;
  artworkUrl: string | null;
  lines: string[];
}): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.fillStyle = '#0e0e13';
  ctx.fillRect(0, 0, W, H);

  const img = options.artworkUrl ? await loadImageSafe(options.artworkUrl) : null;
  if (img) {
    ctx.save();
    ctx.filter = 'blur(84px) saturate(160%)';
    ctx.globalAlpha = 0.65;
    ctx.drawImage(img, -120, -120, W + 240, H + 240);
    ctx.restore();
  }

  const overlay = ctx.createLinearGradient(0, 0, 0, H);
  overlay.addColorStop(0, 'rgba(12,12,18,0.45)');
  overlay.addColorStop(0.5, 'rgba(12,12,18,0.62)');
  overlay.addColorStop(1, 'rgba(10,10,14,0.88)');
  ctx.fillStyle = overlay;
  ctx.fillRect(0, 0, W, H);

  // Header song card
  const cardPad = 88;
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cardPad, 160, 148, 148, 22);
    ctx.clip();
    ctx.drawImage(img, cardPad, 160, 148, 148);
    ctx.restore();
  }

  const metaX = img ? cardPad + 184 : cardPad;
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(options.title.slice(0, 28), metaX, 224);

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '500 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(options.artist.slice(0, 32), metaX, 278);

  // Quote body lines
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 62px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const maxWidth = W - cardPad * 2;
  let y = 520;
  for (const lyricLine of options.lines.slice(0, 5)) {
    const wrapped = wrapLines(ctx, lyricLine, maxWidth);
    for (const part of wrapped) {
      if (y > H - 260) break;
      ctx.fillText(part, cardPad, y);
      y += 82;
    }
    y += 28;
  }

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('BitChord Lyrics Card', cardPad, H - 110);

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to render card PNG'))), 'image/png');
  });
}

export async function downloadLyricsCardPng(options: {
  title: string;
  artist: string;
  artworkUrl: string | null;
  lines: string[];
}): Promise<void> {
  const blob = await generateLyricsCardBlob(options);
  const slug = options.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'lyrics';
  triggerBlobDownload(blob, `bitchord-lyrics-${slug}.png`);
}
