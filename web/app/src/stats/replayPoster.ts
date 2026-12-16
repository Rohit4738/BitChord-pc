import { sizedArtwork } from '@/lib/artwork';
import type { ReplayPeriod, ReplaySummary } from './listeningStats';

function periodTitle(period: ReplayPeriod): string {
  switch (period) {
    case 'week':
      return 'This Week';
    case 'month':
      return 'This Month';
    case 'year':
      return `Replay ${new Date().getFullYear()}`;
    case 'all':
      return 'All Time';
  }
}

export function formatListeningDuration(ms: number): string {
  const totalMin = Math.round(ms / 60_000);
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h.toLocaleString()}h ${m}m` : `${h.toLocaleString()} hr`;
}

export function formatHourLabel(hour: number | null): string {
  if (hour === null || hour < 0 || hour > 23) return '—';
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix}`;
}

async function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = sizedArtwork(url, 600);
    setTimeout(() => resolve(null), 4000);
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

export async function generateReplayPosterBlob(summary: ReplaySummary): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  // Deep BitChord dark obsidian + coral-crimson mesh backdrop
  ctx.fillStyle = '#0c0c10';
  ctx.fillRect(0, 0, W, H);

  const g1 = ctx.createRadialGradient(220, 280, 40, 220, 280, 760);
  g1.addColorStop(0, 'rgba(250, 45, 72, 0.42)');
  g1.addColorStop(1, 'rgba(250, 45, 72, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(880, 1480, 60, 880, 1480, 840);
  g2.addColorStop(0, 'rgba(94, 92, 230, 0.35)');
  g2.addColorStop(1, 'rgba(94, 92, 230, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = '600 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('BITCHORD REPLAY', 88, 132);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 84px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(periodTitle(summary.period), 88, 226);

  // Hero artwork (if CORS permits) + primary KPI card
  const heroArtUrl = summary.topTracks[0]?.art || summary.topArtists[0]?.art;
  const heroImg = heroArtUrl ? await loadImageSafe(heroArtUrl) : null;

  roundRect(ctx, 88, 290, W - 176, 360, 36);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (heroImg) {
    ctx.save();
    roundRect(ctx, 128, 330, 280, 280, 24);
    ctx.clip();
    ctx.drawImage(heroImg, 128, 330, 280, 280);
    ctx.restore();
  }

  const statX = heroImg ? 448 : 136;
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('TIME LISTENED', statX, 396);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 72px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(formatListeningDuration(summary.totalMs), statX, 476);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '500 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    `${summary.totalPlays} plays · ${summary.uniqueSongs} songs · Peak ${formatHourLabel(summary.peakHour)}`,
    statX,
    548,
  );

  // Top 5 Tracks card
  roundRect(ctx, 88, 696, W - 176, 520, 36);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.stroke();

  ctx.fillStyle = '#ff375f';
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('TOP TRACKS', 132, 764);

  const tracks = summary.topTracks.slice(0, 5);
  tracks.forEach((tr, i) => {
    const y = 840 + i * 74;
    ctx.fillStyle = 'rgba(255,255,255,0.46)';
    ctx.font = '700 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(String(i + 1), 132, y);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const label = tr.title.length > 28 ? `${tr.title.slice(0, 27)}…` : tr.title;
    ctx.fillText(label, 188, y);

    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const sub = `${tr.artist.slice(0, 26)} · ${formatListeningDuration(tr.ms)}`;
    ctx.fillText(sub, 188, y + 32);
  });

  // Top Artists card
  roundRect(ctx, 88, 1260, W - 176, 460, 36);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.stroke();

  ctx.fillStyle = '#ff375f';
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('TOP ARTISTS', 132, 1328);

  summary.topArtists.slice(0, 5).forEach((ar, i) => {
    const y = 1404 + i * 64;
    ctx.fillStyle = 'rgba(255,255,255,0.46)';
    ctx.font = '700 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(String(i + 1), 132, y);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(ar.name.slice(0, 28), 188, y);

    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(formatListeningDuration(ar.ms), 780, y);
  });

  // Footer watermark
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '600 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Generated with BitChord for PC', 88, 1824);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG poster'));
    }, 'image/png');
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
