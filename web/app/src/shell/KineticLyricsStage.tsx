import { useEffect, useMemo, useRef, useState } from 'react';
import { LyricClock } from '@/lyrics/clock';
import { computeKineticFrame, filterIntroMetadataLines, type KineticFrame } from '@/lyrics/kineticTimeline';
import type { LyricLine } from '@/lyrics/model';
import { parseTtml } from '@/lyrics/parse';
import { useLyricsSettings } from '@/lyrics/settings';
import { translateLyricsLines } from '@/lyrics/translate';
import { useKaraoke } from '@/playback/karaoke/store';
import { getAudio, getPlayhead, usePlayer } from '@/state/player';
import type { ConcreteLyricEffectStyle, ConcreteLyricPlacement } from './songThemes';

export type KineticMode = Exclude<ConcreteLyricEffectStyle, 'scroll'>;

const EMPTY_FRAME: KineticFrame = {
  activeIndex: -1,
  activeLine: null,
  prevLine: null,
  nextLine: null,
  lineProgress: 0,
  activeWordIndex: -1,
  wordProgress: 0,
  inGap: true,
};

function renderLineTokens(
  line: LyricLine,
  frame: KineticFrame,
  mode: KineticMode,
  bestPartActive: boolean,
  flexJustify: string,
): React.ReactNode {
  if (mode === 'typewriter') {
    const full = line.text.trim();
    const shownCount = Math.min(full.length, Math.max(1, Math.ceil(full.length * Math.min(1, frame.lineProgress * 1.15))));
    return (
      <span>
        <span className="text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.4)]">{full.slice(0, shownCount)}</span>
        <span className="ml-0.5 inline-block h-[0.9em] w-[2.5px] align-[-0.1em] rounded-full bg-white animate-[bc-caret_0.9s_ease-in-out_infinite]" />
        <span className="text-white/22">{full.slice(shownCount)}</span>
      </span>
    );
  }

  const wordList =
    line.words.length > 0
      ? line.words.map((w) => w.text.trim()).filter(Boolean)
      : line.text.trim().split(/\s+/).filter(Boolean);

  if (wordList.length === 0) return line.text;

  return (
    <span className={`flex flex-wrap items-baseline gap-x-[0.28em] gap-y-[0.06em] ${flexJustify}`}>
      {wordList.map((token, idx) => {
        const sung = idx < frame.activeWordIndex;
        const current = idx === frame.activeWordIndex;
        const activeMotion = current
          ? mode === 'glitch'
            ? 'scale-[1.05] -translate-y-[1.5px]'
            : mode === 'spotlight'
              ? 'scale-[1.04] -translate-y-[1.5px]'
              : bestPartActive
                ? 'scale-[1.1] -translate-y-[3px]'
                : 'scale-[1.06] -translate-y-[2px]'
          : 'scale-100 translate-y-0';

        const tintClass = sung
          ? 'text-white/95'
          : current
            ? mode === 'glitch'
              ? 'text-white drop-shadow-[-2px_0_rgba(0,235,255,0.75)] [text-shadow:2px_0_rgba(255,36,138,0.75)]'
              : 'text-white drop-shadow-[0_4px_20px_rgba(255,255,255,0.38)]'
            : 'text-white/42';

        return (
          <span
            key={idx}
            className={`inline-block origin-bottom transition-[transform,color] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${activeMotion} ${tintClass}`}
          >
            {token}
          </span>
        );
      })}
    </span>
  );
}

function entryAnimationStyle(mode: KineticMode, index: number): React.CSSProperties {
  switch (mode) {
    case 'popup':
      return { animation: 'bc-lyric-pop 0.21s cubic-bezier(0.22, 1.28, 0.36, 1) both' };
    case 'kinetic':
      return {
        animation: `${index % 2 === 0 ? 'bc-lyric-kinetic-l' : 'bc-lyric-kinetic-r'} 0.25s cubic-bezier(0.2, 0.95, 0.25, 1) both`,
      };
    case 'glitch':
      return { animation: 'bc-lyric-glitch 0.23s cubic-bezier(0.2, 0.9, 0.3, 1) both' };
    case 'spotlight':
      return { animation: 'bc-lyric-spotlight 0.24s cubic-bezier(0.22, 1, 0.36, 1) both' };
    case 'typewriter':
      return { animation: 'bc-lyric-typewriter 0.19s ease-out both' };
  }
}

/**
 * Word- and line-synced kinetic stage renderer supporting Pop-Up, Kinetic Impact,
 * Typewriter, Spotlight Focus, and Neon Glitch modes across any fullscreen placement.
 */
