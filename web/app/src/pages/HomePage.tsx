import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogButton } from '@/components/Dialog';
import { LiquidSwitch } from '@/components/LiquidSwitch';
import { PageHeader } from '@/components/PageHeader';
import { Shelves, TrackShelf } from '@/components/music/ShelfView';
import { isSpeedDialShelf, SpeedDialShelf } from '@/components/music/SpeedDialShelf';
import { LoadError, LoadMoreError, NeedsExtension } from '@/components/music/States';
import { useHome, useLibrary, useYouTubeReady } from '@/data/music/queries';
import type { Track } from '@/data/music/types';
import { HomeSkeleton } from '@/skeletons/PageSkeletons';
import { ShelfSkeleton } from '@/skeletons/ShelfSkeleton';
import { applyHomeCustomization, normalizeShelfKey, useHomePrefs } from '@/state/homePrefs';

const RECENT_TITLE = 'Recently Played';
const RECENT_LIMIT = 20;
const RECENT_SOURCE = { title: RECENT_TITLE, type: 'home' as const };

/**
 * The account's listening history, newest first, one row per song
 * (YtMusicRepository.recentlyPlayed): the first 20, signed in only. The same
 * query as Library's Recently Played, so either page warms the other.
 */
function useRecentlyPlayed(): Track[] {
  const history = useLibrary('recent');
  const first = history.data?.pages[0]?.data.tracks ?? [];
  const seen = new Set<string>();
  return first.filter((t) => !seen.has(t.videoId) && seen.add(t.videoId)).slice(0, RECENT_LIMIT);
}

