import { FolderOpen, HardDrive, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PageHeader } from '@/components/PageHeader';
import { desktop, type StorageBreakdown } from '@/desktop';
import { toast } from '@/state/toast';
import { settingsUi } from './settingsStyles';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function StorageSettingsPage() {
  const [stats, setStats] = useState<StorageBreakdown | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const load = () => {
    void desktop?.storage?.stats().then(setStats);
  };

  useEffect(() => {
    load();
  }, []);

  const handleClear = async () => {
    setConfirmClear(false);
    const updated = await desktop?.storage?.clearCache();
    if (updated) setStats(updated);
    toast('Cleared temporary caches and lyrics cache');
  };

  return (
    <div className={settingsUi.centered}>
      <PageHeader title="Storage & Cache" back fallback="/settings" />
      <div className={settingsUi.body}>
        <section className={settingsUi.group}>
          <div className={settingsUi.controlRow}>
            <span className={settingsUi.rowIcon} aria-hidden="true">
              <HardDrive size={18} />
            </span>
            <span className={settingsUi.rowLabel}>Total App Storage</span>
            <span className={settingsUi.value}>{stats ? formatBytes(stats.totalBytes) : '…'}</span>
          </div>
          <div className={settingsUi.controlRow}>
            <span className={settingsUi.rowLabel}>Offline Downloaded Tracks</span>
            <span className={settingsUi.value}>{stats ? formatBytes(stats.downloadsBytes) : '—'}</span>
          </div>
          <div className={settingsUi.controlRow}>
            <span className={settingsUi.rowLabel}>Local Cover Thumbnails</span>
            <span className={settingsUi.value}>{stats ? formatBytes(stats.thumbnailsBytes) : '—'}</span>
          </div>
          <div className={settingsUi.controlRow}>
            <span className={settingsUi.rowLabel}>Lyrics & App Cache</span>
            <span className={settingsUi.value}>
              {stats ? formatBytes(stats.cacheBytes + stats.lyricsBytes + stats.httpCacheBytes) : '—'}
            </span>
          </div>
          {desktop?.downloads && (
            <button
              type="button"
              onClick={() => void desktop?.downloads?.reveal(null)}
              className={settingsUi.controlRow + ' w-full text-left hover:bg-quinary'}
            >
              <span className={settingsUi.rowIcon} aria-hidden="true">
                <FolderOpen size={18} />
              </span>
              <span className={settingsUi.rowLabel}>Open Data Folder</span>
            </button>
          )}
          {desktop?.storage && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className={settingsUi.controlRow + ' w-full text-left text-red hover:bg-quinary'}
            >
              <span className={settingsUi.rowIcon} aria-hidden="true">
                <Trash2 size={18} />
              </span>
              <span className={settingsUi.rowLabel}>Clear Temporary Caches</span>
            </button>
          )}
        </section>

        <p className={settingsUi.footer}>
          Clearing temporary caches frees space used by Chromium HTTP cache, artwork thumbnails cache, and temporary lyrics without touching your downloaded offline songs or Replay history.
        </p>
      </div>

      {confirmClear && (
        <ConfirmDialog
          title="Clear temporary caches?"
          confirmLabel="Clear Cache"
          onConfirm={() => void handleClear()}
          onCancel={() => setConfirmClear(false)}
        >
          Temporary HTTP and lyrics caches will be cleared. Your saved Downloads, Local Music folders, and Replay stats stay safe.
        </ConfirmDialog>
      )}
    </div>
  );
}
