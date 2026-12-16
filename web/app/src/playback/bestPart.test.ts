import { describe, expect, it } from 'vitest';
import { line } from '@/lyrics/model';
import {
  climaxLevelAt,
  findChorusWindowsFromLyrics,
  findEnergyPeakWindows,
  findHeatmapPeakWindows,
  parseHeatmap,
  resolveBestPartWindows,
} from './bestPart';

describe('bestPart', () => {
  it('parses YouTube MARKER_TYPE_HEATMAP and finds peak window(s)', () => {
    const markers = Array.from({ length: 100 }, (_, i) => ({
      startMillis: String(i * 2000),
      durationMillis: '2000',
      intensityScoreNormalized: i >= 35 && i <= 48 ? '0.92' : '0.28',
    }));
    const answer = {
      frameworkUpdates: {
        entityBatchUpdate: {
          mutations: [
            {
              payload: {
                macroMarkersListEntity: {
                  markersList: {
                    markerType: 'MARKER_TYPE_HEATMAP',
                    markers,
                  },
                },
              },
            },
          ],
        },
      },
    };
    const heat = parseHeatmap(answer);
    expect(heat).not.toBeNull();
    expect(heat?.segmentMs).toBe(2000);

    const windows = findHeatmapPeakWindows(heat!, 200_000);
    expect(windows.length).toBeGreaterThanOrEqual(1);
    expect(windows[0]!.source).toBe('heatmap');
    expect(windows[0]!.startMs).toBeGreaterThanOrEqual(60_000);
    expect(windows[0]!.startMs).toBeLessThanOrEqual(80_000);
  });

  it('detects recurring chorus blocks from synced lyrics', () => {
    const lines = [
      line(4_000, 'Intro instrumental line'),
      line(14_000, 'You never see it coming'),
      line(18_000, 'You will see that my mind is too fast for eyes'),
      line(42_000, 'Verse two goes quietly here'),
      line(66_000, 'You never see it coming'),
      line(70_000, 'You will see that my mind is too fast for eyes'),
      line(120_000, 'Ending fade'),
    ];
    const windows = findChorusWindowsFromLyrics(lines, 160_000);
    expect(windows).toHaveLength(2);
    expect(windows[0]!.startMs).toBe(14_000);
    expect(windows[1]!.startMs).toBe(66_000);
  });

  it('falls back to energy peaks or default window and computes smooth climax ramps', () => {
    const curve = Array.from({ length: 160 }, (_, i) => (i >= 50 && i <= 75 ? 0.92 : 0.35));
    const windows = resolveBestPartWindows({
      heatmap: null,
      lyrics: null,
      energyCurve: curve,
      energyWindowSec: 1,
      durationMs: 160_000,
    });
    expect(windows[0]).toMatchObject({ source: 'energy', startMs: 50_000 });
    expect(climaxLevelAt(49_300, windows)).toBe(0);
    expect(climaxLevelAt(49_675, windows)).toBeCloseTo(0.5, 1);
    expect(climaxLevelAt(55_000, windows)).toBe(1);
    expect(findEnergyPeakWindows([0.5], 1, 20_000)).toEqual([]);
  });
});
