import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'bitchord:reduced-motion';
const QUERY = '(prefers-reduced-motion: reduce)';

const nativeMatchMedia =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null;
const osReducedMedia = nativeMatchMedia ? nativeMatchMedia(QUERY) : null;

const listeners = new Set<() => void>();
const mediaListeners = new Set<(event: MediaQueryListEvent) => void>();

function isDesktopHost(): boolean {
  return typeof window !== 'undefined' && Boolean((window as { bitchordDesktop?: unknown }).bitchordDesktop);
}

function readReducedMotion(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch {
    // Ignore storage failures.
  }
  // Windows disables SPI_GETCLIENTAREAANIMATION on many laptops / power plans; keep
  // BitChord's music visualizers and kinetic lyrics enabled on Desktop unless opted in.
  if (isDesktopHost()) return false;
  return osReducedMedia?.matches ?? false;
}

let currentReduced = readReducedMotion();

function applyDomAttribute(reduced: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.reducedMotion = reduced ? 'true' : 'false';
  }
}

applyDomAttribute(currentReduced);

function notifyAll(): void {
  applyDomAttribute(currentReduced);
  for (const fn of listeners) fn();
  if (typeof MediaQueryListEvent === 'function') {
    const ev = new MediaQueryListEvent('change', { matches: currentReduced, media: QUERY });
    for (const fn of mediaListeners) fn(ev);
  }
}

osReducedMedia?.addEventListener('change', () => {
  const next = readReducedMotion();
  if (next !== currentReduced) {
    currentReduced = next;
    notifyAll();
  }
});

// Intercept Chromium's OS reduced-motion query on Desktop so third-party Shadow DOM
// widgets like <am-lyrics> also animate smoothly when Windows MinAnimate is disabled.
if (isDesktopHost() && nativeMatchMedia && !(window.matchMedia as { __bcWrapped?: boolean }).__bcWrapped) {
  const wrapped = (query: string): MediaQueryList => {
    const mql = nativeMatchMedia(query);
    if (!/\bprefers-reduced-motion\s*:\s*reduce\b/i.test(query)) return mql;
    return {
      get matches() {
        return getReducedMotion();
      },
      media: mql.media,
      onchange: null,
      addEventListener(_type: string, cb: EventListenerOrEventListenerObject | null) {
        if (typeof cb === 'function') mediaListeners.add(cb as (e: MediaQueryListEvent) => void);
      },
      removeEventListener(_type: string, cb: EventListenerOrEventListenerObject | null) {
        if (typeof cb === 'function') mediaListeners.delete(cb as (e: MediaQueryListEvent) => void);
      },
      addListener(cb: ((e: MediaQueryListEvent) => void) | null) {
        if (cb) mediaListeners.add(cb);
      },
      removeListener(cb: ((e: MediaQueryListEvent) => void) | null) {
        if (cb) mediaListeners.delete(cb);
      },
      dispatchEvent: () => true,
    } as MediaQueryList;
  };
  (wrapped as { __bcWrapped?: boolean }).__bcWrapped = true;
  window.matchMedia = wrapped;
}

export function getReducedMotion(): boolean {
  return currentReduced;
}

export function setReducedMotion(on: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'true' : 'false');
  } catch {
    // Ignore storage failures.
  }
  if (currentReduced !== on) {
    currentReduced = on;
    notifyAll();
  } else {
    applyDomAttribute(on);
  }
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => currentReduced,
  );
}