export function KineticLyricsStage({
  ttml,
  trackId,
  mode,
  placement,
  paused = false,
  bestPartActive = false,
  translationOn = false,
  translationTarget = 'en',
}: {
  ttml: string;
  trackId?: string;
  mode: KineticMode;
  placement: ConcreteLyricPlacement;
  paused?: boolean;
  bestPartActive?: boolean;
  translationOn?: boolean;
  translationTarget?: string;
}) {
  const deck = usePlayer((s) => s.deck);
  const status = usePlayer((s) => s.status);
  const mixing = usePlayer((s) => s.mixing);
  const liveVideoId = usePlayer((s) => s.nowPlaying?.videoId);
  const trackTitle = usePlayer((s) => s.nowPlaying?.title);
  const trackArtist = usePlayer((s) => s.nowPlaying?.artist);
  const videoId = trackId ?? liveVideoId ?? '';
  const offsetMs = useLyricsSettings((s) => (videoId ? s.offsets[videoId] ?? 0 : 0));
  const offsetRef = useRef(offsetMs);
  offsetRef.current = offsetMs;

  const lines = useMemo(
    () => filterIntroMetadataLines(parseTtml(ttml), trackTitle, trackArtist),
    [ttml, trackTitle, trackArtist],
  );
  const [translations, setTranslations] = useState<string[] | null>(null);
  const [frame, setFrame] = useState<KineticFrame>(() => {
    const sec = getPlayhead()?.sec ?? getAudio()?.currentTime ?? 0;
    return computeKineticFrame(lines, Math.round(sec * 1000) + offsetMs);
  });

  useEffect(() => {
    if (!translationOn || lines.length === 0) {
      setTranslations(null);
      return;
    }
    const ac = new AbortController();
    const raw = lines.map((l) => l.text);
    void translateLyricsLines(raw, translationTarget, ac.signal).then((out) => {
      if (!ac.signal.aborted) setTranslations(out);
    });
    return () => ac.abort();
  }, [lines, translationOn, translationTarget]);

  const clockRef = useRef<LyricClock | null>(null);
  const lastSampleRef = useRef({ index: -1, wordIdx: -1, bucket: -1, inGap: true });

  useEffect(() => {
    const initialMs = Math.max(0, Math.round((getPlayhead()?.sec ?? getAudio()?.currentTime ?? 0) * 1000) + offsetRef.current);
    const clock = new LyricClock(initialMs);
    clockRef.current = clock;
    setFrame(computeKineticFrame(lines, initialMs));

    const audio = getAudio();
    if (!audio || paused) return;

    let raf = 0;
    let discontinuity = 0;

    const pushTime = (ms: number) => {
      const next = computeKineticFrame(lines, Math.max(0, ms + offsetRef.current));
      const bucket = mode === 'typewriter' ? Math.floor(next.lineProgress * 28) : -1;
      const last = lastSampleRef.current;
      if (
        next.activeIndex !== last.index ||
        next.activeWordIndex !== last.wordIdx ||
        next.inGap !== last.inGap ||
        bucket !== last.bucket
      ) {
        lastSampleRef.current = {
          index: next.activeIndex,
          wordIdx: next.activeWordIndex,
          inGap: next.inGap,
          bucket,
        };
        setFrame(next);
      }
    };

    const tick = (now: number) => {
      const held = mixing ? getPlayhead() : null;
      const playingAudio = held ? status === 'playing' : !audio.paused && status === 'playing';
      const karaokeLagMs = useKaraoke.getState().latencySec * 1000;
      const reportedMs = Math.max(0, (held ? held.sec : audio.currentTime) * 1000 - karaokeLagMs);

      if (!playingAudio) {
        clock.hold(reportedMs, now);
        pushTime(reportedMs);
        return;
      }
      const steered = clock.frame(now, reportedMs, now, discontinuity);
      pushTime(steered);
      raf = requestAnimationFrame(tick);
    };

    const resume = () => {
      cancelAnimationFrame(raf);
      clock.restart();
      raf = requestAnimationFrame(tick);
    };
    const hold = () => {
      cancelAnimationFrame(raf);
      const ms = (getPlayhead()?.sec ?? audio.currentTime) * 1000;
      clock.hold(ms, performance.now());
      pushTime(ms);
    };
    const onSeeking = () => {
      discontinuity++;
      if (audio.paused) hold();
    };

    audio.addEventListener('seeking', onSeeking);
    audio.addEventListener('seeked', onSeeking);
    audio.addEventListener('pause', hold);
    audio.addEventListener('play', resume);
    if (audio.paused) hold();
    else resume();

    return () => {
      cancelAnimationFrame(raf);
      audio.removeEventListener('seeking', onSeeking);
      audio.removeEventListener('seeked', onSeeking);
      audio.removeEventListener('pause', hold);
      audio.removeEventListener('play', resume);
    };
  }, [lines, deck, status, mixing, paused, mode, offsetMs]);

  const active = frame.activeLine;
  const activeTranslation =
    translationOn && translations && frame.activeIndex >= 0 ? translations[frame.activeIndex] : null;
  const translatedDiffers =
    activeTranslation && active && activeTranslation.trim().toLowerCase() !== active.text.trim().toLowerCase();

  const splitRight = placement === 'split' && frame.activeIndex >= 0 && frame.activeIndex % 2 === 1;
  const alignClass =
    placement === 'bottom' || placement === 'center'
      ? 'items-center text-center'
      : placement === 'split'
        ? splitRight
          ? 'items-end text-right'
          : 'items-start text-left'
        : 'items-start text-left';
  const flexJustify =
    placement === 'bottom' || placement === 'center'
      ? 'justify-center'
      : placement === 'split'
        ? splitRight
          ? 'justify-end'
          : 'justify-start'
        : 'justify-start';

  const containerJustify = placement === 'bottom' ? 'justify-end pb-4' : 'justify-center';

  const titleSizeClass =
    placement === 'bottom'
      ? 'text-[clamp(24px,3.1vw,44px)] leading-[1.18]'
      : placement === 'right'
        ? 'text-[clamp(26px,2.8vw,42px)] leading-[1.18]'
        : 'text-[clamp(30px,3.8vw,54px)] leading-[1.14]';

  return (
    <div
      key={`${mode}-${placement}`}
      className={`relative flex min-h-0 flex-1 flex-col ${containerJustify} ${alignClass} px-3 select-none animate-[bc-stage-enter_0.26s_var(--spring-soft)_both]`}
    >
      {/* Previous lyric teaser (shown calmly in spotlight / right / center modes) */}
      {mode === 'spotlight' && frame.prevLine && (
        <button
          key={`prev-${frame.prevLine.timeMs}`}
          type="button"
          style={{ animation: 'bc-lyric-teaser-in 0.24s var(--spring-soft) both' }}
          onClick={() => usePlayer.getState().seek(frame.prevLine!.timeMs / 1000)}
          className="mb-3 max-w-[min(800px,92%)] cursor-pointer truncate text-[clamp(17px,1.7vw,24px)] font-semibold text-white/30 transition-colors hover:text-white/55"
        >
          {frame.prevLine.text}
        </button>
      )}

      {/* Active focal lyric line */}
      {active ? (
        <button
          key={`${videoId}-${frame.activeIndex}-${mode}`}
          type="button"
          style={entryAnimationStyle(mode, frame.activeIndex)}
          onClick={() => usePlayer.getState().seek(active.timeMs / 1000)}
          className={`group max-w-[min(860px,94%)] cursor-pointer rounded-[22px] font-bold tracking-[-0.02em] will-change-[transform,opacity] transition-transform duration-200 ${
            mode === 'popup'
              ? 'bg-white/[0.05] px-7 py-3.5 shadow-[0_6px_22px_rgba(0,0,0,0.14)] ring-1 ring-white/[0.08]'
              : mode === 'kinetic'
                ? 'px-3 py-1 drop-shadow-[0_8px_28px_rgba(0,0,0,0.5)]'
                : 'px-2 py-1 drop-shadow-[0_6px_24px_rgba(0,0,0,0.44)]'
          } ${bestPartActive && mode === 'kinetic' ? 'scale-[1.03]' : ''} ${titleSizeClass}`}
        >
          <div>{renderLineTokens(active, frame, mode, bestPartActive, flexJustify)}</div>
          {active.background && active.background.text.trim() && (
            <div className="mt-2 text-[0.58em] font-semibold tracking-normal text-white/65">
              ({active.background.text.trim()})
            </div>
          )}
          {translatedDiffers && (
            <div className="mt-2 text-[0.48em] font-medium tracking-normal text-white/72">
              {activeTranslation}
            </div>
          )}
        </button>
      ) : (
        <div
          style={{ animation: 'bc-stage-enter 0.24s var(--spring-soft) both' }}
          className="flex items-center gap-2 rounded-pill bg-white/[0.05] px-4 py-2 type-title-3 text-white/70 ring-1 ring-white/[0.07]"
        >
          <span className="size-2 animate-pulse rounded-full bg-white/80" />
          <span>{frame.nextLine ? 'Instrumental…' : 'Listening…'}</span>
        </div>
      )}

      {/* Upcoming lyric teaser */}
      {frame.nextLine && (
        <button
          key={`next-${frame.nextLine.timeMs}`}
          type="button"
          style={{ animation: 'bc-lyric-teaser-in 0.26s var(--spring-soft) both' }}
          onClick={() => usePlayer.getState().seek(frame.nextLine!.timeMs / 1000)}
          className={`mt-4 max-w-[min(780px,88%)] cursor-pointer truncate font-semibold transition-colors hover:text-white/75 ${
            mode === 'spotlight'
              ? 'text-[clamp(18px,1.9vw,26px)] text-white/36'
              : 'text-[clamp(15px,1.5vw,21px)] text-white/42'
          }`}
        >
          {frame.nextLine.text}
        </button>
      )}
    </div>
  );
}
