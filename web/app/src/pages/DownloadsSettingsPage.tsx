import { Download, Folder, FolderOpen } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { desktop } from '@/desktop';
import { setDownloadSettings, useDownloadSettings, useDownloads, type DownloadQuality } from '@/playback/download';
import { Select } from '@/components/Select';
import { LinkRow } from './SettingsPage';
import { settingsUi } from './settingsStyles';

const QUALITIES = [
  { value: 'auto', label: 'Auto' },
  { value: 'high', label: 'High (YouTube)' },
  { value: 'lossless', label: 'Lossless (addons)' },
];

/** Downloads: which copy a saved song is. */
export default function DownloadsSettingsPage() {
  const quality = useDownloadSettings((s) => s.quality);
  const downloadedCount = useDownloads((s) => s.items.length);

  return (
    <div className={settingsUi.centered}>
      <PageHeader title="Downloads" back fallback="/settings" />
      <div className={settingsUi.body}>
        <section className={settingsUi.group}>
          <label className={settingsUi.controlRow}>
            <span className={settingsUi.rowIcon} aria-hidden="true">
              <Download size={18} />
            </span>
            <span className={settingsUi.rowLabel}>Download Quality</span>
            <Select label="Download Quality" value={quality} options={QUALITIES} onChange={(value) => setDownloadSettings({ quality: value as DownloadQuality })} />
          </label>
          <LinkRow
            to="/library/downloads"
            icon={<Download size={18} className="text-secondary" />}
            title="Offline Downloads"
            value={`${downloadedCount} saved`}
          />
          <LinkRow
            to="/library/local"
            icon={<Folder size={18} className="text-secondary" />}
            title="Local Music Folders"
            value="PC library"
          />
          {desktop?.downloads && (
            <button
              type="button"
              onClick={() => void desktop?.downloads?.reveal(null)}
              className={settingsUi.controlRow + ' w-full text-left hover:bg-quinary'}
            >
              <span className={settingsUi.rowIcon} aria-hidden="true">
                <FolderOpen size={18} />
              </span>
              <span className={settingsUi.rowLabel}>Open Downloads Folder</span>
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
