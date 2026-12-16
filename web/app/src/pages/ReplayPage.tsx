import { Calendar, ChevronLeft, ChevronRight, Clock, Disc3, Download, Flame, Music, Play, Sparkles, Users, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { PageHeader } from '@/components/PageHeader';
import { PrefetchLink } from '@/components/PrefetchLink';
import { sizedArtwork } from '@/lib/artwork';
import { usePlayer } from '@/state/player';
import { toast } from '@/state/toast';
import { useUi } from '@/state/ui';
import { onStatsUpdated } from '@/stats/listeningRecorder';
import {
  loadAllBuckets,
  summarizeListeningBuckets,
  type ReplayPeriod,
  type ReplaySummary,
  type StoredBucket,
} from '@/stats/listeningStats';
import {
  formatHourLabel,
  formatListeningDuration,
  generateReplayPosterBlob,
  triggerBlobDownload,
} from '@/stats/replayPoster';

const PERIODS: readonly { id: ReplayPeriod; label: string }[] = [
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'year', label: 'This Year' },
  { id: 'all', label: 'All Time' },
];

function ReplayStoryModal({
  summary,
  onClose,
  onSavePoster,
}: {
  summary: ReplaySummary;
  onClose: () => void;
  onSavePoster: () => void;
}) {
  const pushModalDepth = useUi((s) => s.pushModalDepth);
  const popModalDepth = useUi((s) => s.popModalDepth);
  const [slide, setSlide] = useState(0);

  const slides = useMemo(
    () => [
      {
        eyebrow: 'Your Sound',
        headline: formatListeningDuration(summary.totalMs),
        sub: `${summary.totalPlays} completed plays across ${summary.activeDays} active ${summary.activeDays === 1 ? 'day' : 'days'}.`,
        art: summary.topTracks[0]?.art ?? summary.topArtists[0]?.art ?? null,
      },
      {
        eyebrow: 'Top Song',
        headline: summary.topTracks[0]?.title || 'Play more music to unlock',
        sub: summary.topTracks[0]
          ? `${summary.topTracks[0].artist} · ${formatListeningDuration(summary.topTracks[0].ms)} (${summary.topTracks[0].plays} plays)`
          : 'No plays recorded yet for this range.',
        art: summary.topTracks[0]?.art ?? null,
      },
      {
        eyebrow: 'Top Artist',
        headline: summary.topArtists[0]?.name || 'No artist data yet',
        sub: summary.topArtists[0]
          ? `${formatListeningDuration(summary.topArtists[0].ms)} · #1 in your rotation`
          : 'Keep listening to crown your #1 artist.',
        art: summary.topArtists[0]?.art ?? summary.topTracks[0]?.art ?? null,
      },
      {
        eyebrow: 'Listening Habits',
        headline: summary.peakHour !== null ? `Peak at ${formatHourLabel(summary.peakHour)}` : 'Anytime Listener',
        sub:
          summary.longestStreakDays > 0
            ? `Longest daily streak: ${summary.longestStreakDays} ${summary.longestStreakDays === 1 ? 'day' : 'days'}`
            : 'Play a few tracks daily to start a streak.',
        art: summary.topAlbums[0]?.art ?? summary.topTracks[0]?.art ?? null,
      },
      {
        eyebrow: 'Replay Wrapped',
        headline: `${summary.uniqueSongs} Songs · ${summary.uniqueArtists} Artists`,
        sub: 'Download your Replay Story poster and share your soundtrack.',
        art: summary.topTracks[0]?.art ?? null,
        isFinale: true,
      },
    ],
    [summary],
  );

  useEffect(() => {
    pushModalDepth();
    return () => popModalDepth();
  }, [pushModalDepth, popModalDepth]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setSlide((i) => Math.min(slides.length - 1, i + 1));
      else if (e.key === 'ArrowLeft') setSlide((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, slides.length]);

  const current = slides[slide]!;

  return createPortal(
    <div
      className="fixed inset-0 z-(--z-dialog) flex items-center justify-center bg-black/80 p-4 [backdrop-filter:blur(24px)]"
      role="dialog"
      aria-modal="true"
      aria-label="Replay Story"
      onClick={onClose}
    >
      <div
        className="relative flex aspect-[9/16] max-h-[min(86dvh,760px)] w-full max-w-[420px] flex-col justify-between overflow-hidden rounded-[24px] border border-white/18 bg-[#121218] p-6 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {current.art && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-12 bg-cover bg-center opacity-45 blur-3xl saturate-150"
            style={{ backgroundImage: `url("${sizedArtwork(current.art, 400)}")` }}
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgb(250_45_72/0.32),transparent_65%),linear-gradient(180deg,rgb(0_0_0/0.25),rgb(0_0_0/0.82))]"
        />

        {/* Progress bars + Close */}
        <div className="relative z-1 flex flex-col gap-3">
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${slides.length}, 1fr)` }}>
            {slides.map((_, i) => (
              <div key={i} className="h-1 overflow-hidden rounded-full bg-white/25">
                <div className={`h-full rounded-full bg-white transition-all ${i <= slide ? 'w-full' : 'w-0'}`} />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-widest text-white/75 uppercase">BitChord Replay</span>
            <button
              type="button"
              onClick={onClose}
              className="grid size-8 place-items-center rounded-full bg-white/12 text-white hover:bg-white/22"
              aria-label="Close Story"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Center slide hero */}
        <div
          key={slide}
          className="relative z-1 my-auto flex animate-[bc-stage-enter_0.28s_var(--spring-soft)_both] flex-col items-center gap-5 text-center"
        >
          {current.art && (
            <img
              src={sizedArtwork(current.art, 400)}
              alt=""
              className="size-44 rounded-[18px] object-cover shadow-[0_16px_42px_rgb(0_0_0/0.55)]"
            />
          )}
          <div className="space-y-2">
            <p className="text-xs font-bold tracking-widest text-[#ff375f] uppercase">{current.eyebrow}</p>
            <h2 className="type-title-1 leading-tight text-white">{current.headline}</h2>
            <p className="type-body text-white/75">{current.sub}</p>
          </div>
          {'isFinale' in current && current.isFinale && (
            <button
              type="button"
              onClick={onSavePoster}
              className="mt-2 inline-flex items-center gap-2 rounded-pill bg-white px-5 py-2.5 type-body-emphasized text-black transition-transform active:scale-96"
            >
              <Download size={16} />
              <span>Save Poster PNG</span>
            </button>
          )}
        </div>

        {/* Controls */}
        <div className="relative z-1 flex items-center justify-between">
          <button
            type="button"
            disabled={slide === 0}
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            className="inline-flex h-9 items-center gap-1 rounded-pill bg-white/12 px-3.5 type-subhead text-white hover:bg-white/22 disabled:opacity-30"
          >
            <ChevronLeft size={16} />
            <span>Prev</span>
          </button>
          <span className="type-caption-1 text-white/60">
            {slide + 1} / {slides.length}
          </span>
          <button
            type="button"
            onClick={() => {
              if (slide < slides.length - 1) setSlide((s) => s + 1);
              else onClose();
            }}
            className="inline-flex h-9 items-center gap-1 rounded-pill bg-white/18 px-3.5 type-subhead font-semibold text-white hover:bg-white/28"
          >
            <span>{slide < slides.length - 1 ? 'Next' : 'Done'}</span>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function ReplayPage() {
  const [period, setPeriod] = useState<ReplayPeriod>('month');
  const [buckets, setBuckets] = useState<StoredBucket[]>([]);
  const [storyOpen, setStoryOpen] = useState(false);
  const [exportingPoster, setExportingPoster] = useState(false);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void loadAllBuckets().then((b) => {
        if (alive) setBuckets(b);
      });
    };
    refresh();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    return onStatsUpdated(() => {
      void loadAllBuckets().then(setBuckets);
    });
  }, []);

  const summary = useMemo(() => summarizeListeningBuckets(buckets, period), [buckets, period]);
  const maxHourMs = useMemo(() => Math.max(1, ...summary.hours), [summary.hours]);

  const handleSavePoster = async () => {
    if (exportingPoster) return;
    setExportingPoster(true);
    try {
      const blob = await generateReplayPosterBlob(summary);
      triggerBlobDownload(blob, `bitchord-replay-${period}.png`);
      toast('Saved Replay poster PNG');
    } catch {
      toast('Could not generate poster');
    } finally {
      setExportingPoster(false);
    }
  };

  return (
    <div className="px-(--body-gutter)">
      <PageHeader title="Replay" />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-pill bg-quinary p-1">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={`rounded-pill px-4 py-1.5 type-subhead font-medium transition-colors ${
                period === p.id ? 'bg-key text-white shadow-sm' : 'text-secondary hover:text-primary'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStoryOpen(true)}
            disabled={summary.totalMs === 0}
            className="inline-flex h-9 items-center gap-2 rounded-pill bg-key px-4 type-subhead font-semibold text-white shadow-sm transition-opacity hover:opacity-92 disabled:opacity-45"
          >
            <Sparkles size={15} />
            <span>Play Story</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSavePoster()}
            disabled={summary.totalMs === 0 || exportingPoster}
            className="inline-flex h-9 items-center gap-2 rounded-pill bg-quinary px-4 type-subhead font-medium text-primary hover:bg-quaternary disabled:opacity-45"
          >
            <Download size={15} />
            <span>{exportingPoster ? 'Saving…' : 'Save Poster'}</span>
          </button>
        </div>
      </div>

      {summary.totalMs === 0 ? (
        <div className="glass-card rounded-card p-8 text-center">
          <Music size={34} className="mx-auto mb-3 text-tertiary" />
          <p className="type-title-3 text-primary">Start listening to unlock your Replay</p>
          <p className="mt-1.5 type-body text-secondary">
            BitChord privately records your listening stats locally on this PC. You can also import an Android BitChord backup in{' '}
            <PrefetchLink to="/settings/data" className="text-key hover:underline">
              Settings › Backup & Data
            </PrefetchLink>
            .
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-6 pb-8">
          {/* KPI Bento */}
          <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
            <div className="glass-card rounded-card p-4">
              <div className="flex items-center gap-2 text-secondary">
                <Clock size={16} className="text-key" />
                <span className="type-caption-1 font-medium">Listening Time</span>
              </div>
              <p className="mt-2 type-title-2-emphasized tabular-nums text-primary">
                {formatListeningDuration(summary.totalMs)}
              </p>
              <p className="mt-0.5 type-caption-1 text-tertiary">{summary.totalPlays} plays</p>
            </div>
            <div className="glass-card rounded-card p-4">
              <div className="flex items-center gap-2 text-secondary">
                <Music size={16} className="text-key" />
                <span className="type-caption-1 font-medium">Tracks Played</span>
              </div>
              <p className="mt-2 type-title-2-emphasized tabular-nums text-primary">{summary.uniqueSongs}</p>
              <p className="mt-0.5 type-caption-1 text-tertiary">{summary.uniqueAlbums} albums</p>
            </div>
            <div className="glass-card rounded-card p-4">
              <div className="flex items-center gap-2 text-secondary">
                <Users size={16} className="text-key" />
                <span className="type-caption-1 font-medium">Unique Artists</span>
              </div>
              <p className="mt-2 type-title-2-emphasized tabular-nums text-primary">{summary.uniqueArtists}</p>
              <p className="mt-0.5 truncate type-caption-1 text-tertiary">
                Top: {summary.topArtists[0]?.name || '—'}
              </p>
            </div>
            <div className="glass-card rounded-card p-4">
              <div className="flex items-center gap-2 text-secondary">
                <Flame size={16} className="text-key" />
                <span className="type-caption-1 font-medium">Longest Streak</span>
              </div>
              <p className="mt-2 type-title-2-emphasized tabular-nums text-primary">
                {summary.longestStreakDays} {summary.longestStreakDays === 1 ? 'day' : 'days'}
              </p>
              <p className="mt-0.5 type-caption-1 text-tertiary">
                {summary.biggestDay ? `Peak day: ${formatListeningDuration(summary.biggestDay.ms)}` : 'Daily activity'}
              </p>
            </div>
          </div>

          {/* Hourly Listening Habits */}
          {period !== 'week' && (
            <section className="glass-card rounded-card p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-key" />
                  <h2 className="type-title-3 text-primary">Daily Listening Rhythm</h2>
                </div>
                <span className="type-caption-1 text-secondary">
                  Peak listening hour: <strong className="text-primary">{formatHourLabel(summary.peakHour)}</strong>
                </span>
              </div>
              <div className="grid h-28 grid-cols-24 items-end gap-1 pt-2">
                {summary.hours.map((ms, h) => {
                  const pct = Math.max(4, Math.round((ms / maxHourMs) * 100));
                  const isPeak = h === summary.peakHour && ms > 0;
                  return (
                    <div key={h} className="group flex h-full flex-col items-center justify-end gap-1" title={`${formatHourLabel(h)}: ${formatListeningDuration(ms)}`}>
                      <div
                        className={`w-full rounded-t-[4px] transition-all ${
                          isPeak ? 'bg-key' : ms > 0 ? 'bg-primary/35 group-hover:bg-key/75' : 'bg-quinary'
                        }`}
                        style={{ height: `${ms > 0 ? pct : 6}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] text-tertiary">
                <span>12 AM</span>
                <span>6 AM</span>
                <span>12 PM</span>
                <span>6 PM</span>
                <span>11 PM</span>
              </div>
            </section>
          )}

          {/* Top Lists */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Top Tracks */}
            <section className="glass-card rounded-card p-4">
              <h2 className="mb-3 type-title-3 text-primary">Top Songs</h2>
              <ol className="flex flex-col gap-1.5">
                {summary.topTracks.slice(0, 10).map((t, i) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() =>
                        usePlayer.getState().playTracks(
                          summary.topTracks.slice(0, 20).map((x) => ({
                            videoId: x.id,
                            title: x.title,
                            artists: [{ name: x.artist, id: x.artistId ?? null }],
                            album: x.album ? { name: x.album, id: x.albumId ?? null } : null,
                            durationSec: null,
                            explicit: false,
                            thumbnail: x.art ?? null,
                            index: null,
                            plays: null,
                          })),
                          i,
                          { title: 'Replay Top Songs', type: 'library', id: 'replay' },
                        )
                      }
                      className="group flex w-full items-center gap-3 rounded-[9px] p-1.5 text-left transition-colors hover:bg-quinary"
                    >
                      <span className="w-5 text-center type-caption-1 font-bold tabular-nums text-tertiary">{i + 1}</span>
                      <div className="relative size-10 shrink-0 overflow-hidden rounded-[6px] bg-quinary">
                        {t.art ? (
                          <img src={sizedArtwork(t.art, 120)} alt="" className="size-full object-cover" />
                        ) : (
                          <div className="grid size-full place-items-center text-tertiary">♪</div>
                        )}
                        <span className="absolute inset-0 hidden place-items-center bg-black/45 text-white group-hover:grid">
                          <Play size={14} fill="currentColor" />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate type-subhead font-medium text-primary">{t.title}</p>
                        <p className="truncate type-caption-1 text-secondary">{t.artist}</p>
                      </div>
                      <span className="shrink-0 type-caption-1 tabular-nums text-tertiary">
                        {formatListeningDuration(t.ms)}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>

            {/* Top Artists */}
            <section className="glass-card rounded-card p-4">
              <h2 className="mb-3 type-title-3 text-primary">Top Artists</h2>
              <ol className="flex flex-col gap-1.5">
                {summary.topArtists.slice(0, 10).map((a, i) => {
                  const content = (
                    <div className="flex items-center gap-3 rounded-[9px] p-1.5 transition-colors hover:bg-quinary">
                      <span className="w-5 text-center type-caption-1 font-bold tabular-nums text-tertiary">{i + 1}</span>
                      <div className="size-10 shrink-0 overflow-hidden rounded-full bg-quinary">
                        {a.art ? (
                          <img src={sizedArtwork(a.art, 120)} alt="" className="size-full object-cover" />
                        ) : (
                          <div className="grid size-full place-items-center text-tertiary">
                            <Users size={15} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate type-subhead font-medium text-primary">{a.name}</p>
                        <p className="type-caption-1 text-secondary">{a.plays} plays</p>
                      </div>
                      <span className="shrink-0 type-caption-1 tabular-nums text-tertiary">
                        {formatListeningDuration(a.ms)}
                      </span>
                    </div>
                  );
                  return (
                    <li key={`${a.id ?? a.name}-${i}`}>
                      {a.id ? <PrefetchLink to={`/artist/${a.id}`}>{content}</PrefetchLink> : content}
                    </li>
                  );
                })}
              </ol>
            </section>

            {/* Top Albums */}
            <section className="glass-card rounded-card p-4">
              <h2 className="mb-3 type-title-3 text-primary">Top Albums</h2>
              <ol className="flex flex-col gap-1.5">
                {summary.topAlbums.slice(0, 10).map((al, i) => {
                  const content = (
                    <div className="flex items-center gap-3 rounded-[9px] p-1.5 transition-colors hover:bg-quinary">
                      <span className="w-5 text-center type-caption-1 font-bold tabular-nums text-tertiary">{i + 1}</span>
                      <div className="size-10 shrink-0 overflow-hidden rounded-[6px] bg-quinary">
                        {al.art ? (
                          <img src={sizedArtwork(al.art, 120)} alt="" className="size-full object-cover" />
                        ) : (
                          <div className="grid size-full place-items-center text-tertiary">
                            <Disc3 size={15} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate type-subhead font-medium text-primary">{al.name}</p>
                        <p className="truncate type-caption-1 text-secondary">{al.sub || 'Album'}</p>
                      </div>
                      <span className="shrink-0 type-caption-1 tabular-nums text-tertiary">
                        {formatListeningDuration(al.ms)}
                      </span>
                    </div>
                  );
                  return (
                    <li key={`${al.id ?? al.name}-${i}`}>
                      {al.id ? <PrefetchLink to={`/album/${al.id}`}>{content}</PrefetchLink> : content}
                    </li>
                  );
                })}
                {summary.topAlbums.length === 0 && (
                  <p className="py-6 text-center type-caption-1 text-tertiary">Album stats populate as album tracks are played.</p>
                )}
              </ol>
            </section>
          </div>
        </div>
      )}

      {storyOpen && (
        <ReplayStoryModal
          summary={summary}
          onClose={() => setStoryOpen(false)}
          onSavePoster={() => void handleSavePoster()}
        />
      )}
    </div>
  );
}