function CustomizeHomeDialog({
  allTitles,
  onClose,
}: {
  allTitles: string[];
  onClose: () => void;
}) {
  const prefs = useHomePrefs();

  return (
    <Dialog
      title="Customize Home"
      description="Toggle sections, enable Android-style Speed Dial, or reorder shelves."
      onClose={onClose}
      actions={
        <>
          <DialogButton onClick={prefs.resetCustomization}>
            <span className="inline-flex items-center gap-1.5">
              <RotateCcw size={13} />
              Reset
            </span>
          </DialogButton>
          <DialogButton tone="primary" onClick={onClose} autoFocus>
            Done
          </DialogButton>
        </>
      }
    >
      <div className="flex max-h-[56vh] flex-col gap-3 overflow-y-auto pr-1">
        <div className="flex flex-col divide-y divide-divider rounded-[10px] bg-quinary px-3">
          <div className="flex items-center justify-between py-2.5">
            <span className="type-subhead text-primary">Speed Dial 3-Row Grid</span>
            <LiquidSwitch checked={prefs.speedDial} onChange={prefs.setSpeedDial} />
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="type-subhead text-primary">Mood Filter Chips</span>
            <LiquidSwitch checked={prefs.showChips} onChange={prefs.setShowChips} />
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="type-subhead text-primary">Recently Played</span>
            <LiquidSwitch checked={prefs.showRecent} onChange={prefs.setShowRecent} />
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="type-subhead text-primary">Music Video Shelves</span>
            <LiquidSwitch checked={prefs.showVideos} onChange={prefs.setShowVideos} />
          </div>
        </div>

        {allTitles.length > 0 && (
          <div className="flex flex-col gap-1">
            <p className="type-caption-1 font-semibold text-secondary">Sections</p>
            <div className="flex flex-col divide-y divide-divider rounded-[10px] bg-quinary px-3">
              {allTitles.map((title, idx) => {
                const hidden = prefs.hiddenTitles.includes(normalizeShelfKey(title));
                return (
                  <div key={title} className="flex items-center justify-between gap-2 py-2">
                    <span className={`min-w-0 flex-1 truncate type-subhead ${hidden ? 'text-tertiary line-through' : 'text-primary'}`}>
                      {title}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => prefs.moveSection(title, -1, allTitles)}
                        aria-label={`Move ${title} up`}
                        className="grid size-7 place-items-center rounded-nav text-secondary hover:bg-quaternary disabled:opacity-30"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === allTitles.length - 1}
                        onClick={() => prefs.moveSection(title, 1, allTitles)}
                        aria-label={`Move ${title} down`}
                        className="grid size-7 place-items-center rounded-nav text-secondary hover:bg-quaternary disabled:opacity-30"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => prefs.toggleHiddenTitle(title)}
                        aria-label={hidden ? `Show ${title}` : `Hide ${title}`}
                        className="grid size-7 place-items-center rounded-nav text-secondary hover:bg-quaternary"
                      >
                        {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** YouTube Music's home feed, as Apple's Home: shelf after shelf, mood filters, Speed Dial & customization. */
export default function HomePage() {
  const { missing } = useYouTubeReady();
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const prefs = useHomePrefs();
  const home = useHome(activeFilter);
  const recent = useRecentlyPlayed();
  const sentinel = useRef<HTMLDivElement>(null);

  // Loads the next shelves before the bottom comes into view; after a failed
  // page it waits for Try Again rather than retrying on every scroll.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !home.hasNextPage || home.isFetchNextPageError) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !home.isFetchingNextPage) void home.fetchNextPage();
      },
      { root: document.getElementById('scrollable-page'), rootMargin: '600px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [home.hasNextPage, home.isFetchingNextPage, home.isFetchNextPageError, home.fetchNextPage]);

  if (missing) {
    return (
      <>
        <PageHeader title="Home" />
        <NeedsExtension />
      </>
    );
  }
  // Only a failed first page replaces the feed; a later one is shown under it.
  if (home.isError && !home.data) {
    return (
      <>
        <PageHeader title="Home" />
        <LoadError error={home.error} onRetry={() => void home.refetch()} />
      </>
    );
  }
  if (!home.data) return <HomeSkeleton />;

  // YouTube's feed can carry its own, older Recently Played; the history wins, as on the phone.
  const rawShelves = home.data.pages
    .flatMap((page) => page.data)
    .filter((shelf) => !(recent.length > 0 && shelf.title.trim().toLowerCase() === RECENT_TITLE.toLowerCase()));
  const filters = home.data.pages[0]?.filters ?? [];
  const allTitles = rawShelves.map((s) => s.title);
  const customized = applyHomeCustomization(rawShelves, prefs);
  const speedDialShelf = prefs.speedDial ? customized.find(isSpeedDialShelf) ?? null : null;
  const standardShelves = speedDialShelf ? customized.filter((s) => s !== speedDialShelf) : customized;

  return (
    <>
      <PageHeader
        title="Home"
        action={
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-quinary px-3 type-caption-1 font-medium text-secondary transition-colors hover:bg-quaternary hover:text-primary"
          >
            <SlidersHorizontal size={13} />
            <span>Customize</span>
          </button>
        }
      />

      {prefs.showChips && filters.length > 0 && (
        <div className="mx-(--body-gutter) mt-3 mb-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            aria-pressed={activeFilter === null}
            onClick={() => setActiveFilter(null)}
            className={`shrink-0 rounded-pill px-3.5 py-1 type-subhead font-medium transition-colors ${
              activeFilter === null ? 'bg-key text-white shadow-sm' : 'bg-quinary text-secondary hover:text-primary'
            }`}
          >
            All
          </button>
          {filters.map((chip) => (
            <button
              key={chip}
              type="button"
              aria-pressed={activeFilter === chip}
              onClick={() => setActiveFilter(chip)}
              className={`shrink-0 rounded-pill px-3.5 py-1 type-subhead font-medium transition-colors ${
                activeFilter === chip ? 'bg-key text-white shadow-sm' : 'bg-quinary text-secondary hover:text-primary'
              }`}
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {speedDialShelf && <SpeedDialShelf shelf={speedDialShelf} />}
      {!activeFilter && prefs.showRecent && recent.length > 0 && (
        <TrackShelf title={RECENT_TITLE} to="/library/recent" tracks={recent} source={RECENT_SOURCE} />
      )}
      <Shelves shelves={standardShelves} />
      <div ref={sentinel} />
      {home.isFetchingNextPage && <ShelfSkeleton kind="square" />}
      {home.isFetchNextPageError && <LoadMoreError onRetry={() => void home.fetchNextPage()} />}
      {customizeOpen && <CustomizeHomeDialog allTitles={allTitles} onClose={() => setCustomizeOpen(false)} />}
    </>
  );
}
