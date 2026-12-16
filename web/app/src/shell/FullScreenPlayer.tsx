import { ChevronDown, Disc3, Maximize, Minimize, Monitor, Palette, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Menu, MenuHeader, MenuItem, MenuSeparator } from '@/components/Menu';
import {
  BackwardIcon,
  ForwardIcon,
  LyricsActiveIcon,
  LyricsIcon,
  PlayPauseIcon,
  RepeatIcon,
  RepeatOneIcon,
  ShuffleIcon,
  UpNextIcon,
} from '@/components/icons/Transport';
import { ExplicitBadge } from '@/components/music/ExplicitBadge';
import { PillLoader } from '@/components/PillLoader';
import { FavoriteButton } from '@/components/music/FavoriteButton';
import { TrackMenu } from '@/components/music/TrackMenu';
import { albumHref } from '@/components/music/links';
import { MotionArtwork } from '@/components/music/MotionArtwork';
import { VideoSurface } from '@/components/music/VideoSurface';
import { useTrackMotion } from '@/data/apple/motionArt';
import { highestArtwork, sizedArtwork } from '@/lib/artwork';
import { climaxLevelAt, type BestPartWindow } from '@/playback/bestPart';
import { useBestPart } from '@/playback/useBestPart';
import { getAudio, getPlayhead, sampleAudioPulse, usePlayer } from '@/state/player';
import { useUi } from '@/state/ui';
import { desktop } from '@/desktop';
import { useHasVideo } from '@/state/video';
import { useLyrics } from '@/lyrics/useLyrics';
import { Credits, PageLink, pageLink } from './Lcd';
import { LyricsPanel, preloadLyricFont } from './LyricsPanel';
import { MeshBackdrop } from './MeshBackdrop';
import { albumPageFor } from './nowPlayingLinks';
import { SONG_THEME_LIST, resolveLyricPlacement, resolveLyricStyle, resolveSongTheme } from './songThemes';
import { UpNext } from './UpNext';
import { MixWindowHighlight, NerdStats } from './NerdStats';
import { QualityBadge } from './QualityBadge';
import { useScrubber } from './useScrubber';
import { VideoQuality } from './VideoQuality';
import { VOLUME_LEAVE_GRACE_MS, VolumeControl } from './VolumeControl';

/**
 * Full screen, backed by the OS window when running in the desktop app (so it
 * remembers and restores the exact windowed bounds) and by the browser
 * otherwise. Returns the current state and a toggle.
 */
