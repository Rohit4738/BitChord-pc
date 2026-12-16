import { Download, FolderOpen, Play, RefreshCw, Search, Shuffle, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { playList, shuffleList } from '@/components/music/play';
import { TrackList } from '@/components/music/TrackList';
import { EmptyState } from '@/components/music/States';
import { downloadedTrackToTrack } from '@/data/localMusic/store';
import { desktop } from '@/desktop';
import { refreshDownloads, removeDownloadedTrack, useDownloads } from '@/playback/download';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function DownloadsPage() {
  const items = useDownloads((s) => s.items);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void refreshDownloads();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.artist.toLowerCase().includes(q) ||
        (i.album?.toLowerCase().includes(q) ?? false),
    );
  }, [items, query]);

  const tracks = useMemo(() => filtered.map(downloadedTrackToTrack), [filtered]);
  const totalBytes = useMemo(() => items.reduce((sum, i) => sum + i.sizeBytes, 0), [items]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshDownloads();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Downloads"
        action={
          desktop?.downloads && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void desktop?.downloads?.reveal(null)}
                className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-quinary px-3 type-caption-1 font-medium text-secondary hover:text-primary"
              >
                <FolderOpen size={14} />
                <span>Open Folder</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="grid size-8 place-items-center rounded-full bg-quinary text-secondary hover:text-primary"
                aria-label="Refresh downloads"
                title="Refresh downloads"
              >
                <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              </button>
            </div>
          )
        }
      />

      <div className="mx-(--body-gutter) mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!tracks.length}
            onClick={() => playList(tracks, 0, { source: { title: 'Downloads', type: 'library', id: 'downloads' } })}
            className="inline-flex h-9 items-center gap-2 rounded-pill bg-key px-4 type-subhead font-semibold text-white shadow-sm disabled:opacity-40"
          >
            <Play size={14} fill="currentColor" />
            <span>Play</span>
          </button>
          <button
            type="button"
            disabled={!tracks.length}
            onClick={() => shuffleList(tracks, { source: { title: 'Downloads', type: 'library', id: 'downloads' } })}
            className="inline-flex h-9 items-center gap-2 rounded-pill bg-quinary px-4 type-subhead font-medium text-primary hover:bg-quaternary disabled:opacity-40"
          >
            <Shuffle size={14} />
            <span>Shuffle</span>
          </button>
          {items.length > 0 && (
            <span className="ml-1 type-caption-1 text-secondary">
              {items.length} {items.length === 1 ? 'song' : 'songs'} · {formatBytes(totalBytes)}
            </span>
          )}
        </div>

        {items.length > 0 && (
          <div className="relative w-full max-w-[260px]">
            <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tertiary" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter downloads"
              className="h-8 w-full rounded-pill border border-search-border bg-page pr-3 pl-8 type-subhead text-primary placeholder:text-tertiary"
            />
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No offline downloads yet"
          detail={
            desktop?.downloads
              ? 'Use the ⋯ menu on any song and choose Download to save it to Music/BitChord/downloads for offline playback.'
              : 'Offline downloads library is available in the BitChord desktop app.'
          }
        />
      ) : tracks.length === 0 ? (
        <EmptyState title="No matches" detail={`No downloaded songs match "${query}".`} />
      ) : (
        <div className="mt-4">
          <TrackList
            tracks={tracks}
            variant="playlist"
            source={{ title: 'Downloads', type: 'library', id: 'downloads' }}
          />

          <div className="mx-(--body-gutter) mt-6 rounded-card border border-divider bg-elevated p-4">
            <div className="mb-2 flex items-center gap-2 text-secondary">
              <Download size={15} className="text-key" />
              <h2 className="type-subhead font-semibold text-primary">Manage Downloaded Files</h2>
            </div>
            <ul className="divide-y divide-divider">
              {filtered.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate type-subhead text-primary">{item.title}</p>
                    <p className="truncate type-caption-1 text-tertiary">
                      {item.artist ? `${item.artist} · ` : ''}
                      {item.format} · {formatBytes(item.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void desktop?.downloads?.reveal(item.filePath)}
                      className="rounded-pill bg-quinary px-2.5 py-1 type-caption-1 text-secondary hover:text-primary"
                    >
                      Show
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeDownloadedTrack(item.videoId)}
                      className="grid size-7 place-items-center rounded-nav text-secondary hover:bg-red/15 hover:text-red"
                      title="Delete downloaded file"
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
