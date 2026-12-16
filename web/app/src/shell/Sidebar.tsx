import {
  BarChart3,
  ChevronDown,
  Download,
  Folder,
  ListMusic,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users,
} from 'lucide-react';
import { useState, type MouseEvent } from 'react';
import { MdOutlineExtension } from 'react-icons/md';
import { useLocation, useNavigate } from 'react-router';
import { PrefetchLink, PrefetchNavLink } from '@/components/PrefetchLink';
import { LogoMark } from '@/components/icons/LogoMark';
import {
  AlbumsIcon,
  AllPlaylistsIcon,
  ArtistsIcon,
  HomeIcon,
  MadeForYouIcon,
  NewIcon,
  RecentlyAddedIcon,
  SearchIcon,
  SongsIcon,
  type NavIconProps,
} from '@/components/icons/NavIcons';
import { hrefFor } from '@/components/music/links';
import { isQueueSourceCurrent } from '@/components/music/nowPlayingMatch';
import { PlayingIndicator } from '@/components/music/PlayingIndicator';
import { config } from '@/config';
import { LIBRARY_SECTIONS, type LibrarySection } from '@/data/music/library';
import { useLibraryPlaylists, useSignedIn } from '@/data/music/queries';
import { useSpotifyPlaylists } from '@/data/spotify/queries';
import { useExtensionUpdate } from '@/extension/useExtensionUpdate';
import { useSpotifySignedIn } from '@/extension/useSpotifyAuth';
import { usePlayer } from '@/state/player';
import { useParty } from '@/party/useParty';
import { useUi } from '@/state/ui';
import { AccountButton } from './AccountButton';
import {
  getLastNonSettingsHref,
  getLastSearchHref,
  isSettingsPath,
  scrollPageToTop,
} from './navigationMemory';

interface NavItem {
  to: string;
  label: string;
  Icon: (props: NavIconProps) => React.ReactNode;
}

const ReplayNavIcon = ({ size = 24, className }: NavIconProps) => <BarChart3 size={size - 6} strokeWidth={1.85} className={className} />;
const DownloadsNavIcon = ({ size = 24, className }: NavIconProps) => <Download size={size - 6} strokeWidth={1.85} className={className} />;
const LocalNavIcon = ({ size = 24, className }: NavIconProps) => <Folder size={size - 6} strokeWidth={1.85} className={className} />;

const PRIMARY: NavItem[] = [
  { to: '/search', label: 'Search', Icon: SearchIcon },
  { to: '/home', label: 'Home', Icon: HomeIcon },
  { to: '/new', label: 'New', Icon: NewIcon },
  { to: '/replay', label: 'Replay', Icon: ReplayNavIcon },
];

const DESKTOP_OFFLINE: NavItem[] = [
  { to: '/library/downloads', label: 'Downloads', Icon: DownloadsNavIcon },
  { to: '/library/local', label: 'Local Music', Icon: LocalNavIcon },
];

const LIBRARY_ICONS: Record<Exclude<LibrarySection, 'playlists'>, NavItem['Icon']> = {
  recent: RecentlyAddedIcon,
  artists: ArtistsIcon,
  albums: AlbumsIcon,
  songs: SongsIcon,
  'made-for-you': MadeForYouIcon,
};

const LIBRARY: NavItem[] = (Object.keys(LIBRARY_ICONS) as (keyof typeof LIBRARY_ICONS)[]).map((section) => ({
  to: `/library/${section}`,
  label: LIBRARY_SECTIONS[section].title,
  Icon: LIBRARY_ICONS[section],
}));

// A clean, compact Apple-style sidebar row; NavLink sets aria-current on the active route.
const item =
  'group relative flex h-8 items-center gap-2.5 px-2.5 rounded-[9px] type-[400_13px/18px] tracking-[-0.005em] text-primary/88 transition-[background-color,color,transform] duration-150 ease-[var(--spring-soft)] hover:bg-white/[0.06] hover:text-primary active:scale-[0.985] aria-[current=page]:bg-white/[0.11] aria-[current=page]:font-medium aria-[current=page]:text-primary aria-[current=page]:shadow-[inset_0_0.5px_0_rgba(255,255,255,0.08)] sm:group-data-collapsed/sidebar:h-9 sm:group-data-collapsed/sidebar:justify-center sm:group-data-collapsed/sidebar:px-0';
