import { useEffect, useState } from 'react';
import { Minus, Square, X } from 'lucide-react';
import { desktop } from '@/desktop';
import { useCurrentPageTint } from '@/lib/usePageTint';
import { useUi } from '@/state/ui';

/**
 * Custom window controls for the frameless Electron desktop app.
 * Renders minimize, maximize and close buttons that follow the
 * app's colour scheme and active artwork/artist page tint
 * (`data-tint` tokens in tokens.css).
 *
 * On the web (no desktop API) or on macOS (which keeps its own
 * traffic-light controls in titleBarStyle: 'hidden'), nothing
 * renders. Hidden automatically in OS full-screen mode.
 */
export function WindowControls({ inline = false }: { inline?: boolean } = {}) {
  const pageTint = useCurrentPageTint();
  const fullScreen = useUi((s) => s.fullScreen);
  const miniMode = useUi((s) => s.miniMode);
  const [osFullscreen, setOsFullscreen] = useState(false);

  useEffect(() => {
    const win = desktop?.window;
    if (!win) return;
    let alive = true;
    void win.state().then((st) => {
      if (alive && st) setOsFullscreen(st.fullscreen);
    });
    const unsub = win.onStateChange?.((st) => setOsFullscreen(st.fullscreen));
    return () => {
      alive = false;
      unsub?.();
    };
  }, []);

  if (!desktop?.windowControls) return null;
  // macOS uses its native traffic lights even with titleBarStyle:'hidden'.
  if (desktop.platform === 'darwin') return null;
  if (osFullscreen) return null;
  if (!inline && miniMode) return null;

  const controls = desktop.windowControls;
  const tintMode = fullScreen ? 'dark' : pageTint ? (pageTint.dark ? 'dark' : 'light') : undefined;
  const sizeClass = inline ? 'size-8' : 'size-10 sm:size-11';

  const btn =
    `inline-grid ${sizeClass} place-items-center text-secondary transition-colors duration-150 hover:text-primary hover:bg-quinary`;

  return (
    <div
      className={inline ? 'flex' : 'fixed top-0 right-0 z-[calc(var(--z-contextual-menus)-1)] flex'}
      data-tint={tintMode}
      style={
        {
          WebkitAppRegion: 'no-drag',
          ...(!fullScreen && pageTint ? { '--page-tint': pageTint.background } : {}),
        } as React.CSSProperties
      }
    >
      <button className={btn} onClick={() => controls.minimize()} aria-label="Minimize">
        <Minus size={16} strokeWidth={1.5} />
      </button>
      {!miniMode && (
        <button className={btn} onClick={() => controls.maximize()} aria-label="Maximize">
          <Square size={13} strokeWidth={1.5} />
        </button>
      )}
      <button
        className={`inline-grid ${sizeClass} place-items-center text-secondary transition-colors duration-150 hover:bg-red hover:text-white`}
        onClick={() => controls.close()}
        aria-label="Close"
      >
        <X size={16} strokeWidth={1.5} />
      </button>
    </div>
  );
}
