import { BarChart3, Download, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PageHeader } from '@/components/PageHeader';
import { toast } from '@/state/toast';
import { exportBackupJson, importBackupJson } from '@/stats/backup';
import { loadAllBuckets, replaceAllBuckets, summarizeListeningBuckets } from '@/stats/listeningStats';
import { formatListeningDuration, triggerBlobDownload } from '@/stats/replayPoster';
import { LinkRow } from './SettingsPage';
import { settingsUi } from './settingsStyles';

export default function DataSettingsPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [months, setMonths] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [totalPlays, setTotalPlays] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);

  const refreshStats = () => {
    void loadAllBuckets().then((buckets) => {
      setMonths(buckets.length);
      const summary = summarizeListeningBuckets(buckets, 'all');
      setTotalMs(summary.totalMs);
      setTotalPlays(summary.totalPlays);
    });
  };

  useEffect(() => {
    refreshStats();
  }, []);

  const handleExport = async () => {
    try {
      const { json, summary } = await exportBackupJson('1.11-pc');
      const blob = new Blob([json], { type: 'application/json' });
      const date = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(blob, `bitchord-backup-${date}.bitchord.json`);
      toast(`Exported backup (${summary.months} months, ${summary.settings} settings)`);
    } catch {
      toast('Backup export failed');
    }
  };

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const summary = await importBackupJson(text);
      refreshStats();
      toast(`Restored ${summary.months} months & ${summary.settings} settings from ${summary.from}`);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Backup import failed');
    }
  };

  const handleClear = async () => {
    await replaceAllBuckets([]);
    refreshStats();
    setConfirmClear(false);
    toast('Cleared Replay listening history');
  };

  return (
    <div className={settingsUi.centered}>
      <PageHeader title="Backup & Replay Data" back fallback="/settings" />
      <div className={settingsUi.body}>
        <section className={settingsUi.group}>
          <LinkRow
            to="/replay"
            icon={<BarChart3 size={18} className="text-secondary" />}
            title="View Replay"
            value={totalMs > 0 ? `${formatListeningDuration(totalMs)} · ${totalPlays} plays` : 'No history yet'}
          />
          <button
            type="button"
            onClick={() => void handleExport()}
            className={settingsUi.controlRow + ' w-full text-left hover:bg-quinary'}
          >
            <span className={settingsUi.rowIcon} aria-hidden="true">
              <Download size={18} />
            </span>
            <span className={settingsUi.rowLabel}>Export BitChord Backup (.bitchord.json)</span>
            <span className={settingsUi.value}>{months} mo</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={settingsUi.controlRow + ' w-full text-left hover:bg-quinary'}
          >
            <span className={settingsUi.rowIcon} aria-hidden="true">
              <Upload size={18} />
            </span>
            <span className={settingsUi.rowLabel}>Import Backup (Android or PC)</span>
            <span className={settingsUi.value}>Browse…</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.bitchord.json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImport(f);
              e.currentTarget.value = '';
            }}
          />
          <button
            type="button"
            disabled={months === 0 && totalMs === 0}
            onClick={() => setConfirmClear(true)}
            className={settingsUi.controlRow + ' w-full text-left text-red hover:bg-quinary disabled:opacity-40'}
          >
            <span className={settingsUi.rowIcon} aria-hidden="true">
              <Trash2 size={18} />
            </span>
            <span className={settingsUi.rowLabel}>Clear Replay Listening History</span>
          </button>
        </section>

        <p className={settingsUi.footer}>
          Your listening stats stay local to this PC and are stored in the same `.bitchord.json` format used by BitChord on
          Android, so you can move your Replay history and settings between your phone and computer anytime.
        </p>
      </div>

      {confirmClear && (
        <ConfirmDialog
          title="Clear Replay history?"
          confirmLabel="Clear History"
          onConfirm={() => void handleClear()}
          onCancel={() => setConfirmClear(false)}
        >
          This removes all locally recorded listening stats and streaks on this PC. Export a backup first if you want a copy.
        </ConfirmDialog>
      )}
    </div>
  );
}
