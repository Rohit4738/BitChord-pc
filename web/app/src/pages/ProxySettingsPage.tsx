import { Globe, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Select } from '@/components/Select';
import { desktop, type ProxyMode, type ProxySettings } from '@/desktop';
import { toast } from '@/state/toast';
import { settingsUi } from './settingsStyles';

const MODES: { value: ProxyMode; label: string }[] = [
  { value: 'system', label: 'System Proxy (OS Default)' },
  { value: 'direct', label: 'Direct (No Proxy)' },
  { value: 'fixed_servers', label: 'Manual Proxy Server' },
  { value: 'pac_script', label: 'PAC Script URL' },
];

export default function ProxySettingsPage() {
  const [form, setForm] = useState<ProxySettings>({
    mode: 'system',
    proxyRules: '',
    pacUrl: '',
    bypassList: 'localhost,127.0.0.1,<local>',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void desktop?.network?.getProxy().then((saved) => {
      if (saved) setForm(saved);
    });
  }, []);

  const handleSave = async () => {
    if (!desktop?.network) return;
    setSaving(true);
    try {
      const updated = await desktop.network.setProxy(form);
      setForm(updated);
      toast('Network proxy settings applied');
    } catch {
      toast('Could not apply proxy configuration');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={settingsUi.centered}>
      <PageHeader title="Network & Proxy" back fallback="/settings" />
      <div className={settingsUi.body}>
        <section className={settingsUi.group}>
          <label className={settingsUi.controlRow}>
            <span className={settingsUi.rowIcon} aria-hidden="true">
              <Globe size={18} />
            </span>
            <span className={settingsUi.rowLabel}>Proxy Mode</span>
            <Select
              label="Proxy Mode"
              value={form.mode}
              options={MODES}
              onChange={(mode) => setForm((f) => ({ ...f, mode }))}
            />
          </label>

          {form.mode === 'fixed_servers' && (
            <div className="flex flex-col gap-3 px-4 py-3">
              <label className="flex flex-col gap-1">
                <span className="type-caption-1 text-secondary">Proxy URI / Rules (e.g. socks5://127.0.0.1:1080 or http=127.0.0.1:8080)</span>
                <input
                  type="text"
                  value={form.proxyRules}
                  onChange={(e) => setForm((f) => ({ ...f, proxyRules: e.target.value }))}
                  placeholder="socks5://127.0.0.1:1080"
                  className="h-9 rounded-[8px] border border-search-border bg-page px-3 type-subhead text-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-caption-1 text-secondary">Bypass Hosts</span>
                <input
                  type="text"
                  value={form.bypassList}
                  onChange={(e) => setForm((f) => ({ ...f, bypassList: e.target.value }))}
                  placeholder="localhost,127.0.0.1,<local>"
                  className="h-9 rounded-[8px] border border-search-border bg-page px-3 type-subhead text-primary"
                />
              </label>
            </div>
          )}

          {form.mode === 'pac_script' && (
            <div className="flex flex-col gap-1 px-4 py-3">
              <span className="type-caption-1 text-secondary">PAC Script URL</span>
              <input
                type="url"
                value={form.pacUrl}
                onChange={(e) => setForm((f) => ({ ...f, pacUrl: e.target.value }))}
                placeholder="https://example.com/proxy.pac"
                className="h-9 rounded-[8px] border border-search-border bg-page px-3 type-subhead text-primary"
              />
            </div>
          )}

          <div className="flex justify-end px-4 py-3">
            <button
              type="button"
              disabled={saving || !desktop?.network}
              onClick={() => void handleSave()}
              className="inline-flex h-9 items-center gap-2 rounded-pill bg-key px-4 type-subhead font-semibold text-white disabled:opacity-45"
            >
              <Save size={14} />
              <span>{saving ? 'Applying…' : 'Save & Apply'}</span>
            </button>
          </div>
        </section>

        <p className={settingsUi.footer}>
          Applies immediately to all audio streams, YouTube requests, addons, lyrics providers, and Listen Together connections in the desktop app.
        </p>
      </div>
    </div>
  );
}
