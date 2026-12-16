import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { parseTtml } from '@/lyrics/parse';
import { useLyrics } from '@/lyrics/useLyrics';
import { getAnalysis } from '@/playback/automix/db';
import { getInnertube } from '@/playback/youtube/innertube';
import { usePlayer } from '@/state/player';
import { parseHeatmap, resolveBestPartWindows, type BestPartWindow, type Heatmap } from './bestPart';
import { recordBestPartWindows } from './bestPartStore';

async function fetchYoutubeHeatmap(videoId: string): Promise<Heatmap | null> {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  try {
    const yt = await getInnertube();
    const res = await yt.actions.execute('/next', { videoId, client: 'WEB', parse: false });
    return parseHeatmap(res.data);
  } catch {
    return null;
  }
}

/**
 * Resolves the active song's best-part windows (`[startMs, endMs]`) + AutoMix BPM when cached,
 * preferring YouTube's "Most replayed" heatmap, then synced-lyric chorus blocks, then AutoMix energy,
 * then the 30% fallback.
 */
export function useBestPart(enabled = true): {
  windows: BestPartWindow[];
  bpm: number | null;
} {
  const videoId = usePlayer((s) => s.nowPlaying?.videoId ?? '');
  const durationSec = usePlayer((s) => s.nowPlaying?.durationSec ?? s.queue[s.index]?.track.durationSec ?? 0);
  const lyrics = useLyrics();

  const heatQuery = useQuery({
    queryKey: ['best-part-heatmap', videoId],
    enabled: enabled && /^[A-Za-z0-9_-]{11}$/.test(videoId),
    staleTime: 10 * 60_000,
    gcTime: 10 * 60_000,
    retry: false,
    queryFn: () => fetchYoutubeHeatmap(videoId),
  });

  const analysisQuery = useQuery({
    queryKey: ['best-part-analysis', videoId],
    enabled: enabled && !!videoId,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    retry: false,
    queryFn: async () => (await getAnalysis(videoId)) ?? null,
  });

  const lyricLines = useMemo(() => {
    const ttml = lyrics.data?.ttml;
    return ttml ? parseTtml(ttml) : null;
  }, [lyrics.data?.ttml]);

  const windows = useMemo(() => {
    if (!enabled || !videoId) return [];
    const durationMs = Math.max(0, Math.round(durationSec * 1000));
    const analysis = analysisQuery.data;
    return resolveBestPartWindows({
      heatmap: heatQuery.data ?? null,
      lyrics: lyricLines,
      energyCurve: analysis?.energyCurve ?? null,
      energyWindowSec: 1,
      durationMs,
    });
  }, [enabled, videoId, durationSec, heatQuery.data, lyricLines, analysisQuery.data]);

  useEffect(() => {
    if (enabled && videoId) recordBestPartWindows(videoId, windows);
  }, [enabled, videoId, windows]);

  return {
    windows,
    bpm: analysisQuery.data?.bpm ?? null,
  };
}