function useWindowFullScreen(open: boolean): { maximized: boolean; fullscreen: boolean; toggle: () => void } {
  const [maximized, setMaximized] = useState(false);
  const [fullscreen, setFullscreen] = useState(() =>
    desktop?.window ? false : document.fullscreenElement !== null,
  );
  const entered = useRef(false);
  useEffect(() => {
    if (!desktop?.window) return;
    let cancelled = false;
    void desktop.window.state().then((s) => {
      if (cancelled) return;
      setMaximized(s.maximized);
      setFullscreen(s.fullscreen);
    });
    const off = desktop.window.onStateChange?.((s) => {
      setMaximized(s.maximized);
      setFullscreen(s.fullscreen);
    });
    return () => {
      cancelled = true;
      off?.();
    };
  }, []);
  useEffect(() => {
    if (desktop?.window) return;
    const onChange = () => setFullscreen(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggle = useCallback(() => {
    if (desktop?.window) {
      if (!fullscreen) entered.current = true;
      void desktop.window.setFullScreen(!fullscreen);
    } else if (fullscreen) {
      void document.exitFullscreen();
    } else {
      void document.documentElement.requestFullscreen().then(() => (entered.current = true), () => undefined);
    }
  }, [fullscreen]);
  // Exit OS full screen when the now-playing view closes or unmounts.
  useEffect(() => {
    if (open) return;
    if (desktop?.window && entered.current) void desktop.window.setFullScreen(false);
    else if (!desktop?.window && document.fullscreenElement) void document.exitFullscreen();
  }, [open]);
  useEffect(() => {
    return () => {
      if (desktop?.window && entered.current) void desktop.window.setFullScreen(false);
      else if (!desktop?.window && document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);
  // Escape reverts to the windowed position in the desktop app.
  useEffect(() => {
    if (!desktop?.window) return;
    const win = desktop.window;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !entered.current) return;
      void win.setFullScreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return { maximized, fullscreen, toggle };
}

// Best Part highlight segments inside FullScreen Scrubber
function Scrubber({
  paused = false,
  bestPartWindows = [],
  bestPartActive = false,
}: {
  paused?: boolean;
  bestPartWindows?: readonly BestPartWindow[];
  bestPartActive?: boolean;
}) {
  const { bar, elapsed, remaining, mixLabel, dragging, handlers } = useScrubber(paused);
  const durationMs = usePlayer((s) =>
    Math.round((s.nowPlaying?.durationSec ?? s.queue[s.index]?.track.durationSec ?? 0) * 1000),
  );
  return (
    <div className="group/scrub" data-dragging={dragging || undefined}>
      {/* A taller hit area than the line it carries. */}
      <div className="group/hit flex h-4 cursor-pointer touch-none items-center" {...handlers}>
        <div
          className="relative h-1 flex-1 overflow-hidden rounded-pill bg-quaternary transition-[height] duration-150 ease-[var(--spring-soft)] group-hover/hit:h-2 group-data-dragging/scrub:h-2"
          aria-hidden="true"
        >
          {durationMs > 0 &&
            bestPartWindows.map((w, idx) => {
              const leftPct = Math.max(0, Math.min(100, (w.startMs / durationMs) * 100));
              const widthPct = Math.max(1.5, Math.min(100 - leftPct, ((w.endMs - w.startMs) / durationMs) * 100));
              return (
                <span
                  key={idx}
                  className={`pointer-events-none absolute inset-y-0 rounded-pill transition-[background-color,box-shadow] duration-300 ${
                    bestPartActive ? 'bg-white/62 shadow-[0_0_8px_rgba(255,255,255,0.45)]' : 'bg-white/36'
                  }`}
                  style={{ left: `${leftPct.toFixed(2)}%`, width: `${widthPct.toFixed(2)}%` }}
                />
              );
            })}
          <MixWindowHighlight />
          <div
            ref={bar}
            className="relative size-full origin-left [transform:scaleX(0)] bg-secondary transition-[background-color] duration-120 ease-in group-hover/hit:bg-primary group-data-dragging/scrub:bg-primary"
          />
        </div>
      </div>
      <div className="relative mt-0.5 flex justify-between type-[500_11px/14px] tabular-nums text-tertiary">
        <span ref={elapsed} />
        {/* The phone's badge between the timestamps: Lossless, Hi-Res Lossless, High quality, Upgrading quality. */}
        <span className="pointer-events-none absolute inset-x-0 flex justify-center">
          <QualityBadge />
        </span>
        <span ref={mixLabel} className="pointer-events-none absolute inset-x-0 text-center text-secondary opacity-0" aria-hidden="true">
          Mixing
        </span>
        <span ref={remaining} />
      </div>
    </div>
  );
}

const transportButton =
  'grid place-items-center rounded-full transition-[background-color,scale] duration-100 ease-in enabled:hover:bg-quinary enabled:active:scale-90 disabled:opacity-40';
// Shuffle and repeat, when on: full white on the mesh, where red would clash.
const toggle = `${transportButton} size-9 text-tertiary aria-pressed:text-primary`;
const skip = `${transportButton} size-12 text-primary`;

/** Shuffle, previous, play/pause, next, repeat. No volume: the pill keeps that. */
function Transport() {
  const hasTrack = usePlayer((s) => s.nowPlaying !== null);
  const playing = usePlayer((s) => s.status === 'playing');
  const loading = usePlayer((s) => s.status === 'loading' || s.status === 'buffering');
  const hasNext = usePlayer((s) => s.index + 1 < s.queue.length || s.repeat !== 'off' || (s.autoplay && s.index >= 0));
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const prevPulse = usePlayer((s) => s.prevPulse);
  const nextPulse = usePlayer((s) => s.nextPulse);
  const [shufflePulse, setShufflePulse] = useState(0);
  const [repeatPulse, setRepeatPulse] = useState(0);
  const { togglePlay, next, previous, toggleShuffle, cycleRepeat } = usePlayer.getState();

  return (
    <div className="flex h-13 w-full items-center justify-between">
      <button
        className={toggle}
        aria-label="Shuffle"
        aria-pressed={shuffle}
        onClick={() => (setShufflePulse((n) => n + 1), toggleShuffle())}
      >
        <ShuffleIcon size={30} pulse={shufflePulse} />
      </button>
      <button
        className={skip}
        disabled={!hasTrack}
        aria-label="Previous"
        onClick={previous}
      >
        <BackwardIcon size={40} pulse={prevPulse} />
      </button>
      <button
        className={`${transportButton} size-14 text-primary`}
        disabled={!hasTrack}
        aria-label={loading ? 'Loading' : playing ? 'Pause' : 'Play'}
        onClick={togglePlay}
      >
        {loading ? <PillLoader size={30} /> : <PlayPauseIcon playing={playing} size={48} />}
      </button>
      <button
        className={skip}
        disabled={!hasTrack || !hasNext}
        aria-label="Next"
        onClick={next}
      >
        <ForwardIcon size={40} pulse={nextPulse} />
      </button>
      <button
        className={toggle}
        aria-label={repeat === 'one' ? 'Repeat one' : repeat === 'all' ? 'Repeat all' : 'Repeat'}
        aria-pressed={repeat !== 'off'}
        onClick={() => (setRepeatPulse((n) => n + 1), cycleRepeat())}
      >
        {repeat === 'one' ? <RepeatOneIcon size={30} pulse={repeatPulse} /> : <RepeatIcon size={30} pulse={repeatPulse} />}
      </button>
    </div>
  );
}

// Close, browser full screen, the column toggles and the speaker, in the corners.
const chromeButton =
  'grid size-8 place-items-center rounded-full text-secondary transition-[background-color,color] duration-100 ease-in hover:bg-quinary hover:text-primary';
const chrome = `absolute z-1 ${chromeButton}`;
const artworkLayer = 'absolute inset-0 size-full rounded-[inherit] object-cover opacity-0 transition-opacity duration-300 ease-in';

/** How long the pointer can rest before a playing music video hides its controls. */
const IDLE_MS = 3000;

/** Measures the floating player pill so the lightweight backdrop bubble matches its exact stadium-pill corners. */
function getPillClipPath(): string {
  const pill = document.querySelector<HTMLElement>('[data-player-pill]');
  if (!pill) return 'inset(calc(100% - 76px) 20px 20px 20px round 28px)';
  const r = pill.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return 'inset(calc(100% - 76px) 20px 20px 20px round 28px)';
  const top = Math.max(0, r.top);
  const right = Math.max(0, window.innerWidth - r.right);
  const bottom = Math.max(0, window.innerHeight - r.bottom);
  const left = Math.max(0, r.left);
  return `inset(${top}px ${right}px ${bottom}px ${left}px round ${Math.round(r.height / 2)}px)`;
}

const OPEN_CLIP = 'inset(0px 0px 0px 0px round 0px)';

/** Computes the FLIP transform placing the cover directly over the pill thumbnail. */
function artFlipTransform(slot: HTMLElement | null, isPlaying: boolean): string | null {
  if (!slot) return null;
  const pillArt = document.querySelector<HTMLElement>('[data-pill-artwork]');
  if (!pillArt) return null;
  const from = pillArt.getBoundingClientRect();
  const to = slot.getBoundingClientRect();
  if (from.width === 0 || from.height === 0 || to.width === 0 || to.height === 0) return null;
  const scale = isPlaying ? 1 : 0.92;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const sx = from.width / (to.width * scale);
  const sy = from.height / (to.height * scale);
  return `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
}

const IDENTITY_TRANSFORM = 'translate3d(0px, 0px, 0px) scale(1, 1)';

const cachedEasings = new Map<string, string>();
function readEasing(varName: string, fallback: string): string {
  let value = cachedEasings.get(varName);
  if (value !== undefined) return value;
  value = getComputedStyle(document.documentElement).getPropertyValue(varName).trim() || fallback;
  cachedEasings.set(varName, value);
  return value;
}

function runAnim(
  el: HTMLElement,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
  fallbackEasing = 'cubic-bezier(0.22, 1, 0.36, 1)',
): Animation | null {
  if (typeof el.animate !== 'function') return null;
  try {
    return el.animate(keyframes, options);
  } catch {
    return el.animate(keyframes, { ...options, easing: fallbackEasing });
  }
}

function readMorphState(root: HTMLElement, artFly: HTMLElement | null, fallbackClip: string) {
  const csRoot = getComputedStyle(root);
  const clip =
    csRoot.clipPath && csRoot.clipPath !== 'none' && csRoot.clipPath !== 'inset(0px)' ? csRoot.clipPath : fallbackClip;
  const parsedOpacity = Number.parseFloat(csRoot.opacity);
  const opacity = Number.isFinite(parsedOpacity) ? parsedOpacity : 1;
  const transform = csRoot.transform && csRoot.transform !== 'none' ? csRoot.transform : IDENTITY_TRANSFORM;
  const borderRadius = csRoot.borderRadius && csRoot.borderRadius !== '0px' ? csRoot.borderRadius : '0px';
  const csArt = artFly ? getComputedStyle(artFly).transform : null;
  const art = csArt && csArt !== 'none' ? csArt : IDENTITY_TRANSFORM;
  return { clip, opacity, transform, borderRadius, art };
}

function LyricsPrewarmer() {
  useLyrics();
  useEffect(() => {
    void preloadLyricFont();
  }, []);
  return null;
}

function DeferredMotionArtwork({
  title,
  artist,
  album,
  playing,
}: {
  title: string | undefined;
  artist: string | undefined;
  album: string | undefined;
  playing: boolean;
}) {
  const motion = useTrackMotion(title, artist, album);
  if (!motion) return null;
  return (
    <MotionArtwork
      key={motion.url}
      motion={motion}
      className="absolute inset-0 size-full rounded-[inherit] object-cover opacity-0 transition-opacity duration-600 ease-in data-ready:opacity-100"
      playing={playing}
    />
  );
}

/**
 * The full-screen player (report ┬º7): the artwork on the left with the
 * track's names, the seek line and the transport under it; the lyrics, the
 * same am-lyrics panel as the side panel's, on the right; all over a mesh
 * gradient of the artwork's colours. With the lyrics closed, the artwork
 * column sits in the middle on its own, as Apple's does.
 *
 * A music video plays as Apple's do: on its own, it fills the window with
 * the names and transport over its foot, fading out while the pointer rests;
 * beside the lyrics or Up Next, it takes the artwork's place at 16:9.
 */
export function FullScreenPlayer() {
  const nowPlaying = usePlayer((s) => s.nowPlaying);
  // The queue's row for what's playing: it carries the album and each artist's channel.
  const track = usePlayer((s) => {
    const entry = s.queue[s.index]?.track;
    return entry && entry.videoId === s.nowPlaying?.videoId ? entry : null;
  });
  const { pathname } = useLocation();
  const openedAt = useRef(pathname);
  const playing = usePlayer((s) => s.status === 'playing' || s.status === 'buffering');
  const fullScreenPhase = useUi((s) => s.fullScreenPhase);
  const fullScreenTheme = useUi((s) => s.fullScreenTheme);
  const setFullScreenTheme = useUi((s) => s.setFullScreenTheme);
  const fullScreenFx = useUi((s) => s.fullScreenFx);
  const setFullScreenFx = useUi((s) => s.setFullScreenFx);
  const lyricStyle = useUi((s) => s.lyricStyle);
  const setLyricStyle = useUi((s) => s.setLyricStyle);
  const lyricPlacement = useUi((s) => s.lyricPlacement);
  const setLyricPlacement = useUi((s) => s.setLyricPlacement);
  const modalOpen = useUi((s) => s.modalDepth > 0);
  const panel = useUi((s) => s.fullScreenPanel);
  const setPanel = useUi((s) => s.setFullScreenPanel);
  const volumeRevealToken = useUi((s) => s.volumeRevealToken);
  const setFullScreen = useUi((s) => s.setFullScreen);
  const setFullScreenPhase = useUi((s) => s.setFullScreenPhase);
  const finishCloseFullScreen = useUi((s) => s.finishCloseFullScreen);
  const video = useHasVideo(nowPlaying?.videoId);
  const [idle, setIdle] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [fxAnchor, setFxAnchor] = useState<HTMLElement | null>(null);
  const [lyricAnchor, setLyricAnchor] = useState<HTMLElement | null>(null);
  const [settled, setSettled] = useState(false);
  const [blurReady, setBlurReady] = useState(false);
  const [bestPartActive, setBestPartActive] = useState(false);
  const climaxRef = useRef(0);
  const energyRef = useRef(0);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const volumeHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { maximized: windowMaximized, fullscreen: windowFullScreen, toggle: toggleWindowFullScreen } = useWindowFullScreen(
    fullScreenPhase === 'open',
  );
  const close = useRef<HTMLButtonElement>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const playerColRef = useRef<HTMLElement>(null);
  const prevPlayerLeftRef = useRef<number | null>(null);
  const settledPlayerLeftRef = useRef<number | null>(null);
  const artSlotRef = useRef<HTMLDivElement>(null);
  const artFlyRef = useRef<HTMLDivElement>(null);
  const animsRef = useRef<Animation[]>([]);
  const hasOpenedRef = useRef(false);
  const playingRef = useRef(playing);
  playingRef.current = playing;

  useLayoutEffect(() => {
    const root = rootRef.current;
    const artFly = artFlyRef.current;
    if (!root) return;

    const cancelAnims = () => {
      for (const a of animsRef.current) a.cancel();
      animsRef.current = [];
    };

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const launchOpen = (fromClip: string, fromArt: string | null, fromOpacity = 1) => {
      hasOpenedRef.current = true;
      cancelAnims();
      root.style.clipPath = '';
      root.style.opacity = '';
      root.style.transform = '';
      root.style.borderRadius = '';
      root.style.transition = '';
      if (artFly) artFly.style.transform = '';
      if (!reducedMotion) {
        root.style.willChange = 'clip-path, opacity';
        const nextAnims: Animation[] = [];
        const clipAnim = runAnim(root, [{ clipPath: fromClip }, { clipPath: OPEN_CLIP }], {
          duration: 420,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        });
        if (clipAnim) nextAnims.push(clipAnim);
        if (fromOpacity < 0.99) {
          const opacityAnim = runAnim(root, [{ opacity: fromOpacity }, { opacity: 1 }], {
            duration: 120,
            easing: 'ease-out',
          });
          if (opacityAnim) nextAnims.push(opacityAnim);
        }
        if (artFly && fromArt && fromArt !== IDENTITY_TRANSFORM) {
          artFly.style.willChange = 'transform';
          const artAnim = runAnim(artFly, [{ transform: fromArt }, { transform: IDENTITY_TRANSFORM }], {
            duration: 520,
            easing: readEasing('--spring-hero', 'cubic-bezier(0.22, 1, 0.36, 1)'),
          });
          if (artAnim) nextAnims.push(artAnim);
        }
        animsRef.current = nextAnims;
      }
      root.dataset.fsPhase = 'open';
      setFullScreenPhase('open');
    };

    if (fullScreenPhase === 'opening') {
      if (hasOpenedRef.current) {
        const cur = readMorphState(root, artFly, getPillClipPath());
        launchOpen(cur.clip, cur.art, cur.opacity);
        return;
      }

      const pillClip = getPillClipPath();
      const artFlip = reducedMotion ? null : artFlipTransform(artSlotRef.current, playingRef.current);

      root.dataset.fsPhase = 'entering';
      root.style.willChange = 'clip-path, opacity';
      root.style.clipPath = reducedMotion ? '' : pillClip;
      if (artFly && artFlip) {
        artFly.style.willChange = 'transform';
        artFly.style.transform = artFlip;
      }

      const raf = requestAnimationFrame(() => launchOpen(pillClip, artFlip));
      return () => cancelAnimationFrame(raf);
    }

    if (fullScreenPhase === 'open') {
      root.dataset.fsPhase = 'open';
      const settleTimer = setTimeout(() => {
        root.style.willChange = 'auto';
        if (artFly) artFly.style.willChange = 'auto';
        setSettled(true);
      }, reducedMotion ? 16 : 430);
      const blurTimer = setTimeout(() => {
        setBlurReady(true);
      }, reducedMotion ? 16 : 630);
      return () => {
        clearTimeout(settleTimer);
        clearTimeout(blurTimer);
      };
    }

    if (fullScreenPhase === 'closing') {
      const cur = readMorphState(root, artFly, OPEN_CLIP);
      cancelAnims();
      root.style.clipPath = '';
      root.style.transform = '';
      root.style.borderRadius = '';
      root.style.transition = '';
      if (artFly) artFly.style.transform = '';

      const pillClip = getPillClipPath();
      const artFlip = reducedMotion ? null : artFlipTransform(artSlotRef.current, playingRef.current);

      root.dataset.fsPhase = 'closing';
      if (!reducedMotion) {
        root.style.willChange = 'clip-path, transform, border-radius, opacity';
        const nextAnims: Animation[] = [];
        const clipAnim = runAnim(
          root,
          [
            { clipPath: cur.clip, transform: cur.transform, borderRadius: cur.borderRadius },
            { clipPath: pillClip, transform: IDENTITY_TRANSFORM, borderRadius: '0px' },
          ],
          {
            duration: 360,
            easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
            fill: 'forwards',
          },
        );
        const opacityAnim = runAnim(root, [{ opacity: cur.opacity }, { opacity: 0 }], {
          duration: 140,
          delay: 280,
          easing: 'ease-out',
          fill: 'forwards',
        });
        if (clipAnim) nextAnims.push(clipAnim);
        if (opacityAnim) nextAnims.push(opacityAnim);
        if (artFly && artFlip) {
          artFly.style.willChange = 'transform';
          const artAnim = runAnim(artFly, [{ transform: cur.art }, { transform: artFlip }], {
            duration: 360,
            easing: readEasing('--spring-close', 'cubic-bezier(0.32, 0.72, 0, 1)'),
            fill: 'forwards',
          });
          if (artAnim) nextAnims.push(artAnim);
        }
        animsRef.current = nextAnims;
      }

      const timer = setTimeout(() => finishCloseFullScreen(), reducedMotion ? 16 : 430);
      return () => clearTimeout(timer);
    }
  }, [fullScreenPhase, setFullScreenPhase, finishCloseFullScreen]);

  // Scale the player back when a modal opens above it.
  const wasModalOpenRef = useRef(false);
  useEffect(() => {
    if (modalOpen === wasModalOpenRef.current) return;
    wasModalOpenRef.current = modalOpen;
    const root = rootRef.current;
    if (!root || fullScreenPhase !== 'open') return;
    const transition = modalOpen
      ? 'transform 0.48s var(--spring-envelope), opacity 0.32s ease-out'
      : 'transform 0.42s var(--spring-soft), opacity 0.32s ease-out';
    const transform = modalOpen ? 'translate3d(0, 0, 0) scale(0.92)' : 'translate3d(0, 0, 0) scale(1)';
    const opacity = modalOpen ? '0.72' : '1';
    const radius = modalOpen ? '22px' : '0px';
    root.style.transition = transition;
    root.style.transform = transform;
    root.style.opacity = opacity;
    root.style.borderRadius = radius;
  }, [modalOpen, fullScreenPhase]);
  const showLyrics = panel === 'lyrics';
  const showQueue = panel === 'queue';
  const togglePanel = (p: 'lyrics' | 'queue') => {
    prevPlayerLeftRef.current = !video ? (playerColRef.current?.getBoundingClientRect().left ?? null) : null;
    setPanel(panel === p ? null : p);
  };

  // Glide the artwork column horizontally when toggling Lyrics or Up Next (via click OR L shortcut).
  useEffect(() => {
    const el = playerColRef.current;
    if (!el) return;
    const syncSettled = () => {
      settledPlayerLeftRef.current = !video ? el.getBoundingClientRect().left : null;
    };
    const ro = new ResizeObserver(syncSettled);
    ro.observe(el);
    return () => ro.disconnect();
  }, [video]);

  useLayoutEffect(() => {
    const el = playerColRef.current;
    const prevLeft = prevPlayerLeftRef.current ?? settledPlayerLeftRef.current;
    prevPlayerLeftRef.current = null;
    if (!el || prevLeft === null || video) {
      settledPlayerLeftRef.current = !video && el ? el.getBoundingClientRect().left : null;
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      settledPlayerLeftRef.current = el.getBoundingClientRect().left;
      return;
    }

    const nextLeft = el.getBoundingClientRect().left;
    settledPlayerLeftRef.current = nextLeft;
    const dx = prevLeft - nextLeft;
    if (Math.abs(dx) < 1) return;

    el.style.willChange = 'transform';
    el.style.transition = 'none';
    el.style.transform = `translate3d(${dx.toFixed(2)}px, 0, 0)`;
    void el.offsetWidth;

    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    const raf = requestAnimationFrame(() => {
      el.style.transition = 'transform 0.62s var(--spring-hero)';
      el.style.transform = 'translate3d(0px, 0px, 0px)';
      settleTimer = setTimeout(() => {
        el.style.willChange = 'auto';
        el.style.transition = '';
        el.style.transform = '';
        settledPlayerLeftRef.current = el.getBoundingClientRect().left;
      }, 660);
    });
    return () => {
      cancelAnimationFrame(raf);
      if (settleTimer) clearTimeout(settleTimer);
    };
  }, [showLyrics, showQueue, video]);

  useEffect(() => {
    if (!volumeRevealToken) return;
    wake();
    setVolumeOpen(true);
    if (volumeHideTimer.current) clearTimeout(volumeHideTimer.current);
    volumeHideTimer.current = setTimeout(() => {
      volumeHideTimer.current = null;
      setVolumeOpen(false);
    }, 1400);
  }, [volumeRevealToken]);

  useEffect(() => () => {
    if (volumeHideTimer.current) clearTimeout(volumeHideTimer.current);
  }, []);

  const wake = () => {
    setIdle(false);
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setIdle(true), IDLE_MS);
  };
  useEffect(() => {
    wake();
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, []);

  const openerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    openerRef.current = document.activeElement as HTMLElement | null;
    return () => {
      openerRef.current?.focus({ preventScroll: true });
    };
  }, []);
  // Focus after the open spring settles so Frame 0 skips focus/accessibility style recalc.
  useEffect(() => {
    if (settled) close.current?.focus({ preventScroll: true });
  }, [settled]);

  // A title, artist or album link went somewhere: get out of the way so the page shows.
  useEffect(() => {
    if (pathname !== openedAt.current) setFullScreen(false);
  }, [pathname, setFullScreen]);

  const pullCleanupRef = useRef<(() => void) | null>(null);
  const pullSettleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      pullCleanupRef.current?.();
      if (pullSettleRef.current) clearTimeout(pullSettleRef.current);
    },
    [],
  );

  const handleTopPullDown = (e: React.PointerEvent<HTMLDivElement>) => {
    wake();
    const root = rootRef.current;
    if (!root || fullScreenPhase !== 'open' || modalOpen || e.button !== 0) return;

    const target = e.target as HTMLElement;
    const fromGrabber = Boolean(target.closest('[data-fs-grabber]'));
    if (!fromGrabber && (e.clientY > 128 || target.closest('button, a, input, [role="slider"]'))) return;

    pullCleanupRef.current?.();
    if (pullSettleRef.current) {
      clearTimeout(pullSettleRef.current);
      pullSettleRef.current = null;
    }
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    let lastY = startY;
    let lastTime = performance.now();
    let velocityY = 0;
    let dragging = false;

    const resetPullStyles = () => {
      root.style.transition = 'transform 0.32s var(--spring-soft), border-radius 0.32s ease-out';
      root.style.transform = 'translate3d(0px, 0px, 0px)';
      root.style.borderRadius = '0px';
      pullSettleRef.current = setTimeout(() => {
        pullSettleRef.current = null;
        if (rootRef.current) {
          rootRef.current.style.willChange = 'auto';
          rootRef.current.style.transition = '';
        }
      }, 340);
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dy = ev.clientY - startY;
      const dx = Math.abs(ev.clientX - startX);
      if (!dragging) {
        if (dy <= 6 || (!fromGrabber && dx > dy)) return;
        dragging = true;
        root.style.transition = 'none';
        root.style.willChange = 'transform, border-radius';
      }
      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      velocityY = (ev.clientY - lastY) / dt;
      lastY = ev.clientY;
      lastTime = now;

      const clamped = Math.max(0, dy);
      const progress = Math.min(1, clamped / 240);
      const offset = clamped * 0.55;
      const scale = 1 - progress * 0.035;
      const radius = progress * 24;
      root.style.transform = `translate3d(0px, ${offset.toFixed(1)}px, 0px) scale(${scale.toFixed(4)})`;
      root.style.borderRadius = `${radius.toFixed(1)}px`;
    };

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onCancel);
      pullCleanupRef.current = null;
    };

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanupListeners();
      if (dragging) resetPullStyles();
    };

    const onEnd = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanupListeners();
      const dy = ev.clientY - startY;
      const dx = Math.abs(ev.clientX - startX);
      if (dragging) {
        if (dy >= 64 || (dy >= 28 && velocityY >= 0.35)) {
          setFullScreen(false);
        } else {
          resetPullStyles();
        }
        return;
      }
      if (fromGrabber && Math.abs(dy) < 6 && dx < 6) {
        setFullScreen(false);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onCancel);
    pullCleanupRef.current = cleanupListeners;
  };

  // Nothing left to show once the queue ends.
  useEffect(() => {
    if (!nowPlaying) finishCloseFullScreen();
  }, [nowPlaying, finishCloseFullScreen]);

  const theaterMode = Boolean(video) && panel !== 'queue';
  const { windows: bestPartWindows, bpm } = useBestPart(settled && !theaterMode);
  const songTheme = useMemo(
    () =>
      resolveSongTheme({
        title: nowPlaying?.title,
        artist: nowPlaying?.artist,
        album: track?.album?.name,
        bpm,
        selection: fullScreenFx,
      }),
    [nowPlaying?.title, nowPlaying?.artist, track?.album?.name, bpm, fullScreenFx],
  );

  useEffect(() => {
    if (!settled || theaterMode || !nowPlaying) {
      climaxRef.current = 0;
      energyRef.current = 0;
      setBestPartActive(false);
      return;
    }
    const sample = () => {
      const sec = getPlayhead()?.sec ?? getAudio()?.currentTime ?? 0;
      const level = climaxLevelAt(sec * 1000, bestPartWindows);
      climaxRef.current = level;
      energyRef.current = playing ? sampleAudioPulse() : 0;
      setBestPartActive((prev) => (prev ? level >= 0.25 : level >= 0.55));
    };
    sample();
    if (!playing) return;
    const id = window.setInterval(sample, 65);
    return () => window.clearInterval(id);
  }, [settled, theaterMode, playing, nowPlaying, bestPartWindows]);

  if (!nowPlaying) return null;
  const { videoId, title, artist } = nowPlaying;
  const album = track?.album ?? null;
  // When a video plays, clicking Lyrics keeps the video full-screen (theater mode)
  // and slides a floating frosted-glass Lyrics panel over the right side. Songs keep the two-column or stage layout.
  const videoLyricsOpen = video && showLyrics;
  const effectiveLyricStyle = resolveLyricStyle(lyricStyle, songTheme);
  const effectivePlacement = resolveLyricPlacement(lyricPlacement, songTheme);
  const stageMode = !video && showLyrics && !showQueue && (effectivePlacement === 'center' || effectivePlacement === 'split');
  const lowerThirdMode = !video && showLyrics && !showQueue && effectivePlacement === 'bottom';
  const column = (!video && showLyrics && !stageMode && !lowerThirdMode) || showQueue;
  // A music video on its own (or with the overlay Lyrics drawer) fills the window.
  const theater = video && !showQueue;
  // ...and hides controls smoothly while pointer rests during video playback or lyrics focus.
  const hidden =
    (theater || stageMode || lowerThirdMode || showLyrics) && playing && idle && !fxAnchor && !lyricAnchor
      ? ' pointer-events-none opacity-0'
      : '';
  const glassy = fullScreenTheme === 'glassy' && !theater;
  const chromeStyle = glassy
    ? 'grid size-8 place-items-center rounded-full bg-white/8 text-secondary ring-1 ring-white/14 [backdrop-filter:blur(10px)_saturate(1.25)] shadow-[inset_0_0.5px_0_rgba(255,255,255,0.18)] transition-[background-color,color,transform] duration-150 hover:bg-white/16 hover:text-primary active:scale-92'
    : chromeButton;
  const actionPillStyle = glassy
    ? 'grid size-8 flex-none place-items-center rounded-full bg-white/10 text-primary ring-1 ring-white/15 [backdrop-filter:blur(10px)_saturate(1.25)] shadow-[inset_0_0.5px_0_rgba(255,255,255,0.18)] transition-[background-color,transform] duration-150 hover:bg-white/18 active:scale-92'
    : 'grid size-8 flex-none place-items-center rounded-full bg-quinary text-primary transition-[background-color,transform] duration-150 hover:bg-quaternary active:scale-92';
  const corner = `absolute z-3 ${chromeStyle} transition-[background-color,color,opacity,right] duration-300 ease-panel${hidden}`;
  const showWindowFullScreen =
    !(windowMaximized && !windowFullScreen) && (Boolean(desktop?.window) || document.fullscreenEnabled);

  const isClosing = fullScreenPhase === 'closing';
  const activeFxSpec = !theater ? (songTheme?.spec ?? null) : null;
  const firstBestPart = bestPartWindows[0] ?? null;

  return (
    <>
      {settled && <LyricsPrewarmer />}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[calc(var(--z-contextual-menus)-3)] bg-black transition-opacity ${
          modalOpen ? 'opacity-100 duration-150' : 'opacity-0 delay-350 duration-150'
        }`}
      />
      <div
        ref={rootRef}
        // Over everything but menus and dialogs, which portal above it. The on-dark colours come from tokens.css (data-full-screen).
        // --art, the artwork's side: Apple's 461px at 1440px wide, and never taller than the screen leaves room for.
        className={`fixed inset-0 z-[calc(var(--z-contextual-menus)-2)] isolate overflow-hidden text-primary [contain:strict] [transform:translate3d(0,0,0)] [--art:clamp(180px,min(30vw,calc(100dvh-280px)),680px)] max-md:[--art:min(76vw,calc(100dvh-300px),380px)]${isClosing ? ' pointer-events-none' : ''}${theater && playing && idle ? ' cursor-none' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Now Playing"
        data-full-screen
        data-paused={!playing || undefined}
        onPointerMove={wake}
        onPointerDown={handleTopPullDown}
        onKeyDown={wake}
      >
      <MeshBackdrop
        artworkUrl={nowPlaying.artworkUrl}
        playing={playing && !theater}
        active={settled && !theater}
        paused={isClosing}
        variant={fullScreenTheme}
        themeSpec={activeFxSpec}
        themeOverridePalette={songTheme?.overridePalette}
        climaxRef={climaxRef}
        energyRef={energyRef}
      />
      {theater && (
        <div className="pointer-events-none absolute inset-0 animate-fade-in bg-black">
          <VideoSurface fit="contain" className="size-full" />
        </div>
      )}
      {desktop?.window && (
        <div
          className="fixed inset-x-0 top-0 z-1 h-8"
          style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
        />
      )}

      <button
        type="button"
        data-fs-grabber
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        className={`group/grabber absolute top-0 left-1/2 z-2 flex h-9 w-28 -translate-x-1/2 touch-none cursor-grab items-start justify-center pt-2.5 transition-opacity duration-300 focus-visible:outline-none active:cursor-grabbing${hidden}`}
        aria-label="Minimize player"
        title="Slide down or click to minimize"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setFullScreen(false);
          }
        }}
      >
        <span className="h-1 w-9 rounded-pill bg-white/30 transition-[width,background-color] duration-150 group-hover/grabber:w-11 group-hover/grabber:bg-white/55 group-focus-visible/grabber:bg-white/65" />
      </button>

      <button ref={close} data-fs-corner className={`${corner} top-4 left-5`} aria-label="Close" onClick={() => setFullScreen(false)}>
        <ChevronDown size={22} />
      </button>
      {/* The music video's quality, just inside the full-screen button. */}
      {video && (
        <div
          data-fs-corner
          className={`absolute top-[18px] z-3 transition-[opacity,right] duration-300 ease-panel${hidden}${
            showWindowFullScreen
              ? videoLyricsOpen
                ? ' right-15 sm:right-[400px]'
                : ' right-15'
              : videoLyricsOpen
                ? ' right-5 sm:right-[360px]'
                : ' right-5'
          }`}
        >
          <VideoQuality />
        </div>
      )}
      {/* Shown except when the window is already maximized (the player already fills the
          screen there). In OS full screen it becomes an exit toggle, so the user can
          leave full screen from the app. */}
      {showWindowFullScreen && (
        <button
          data-fs-corner
          className={`${corner} top-4 ${videoLyricsOpen ? 'right-5 sm:right-[360px]' : 'right-5'}`}
          aria-label={windowFullScreen ? 'Exit full screen' : 'Enter full screen'}
          onClick={toggleWindowFullScreen}
        >
          {windowFullScreen ? <Minimize size={18} /> : <Maximize size={18} />}
        </button>
      )}

      {/* Main stage: centered stage/split, lower-third subtitle cinema, or two-column player + lyrics/queue. */}
      {stageMode ? (
        <div className="flex h-full flex-col items-center justify-between px-6 pt-16 pb-26 [@media(max-height:740px)]:pt-12 [@media(max-height:740px)]:pb-24">
          {/* Sleek top pill showing current song + active peak theme when pointer moves */}
          <div
            className={`lyrics-glass flex max-w-[min(560px,78vw)] flex-none items-center gap-2.5 rounded-pill px-2.5 py-1.5 pr-4 transition-[opacity,transform] duration-300 ease-[var(--spring-soft)]${
              hidden ? ' pointer-events-none opacity-0 -translate-y-2' : ' translate-y-0'
            }`}
          >
            {nowPlaying.artworkUrl && (
              <img
                src={sizedArtwork(nowPlaying.artworkUrl, 96)}
                alt=""
                className="size-8 shrink-0 rounded-[7px] object-cover"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate type-subhead-emphasized text-primary">{title}</p>
              <p className="truncate type-caption-1 text-secondary">{artist}</p>
            </div>
            {songTheme && (
              <span
                className={`hidden items-center gap-1 rounded-pill px-2 py-0.5 type-[600_11px/14px] transition-[background-color,color,box-shadow] duration-300 sm:inline-flex ${
                  bestPartActive ? 'bg-white/22 text-white shadow-[0_0_12px_rgba(255,255,255,0.22)]' : 'bg-white/8 text-secondary'
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${bestPartActive ? 'animate-ping bg-white' : 'bg-white/60'}`}
                />
                {bestPartActive ? `${songTheme.spec.label} · Peak` : songTheme.spec.label}
              </span>
            )}
          </div>

          <section
            data-fs-column
            className="flex min-h-0 w-[min(900px,92vw)] flex-1 flex-col [contain:layout_style]"
            aria-label="Lyrics"
          >
            {settled && (
              <LyricsPanel
                variant="full"
                immersive
                kineticStyle={effectiveLyricStyle}
                placement={effectivePlacement}
                bestPartActive={bestPartActive}
                deferMs={0}
                paused={isClosing}
                noBlur={!blurReady || isClosing}
              />
            )}
          </section>

          {/* Floating bottom control dock that auto-fades cleanly on idle */}
          <div
            data-fs-controls
            className={`lyrics-glass flex w-[min(560px,84vw)] flex-none flex-col gap-1.5 rounded-[20px] px-4 py-2.5 transition-[opacity,transform] duration-300 ease-[var(--spring-soft)]${
              hidden ? ' pointer-events-none opacity-0 translate-y-2' : ' translate-y-0'
            }`}
          >
            <Scrubber paused={isClosing} bestPartWindows={bestPartWindows} bestPartActive={bestPartActive} />
            <div className="flex items-center justify-between gap-2">
              <FavoriteButton videoId={nowPlaying.videoId} className={actionPillStyle} size={17} />
              <div className="w-[min(100%,290px)]">
                <Transport />
              </div>
              {track ? (
                <TrackMenu track={track} className={actionPillStyle} placement="above-end" variant="now-playing" />
              ) : (
                <span className="size-8" />
              )}
            </div>
          </div>
        </div>
      ) : lowerThirdMode ? (
        <div className="flex h-full flex-col items-center justify-between px-6 pt-12 pb-18 [@media(max-height:740px)]:pt-9 [@media(max-height:740px)]:pb-15">
          <div className="flex flex-none animate-[bc-stage-enter_0.28s_var(--spring-soft)_both] flex-col items-center gap-2.5 [@media(max-height:740px)]:gap-1.5">
            <div
              className={`relative aspect-square w-[clamp(120px,18vw,230px)] overflow-hidden rounded-[12px] shadow-[0_14px_40px_rgba(0,0,0,0.48)] transition-transform duration-400 ease-[var(--spring-hero)] [@media(max-height:740px)]:w-28 [@media(max-height:560px)]:hidden${
                playing ? '' : ' scale-94'
              }`}
            >
              {nowPlaying.artworkUrl && (
                <img
                  src={highestArtwork(nowPlaying.artworkUrl)}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="size-full object-cover"
                />
              )}
            </div>
            <div className="max-w-[min(460px,80vw)] text-center">
              <p className="truncate type-[700_18px/23px] text-white">{title}</p>
              <p className="truncate type-subhead text-white/75">{artist}</p>
            </div>
            <div
              data-fs-controls
              className={`lyrics-glass flex w-[min(460px,82vw)] flex-col gap-1 rounded-[18px] px-4 py-2 transition-[opacity,transform] duration-300 ease-[var(--spring-soft)]${
                hidden ? ' pointer-events-none opacity-0 translate-y-2' : ' translate-y-0'
              }`}
            >
              <Scrubber paused={isClosing} bestPartWindows={bestPartWindows} bestPartActive={bestPartActive} />
              <div className="flex items-center justify-between gap-2">
                <FavoriteButton videoId={nowPlaying.videoId} className={actionPillStyle} size={16} />
                <div className="w-[min(100%,260px)]">
                  <Transport />
                </div>
                {track ? (
                  <TrackMenu track={track} className={actionPillStyle} placement="above-end" variant="now-playing" />
                ) : (
                  <span className="size-8" />
                )}
              </div>
            </div>
          </div>

          <section
            data-fs-column
            className="flex min-h-[120px] w-[min(920px,94vw)] flex-1 flex-col [contain:layout_style]"
            aria-label="Lyrics"
          >
            {settled && (
              <LyricsPanel
                variant="full"
                kineticStyle={effectiveLyricStyle}
                placement="bottom"
                bestPartActive={bestPartActive}
                deferMs={0}
                paused={isClosing}
                noBlur={!blurReady || isClosing}
              />
            )}
          </section>
        </div>
      ) : (
      <div
        className={
          theater
            ? `absolute inset-x-0 bottom-0 flex justify-center bg-[linear-gradient(to_top,rgb(0_0_0/0.72),rgb(0_0_0/0.35)_55%,transparent)] px-6 pt-32 pb-16 transition-[opacity,padding] duration-300 ease-panel${hidden}${videoLyricsOpen ? ' sm:pe-[364px]' : ''}`
            : `grid h-full items-center justify-center gap-x-[clamp(32px,5.5vw,132px)] px-[clamp(20px,6vw,128px)] py-14 [@media(max-height:740px)]:py-8 max-md:px-6 max-md:pb-16 ${
                column
                  ? 'grid-cols-[clamp(220px,24vw,380px)_minmax(0,48vw)] max-md:grid-cols-[minmax(0,1fr)] max-md:grid-rows-[auto_minmax(0,1fr)_auto] max-md:items-stretch max-md:gap-y-3'
                  : 'grid-cols-[var(--art)]'
              }`
        }
        data-lyrics={column || undefined}
      >
        <section
          ref={playerColRef}
          className={
            theater ? 'flex w-[min(720px,100%)] min-w-0 flex-col' : `flex w-(--art) min-w-0 flex-col${column ? ' max-md:order-3 max-md:w-full' : ''}`
          }
          aria-label="Player"
        >
          {column && !theater && nowPlaying && (
            <div className="mb-1 hidden items-center gap-3 max-md:flex">
              {nowPlaying.artworkUrl && (
                <img src={sizedArtwork(nowPlaying.artworkUrl, 128)} alt="" className="size-11 shrink-0 rounded-[7px] object-cover shadow-md" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate type-body-emphasized text-white">{nowPlaying.title}</p>
                <p className="truncate type-subhead text-white/70">{nowPlaying.artist}</p>
              </div>
            </div>
          )}
          <div ref={artSlotRef} className={`w-(--art)${column ? ' max-md:hidden' : ''}${theater ? ' hidden' : ''}`}>
            <div ref={artFlyRef} className="origin-center">
              {/* Shrinks a touch while paused, as Apple's does. Beside a column, a music video plays here at 16:9. */}
              <div
                className={`relative w-(--art) rounded-[10px] shadow-[0_8px_32px_#00000040] transition-[scale] duration-450 ease-[cubic-bezier(0.34,1.3,0.64,1)] motion-reduce:transition-none${
                  video ? ' aspect-video overflow-hidden bg-black' : ' aspect-square'
                }${playing ? '' : ' scale-92'}`}
              >
                {nowPlaying.artworkUrl && (
                  <>
                    {blurReady && !isClosing && !video && (
                      <img
                        key={`glow-${nowPlaying.artworkUrl}`}
                        className={`${artworkLayer} -z-1 translate-y-2 scale-96 blur-[20px] saturate-200 data-loaded:opacity-40`}
                        src={sizedArtwork(nowPlaying.artworkUrl, 60)}
                        alt=""
                        referrerPolicy="no-referrer"
                        decoding="async"
                        onLoad={(e) => e.currentTarget.setAttribute('data-loaded', '')}
                      />
                    )}
                    {/* Cached 34px thumbnail as base layer until the 600px cover decodes. */}
                    <img
                      src={sizedArtwork(nowPlaying.artworkUrl, 34)}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 size-full rounded-[inherit] object-cover"
                    />
                    <img
                      key={nowPlaying.artworkUrl}
                      ref={(img) => {
                        if (img && img.complete && img.naturalWidth > 0) img.setAttribute('data-loaded', '');
                      }}
                      className={`${artworkLayer} data-loaded:opacity-100`}
                      src={highestArtwork(nowPlaying.artworkUrl)}
                      alt=""
                      referrerPolicy="no-referrer"
                      decoding="async"
                      onLoad={(e) => e.currentTarget.setAttribute('data-loaded', '')}
                    />
                  </>
                )}
                {blurReady && !isClosing && !video && (
                  <DeferredMotionArtwork
                    title={nowPlaying.title}
                    artist={nowPlaying.artist}
                    album={track?.album?.name}
                    playing={playing}
                  />
                )}
                {video && !theater && <VideoSurface className="absolute inset-0" />}
              </div>
            </div>
          </div>

          <div data-fs-controls className="will-change-[transform,opacity]">
            <div className={`flex items-center gap-3${theater ? '' : ' mt-[clamp(20px,3.2vh,32px)]'}${column ? ' max-md:mt-0' : ''}`}>
            {/* As the mini player's: the title opens the album, each credited name its artist. */}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex min-w-0 items-center">
                <PageLink
                  className={`min-w-0 max-w-full self-start truncate type-[600_17px/22px] ${pageLink}`}
                  href={albumHref(album?.id ?? null)}
                  resolve={() => albumPageFor(videoId, album, [title, artist].filter(Boolean).join(' '))}
                >
                  {title}
                </PageLink>
                {track?.explicit && <ExplicitBadge size={14} />}
              </div>
              <span className="truncate type-title-3 text-secondary">
                {artist && <Credits videoId={videoId} line={artist} artists={track?.artists ?? []} className={pageLink} />}
                {artist && album?.name && (
                  <span aria-hidden="true" className="mx-1 inline-block align-[-0.06em] text-[1.45em] font-semibold leading-none">
                    ·
                  </span>
                )}
                {album?.name && (
                  <PageLink
                    className={pageLink}
                    href={albumHref(album.id ?? null)}
                    resolve={() => albumPageFor(videoId, album, [title, artist].filter(Boolean).join(' '))}
                  >
                    {album.name}
                  </PageLink>
                )}
              </span>
              <NerdStats />
            </div>
            <FavoriteButton
              videoId={nowPlaying.videoId}
              className={actionPillStyle}
              size={18}
            />
            {track && (
              <TrackMenu
                track={track}
                className={actionPillStyle}
                placement="above-end"
                variant="now-playing"
              />
            )}
          </div>

            <div className="mt-3.5">
              <Scrubber paused={isClosing} bestPartWindows={bestPartWindows} bestPartActive={bestPartActive} />
            </div>
            <div className="mx-auto mt-[clamp(8px,1.6vh,16px)] w-[min(100%,315px)]">
              <Transport />
            </div>
          </div>
        </section>

        {!video && showLyrics && (
          <section
            data-fs-column
            className="flex min-h-0 self-stretch [contain:layout_style] md:pl-6"
            aria-label="Lyrics"
          >
            {/* Mount unblurred lyrics right after the expand finishes, then enable line blur. */}
            {settled && (
              <LyricsPanel
                variant="full"
                kineticStyle={effectiveLyricStyle}
                placement="right"
                bestPartActive={bestPartActive}
                deferMs={0}
                paused={isClosing}
                noBlur={!blurReady || isClosing}
              />
            )}
          </section>
        )}
        {showQueue && (
          // Up Next in the right-hand column: the side panel's list, laid out as a column.
          <section
            data-fs-column
            className={`flex min-h-0 flex-col self-stretch [contain:layout_style] [mask-image:linear-gradient(180deg,#000_calc(100%-80px),transparent)]${fullScreenPhase === 'open' ? ' animate-column-in' : ''}`}
            aria-label="Up Next"
          >
            <UpNext />
          </section>
        )}
      </div>
      )}

      {/* Floating frosted-glass Lyrics panel over the right side of full-screen video playback. */}
      {videoLyricsOpen && settled && (
        <aside
          data-fs-column
          className="absolute inset-y-0 right-0 z-2 flex w-[340px] animate-slide-in flex-col border-l border-white/[0.08] bg-[#101014]/38 shadow-[-8px_0_28px_rgba(0,0,0,0.28)] [backdrop-filter:saturate(1.25)_blur(14px)] will-change-transform [contain:layout_style] max-sm:w-full"
          aria-label="Lyrics"
        >
          <LyricsPanel variant="panel" darkSurface deferMs={0} paused={isClosing} noBlur={!blurReady || isClosing} />
        </aside>
      )}

      <div
        data-fs-corner
        className={`absolute bottom-5 left-5 z-3 flex items-center gap-1.5 transition-opacity duration-300${hidden}`}
      >
        <button
          className={`${chromeStyle} aria-pressed:text-primary`}
          aria-label="Lyrics"
          aria-pressed={showLyrics}
          title="Lyrics (L)"
          onClick={() => togglePanel('lyrics')}
        >
          {showLyrics ? <LyricsActiveIcon size={18} /> : <LyricsIcon size={18} />}
        </button>
        {showLyrics && !video && !showQueue && (
          <>
            <button
              className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-white/[0.07] px-2.5 type-callout-emphasized text-secondary ring-1 ring-white/[0.1] transition-[background-color,color,transform] duration-150 hover:bg-white/14 hover:text-primary active:scale-95"
              aria-haspopup="menu"
              aria-label="Lyrics style and position"
              title="Customize lyric animation effect & screen placement"
              onClick={(e) => setLyricAnchor(e.currentTarget)}
            >
              <Monitor size={14} />
              <span className="max-sm:hidden">
                {effectiveLyricStyle === 'scroll'
                  ? 'Scroll'
                  : effectiveLyricStyle === 'popup'
                    ? 'Pop-Up'
                    : effectiveLyricStyle === 'kinetic'
                      ? 'Kinetic'
                      : effectiveLyricStyle === 'typewriter'
                        ? 'Typewriter'
                        : effectiveLyricStyle === 'spotlight'
                          ? 'Spotlight'
                          : 'Glitch'}
              </span>
            </button>
            {lyricAnchor && (
              <Menu
                anchor={lyricAnchor}
                placement="above-start"
                onClose={() => setLyricAnchor(null)}
                label="Lyrics animation & placement"
              >
                <MenuHeader>Lyric Appearance</MenuHeader>
                <MenuItem checked={lyricStyle === 'auto'} onSelect={() => (setLyricAnchor(null), setLyricStyle('auto'))}>
                  Auto (Match Song · {songTheme?.spec.defaultLyricStyle ?? 'scroll'})
                </MenuItem>
                <MenuItem checked={lyricStyle === 'popup'} onSelect={() => (setLyricAnchor(null), setLyricStyle('popup'))}>
                  Pop-Up Card
                </MenuItem>
                <MenuItem checked={lyricStyle === 'kinetic'} onSelect={() => (setLyricAnchor(null), setLyricStyle('kinetic'))}>
                  Kinetic Impact
                </MenuItem>
                <MenuItem checked={lyricStyle === 'typewriter'} onSelect={() => (setLyricAnchor(null), setLyricStyle('typewriter'))}>
                  Typewriter Spark
                </MenuItem>
                <MenuItem checked={lyricStyle === 'spotlight'} onSelect={() => (setLyricAnchor(null), setLyricStyle('spotlight'))}>
                  Spotlight Focus
                </MenuItem>
                <MenuItem checked={lyricStyle === 'glitch'} onSelect={() => (setLyricAnchor(null), setLyricStyle('glitch'))}>
                  Neon Glitch
                </MenuItem>
                <MenuItem checked={lyricStyle === 'scroll'} onSelect={() => (setLyricAnchor(null), setLyricStyle('scroll'))}>
                  Apple Scroll
                </MenuItem>
                <MenuSeparator />
                <MenuHeader>Where Lyrics Appear</MenuHeader>
                <MenuItem
                  checked={lyricPlacement === 'auto'}
                  onSelect={() => (setLyricAnchor(null), setLyricPlacement('auto'))}
                >
                  Auto (Match Song · {songTheme?.spec.defaultPlacement ?? 'right'})
                </MenuItem>
                <MenuItem
                  checked={lyricPlacement === 'right'}
                  onSelect={() => (setLyricAnchor(null), setLyricPlacement('right'))}
                >
                  Right Column
                </MenuItem>
                <MenuItem
                  checked={lyricPlacement === 'center'}
                  onSelect={() => (setLyricAnchor(null), setLyricPlacement('center'))}
                >
                  Center Stage
                </MenuItem>
                <MenuItem
                  checked={lyricPlacement === 'bottom'}
                  onSelect={() => (setLyricAnchor(null), setLyricPlacement('bottom'))}
                >
                  Lower Third Cinema
                </MenuItem>
                <MenuItem
                  checked={lyricPlacement === 'split'}
                  onSelect={() => (setLyricAnchor(null), setLyricPlacement('split'))}
                >
                  Dynamic Split
                </MenuItem>
              </Menu>
            )}
          </>
        )}
        {!theater && (
          <>
            <button
              className={`inline-flex h-8 items-center gap-1.5 rounded-pill px-2.5 type-callout-emphasized transition-[background-color,color,transform,box-shadow] duration-200 active:scale-95 ${
                bestPartActive
                  ? 'bg-white/22 text-white ring-1 ring-white/28 shadow-[0_0_14px_rgba(255,255,255,0.22)]'
                  : 'bg-white/[0.07] text-secondary hover:bg-white/14 hover:text-primary'
              }`}
              aria-haspopup="menu"
              aria-label="Visual theme and Best Part effects"
              title={
                songTheme
                  ? `Theme: ${songTheme.spec.label}${bestPartActive ? ' (Best Part active)' : ''}`
                  : 'Visual Theme & Peak FX'
              }
              onClick={(e) => setFxAnchor(e.currentTarget)}
            >
              {songTheme ? <Sparkles size={14} /> : <Palette size={14} />}
              <span className="max-w-[140px] truncate max-md:hidden">
                {songTheme ? (bestPartActive ? `${songTheme.spec.label} · Peak` : songTheme.spec.label) : 'Standard Mesh'}
              </span>
            </button>
            {fxAnchor && (
              <Menu
                anchor={fxAnchor}
                placement="above-start"
                onClose={() => setFxAnchor(null)}
                label="Background visual theme"
              >
                {firstBestPart && (
                  <>
                    <MenuItem
                      onSelect={() => {
                        setFxAnchor(null);
                        usePlayer.getState().seek(firstBestPart.startMs / 1000);
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <Disc3 size={14} />
                        <span>
                          Jump to Best Part ({Math.floor(firstBestPart.startMs / 60000)}:
                          {String(Math.floor((firstBestPart.startMs % 60000) / 1000)).padStart(2, '0')})
                        </span>
                      </span>
                    </MenuItem>
                    <MenuSeparator />
                  </>
                )}
                <MenuHeader>Song Theme FX</MenuHeader>
                <MenuItem
                  checked={fullScreenFx === 'auto'}
                  onSelect={() => (setFxAnchor(null), setFullScreenFx('auto'))}
                >
                  Auto ({songTheme?.matchedLabel ?? 'Match song'})
                </MenuItem>
                <MenuItem
                  checked={fullScreenFx === 'off'}
                  onSelect={() => (setFxAnchor(null), setFullScreenFx('off'))}
                >
                  Off (Clean Backdrop)
                </MenuItem>
                <MenuSeparator />
                {SONG_THEME_LIST.map((preset) => (
                  <MenuItem
                    key={preset.id}
                    checked={fullScreenFx === preset.id}
                    onSelect={() => (setFxAnchor(null), setFullScreenFx(preset.id))}
                  >
                    {preset.label}
                  </MenuItem>
                ))}
                <MenuSeparator />
                <MenuHeader>Base Layer</MenuHeader>
                <MenuItem
                  checked={fullScreenTheme === 'simple'}
                  onSelect={() => (setFxAnchor(null), setFullScreenTheme('simple'))}
                >
                  Animated Colour Mesh
                </MenuItem>
                <MenuItem
                  checked={fullScreenTheme === 'glassy'}
                  onSelect={() => (setFxAnchor(null), setFullScreenTheme('glassy'))}
                >
                  Blurred Cover Glass
                </MenuItem>
              </Menu>
            )}
          </>
        )}
      </div>
      {/* Volume on the left (slider opens to its left), Up Next on the right. */}
      <div
        data-fs-corner
        className={`group/actions absolute bottom-5 z-3 flex items-center gap-1 [--volume-gap:36px] transition-[opacity,right] duration-300 ease-panel${hidden}${
          videoLyricsOpen ? ' right-5 sm:right-[360px]' : ' right-5'
        }`}
        data-volume-open={volumeOpen || undefined}
        // A moment's grace: the level sits a few pixels from the speaker, and the
        // pointer crossing that gap (or overshooting the bar) shouldn't close it.
        onPointerEnter={() => {
          if (volumeHideTimer.current) {
            clearTimeout(volumeHideTimer.current);
            volumeHideTimer.current = null;
          }
        }}
        onPointerLeave={() => {
          if (volumeHideTimer.current) clearTimeout(volumeHideTimer.current);
          volumeHideTimer.current = setTimeout(() => {
            volumeHideTimer.current = null;
            setVolumeOpen(false);
          }, VOLUME_LEAVE_GRACE_MS);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setVolumeOpen(false);
        }}
      >
        <div className="relative">
          <VolumeControl
            open={volumeOpen}
            onOpen={() => {
              if (volumeHideTimer.current) {
                clearTimeout(volumeHideTimer.current);
                volumeHideTimer.current = null;
              }
              setVolumeOpen(true);
            }}
            className={chromeStyle}
            iconSize={18}
          />
        </div>
        <button
          className={`${chromeStyle} aria-pressed:text-primary`}
          aria-label="Up Next"
          aria-pressed={showQueue}
          onClick={() => togglePanel('queue')}
        >
          <UpNextIcon size={18} />
        </button>
      </div>
      </div>
    </>
  );
}
