import { endMs, isGap, type LyricLine } from './model';

const CREDIT_PREFIX =
  /^\s*(?:作词|作曲|编曲|制作人|混音|母带|监制|发行|出品|统筹|录音|和声|吉他|贝斯|鼓|弦乐|词|曲|Lyrics\s+by|Written\s+by|Composed\s+by|Produced\s+by|Arranged\s+by|Mixed\s+by|Mastered\s+by|Vocals?\s+by|Music\s+by|Performed\s+by|Songwriter[s]?|Producer[s]?)\s*(?:[:：\-]|\s)/i;

function normalizeTitleKey(value: string): string {
  return value
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isIntroMetadataLine(text: string, normTitle: string, normArtist: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (CREDIT_PREFIX.test(trimmed)) return true;

  // Slash-delimited contributor/artist banners (e.g. "Artist1/Artist2/Artist3" or "Title - A/B/C")
  const slashCount = (trimmed.match(/\//g) ?? []).length;
  if (slashCount >= 2) return true;

  if (normTitle.length >= 3) {
    const cleanLine = normalizeTitleKey(trimmed);
    const hasMetaDelimiter = /\s[-—–]\s|\(\s*feat\.?|\[\s*from\s+/i.test(trimmed);
    if (cleanLine === normTitle) return true;
    if (hasMetaDelimiter && cleanLine.startsWith(normTitle)) return true;
    if (normArtist && cleanLine.includes(normTitle) && cleanLine.includes(normArtist.split(/[,&/]/)[0]?.trim() ?? '')) {
      return true;
    }
  }
  return false;
}

/**
 * Strips provider-embedded intro metadata (song title / composer / writer credit banners)
 * from the start of lyrics so only actual sung lines appear on screen.
 */
export function filterIntroMetadataLines(
  lines: readonly LyricLine[],
  trackTitle?: string | null,
  trackArtist?: string | null,
): LyricLine[] {
  const normTitle = trackTitle ? normalizeTitleKey(trackTitle) : '';
  const normArtist = trackArtist ? normalizeTitleKey(trackArtist) : '';
  const out: LyricLine[] = [];
  let inIntro = true;
  let checkedCount = 0;

  for (const item of lines) {
    if (isGap(item) || !item.text.trim()) {
      out.push(item);
      continue;
    }
    if (inIntro && item.timeMs < 20_000 && checkedCount < 6) {
      checkedCount++;
      if (isIntroMetadataLine(item.text, normTitle, normArtist)) {
        continue;
      }
      inIntro = false;
    } else {
      inIntro = false;
    }
    out.push(item);
  }
  return out;
}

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
