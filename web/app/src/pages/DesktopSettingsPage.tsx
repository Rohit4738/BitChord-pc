import { useEffect, useState } from 'react';
import { Cpu, Keyboard, Monitor, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { desktop, useDesktopSettings, useSetDesktopSettings, type DesktopMemoryStats } from '@/desktop';
import { toast } from '@/state/toast';
import { Toggle } from './IntegrationSettings';
import { settingsUi } from './settingsStyles';

/** Desktop app window, media-key, and low-RAM behaviour. */
export default function DesktopSettingsPage() {
  const settings = useDesktopSettings();
  const set = useSetDesktopSettings();
  const mac = desktop?.platform === 'darwin';
  const [mem, setMem] = useState<DesktopMemoryStats | null>(null);
  const [trimming, setTrimming] = useState(false);

  useEffect(() => {
    let alive = true;
    const read = () => {
      void desktop?.memory?.stats().then((st) => {
        if (alive && st) setMem(st);
      });
    };
    read();
    const id = window.setInterval(read, 5000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  const trimNow = async () => {
    if (!desktop?.memory) return;
    setTrimming(true);
    try {
      const next = await desktop.memory.trim();
      if (next) setMem(next);
      toast(`Released unused caches (${next?.totalWorkingSetMb ?? 0} MB in use)`);
    } finally {
      setTrimming(false);
    }
  };

  return (
    <div className={settingsUi.centered}>
      <PageHeader title="Desktop" back fallback="/settings" />
      <div className={settingsUi.body}>
        <section className={settingsUi.group}>
          <Toggle
            label={mac ? 'Keep in Menu Bar When Closed' : 'Keep in System Tray When Closed'}
            detail={
              mac
                ? 'Closing the window keeps the music playing. Quit from the menu bar icon or with ⌘Q.'
                : 'Closing the window keeps the music playing. Quit from the tray icon.'
            }
            icon={<Monitor size={18} />}
            checked={settings.data?.closeToTray ?? true}
            onChange={(on) => set.mutate({ closeToTray: on })}
          />
          <Toggle
            label="Global Media Keys"
            detail="Use hardware Play/Pause, Next, Previous, and Stop keys even when BitChord is in the background."
            icon={<Keyboard size={18} />}
            checked={settings.data?.globalMediaKeys ?? true}
            onChange={(on) => set.mutate({ globalMediaKeys: on })}
          />
        </section>

        <h2 className={settingsUi.sectionHeader}>Performance & RAM</h2>
        <section className={settingsUi.group}>
          <Toggle
            label="Eco Memory Mode"
            detail="Automatically flushes decoded cover caches and trims RAM when minimized or unfocused."
            icon={<Sparkles size={18} />}
            checked={settings.data?.ecoMemory ?? true}
            onChange={(on) => set.mutate({ ecoMemory: on })}
          />
          <div className={settingsUi.row}>
            <span className={settingsUi.rowIcon} aria-hidden="true">
              <Cpu size={18} />
            </span>
            <span className={settingsUi.rowText}>
              <span>Active RAM Usage</span>
              <span className={settingsUi.rowDetail}>
                {mem ? `${mem.totalWorkingSetMb.toFixed(1)} MB across ${mem.processCount} processes` : 'Measuring…'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void trimNow()}
              disabled={trimming}
              className={settingsUi.inlineButton}
            >
              {trimming ? 'Trimming…' : 'Free Unused RAM'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
