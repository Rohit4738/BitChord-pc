import { useAudioDsp } from '@/playback/audioDsp';
import { EQUALIZER_PRESETS, matchEqualizerPreset, type EqualizerPresetId } from '@/playback/equalizerCurve';
import { loadAllBuckets, replaceAllBuckets, type StoredBucket } from './listeningStats';

export const BACKUP_APP_TAG = 'bitchord';
export const BACKUP_SCHEMA_VERSION = 1;

export type PrefType = 'boolean' | 'int' | 'long' | 'float' | 'string' | 'string_set';

export interface PrefValue {
  type: PrefType;
  value?: string | null;
  values?: string[];
}

export interface BackupFile {
  app: string;
  version: number;
  versionName: string;
  exportedAt: string;
  settings: Record<string, PrefValue>;
  listening: StoredBucket[];
}

export interface BackupSummary {
  months: number;
  settings: number;
  from: string;
  at: string;
}

const boolPref = (v: boolean): PrefValue => ({ type: 'boolean', value: String(v) });
const intPref = (v: number): PrefValue => ({ type: 'int', value: String(Math.round(v)) });
const floatPref = (v: number): PrefValue => ({ type: 'float', value: String(v) });
const strPref = (v: string): PrefValue => ({ type: 'string', value: v });

export function collectExportSettings(): Record<string, PrefValue> {
  const dsp = useAudioDsp.getState();
  const eq = dsp.equalizer;
  const out: Record<string, PrefValue> = {
    'eq.enabled': boolPref(eq.enabled),
    'eq.preset': strPref(eq.preset),
    'eq.bands': strPref(eq.bandsDb.join(',')),
    'eq.toneX': intPref(eq.toneX),
    'eq.toneY': intPref(eq.toneY),
    'eq.toneCharacter': strPref(eq.toneCharacter),
    'dsp.balance': floatPref(dsp.balance),
    'dsp.speed': floatPref(dsp.speed),
    'dsp.loudnessNorm': boolPref(dsp.loudnessNorm),
    'dsp.skipSilence': boolPref(dsp.skipSilence),
  };

  if (typeof localStorage !== 'undefined') {
    const histRaw = localStorage.getItem('bitchord:history');
    if (histRaw) {
      try {
        const parsed = JSON.parse(histRaw) as { state?: { share?: boolean } };
        if (typeof parsed.state?.share === 'boolean') {
          out['history.share'] = boolPref(parsed.state.share);
        }
      } catch {
        // Ignore malformed local state.
      }
    }
    for (const key of [
      'bitchord:theme',
      'bitchord:fs-panel',
      'bitchord:fs-theme',
      'bitchord:player',
      'bitchord:lyrics-settings',
      'bitchord:home-prefs',
    ]) {
      const raw = localStorage.getItem(key);
      if (raw !== null) out[`pc.${key}`] = strPref(raw);
    }
  }
  return out;
}

