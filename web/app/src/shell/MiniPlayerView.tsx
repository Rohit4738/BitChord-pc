import { Maximize2 } from 'lucide-react';
import { BackwardIcon, ForwardIcon, PlayPauseIcon } from '@/components/icons/Transport';
import { FavoriteButton } from '@/components/music/FavoriteButton';
import { desktop } from '@/desktop';
import { sizedArtwork } from '@/lib/artwork';
import { usePlayer } from '@/state/player';
import { useScrubber } from './useScrubber';
import { WindowControls } from './WindowControls';

/**
 * Compact desktop Mini Player rendered when Electron switches into mini-window
 * bounds (~420x156). Keeps track info, artwork glow, scrubber, and transport
 * crisp at any corner of the user's screen.
 */
export function MiniPlayerView() {
  const nowPlaying = usePlayer((s) => s.nowPlaying);
  const status = usePlayer((s) => s.status);
  const playing = status === 'playing' || status === 'buffering';
  const index = usePlayer((s) => s.index);
  const queueLen = usePlayer((s) => s.queue.length);
  const { togglePlay, next, previous } = usePlayer.getState();
  const artwork = nowPlaying?.artworkUrl ? sizedArtwork(nowPlaying.artworkUrl, 160) : null;
  const { bar, elapsed, remaining, handlers } = useScrubber();
  const hasPrev = index > 0;
  const hasNext = index + 1 < queueLen;

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#101014] text-white select-none"
      data-tint="dark"
    >
      {artwork && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-8 bg-cover bg-center opacity-45 blur-2xl saturate-150"
          style={{ backgroundImage: `url("${artwork}")` }}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(0_0_0/0.35),rgb(0_0_0/0.72))]"
      />

      {/* Top draggable strip with Expand + WindowControls */}
      <div
        className="relative z-2 flex h-9 shrink-0 items-center justify-between px-3"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <button
          type="button"
          className="inline-flex h-6 items-center gap-1.5 rounded-full bg-white/12 px-2.5 type-caption-1 text-white/90 transition-[background-color,transform] duration-150 hover:bg-white/22 active:scale-92"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          onClick={() => void desktop?.window?.setMini?.(false)}
          title="Return to full BitChord window"
          aria-label="Expand to full window"
        >
          <Maximize2 size={12} strokeWidth={2} />
          <span>Expand</span>
        </button>
        <div className="pointer-events-auto" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <WindowControls inline />
        </div>
      </div>

      {/* Track + Transport */}
      <div className="relative z-1 flex min-w-0 flex-1 animate-[bc-stage-enter_0.24s_var(--spring-soft)_both] items-center gap-3 px-3 pb-2">
        <div
          className={`size-13 shrink-0 overflow-hidden rounded-[8px] bg-white/10 shadow-[0_4px_16px_rgb(0_0_0/0.45)] transition-transform duration-300 ease-[var(--spring-soft)]${
            playing ? ' scale-100' : ' scale-94'
          }`}
        >
          {artwork ? (
            <img src={artwork} alt="" className="size-full object-cover transition-opacity duration-250" decoding="async" />
          ) : (
            <div className="grid size-full place-items-center type-caption-1 text-white/50">♪</div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate type-body-emphasized text-white">{nowPlaying?.title || 'Nothing Playing'}</p>
          <p className="truncate type-subhead text-white/70">{nowPlaying?.artist || 'BitChord'}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {nowPlaying?.videoId && <FavoriteButton videoId={nowPlaying.videoId} className="inline-grid size-7 place-items-center text-white/80 transition-[color,transform] duration-150 hover:text-white active:scale-90" />}
          <button
            type="button"
            disabled={!nowPlaying && !hasPrev}
            onClick={previous}
            aria-label="Previous"
            className="inline-grid size-7 place-items-center rounded-full text-white/85 transition-[background-color,transform] duration-150 hover:bg-white/14 active:scale-90 disabled:opacity-35"
          >
            <BackwardIcon size={18} />
          </button>
          <button
            type="button"
            disabled={!nowPlaying}
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
            className="inline-grid size-8 place-items-center rounded-full bg-white text-black shadow-sm transition-transform duration-150 hover:scale-105 active:scale-90 disabled:opacity-40"
          >
            <PlayPauseIcon playing={playing} size={18} />
          </button>
          <button
            type="button"
            disabled={!nowPlaying && !hasNext}
            onClick={next}
            aria-label="Next"
            className="inline-grid size-7 place-items-center rounded-full text-white/85 transition-[background-color,transform] duration-150 hover:bg-white/14 active:scale-90 disabled:opacity-35"
          >
            <ForwardIcon size={18} />
          </button>
        </div>
      </div>

      {/* Slim interactive progress scrubber */}
      <div className="relative z-1 px-3 pb-2.5">
        <div className="mb-1 flex items-center justify-between text-[10px] leading-none text-white/60 tabular-nums">
          <span ref={elapsed}>0:00</span>
          <span ref={remaining}>-0:00</span>
        </div>
        <div {...handlers} className="group/scrub relative h-3 cursor-pointer">
          <div className="absolute inset-x-0 top-1 h-1 overflow-hidden rounded-full bg-white/20">
            <div ref={bar} className="h-full w-full origin-left scale-x-0 rounded-full bg-white transition-none" />
          </div>
        </div>
      </div>
    </div>
  );
}
