// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

const ORIGINAL_MATCH_MEDIA = window.matchMedia;

afterEach(() => {
  vi.resetModules();
  localStorage.clear();
  delete (window as { bitchordDesktop?: unknown }).bitchordDesktop;
  window.matchMedia = ORIGINAL_MATCH_MEDIA;
  delete document.documentElement.dataset.reducedMotion;
});

describe('reducedMotion', () => {
  it('keeps animations enabled on desktop even when OS prefers-reduced-motion is true', async () => {
    (window as { bitchordDesktop?: unknown }).bitchordDesktop = {};
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: /prefers-reduced-motion/i.test(query),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    const mod = await import('./reducedMotion');
    expect(mod.getReducedMotion()).toBe(false);
    expect(document.documentElement.dataset.reducedMotion).toBe('false');
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(false);

    const listener = vi.fn();
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', listener);

    mod.setReducedMotion(true);
    expect(mod.getReducedMotion()).toBe(true);
    expect(document.documentElement.dataset.reducedMotion).toBe('true');
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
