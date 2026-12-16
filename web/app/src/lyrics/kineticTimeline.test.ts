import { describe, expect, it } from 'vitest';
import { line } from './model';
import { computeKineticFrame, filterIntroMetadataLines } from './kineticTimeline';

describe('kineticTimeline', () => {
  const sample = [
    line(5_000, 'Let us take it fast', {
      words: [
        { startMs: 5_000, endMs: 5_400, text: 'Let ', syllables: [] },
        { startMs: 5_400, endMs: 5_800, text: 'us ', syllables: [] },
        { startMs: 5_800, endMs: 6_300, text: 'take ', syllables: [] },
        { startMs: 6_300, endMs: 6_900, text: 'it ', syllables: [] },
        { startMs: 6_900, endMs: 7_600, text: 'fast', syllables: [] },
      ],
    }),
    line(8_000, ''),
    line(14_000, 'You and me we gone'),
  ];

  it('tracks word-synced index, gap state, and line transitions cleanly', () => {
    const intro = computeKineticFrame(sample, 1_500);
    expect(intro.inGap).toBe(true);
    expect(intro.activeLine).toBeNull();
    expect(intro.nextLine?.text).toBe('Let us take it fast');

    const midWord = computeKineticFrame(sample, 6_050);
    expect(midWord.inGap).toBe(false);
    expect(midWord.activeIndex).toBe(0);
    expect(midWord.activeWordIndex).toBe(2);
    expect(midWord.wordProgress).toBeCloseTo(0.5, 1);
    expect(midWord.nextLine?.text).toBe('You and me we gone');

    const gap = computeKineticFrame(sample, 10_000);
    expect(gap.inGap).toBe(true);
    expect(gap.prevLine?.text).toBe('Let us take it fast');
    expect(gap.nextLine?.text).toBe('You and me we gone');
  });

  it('estimates word progression for line-synced lyrics', () => {
    const lineOnly = computeKineticFrame(sample, 16_000);
    expect(lineOnly.activeIndex).toBe(2);
    expect(lineOnly.activeWordIndex).toBeGreaterThanOrEqual(0);
    expect(lineOnly.lineProgress).toBeGreaterThan(0);
  });

  it('strips intro song-title and writer/composer credit banners from start of lyrics', () => {
    const withIntro = [
      line(0, ''),
      line(4_000, 'Flower In A Hurricane (feat. Tame Impala)[From GTAVI] - Justice/Tame Impala/SZA'),
      line(6_500, 'Gaspard Auge/Xavier de Rosnav/Kevin Parker/Sarah Aarons'),
      line(10_000, "Let's take it fast just like the Flash"),
    ];
    const filtered = filterIntroMetadataLines(
      withIntro,
      'Flower In A Hurricane [From GTAVI: Original Score]',
      'Justice, Tame Impala, SZA',
    );
    expect(filtered.map((l) => l.text)).toEqual(['', "Let's take it fast just like the Flash"]);
  });
});
