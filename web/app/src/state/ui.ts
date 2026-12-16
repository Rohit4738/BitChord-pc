import { create } from 'zustand';
import {
  SONG_THEME_SPECS,
  type LyricEffectStyle,
  type LyricPlacement,
  type SongThemeSelection,
} from '@/shell/songThemes';
import { getReducedMotion } from '@/shell/reducedMotion';

export type SidePanel = 'up-next' | 'lyrics' | null;
export type FullScreenPanel = 'lyrics' | 'queue' | null;
export type FullScreenTheme = 'simple' | 'glassy';
export type ThemePreference = 'system' | 'light' | 'dark';
export type FullScreenPhase = 'closed' | 'opening' | 'open' | 'closing';

interface UiState {
  /** The right-hand glass panel (report §7); one of Up Next or Lyrics at a time. */
  sidePanel: SidePanel;
  toggleSidePanel: (panel: Exclude<SidePanel, null>) => void;
  closeSidePanel: () => void;
  /** The full-screen player: artwork, controls and lyrics over the artwork's mesh (report §7). */
  fullScreen: boolean;
  fullScreenPhase: FullScreenPhase;
  /** Full-screen backdrop style: 'simple' (colored mesh) or 'glassy' (frosted refractive glass). */
  fullScreenTheme: FullScreenTheme;
  setFullScreenTheme: (theme: FullScreenTheme) => void;
  /** Custom kinetic song/genre background theme ('auto' matches playing song, 'off' uses standard backdrop). */
  fullScreenFx: SongThemeSelection;
  setFullScreenFx: (fx: SongThemeSelection) => void;
  /** Lyric animation effect ('auto' by song type, or scroll / popup / kinetic / typewriter / spotlight / glitch). */
  lyricStyle: LyricEffectStyle;
  setLyricStyle: (style: LyricEffectStyle) => void;
  /** Where lyrics appear in fullscreen ('auto' by song type, or right / center / bottom / split). */
  lyricPlacement: LyricPlacement;
  setLyricPlacement: (placement: LyricPlacement) => void;
  /** Remembered right-hand column in the full-screen player; closed by default. */
  fullScreenPanel: FullScreenPanel;
  setFullScreenPanel: (panel: FullScreenPanel) => void;
  setFullScreen: (open: boolean) => void;
  setFullScreenPhase: (phase: FullScreenPhase) => void;
  finishCloseFullScreen: () => void;
  /** The sidebar as a drawer, below 484px where it's otherwise hidden. */
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  /** The extension install banner, dismissed for this tab only. */
  installBannerDismissed: boolean;
  dismissInstallBanner: () => void;
  /** Appearance: follows the OS ('system'), or forced 'light' / 'dark'. */
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  /** Open modals that push the underlying surface back. */
  modalDepth: number;
  pushModalDepth: () => void;
  popModalDepth: () => void;
  /** Audio Pipeline telemetry sheet opened from QualityBadge (miniplayer or full-screen). */
  audioPipelineOpen: boolean;
  setAudioPipelineOpen: (open: boolean) => void;
  /** Monotonic token bumped by keyboard volume/mute shortcuts to briefly slide out the VolumeControl. */
  volumeRevealToken: number;
  revealVolume: () => void;
  /** Desktop collapsible navigation rail (72px) for laptop/split-screen breathing room. */
  sidebarCollapsed: boolean;
  toggleSidebarCollapsed: () => void;
  /** True when the Electron window is shrunk to Mini Player mode. */
  miniMode: boolean;
  setMiniMode: (on: boolean) => void;
  /** Keyboard shortcuts cheatsheet modal. */
  shortcutsOpen: boolean;
  setShortcutsOpen: (on: boolean) => void;
}

const BANNER_KEY = 'bitchord:install-banner-dismissed';
const THEME_KEY = 'bitchord:theme';
const FS_PANEL_KEY = 'bitchord:fs-panel';
const FS_THEME_KEY = 'bitchord:fs-theme';
const FS_FX_KEY = 'bitchord:fs-fx';
const LYRIC_STYLE_KEY = 'bitchord:lyric-style';
const LYRIC_PLACEMENT_KEY = 'bitchord:lyric-placement';
const SIDEBAR_COLLAPSED_KEY = 'bitchord:sidebar-collapsed';

function readInitialSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

function applySidebarCollapsed(collapsed: boolean): void {
  if (collapsed) document.documentElement.dataset.sidebarCollapsed = 'true';
  else delete document.documentElement.dataset.sidebarCollapsed;
}

const initialSidebarCollapsed = readInitialSidebarCollapsed();
applySidebarCollapsed(initialSidebarCollapsed);

function readInitialFsPanel(): FullScreenPanel {
  const saved = localStorage.getItem(FS_PANEL_KEY);
  return saved === 'lyrics' || saved === 'queue' ? saved : null;
}

function readInitialFsTheme(): FullScreenTheme {
  const saved = localStorage.getItem(FS_THEME_KEY);
  return saved === 'glassy' ? 'glassy' : 'simple';
}

function readInitialFsFx(): SongThemeSelection {
  try {
    const saved = localStorage.getItem(FS_FX_KEY);
    if (saved === 'off' || saved === 'auto') return saved;
    if (saved && saved in SONG_THEME_SPECS) return saved as SongThemeSelection;
  } catch {
    // Ignore storage read failures.
  }
  return 'auto';
}

