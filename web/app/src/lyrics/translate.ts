const GOOGLE_TRANSLATE_URL = 'https://translate.googleapis.com/translate_a/single';
const BATCH_CHAR_LIMIT = 1500;
const REQUEST_TIMEOUT_MS = 8000;

async function translateBatch(
  lines: readonly string[],
  targetLang: string,
  signal?: AbortSignal,
): Promise<string[]> {
  if (lines.length === 0) return [];
  const joined = lines.join('\n');
  const url = `${GOOGLE_TRANSLATE_URL}?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(joined)}`;
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Translate failed with HTTP ${response.status}`);
    }
    const data = (await response.json()) as [Array<[string]>?] | unknown;
    const segments = Array.isArray(data) && Array.isArray(data[0]) ? data[0] : [];
    const fullTranslation = segments.map((seg) => (Array.isArray(seg) ? String(seg[0] ?? '') : '')).join('');
    const split = fullTranslation.split('\n');
    return lines.map((orig, index) => (index < split.length && split[index] ? split[index] : orig));
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Translate lyric lines into `targetLang` in conservative URL-safe batches,
 * preserving empty line indices and falling back to the original line if a batch fails.
 */
export async function translateLyricsLines(
  lines: readonly string[],
  targetLang: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const result = [...lines];
  const nonEmpty: Array<{ index: number; text: string }> = [];
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed) nonEmpty.push({ index, text: line });
  });
  if (nonEmpty.length === 0) return result;

  let batch: Array<{ index: number; text: string }> = [];
  let charCount = 0;

  const flush = async () => {
    if (batch.length === 0 || signal?.aborted) return;
    const current = batch;
    batch = [];
    charCount = 0;
    try {
      const translated = await translateBatch(
        current.map((item) => item.text),
        targetLang,
        signal,
      );
      current.forEach((item, i) => {
        result[item.index] = translated[i] ?? item.text;
      });
    } catch {
      if (signal?.aborted) return;
    }
  };

  for (const item of nonEmpty) {
    if (batch.length > 0 && charCount + item.text.length > BATCH_CHAR_LIMIT) {
      await flush();
    }
    batch.push(item);
    charCount += item.text.length;
  }
  await flush();

  return result;
}