const icon =
  'inline-grid size-5 flex-none place-items-center transition-colors duration-200 [color:var(--artist-icon,var(--systemSecondary))] group-hover:[color:var(--artist-icon,var(--systemPrimary))] group-aria-[current=page]:[color:var(--artist-icon,var(--keyColor))]';
const navLabel = 'min-w-0 truncate sm:group-data-collapsed/sidebar:hidden';
const sectionDivider = 'my-2.5 h-px bg-white/[0.06] sm:group-data-collapsed/sidebar:mx-1.5';
const list = 'flex flex-col gap-0.5';

function CollapsibleSection({
  title,
  count,
  defaultOpen = true,
  children,
}: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section aria-label={title}>
      <div className={sectionDivider} />
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="mb-1 flex w-full items-center justify-between rounded-[7px] px-2.5 py-1 text-left transition-colors duration-150 hover:bg-white/[0.04] sm:group-data-collapsed/sidebar:hidden"
      >
        <span className="flex items-center gap-1.5 type-[600_11px/14px] uppercase tracking-[0.06em] text-tertiary">
          <span>{title}</span>
          {count !== undefined && count > 0 && (
            <span className="rounded-full bg-white/[0.06] px-1.5 py-[1px] text-[10px] font-medium tabular-nums text-secondary">
              {count}
            </span>
          )}
        </span>
        <ChevronDown
          size={12}
          strokeWidth={2.2}
          className={`text-tertiary transition-transform duration-200 ${open ? 'rotate-0' : '-rotate-90'}`}
        />
      </button>
      {open && children}
    </section>
  );
}

function SectionNavLink({
  to,
  end,
  className,
  title,
  onNavigate,
  children,
}: {
  to: string;
  end?: boolean;
  className: string;
  title?: string;
  onNavigate: () => void;
  children: React.ReactNode;
}) {
  const location = useLocation();
  const target = to === '/search' && location.pathname !== '/search' ? getLastSearchHref() : to;
  const targetPath = target.split(/[?#]/)[0] ?? target;
  const sameHref = `${location.pathname}${location.search}` === target;

  return (
    <PrefetchNavLink
      to={target}
      end={end}
      state={{ restoreScroll: true }}
      className={className}
      title={title}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        if (sameHref) {
          e.preventDefault();
          scrollPageToTop();
          if (targetPath === '/search') {
            document.querySelector<HTMLInputElement>('main input[type="search"]')?.focus();
          }
        }
        onNavigate();
      }}
    >
      {children}
    </PrefetchNavLink>
  );
}

function NavList({ items, onNavigate }: { items: NavItem[]; onNavigate: () => void }) {
  return (
    <ul className={list}>
      {items.map(({ to, label, Icon }) => (
        <li key={to}>
          <SectionNavLink to={to} className={item} title={label} onNavigate={onNavigate}>
            <Icon size={21} className={icon} />
            <span className={navLabel}>{label}</span>
          </SectionNavLink>
        </li>
      ))}
    </ul>
  );
}

/** Library and Playlists (report §1), once YouTube requests are made as the user. */
function LibraryNav({ onNavigate }: { onNavigate: () => void }) {
  const playlists = useLibraryPlaylists();
  const activeSource = usePlayer((s) => (s.nowPlaying ? (s.queue[s.index]?.source ?? null) : null));
  const playing = usePlayer((s) => s.status === 'playing' || s.status === 'buffering');
  const playlistCount = playlists.data?.length ?? 0;
  return (
    <>
      <CollapsibleSection title="Library">
        <NavList items={LIBRARY} onNavigate={onNavigate} />
      </CollapsibleSection>
      <CollapsibleSection title="Playlists" count={playlistCount}>
        <ul className={list}>
          <li>
            <SectionNavLink to="/library/playlists" className={item} title="All Playlists" onNavigate={onNavigate}>
              <AllPlaylistsIcon size={21} className={icon} />
              <span className={navLabel}>{LIBRARY_SECTIONS.playlists.title}</span>
            </SectionNavLink>
          </li>
          {playlists.data?.map((playlist) => {
            const isCurrent = isQueueSourceCurrent(activeSource, 'playlist', playlist.id);
            return (
              <li key={playlist.id}>
                <SectionNavLink to={hrefFor(playlist) ?? '/library/playlists'} className={item} title={playlist.title} onNavigate={onNavigate}>
                  <span className={icon}>
                    <ListMusic size={16} strokeWidth={1.8} />
                  </span>
                  <span className={navLabel}>{playlist.title}</span>
                  {isCurrent && (
                    <PlayingIndicator
                      playing={playing}
                      plate={false}
                      className="ml-auto shrink-0 [color:var(--artist-icon,var(--keyColor))]"
                    />
                  )}
                </SectionNavLink>
              </li>
            );
          })}
        </ul>
      </CollapsibleSection>
    </>
  );
}

