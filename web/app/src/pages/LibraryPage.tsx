import { Play } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Navigate, useParams } from 'react-router';
import { LogoMark } from '@/components/icons/LogoMark';
import { PrefetchLink } from '@/components/PrefetchLink';
import { PageHeader } from '@/components/PageHeader';
import { hrefFor } from '@/components/music/links';
import { CircleLockup, SquareLockup, VideoLockup } from '@/components/music/Lockups';
import { playTrack } from '@/components/music/play';
import { Shelves } from '@/components/music/ShelfView';
import { EmptyState, LoadError, LoadMoreError, NeedsExtension } from '@/components/music/States';
import { TrackList } from '@/components/music/TrackList';
import { isLibrarySection, LIBRARY_SECTIONS } from '@/data/music/library';
import { useLibrary, useSignedIn, useYouTubeReady } from '@/data/music/queries';
import type { MusicItem } from '@/data/music/types';
import { useYtAuth } from '@/extension/useYtAuth';
import { sizedArtwork } from '@/lib/artwork';
import { PlainSkeleton } from '@/skeletons/PageSkeletons';
import { seeAllGrid, seeAllTracks } from './pageStyles';

const SIGNATURE_MIX_RE = /^(my supermix|discover mix|new release mix|replay mix|archive mix|liked music|.*supermix|.*mix\s*\d*)$/i;

function MixFeatureCard({ item }: { item: MusicItem }) {
  const artwork = item.thumbnail ? sizedArtwork(item.thumbnail, 480) : null;
  const href = hrefFor(item);
  const playable = item.kind === 'song' || item.kind === 'video';

  const body = (
    <div className="group/mix relative flex flex-col justify-between overflow-hidden rounded-[14px] border border-white/12 bg-elevated p-4 shadow-[0_6px_22px_rgb(0_0_0/0.14)] transition-transform duration-200 hover:-translate-y-0.5">
      {artwork && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-6 bg-cover bg-center opacity-22 blur-2xl saturate-150 transition-opacity group-hover/mix:opacity-34"
          style={{ backgroundImage: `url("${artwork}")` }}
        />
      )}
      <div className="relative z-1 flex items-start justify-between gap-3">
        <div className="size-24 shrink-0 overflow-hidden rounded-[10px] bg-quinary shadow-md">
          {artwork ? (
            <img src={artwork} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          ) : (
            <div className="grid size-full place-items-center text-tertiary">♪</div>
          )}
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/12 px-2 py-0.5 text-[11px] font-semibold text-primary [backdrop-filter:blur(8px)]">
          <LogoMark size={11} className="text-key" />
          <span>Mix</span>
        </span>
      </div>
      <div className="relative z-1 mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate type-body-emphasized text-primary">{item.title}</p>
          {item.subtitle && <p className="line-clamp-2 mt-0.5 type-caption-1 text-secondary">{item.subtitle}</p>}
        </div>
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-key text-white opacity-90 shadow-md transition-transform group-hover/mix:scale-105">
          <Play size={14} fill="currentColor" className="translate-x-[0.5px]" />
        </span>
      </div>
    </div>
  );

  if (!playable && href) {
    return <PrefetchLink to={href} className="block">{body}</PrefetchLink>;
  }
  return (
    <button
      type="button"
      onClick={() => playTrack(item, item.thumbnail, { title: 'Made for You', type: 'library', id: 'made-for-you' })}
      className="block w-full text-left"
    >
      {body}
    </button>
  );
}

/** Asks for the next page when [target] scrolls into view. */
function useLoadMore(onVisible: (() => void) | null) {
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = target.current;
    if (!node || !onVisible) return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && onVisible(), {
      rootMargin: '600px 0px',
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [onVisible]);
  return target;
}

/** A library section (prompt §5.3): Recently Played, Artists, Albums, Songs, Made for You, All Playlists. */
export default function LibraryPage() {
  const section = useParams().section ?? '';
  const { missing } = useYouTubeReady();
  const auth = useYtAuth();
  const signedIn = useSignedIn();
  const library = useLibrary(isLibrarySection(section) ? section : 'playlists');
  const loadMore = useLoadMore(
    library.hasNextPage && !library.isFetchingNextPage && !library.isFetchNextPageError
      ? () => void library.fetchNextPage()
      : null,
  );

  if (!isLibrarySection(section)) return <Navigate to="/home" replace />;
  const title = LIBRARY_SECTIONS[section].title;
  if (missing) return <NeedsExtension what="your library" />;
  if (auth.state === 'ready' && !signedIn) {
    return (
      <>
        <PageHeader title={title} />
        <EmptyState
          title="Sign in to see your library"
          detail="BitChord uses the YouTube Music account this browser is signed in to. Sign in on music.youtube.com, then come back."
        />
      </>
    );
  }
  if (library.isError && !library.data) return <LoadError error={library.error} onRetry={() => void library.refetch()} />;
  if (!library.data) return <PlainSkeleton />;

  const grid = library.data.pages.flatMap((page) => page.data.grid);
  const tracks = library.data.pages.flatMap((page) => page.data.tracks);
  const shelves = library.data.pages.flatMap((page) => page.data.shelves);
  const signatureMixes =
    section === 'made-for-you'
      ? [
          ...grid.filter((item) => SIGNATURE_MIX_RE.test(item.title)),
          ...shelves.flatMap((s) => s.items).filter((item) => SIGNATURE_MIX_RE.test(item.title)),
        ].filter((item, idx, arr) => arr.findIndex((other) => other.id === item.id) === idx)
      : [];
  const remainingGrid =
    signatureMixes.length > 0
      ? grid.filter((item) => !signatureMixes.some((m) => m.id === item.id))
      : grid;

  return (
    <>
      <PageHeader title={title} />
      {!grid.length && !tracks.length && !shelves.length && <EmptyState title="Nothing here yet" />}
      {signatureMixes.length > 0 && (
        <div className="mx-(--body-gutter) mt-5 mb-8 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          {signatureMixes.map((item, i) => (
            <MixFeatureCard key={`${item.id}-${i}`} item={item} />
          ))}
        </div>
      )}
      {shelves.length > 0 && <Shelves shelves={shelves} />}
      {remainingGrid.length > 0 && (
        <ul className={seeAllGrid} data-wide={remainingGrid.every((i) => i.wide) || undefined}>
          {remainingGrid.map((item, i) => (
            <li key={`${item.id}-${i}`}>
              {item.kind === 'artist' ? (
                <CircleLockup item={item} />
              ) : item.wide ? (
                <VideoLockup item={item} />
              ) : (
                <SquareLockup item={item} />
              )}
            </li>
          ))}
        </ul>
      )}
      {tracks.length > 0 && (
        <div className={seeAllTracks}>
          <TrackList
            tracks={tracks}
            variant="playlist"
            source={{ title, type: 'library', id: section }}
            onNearEnd={
              library.hasNextPage && !library.isFetchingNextPage && !library.isFetchNextPageError
                ? () => void library.fetchNextPage()
                : undefined
            }
          />
        </div>
      )}
      {grid.length > 0 && <div ref={loadMore} aria-hidden="true" />}
      {library.isFetchNextPageError && <LoadMoreError onRetry={() => void library.fetchNextPage()} />}
    </>
  );
}
