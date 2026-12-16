import { endMs, isGap, type LyricLine } from './model';

export interface KineticFrame {
  activeIndex: number;
  activeLine: LyricLine | null;
  prevLine: LyricLine | null;
  nextLine: LyricLine | null;
  lineProgress: number;
  activeWordIndex: number;
  wordProgress: number;
  inGap: boolean;
}

/**
 * Resolves the active sung lyric line, previous/next context, and word-level progress at `timeMs`.
 * Handles both word-synced TTML/LRC and line-synced lyrics cleanly.
 */
export function computeKineticFrame(lines: readonly LyricLine[], timeMs: number): KineticFrame {
  if (lines.length === 0) {
    return {
      activeIndex: -1,
      activeLine: null,
      prevLine: null,
      nextLine: null,
      lineProgress: 0,
      activeWordIndex: -1,
      wordProgress: 0,
      inGap: false,
    };
  }

  let rawIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]!.timeMs <= timeMs) rawIndex = i;
    else break;
  }

  if (rawIndex < 0) {
    const firstSung = lines.find((l) => !isGap(l) && l.text.trim().length > 0) ?? null;
    return {
      activeIndex: -1,
      activeLine: null,
      prevLine: null,
      nextLine: firstSung,
      lineProgress: 0,
      activeWordIndex: -1,
      wordProgress: 0,
      inGap: true,
    };
  }

  const current = lines[rawIndex]!;
  if (isGap(current) || !current.text.trim()) {
    let prevLine: LyricLine | null = null;
    for (let i = rawIndex - 1; i >= 0; i--) {
      if (!isGap(lines[i]!) && lines[i]!.text.trim()) {
        prevLine = lines[i]!;
        break;
      }
    }
    let nextLine: LyricLine | null = null;
    for (let i = rawIndex + 1; i < lines.length; i++) {
      if (!isGap(lines[i]!) && lines[i]!.text.trim()) {
        nextLine = lines[i]!;
        break;
      }
    }
    return {
      activeIndex: -1,
      activeLine: null,
      prevLine,
      nextLine,
      lineProgress: 0,
      activeWordIndex: -1,
      wordProgress: 0,
      inGap: true,
    };
  }

  let prevLine: LyricLine | null = null;
  for (let i = rawIndex - 1; i >= 0; i--) {
    if (!isGap(lines[i]!) && lines[i]!.text.trim()) {
      prevLine = lines[i]!;
      break;
    }
  }
  let nextLine: LyricLine | null = null;
  for (let i = rawIndex + 1; i < lines.length; i++) {
    if (!isGap(lines[i]!) && lines[i]!.text.trim()) {
      nextLine = lines[i]!;
      break;
    }
  }

  const nextStart = lines[rawIndex + 1]?.timeMs ?? endMs(current) + 3_200;
  const lineEnd = Math.max(current.timeMs + 600, current.sungUntilMs ?? endMs(current), Math.min(nextStart, current.timeMs + 8_000));
  const span = Math.max(400, lineEnd - current.timeMs);
  const lineProgress = Math.max(0, Math.min(1, (timeMs - current.timeMs) / span));

  let activeWordIndex = -1;
  let wordProgress = 0;
  const words = current.words;
  if (words.length > 0) {
    for (let w = 0; w < words.length; w++) {
      const word = words[w]!;
      if (timeMs >= word.startMs) {
        activeWordIndex = w;
        const wSpan = Math.max(120, word.endMs - word.startMs);
        wordProgress = Math.max(0, Math.min(1, (timeMs - word.startMs) / wSpan));
      } else {
        break;
      }
    }
  } else {
    const tokens = current.text.trim().split(/\s+/).filter(Boolean);
    if (tokens.length > 0) {
      const exact = lineProgress * tokens.length;
      activeWordIndex = Math.min(tokens.length - 1, Math.floor(exact));
      wordProgress = Math.max(0, Math.min(1, exact - activeWordIndex));
    }
  }

  return {
    activeIndex: rawIndex,
    activeLine: current,
    prevLine,
    nextLine,
    lineProgress,
    activeWordIndex,
    wordProgress,
    inGap: false,
  };
}