/** Spotify's playlists, once the extension can read them as the user (prompt §7.1). */
function SpotifyNav({ onNavigate }: { onNavigate: () => void }) {
  const playlists = useSpotifyPlaylists();
  const activeSource = usePlayer((s) => (s.nowPlaying ? (s.queue[s.index]?.source ?? null) : null));
  const playing = usePlayer((s) => s.status === 'playing' || s.status === 'buffering');
  return (
    <CollapsibleSection title="Spotify" count={playlists.data?.length} defaultOpen={false}>
      <ul className={list}>
        <li>
          <SectionNavLink to="/spotify" end className={item} title="All Spotify Playlists" onNavigate={onNavigate}>
            <AllPlaylistsIcon size={21} className={icon} />
            <span className={navLabel}>All Spotify Playlists</span>
          </SectionNavLink>
        </li>
        {playlists.data?.map((playlist) => {
          const isCurrent = isQueueSourceCurrent(activeSource, 'spotify-playlist', playlist.id);
          return (
            <li key={playlist.id}>
              <SectionNavLink to={`/spotify/playlist/${encodeURIComponent(playlist.id)}`} className={item} title={playlist.name} onNavigate={onNavigate}>
                <span className={icon}>
                  <ListMusic size={16} strokeWidth={1.8} />
                </span>
                <span className={navLabel}>{playlist.name}</span>
                {isCurrent && (
                  <PlayingIndicator
                    playing={playing}
                    plate={false}
                    className="ml-auto shrink-0 [color:var(--artist-icon,var(--keyColor))]"
                  />
                )}
              </SectionNavLink>
            </li>
          );
        })}
      </ul>
    </CollapsibleSection>
  );
}

