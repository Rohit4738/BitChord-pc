import { Disc3, Folder, FolderPlus, Music, Play, RefreshCw, Search, Shuffle, Trash2, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { playList, shuffleList } from '@/components/music/play';
import { EmptyState } from '@/components/music/States';
import { TrackList } from '@/components/music/TrackList';
import { localTrackToTrack, useLocalMusic } from '@/data/localMusic/store';
import { desktop, type LocalTrack } from '@/desktop';

type Tab = 'songs' | 'artists' | 'albums' | 'folders';
type SortBy = 'title' | 'artist' | 'recent';

export default function LocalMusicPage() {
  const { folders, tracks, scanning, loaded, load, pickFolder, removeFolder, rescan } = useLocalMusic();
  const [tab, setTab] = useState<Tab>('songs');
  const [sortBy, setSortBy] = useState<SortBy>('title');
  const [query, setQuery] = useState('');
  const [filterArtist, setFilterArtist] = useState<string | null>(null);
  const [filterAlbum, setFilterAlbum] = useState<string | null>(null);

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  const filteredLocal = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = tracks.filter((t) => {
      if (filterArtist && t.artist !== filterArtist) return false;
      if (filterAlbum && (t.album ?? 'Single / Unassigned') !== filterAlbum) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album?.toLowerCase().includes(q) ?? false) ||
        t.codec.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'recent') return b.mtimeMs - a.mtimeMs;
      if (sortBy === 'artist') return a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title);
      return a.title.localeCompare(b.title);
    });
  }, [tracks, query, filterArtist, filterAlbum, sortBy]);

  const queueTracks = useMemo(() => filteredLocal.map(localTrackToTrack), [filteredLocal]);

  const artists = useMemo(() => {
    const map = new Map<string, { name: string; count: number; art: string | null }>();
    for (const t of tracks) {
      const existing = map.get(t.artist) ?? { name: t.artist, count: 0, art: t.artworkUrl };
      existing.count += 1;
      if (!existing.art && t.artworkUrl) existing.art = t.artworkUrl;
      map.set(t.artist, existing);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [tracks]);

  const albums = useMemo(() => {
    const map = new Map<string, { name: string; artist: string; count: number; art: string | null }>();
    for (const t of tracks) {
      const albumName = t.album ?? 'Single / Unassigned';
      const key = `${albumName}::${t.artist}`;
      const existing = map.get(key) ?? { name: albumName, artist: t.artist, count: 0, art: t.artworkUrl };
      existing.count += 1;
      if (!existing.art && t.artworkUrl) existing.art = t.artworkUrl;
      map.set(key, existing);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [tracks]);

  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of folders) counts.set(f, 0);
    for (const t of tracks) counts.set(t.folder, (counts.get(t.folder) ?? 0) + 1);
    return counts;
  }, [folders, tracks]);

  const playFolder = (folder: string) => {
    const matching = tracks.filter((t: LocalTrack) => t.folder === folder).map(localTrackToTrack);
    if (matching.length) {
      playList(matching, 0, { source: { title: 'Local Music', type: 'library', id: 'local' } });
    }
  };

  if (!desktop?.localMusic) {
    return (
      <>
        <PageHeader title="Local Music" />
        <EmptyState
          title="Local Music requires the BitChord Desktop App"
          detail="Scan local FLAC, MP3, M4A, Opus, and WAV folders natively in the BitChord desktop app for PC."
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Local Music"
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void pickFolder()}
              className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-quinary px-3 type-caption-1 font-medium text-primary hover:bg-quaternary"
            >
              <FolderPlus size={14} />
              <span>Add Folder</span>
            </button>
            <button
              type="button"
              disabled={scanning || folders.length === 0}
              onClick={() => void rescan()}
              className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-quinary px-3 type-caption-1 font-medium text-secondary hover:text-primary disabled:opacity-40"
            >
              <RefreshCw size={13} className={scanning ? 'animate-spin' : ''} />
              <span>{scanning ? 'Scanning…' : 'Rescan'}</span>
            </button>
          </div>
        }
      />

      {/* Tabs + Play/Shuffle + Filter */}
      <div className="mx-(--body-gutter) mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-pill bg-quinary p-1">
            {(
              [
                ['songs', `Songs (${tracks.length})`],
                ['artists', `Artists (${artists.length})`],
                ['albums', `Albums (${albums.length})`],
                ['folders', `Folders (${folders.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => {
                  setTab(id);
                  if (id !== 'songs') {
                    setFilterArtist(null);
                    setFilterAlbum(null);
                  }
                }}
                className={`rounded-pill px-3 py-1 type-caption-1 font-medium transition-colors ${
                  tab === id ? 'bg-key text-white shadow-sm' : 'text-secondary hover:text-primary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'songs' && queueTracks.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => playList(queueTracks, 0, { source: { title: 'Local Music', type: 'library', id: 'local' } })}
                className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-key px-3.5 type-caption-1 font-semibold text-white"
              >
                <Play size={13} fill="currentColor" />
                <span>Play</span>
              </button>
              <button
                type="button"
                onClick={() => shuffleList(queueTracks, { source: { title: 'Local Music', type: 'library', id: 'local' } })}
                className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-quinary px-3.5 type-caption-1 font-medium text-primary hover:bg-quaternary"
              >
                <Shuffle size={13} />
                <span>Shuffle</span>
              </button>
            </>
          )}
        </div>

        {tab === 'songs' && tracks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {(filterArtist || filterAlbum) && (
              <button
                type="button"
                onClick={() => {
                  setFilterArtist(null);
                  setFilterAlbum(null);
                }}
                className="rounded-pill bg-key/15 px-3 py-1 type-caption-1 font-medium text-key hover:bg-key/25"
              >
                {filterArtist ?? filterAlbum} ×
              </button>
            )}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              aria-label="Sort local tracks"
              className="h-8 rounded-pill border border-search-border bg-page px-3 type-caption-1 text-primary"
            >
              <option value="title">Title</option>
              <option value="artist">Artist</option>
              <option value="recent">Recently Modified</option>
            </select>
            <div className="relative w-48">
              <Search size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-tertiary" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search local audio"
                className="h-8 w-full rounded-pill border border-search-border bg-page pr-3 pl-7 type-caption-1 text-primary placeholder:text-tertiary"
              />
            </div>
          </div>
        )}
      </div>

      {folders.length === 0 && tab !== 'folders' ? (
        <EmptyState
          title="No music folders added yet"
          detail="Click Add Folder to index MP3, FLAC, M4A, Opus, OGG, or WAV files stored on your PC."
        />
      ) : tab === 'folders' ? (
        <div className="mx-(--body-gutter) mt-5 flex flex-col gap-3">
          {folders.length === 0 ? (
            <EmptyState title="No folders configured" detail="Add a folder on your PC containing local music." />
          ) : (
            folders.map((folder) => {
              const count = folderCounts.get(folder) ?? 0;
              return (
                <div key={folder} className="glass-card flex items-center justify-between gap-4 rounded-card p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-key/15 text-key">
                      <Folder size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate type-body-emphasized text-primary">{folder}</p>
                      <p className="type-caption-1 text-secondary">
                        {count} {count === 1 ? 'track' : 'tracks'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={count === 0}
                      onClick={() => playFolder(folder)}
                      className="rounded-pill bg-quinary px-3 py-1 type-caption-1 font-medium text-primary hover:bg-quaternary disabled:opacity-40"
                    >
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeFolder(folder)}
                      className="grid size-8 place-items-center rounded-nav text-secondary hover:bg-red/15 hover:text-red"
                      aria-label={`Remove folder ${folder}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : tab === 'artists' ? (
        <div className="mx-(--body-gutter) mt-5 grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4">
          {artists.map((ar) => (
            <button
              key={ar.name}
              type="button"
              onClick={() => {
                setFilterAlbum(null);
                setFilterArtist(ar.name);
                setTab('songs');
              }}
              className="glass-card flex flex-col items-center gap-2.5 rounded-card p-4 text-center transition-[background-color,transform] duration-180 ease-[var(--spring-soft)] hover:-translate-y-0.5 hover:bg-quinary active:scale-[0.98]"
            >
              <div className="size-24 overflow-hidden rounded-full bg-quinary shadow-sm">
                {ar.art ? (
                  <img src={ar.art} alt="" className="size-full object-cover" />
                ) : (
                  <div className="grid size-full place-items-center text-tertiary">
                    <Users size={26} />
                  </div>
                )}
              </div>
              <div className="min-w-0 w-full">
                <p className="truncate type-subhead font-semibold text-primary">{ar.name}</p>
                <p className="type-caption-1 text-secondary">{ar.count} tracks</p>
              </div>
            </button>
          ))}
        </div>
      ) : tab === 'albums' ? (
        <div className="mx-(--body-gutter) mt-5 grid grid-cols-[repeat(auto-fill,minmax(175px,1fr))] gap-4">
          {albums.map((al) => (
            <button
              key={`${al.name}-${al.artist}`}
              type="button"
              onClick={() => {
                setFilterArtist(null);
                setFilterAlbum(al.name);
                setTab('songs');
              }}
              className="glass-card flex flex-col gap-2.5 rounded-card p-3 text-left transition-[background-color,transform] duration-180 ease-[var(--spring-soft)] hover:-translate-y-0.5 hover:bg-quinary active:scale-[0.98]"
            >
              <div className="aspect-square w-full overflow-hidden rounded-[8px] bg-quinary shadow-sm">
                {al.art ? (
                  <img src={al.art} alt="" className="size-full object-cover" />
                ) : (
                  <div className="grid size-full place-items-center text-tertiary">
                    <Disc3 size={28} />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate type-subhead font-semibold text-primary">{al.name}</p>
                <p className="truncate type-caption-1 text-secondary">
                  {al.artist} · {al.count} tracks
                </p>
              </div>
            </button>
          ))}
        </div>
      ) : queueTracks.length === 0 ? (
        <EmptyState
          title="No tracks found"
          detail={query ? `No local songs match "${query}".` : 'Rescan your folders to discover audio files.'}
        />
      ) : (
        <div className="mt-4">
          <TrackList
            tracks={queueTracks}
            variant="playlist"
            source={{ title: 'Local Music', type: 'library', id: 'local' }}
          />
        </div>
      )}
    </>
  );
}
