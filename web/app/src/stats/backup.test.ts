import { beforeEach, describe, expect, it } from 'vitest';
import { useAudioDsp } from '@/playback/audioDsp';
import { DEFAULT_EQUALIZER } from '@/playback/equalizerCurve';
import { exportBackupJson, importBackupJson } from './backup';
import { applyListeningSample, emptyBucket, loadAllBuckets, replaceAllBuckets } from './listeningStats';

describe('backup', () => {
  beforeEach(async () => {
    await replaceAllBuckets([]);
    useAudioDsp.getState().replaceSettings({
      equalizer: { ...DEFAULT_EQUALIZER, bandsDb: [...DEFAULT_EQUALIZER.bandsDb] },
      balance: 0,
      speed: 1,
      loudnessNorm: false,
      skipSilence: false,
      outputDeviceId: 'default',
    });
  });

  it('round-trips Android-compatible BackupFile schema with settings and listening buckets', async () => {
    useAudioDsp.getState().setEqEnabled(true);
    useAudioDsp.getState().setEqPreset('ELECTRONIC');
    useAudioDsp.getState().setSpeed(1.25);

    const bucket = emptyBucket('2026-12');
    applyListeningSample(bucket, { videoId: 'v1', title: 'Midnight', artist: 'M83' }, 4_000, true, new Date(2026, 11, 5, 19));
    await replaceAllBuckets([bucket]);

    const { json, summary } = await exportBackupJson('1.11-pc');
    expect(summary.months).toBe(1);
    const parsed = JSON.parse(json) as { app: string; version: number; listening: unknown[] };
    expect(parsed.app).toBe('bitchord');
    expect(parsed.version).toBe(1);

    // Wipe state then import back
    await replaceAllBuckets([]);
    useAudioDsp.getState().setEqEnabled(false);
    useAudioDsp.getState().setSpeed(1);

    const restored = await importBackupJson(json);
    expect(restored.months).toBe(1);
    expect(useAudioDsp.getState().equalizer.enabled).toBe(true);
    expect(useAudioDsp.getState().equalizer.preset).toBe('ELECTRONIC');
    expect(useAudioDsp.getState().speed).toBe(1.25);
    const loadedBuckets = await loadAllBuckets();
    expect(loadedBuckets).toHaveLength(1);
    expect(loadedBuckets[0]?.tracks[0]?.id).toBe('v1');
  });

  it('rejects backups from another app or invalid JSON', async () => {
    await expect(importBackupJson('not json')).rejects.toThrow(/JSON/i);
    await expect(importBackupJson(JSON.stringify({ app: 'spotify', version: 1 }))).rejects.toThrow(/another app/i);
    await expect(importBackupJson(JSON.stringify({ app: 'bitchord', version: 99 }))).rejects.toThrow(/newer version/i);
  });
});
