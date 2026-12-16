import { afterEach, describe, expect, it, vi } from 'vitest';
import { translateLyricsLines } from './translate';

describe('translateLyricsLines', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('preserves empty lines and aligns translated non-empty lines', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [[['Hola mundo\n', 'Hello world\n'], ['Buenos días', 'Good morning']]],
    });
    vi.stubGlobal('fetch', fetchMock);

    const out = await translateLyricsLines(['Hello world', '', 'Good morning'], 'es');
    expect(out).toEqual(['Hola mundo', '', 'Buenos días']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('tl=es');
  });

  it('splits large payloads across multiple batches and falls back cleanly on error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [[['Primero']]],
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
      });
    vi.stubGlobal('fetch', fetchMock);

    const longA = 'a'.repeat(900);
    const longB = 'b'.repeat(900);
    const out = await translateLyricsLines([longA, longB], 'fr');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(out).toEqual(['Primero', longB]);
  });
});