export function applyImportedSettings(settings: Record<string, PrefValue>): number {
  let count = 0;
  const dsp = useAudioDsp.getState();
  const nextDsp = { ...dsp, equalizer: { ...dsp.equalizer, bandsDb: [...dsp.equalizer.bandsDb] as typeof dsp.equalizer.bandsDb } };
  let dspChanged = false;

  const readBool = (pv?: PrefValue) => (pv?.type === 'boolean' ? pv.value === 'true' : null);
  const readNum = (pv?: PrefValue) => {
    if (!pv?.value) return null;
    const n = Number(pv.value);
    return Number.isFinite(n) ? n : null;
  };

  const eqEnabled = readBool(settings['eq.enabled']);
  if (eqEnabled !== null) {
    nextDsp.equalizer.enabled = eqEnabled;
    dspChanged = true;
    count++;
  }
  const eqBands = settings['eq.bands']?.value;
  if (eqBands) {
    const parsed = eqBands.split(',').map((s) => Number(s.trim()));
    if (parsed.length === 7 && parsed.every((n) => Number.isFinite(n))) {
      nextDsp.equalizer.bandsDb = parsed as [number, number, number, number, number, number, number];
      nextDsp.equalizer.preset = matchEqualizerPreset(nextDsp.equalizer.bandsDb);
      dspChanged = true;
      count++;
    }
  }
  const eqPreset = settings['eq.preset']?.value;
  if (eqPreset && (eqPreset === 'CUSTOM' || EQUALIZER_PRESETS.some((p) => p.id === eqPreset))) {
    nextDsp.equalizer.preset = eqPreset as EqualizerPresetId;
    dspChanged = true;
    count++;
  }
  const toneX = readNum(settings['eq.toneX']);
  if (toneX !== null) {
    nextDsp.equalizer.toneX = toneX;
    dspChanged = true;
    count++;
  }
  const toneY = readNum(settings['eq.toneY']);
  if (toneY !== null) {
    nextDsp.equalizer.toneY = toneY;
    dspChanged = true;
    count++;
  }
  const toneChar = settings['eq.toneCharacter']?.value;
  if (toneChar === 'focused' || toneChar === 'broad') {
    nextDsp.equalizer.toneCharacter = toneChar;
    dspChanged = true;
    count++;
  }
  const balance = readNum(settings['dsp.balance']);
  if (balance !== null) {
    nextDsp.balance = balance;
    dspChanged = true;
    count++;
  }
  const speed = readNum(settings['dsp.speed']);
  if (speed !== null) {
    nextDsp.speed = speed;
    dspChanged = true;
    count++;
  }
  const loudness = readBool(settings['dsp.loudnessNorm']);
  if (loudness !== null) {
    nextDsp.loudnessNorm = loudness;
    dspChanged = true;
    count++;
  }
  const skipSilence = readBool(settings['dsp.skipSilence']);
  if (skipSilence !== null) {
    nextDsp.skipSilence = skipSilence;
    dspChanged = true;
    count++;
  }

  if (dspChanged) dsp.replaceSettings(nextDsp);

  const shareHistory = readBool(settings['history.share']);
  if (shareHistory !== null) {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('bitchord:history', JSON.stringify({ state: { share: shareHistory }, version: 1 }));
    }
    if (typeof window !== 'undefined') {
      void import('@/playback/historyReporting').then((m) => m.useHistorySettings.getState().setShare(shareHistory));
    }
    count++;
  }

  if (typeof localStorage !== 'undefined') {
    for (const [key, pv] of Object.entries(settings)) {
      if (key.startsWith('pc.') && typeof pv.value === 'string') {
        localStorage.setItem(key.slice(3), pv.value);
        count++;
      }
    }
  }

  return count;
}

export async function exportBackupJson(versionName = 'pc'): Promise<{ json: string; summary: BackupSummary }> {
  const listening = await loadAllBuckets();
  const settings = collectExportSettings();
  const exportedAt = new Date().toISOString();
  const file: BackupFile = {
    app: BACKUP_APP_TAG,
    version: BACKUP_SCHEMA_VERSION,
    versionName,
    exportedAt,
    settings,
    listening,
  };
  return {
    json: JSON.stringify(file, null, 2),
    summary: {
      months: listening.length,
      settings: Object.keys(settings).length,
      from: versionName,
      at: exportedAt,
    },
  };
}

export async function importBackupJson(rawText: string): Promise<BackupSummary> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("That file doesn't look like a valid BitChord JSON backup.");
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error("That file doesn't look like a valid BitChord backup.");
  }
  const file = parsed as Partial<BackupFile>;
  if (file.app !== BACKUP_APP_TAG) {
    throw new Error('That backup is from another app.');
  }
  if (typeof file.version !== 'number' || file.version > BACKUP_SCHEMA_VERSION) {
    throw new Error('That backup was written by a newer version of BitChord.');
  }

  const buckets = Array.isArray(file.listening) ? file.listening : [];
  await replaceAllBuckets(buckets);
  const applied = file.settings && typeof file.settings === 'object' ? applyImportedSettings(file.settings) : 0;

  return {
    months: buckets.length,
    settings: applied,
    from: file.versionName || 'BitChord',
    at: file.exportedAt || new Date().toISOString(),
  };
}