/** The left glass sidebar (report §1). */
export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const drawerOpen = useUi((s) => s.drawerOpen);
  const setDrawerOpen = useUi((s) => s.setDrawerOpen);
  const collapsed = useUi((s) => s.sidebarCollapsed);
  const toggleCollapsed = useUi((s) => s.toggleSidebarCollapsed);
  const update = useExtensionUpdate();
  const signedIn = useSignedIn();
  const spotifySignedIn = useSpotifySignedIn();
  const partyCode = useParty((s) => s.code);
  const close = () => setDrawerOpen(false);
  const inSettings = isSettingsPath(location.pathname);

  return (
    <>
      {/* Below 484px the sidebar is a drawer opened from the top bar's menu button. */}
      <nav
        className="group/sidebar glass-pill absolute inset-y-0 left-0 z-(--z-web-chrome) flex w-(--web-navigation-width) flex-col overflow-hidden rounded-none shadow-none! transition-[width] duration-(--duration-panel) ease-panel [contain:layout_style] after:shadow-[inset_-1px_0_0_var(--glassMaterialInnerStroke)]! max-sm:w-[min(280px,100vw)] max-sm:-translate-x-full max-sm:transition-transform max-sm:duration-(--duration-panel) max-sm:ease-panel max-sm:will-change-transform max-sm:data-[open=true]:translate-none"
        data-open={drawerOpen}
        data-collapsed={collapsed || undefined}
        aria-label="Main"
      >
        <div className="relative z-1 mt-1 flex h-13 items-center justify-between px-4 sm:group-data-collapsed/sidebar:justify-center sm:group-data-collapsed/sidebar:px-2">
          <PrefetchLink
            to="/home"
            state={{ restoreScroll: true }}
            className="inline-flex items-center gap-2 rounded-[8px] px-0.5 py-0.5"
            aria-label="BitChord, Home"
            onClick={(e) => {
              if (location.pathname === '/home') {
                e.preventDefault();
                scrollPageToTop();
              }
              close();
            }}
          >
            {/* White on dark, as Apple's own wordmark; tints to the artist's colour on artist pages while leaving the text primary. */}
            <LogoMark size={20} className="transition-colors duration-200 [color:var(--artist-icon,var(--systemPrimary))]" />
            <span className="type-[700_17px/22px] tracking-[-0.015em] sm:group-data-collapsed/sidebar:hidden">BitChord</span>
          </PrefetchLink>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="hidden size-7 flex-none place-items-center rounded-[8px] text-tertiary transition-[background-color,color,transform] duration-150 hover:bg-white/[0.08] hover:text-primary active:scale-90 sm:grid sm:group-data-collapsed/sidebar:hidden"
            aria-label="Collapse sidebar"
            title="Collapse sidebar (Ctrl+\)"
          >
            <PanelLeftClose size={15} strokeWidth={1.8} />
          </button>
        </div>
        <div className="relative z-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-1 [mask-image:linear-gradient(180deg,transparent_0%,#000_8px,#000_calc(100%-12px),transparent_100%)] [scrollbar-width:none] sm:group-data-collapsed/sidebar:px-2">
          <NavList items={PRIMARY} onNavigate={close} />
          <div className={list}>
            <SectionNavLink to="/settings/listen-together" className={`${item} mt-0.5`} title="Listen Together (Jam)" onNavigate={close}>
              <Users size={18} strokeWidth={1.85} className={icon} />
              <span className={navLabel}>Listen Together</span>
              {partyCode && (
                <span className="ml-auto rounded-full bg-key-bg px-1.5 py-[1px] text-[10px] font-semibold tracking-wide text-white sm:group-data-collapsed/sidebar:hidden">
                  {partyCode}
                </span>
              )}
            </SectionNavLink>
          </div>
          {config.desktop && (
            <CollapsibleSection title="On This PC">
              <NavList items={DESKTOP_OFFLINE} onNavigate={close} />
            </CollapsibleSection>
          )}
          {signedIn && <LibraryNav onNavigate={close} />}
          {spotifySignedIn && <SpotifyNav onNavigate={close} />}
        </div>
        <div className="relative z-1 mx-2.5 mb-2.5 mt-1 flex flex-col gap-1.5 rounded-[12px] border border-white/[0.06] bg-white/[0.03] p-2 sm:group-data-collapsed/sidebar:mx-1.5 sm:group-data-collapsed/sidebar:items-center sm:group-data-collapsed/sidebar:border-0 sm:group-data-collapsed/sidebar:bg-transparent sm:group-data-collapsed/sidebar:p-1">
          {!config.desktop && (
            <SectionNavLink to="/extension" className={item} title="BitChord Extension" onNavigate={close}>
              {/* Chrome's own toolbar glyph for extensions (Material "extension"). */}
              <span className={icon}>
                <MdOutlineExtension size={17} />
              </span>
              <span className={navLabel}>BitChord Extension</span>
              {update.state === 'available' && (
                <span className="ml-auto rounded-[10px] bg-key px-[7px] py-0.5 type-subhead-emphasized text-white sm:group-data-collapsed/sidebar:hidden" title={`Version ${update.latest.version} is available`}>
                  Update
                </span>
              )}
            </SectionNavLink>
          )}
          <div className="flex items-center justify-between gap-1.5 sm:group-data-collapsed/sidebar:flex-col">
            <div className="min-w-0 flex-1 sm:group-data-collapsed/sidebar:hidden">
              <AccountButton />
            </div>
            {collapsed && (
              <button
                type="button"
                onClick={toggleCollapsed}
                className="hidden size-8 flex-none place-items-center rounded-[9px] text-secondary transition-[background-color,color,transform] duration-150 hover:bg-white/[0.08] hover:text-primary active:scale-90 sm:grid"
                aria-label="Expand sidebar"
                title="Expand sidebar (Ctrl+\)"
              >
                <PanelLeftOpen size={16} strokeWidth={1.8} />
              </button>
            )}
            <PrefetchNavLink
              to="/settings"
              className="grid size-8 flex-none place-items-center rounded-[9px] text-secondary transition-[background-color,color,transform] duration-150 hover:bg-white/[0.08] hover:text-primary active:scale-90 aria-[current=page]:bg-white/[0.12] aria-[current=page]:text-primary"
              aria-label={inSettings ? 'Close Settings' : 'Settings'}
              title={inSettings ? 'Back to previous page' : 'Settings'}
              onClick={(e) => {
                if (inSettings) {
                  e.preventDefault();
                  navigate(getLastNonSettingsHref(), { state: { restoreScroll: true } });
                }
                close();
              }}
            >
              <Settings size={16} strokeWidth={1.85} className="transition-colors duration-200 [color:var(--artist-icon,currentColor)]" />
            </PrefetchNavLink>
          </div>
        </div>
      </nav>
      {drawerOpen && <div className="absolute inset-0 z-[calc(var(--z-web-chrome)-1)] hidden bg-scrim max-sm:block" onClick={close} aria-hidden="true" />}
    </>
  );
}
