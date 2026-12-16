import { describe, expect, it } from 'vitest';
import {
  applyListeningSample,
  emptyBucket,
  playThresholdMs,
  summarizeListeningBuckets,
} from './listeningStats';

describe('listeningStats', () => {
  it('computes Android ListeningRecorder play threshold cleanly', () => {
    expect(playThresholdMs(null)).toBe(30_000);
    expect(playThresholdMs(40)).toBe(30_000); // floor 30s even though half of 40s is 20s
    expect(playThresholdMs(180)).toBe(90_000); // half of 3 min = 90s
    expect(playThresholdMs(900)).toBe(240_000); // capped at 4 minutes
  });

  it('caps step deltas at 8000ms and aggregates tracks, artists, albums, hours, and streaks', () => {
    const b = emptyBucket('2026-12');
    const day1 = new Date(2026, 11, 10, 21, 15, 0);
    const day2 = new Date(2026, 11, 11, 21, 30, 0);

    applyListeningSample(
      b,
      {
        videoId: 'vid1',
        title: 'Starboy',
        artist: 'The Weeknd, Daft Punk',
        album: 'Starboy',
        ms: 0,
      } as never,
      50_000, // should cap to 8_000
      true,
      day1,
    );
    applyListeningSample(
      b,
      { videoId: 'vid1', title: 'Starboy', artist: 'The Weeknd, Daft Punk', album: 'Starboy' },
      6_000,
      false,
      day2,
    );

    expect(b.hours[21]).toBe(14_000);
    expect(b.tracks[0]?.ms).toBe(14_000);
    expect(b.tracks[0]?.plays).toBe(1);
    expect(b.artists[0]?.name).toBe('The Weeknd');
    expect(b.albums[0]?.name).toBe('Starboy');

    const monthSummary = summarizeListeningBuckets([b], 'month', day2);
    expect(monthSummary.totalMs).toBe(14_000);
    expect(monthSummary.totalPlays).toBe(1);
    expect(monthSummary.longestStreakDays).toBe(2);
    expect(monthSummary.peakHour).toBe(21);
    expect(monthSummary.biggestDay).toEqual({ date: '2026-12-10', ms: 8_000 });
  });

  it('filters week period across calendar boundaries', () => {
    const prev = emptyBucket('2026-11');
    const cur = emptyBucket('2026-12');
    applyListeningSample(prev, { videoId: 'a', title: 'Old', artist: 'A' }, 5_000, true, new Date(2026, 10, 20, 10));
    applyListeningSample(prev, { videoId: 'b', title: 'Recent Nov', artist: 'B' }, 6_000, true, new Date(2026, 10, 29, 10));
    applyListeningSample(cur, { videoId: 'c', title: 'Dec', artist: 'C' }, 7_000, true, new Date(2026, 11, 2, 12));

    const summary = summarizeListeningBuckets([prev, cur], 'week', new Date(2026, 11, 3, 12));
    expect(summary.topTracks.map((t) => t.id)).toEqual(['c', 'b']);
    expect(summary.totalMs).toBe(13_000);
  });
});
