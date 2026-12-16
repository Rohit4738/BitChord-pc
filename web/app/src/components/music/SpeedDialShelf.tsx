import { Play } from 'lucide-react';
import { PrefetchLink } from '@/components/PrefetchLink';
import { hrefFor } from '@/components/music/links';
import { playTrack } from '@/components/music/play';
import { ShelfArrows, ShelfTitle, useShelfScroll } from '@/components/music/ShelfView';
import { browseHref } from '@/components/music/links';
import type { MusicItem, Shelf } from '@/data/music/types';
import { sizedArtwork } from '@/lib/artwork';

const SPEED_DIAL_RE = /^(listen again|speed dial)$/i;

export function isSpeedDialShelf(shelf: Pick<Shelf, 'title' | 'layout' | 'items'>): boolean {
  return SPEED_DIAL_RE.test(shelf.title.trim()) && shelf.items.length >= 3 && shelf.layout !== 'tracks';
}

function SpeedDialTile({ item, shelfTitle }: { item: MusicItem; shelfTitle: string }) {
  const artwork = item.thumbnail ? sizedArtwork(item.thumbnail, 320) : null;
  const href = hrefFor(item);
  const playable = item.kind === 'song' || item.kind === 'video';

  const cardInner = (
    <div className="group/tile relative aspect-square w-full overflow-hidden rounded-[10px] bg-quinary shadow-[0_3px_12px_rgb(0_0_0/0.18)]">
      {artwork ? (
        <img
          src={artwork}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover transition-transform duration-300 group-hover/tile:scale-[1.04]"
        />
      ) : (
        <div className="grid size-full place-items-center text-tertiary">♪</div>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-[linear-gradient(to_top,rgb(0_0_0/0.78),rgb(0_0_0/0.25)_60%,transparent)]"
      />
      <div className="absolute inset-x-2 bottom-1.5 flex items-end justify-between gap-1">
        <p className="line-clamp-2 min-w-0 text-[12px] leading-[15px] font-semibold text-white drop-shadow-[0_1px_2px_rgb(0_0_0/0.6)]">
          {item.title}
        </p>
      </div>
      {playable && (
        <span
          aria-hidden="true"
          className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-black/55 text-white opacity-0 shadow-md [backdrop-filter:blur(8px)] transition-opacity group-hover/tile:opacity-100"
        >
          <Play size={13} fill="currentColor" className="translate-x-[0.5px]" />
        </span>
      )}
    </div>
  );

  if (!playable && href) {
    return (
      <PrefetchLink to={href} className="block w-full snap-start rounded-[10px] focus-visible:outline-none">
        {cardInner}
      </PrefetchLink>
    );
  }

  return (
    <button
      type="button"
      onClick={() => playTrack(item, item.thumbnail, { title: shelfTitle, type: 'home' })}
      className="block w-full snap-start rounded-[10px] text-left focus-visible:outline-none"
      title={item.subtitle ? `${item.title} — ${item.subtitle}` : item.title}
    >
      {cardInner}
    </button>
  );
}

/**
 * Android BitChord Speed Dial grid adapted cleanly for PC: 3 stacked rows scrolling
 * sideways with smooth desktop hover chevron pagination.
 */
export function SpeedDialShelf({ shelf }: { shelf: Shelf }) {
  const { ref, edges, onScroll, page } = useShelfScroll<HTMLDivElement>();

  return (
    <section className="mb-8" aria-label={shelf.title}>
      <ShelfTitle
        title={shelf.title === 'Listen again' ? 'Speed Dial' : shelf.title}
        to={shelf.seeAll ? browseHref(shelf.seeAll) : null}
      />
      <div className="group/shelf relative">
        <div
          ref={ref}
          onScroll={onScroll}
          className="grid snap-x snap-mandatory grid-flow-col grid-rows-3 auto-cols-[112px] gap-2.5 overflow-x-auto overflow-y-hidden scroll-smooth px-(--body-gutter) scroll-px-(--body-gutter) [scrollbar-width:none] sm:auto-cols-[124px] md:auto-cols-[132px] [&::-webkit-scrollbar]:hidden"
        >
          {shelf.items.map((item, idx) => (
            <SpeedDialTile key={`${item.kind}-${item.id}-${idx}`} item={item} shelfTitle={shelf.title} />
          ))}
        </div>
        <ShelfArrows edges={edges} page={page} />
      </div>
    </section>
  );
}