function readInitialLyricStyle(): LyricEffectStyle {
  try {
    const v = localStorage.getItem(LYRIC_STYLE_KEY);
    if (
      v === 'auto' ||
      v === 'scroll' ||
      v === 'popup' ||
      v === 'kinetic' ||
      v === 'typewriter' ||
      v === 'spotlight' ||
      v === 'glitch'
    ) {
      return v;
    }
  } catch {
    // Ignore storage read failures.
  }
  return 'auto';
}

function readInitialLyricPlacement(): LyricPlacement {
  try {
    const v = localStorage.getItem(LYRIC_PLACEMENT_KEY);
    if (v === 'auto' || v === 'right' || v === 'center' || v === 'bottom' || v === 'split') {
      return v;
    }
  } catch {
    // Ignore storage read failures.
  }
  return 'auto';
}
const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  return pref === 'system' ? (darkMedia.matches ? 'dark' : 'light') : pref;
}

function applyTheme(pref: ThemePreference, animate: boolean) {
  const resolved = resolveTheme(pref);
  const current = document.documentElement.dataset.theme;
  if (current === resolved) return;
  const commit = () => {
    document.documentElement.dataset.theme = resolved;
  };
  if (animate && typeof document.startViewTransition === 'function' && !getReducedMotion()) {
    document.startViewTransition(commit);
  } else {
    commit();
  }
}

function readInitialTheme(): ThemePreference {
  const saved = localStorage.getItem(THEME_KEY);
  const pref: ThemePreference = saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'dark';
  document.documentElement.dataset.theme = resolveTheme(pref);
  return pref;
}

export const useUi = create<UiState>()((set) => ({
  sidePanel: null,
  toggleSidePanel: (panel) => set((s) => ({ sidePanel: s.sidePanel === panel ? null : panel })),
  closeSidePanel: () => set({ sidePanel: null }),
  fullScreen: false,
  fullScreenPhase: 'closed',
  fullScreenTheme: readInitialFsTheme(),
  setFullScreenTheme: (fullScreenTheme) => {
    localStorage.setItem(FS_THEME_KEY, fullScreenTheme);
    set({ fullScreenTheme });
  },
  fullScreenFx: readInitialFsFx(),
  setFullScreenFx: (fullScreenFx) => {
    try {
      localStorage.setItem(FS_FX_KEY, fullScreenFx);
    } catch {
      // Ignore storage write failures.
    }
    set({ fullScreenFx });
  },
  lyricStyle: readInitialLyricStyle(),
  setLyricStyle: (lyricStyle) => {
    try {
      localStorage.setItem(LYRIC_STYLE_KEY, lyricStyle);
    } catch {
      // Ignore storage write failures.
    }
    set({ lyricStyle });
  },
  lyricPlacement: readInitialLyricPlacement(),
  setLyricPlacement: (lyricPlacement) => {
    try {
      localStorage.setItem(LYRIC_PLACEMENT_KEY, lyricPlacement);
    } catch {
      // Ignore storage write failures.
    }
    set({ lyricPlacement });
  },
  fullScreenPanel: readInitialFsPanel(),
  setFullScreenPanel: (fullScreenPanel) => {
    if (fullScreenPanel) localStorage.setItem(FS_PANEL_KEY, fullScreenPanel);
    else localStorage.removeItem(FS_PANEL_KEY);
    set({ fullScreenPanel });
  },
  setFullScreen: (open) =>
    set((s) => {
      if (open) {
        if (s.fullScreenPhase === 'open' || s.fullScreenPhase === 'opening') return s;
        return { fullScreen: true, fullScreenPhase: 'opening' };
      }
      if (s.fullScreenPhase === 'closed' || s.fullScreenPhase === 'closing') return s;
      return { fullScreen: true, fullScreenPhase: 'closing' };
    }),
  setFullScreenPhase: (phase) => set({ fullScreenPhase: phase, fullScreen: phase !== 'closed' }),
  finishCloseFullScreen: () =>
    set((s) => (s.fullScreenPhase === 'closing' ? { fullScreenPhase: 'closed', fullScreen: false } : s)),
  drawerOpen: false,
  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
  installBannerDismissed: sessionStorage.getItem(BANNER_KEY) === '1',
  dismissInstallBanner: () => {
    sessionStorage.setItem(BANNER_KEY, '1');
    set({ installBannerDismissed: true });
  },
  theme: readInitialTheme(),
  setTheme: (theme) => {
    localStorage.setItem(THEME_KEY, theme);
    applyTheme(theme, true);
    set({ theme });
  },
  modalDepth: 0,
  pushModalDepth: () => set((s) => ({ modalDepth: s.modalDepth + 1 })),
  popModalDepth: () => set((s) => ({ modalDepth: Math.max(0, s.modalDepth - 1) })),
  audioPipelineOpen: false,
  setAudioPipelineOpen: (audioPipelineOpen) => set({ audioPipelineOpen }),
  volumeRevealToken: 0,
  revealVolume: () => set((s) => ({ volumeRevealToken: s.volumeRevealToken + 1 })),
  sidebarCollapsed: initialSidebarCollapsed,
  toggleSidebarCollapsed: () =>
    set((s) => {
      const next = !s.sidebarCollapsed;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // Ignore private storage failures.
      }
      applySidebarCollapsed(next);
      return { sidebarCollapsed: next };
    }),
  miniMode: false,
  setMiniMode: (miniMode) => set({ miniMode }),
  shortcutsOpen: false,
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
}));

darkMedia.addEventListener('change', () => {
  if (useUi.getState().theme === 'system') applyTheme('system', true);
});

// For browser-driven tests, next to __bcPlayer.
if (import.meta.env.DEV) Object.assign(window, { __bcUi: useUi });
