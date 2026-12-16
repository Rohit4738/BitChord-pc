import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { Shelf } from '@/data/music/types';

export interface HomePrefsState {
  speedDial: boolean;
  showChips: boolean;
  showRecent: boolean;
  showVideos: boolean;
  hiddenTitles: string[];
  sectionOrder: string[];
  setSpeedDial: (on: boolean) => void;
  setShowChips: (on: boolean) => void;
  setShowRecent: (on: boolean) => void;
  setShowVideos: (on: boolean) => void;
  toggleHiddenTitle: (title: string) => void;
  moveSection: (title: string, dir: -1 | 1, allTitles: string[]) => void;
  resetCustomization: () => void;
}

const memoryFallback: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

function homePrefsStorage(): StateStorage {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted environments.
  }
  return memoryFallback;
}

export function normalizeShelfKey(title: string): string {
  return title.trim().toLowerCase();
}

export const useHomePrefs = create<HomePrefsState>()(
  persist(
    (set) => ({
      speedDial: true,
      showChips: true,
      showRecent: true,
      showVideos: true,
      hiddenTitles: [],
      sectionOrder: [],

      setSpeedDial: (speedDial) => set({ speedDial }),
      setShowChips: (showChips) => set({ showChips }),
      setShowRecent: (showRecent) => set({ showRecent }),
      setShowVideos: (showVideos) => set({ showVideos }),

      toggleHiddenTitle: (title) =>
        set((s) => {
          const key = normalizeShelfKey(title);
          const exists = s.hiddenTitles.includes(key);
          return {
            hiddenTitles: exists
              ? s.hiddenTitles.filter((x) => x !== key)
              : [...s.hiddenTitles, key],
          };
        }),

      moveSection: (title, dir, allTitles) =>
        set((s) => {
          const key = normalizeShelfKey(title);
          const merged = [...s.sectionOrder];
          for (const t of allTitles) {
            const k = normalizeShelfKey(t);
            if (!merged.includes(k)) merged.push(k);
          }
          const idx = merged.indexOf(key);
          if (idx < 0) return s;
          const nextIdx = idx + dir;
          if (nextIdx < 0 || nextIdx >= merged.length) return s;
          const copy = [...merged];
          const [item] = copy.splice(idx, 1);
          copy.splice(nextIdx, 0, item!);
          return { sectionOrder: copy };
        }),

      resetCustomization: () =>
        set({
          speedDial: true,
          showChips: true,
          showRecent: true,
          showVideos: true,
          hiddenTitles: [],
          sectionOrder: [],
        }),
    }),
    {
      name: 'bitchord:home-prefs',
      version: 1,
      storage: createJSONStorage(homePrefsStorage),
    },
  ),
);

/** Applies visibility toggles and user ordering stably to fetched Home shelves. */
export function applyHomeCustomization(
  shelves: readonly Shelf[],
  prefs: Pick<HomePrefsState, 'showVideos' | 'hiddenTitles' | 'sectionOrder'>,
): Shelf[] {
  const hidden = new Set(prefs.hiddenTitles);
  const filtered = shelves.filter((shelf) => {
    if (!prefs.showVideos && shelf.layout === 'video') return false;
    if (hidden.has(normalizeShelfKey(shelf.title))) return false;
    return true;
  });

  if (!prefs.sectionOrder.length) return filtered;
  const orderMap = new Map(prefs.sectionOrder.map((k, i) => [k, i]));
  return [...filtered].sort((a, b) => {
    const ia = orderMap.get(normalizeShelfKey(a.title));
    const ib = orderMap.get(normalizeShelfKey(b.title));
    if (ia !== undefined && ib !== undefined) return ia - ib;
    if (ia !== undefined) return -1;
    if (ib !== undefined) return 1;
    return 0;
  });
}
