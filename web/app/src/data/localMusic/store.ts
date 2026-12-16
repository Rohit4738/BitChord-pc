import { create } from 'zustand';
import { desktop, type DownloadedTrack, type LocalTrack } from '@/desktop';
import type { Track } from '@/data/music/types';
import { toast } from '@/state/toast';

export interface LocalLibraryState {
  folders: string[];
  tracks: LocalTrack[];
  scanning: boolean;
  loaded: boolean;
  load: () => Promise<void>;
  pickFolder: () => Promise<void>;
  removeFolder: (folder: string) => Promise<void>;
  rescan: () => Promise<void>;
}

const byTrackId = new Map<string, LocalTrack>();

function indexTracks(tracks: LocalTrack[]) {
  byTrackId.clear();
  for (const t of tracks) byTrackId.set(t.id, t);
}

export function getLocalTrackById(id: string): LocalTrack | null {
  return byTrackId.get(id) ?? null;
}

export function localTrackToTrack(t: LocalTrack): Track {
  return {
    videoId: t.id,
    title: t.title,
    artists: [{ name: t.artist, id: null }],
    album: t.album ? { name: t.album, id: null } : null,
    durationSec: t.durationSec,
    explicit: false,
    thumbnail: t.artworkUrl,
    index: t.trackNumber,
    plays: t.codec,
  };
}

export function downloadedTrackToTrack(d: DownloadedTrack): Track {
  return {
    videoId: d.videoId,
    title: d.title,
    artists: d.artist ? [{ name: d.artist, id: null }] : [],
    album: d.album ? { name: d.album, id: null } : null,
    durationSec: d.durationSec,
    explicit: false,
    thumbnail: d.thumbnailUrl,
    index: null,
    plays: d.format,
  };
}

export const useLocalMusic = create<LocalLibraryState>()((set, get) => ({
  folders: [],
  tracks: [],
  scanning: false,
  loaded: false,

  async load() {
    if (!desktop?.localMusic) return;
    const [folders, tracks] = await Promise.all([
      desktop.localMusic.folders(),
      desktop.localMusic.tracks(),
    ]);
    indexTracks(tracks);
    set({ folders, tracks, loaded: true });
  },

  async pickFolder() {
    if (!desktop?.localMusic) return;
    const { folders, added } = await desktop.localMusic.pickFolder();
    set({ folders });
    if (added) {
      await get().rescan();
    }
  },

  async removeFolder(folder) {
    if (!desktop?.localMusic) return;
    const folders = await desktop.localMusic.removeFolder(folder);
    const tracks = await desktop.localMusic.tracks();
    indexTracks(tracks);
    set({ folders, tracks });
  },

  async rescan() {
    if (!desktop?.localMusic) return;
    set({ scanning: true });
    try {
      const tracks = await desktop.localMusic.scan();
      indexTracks(tracks);
      set({ tracks, loaded: true });
      toast(`Indexed ${tracks.length} local ${tracks.length === 1 ? 'track' : 'tracks'}`);
    } finally {
      set({ scanning: false });
    }
  },
}));

if (typeof window !== 'undefined' && desktop?.localMusic) {
  void useLocalMusic.getState().load();
}
