import { session, type ProxyConfig as ElectronProxyConfig } from 'electron';
import { configGet, configSet } from './configStore';

export type ProxyMode = 'system' | 'direct' | 'fixed_servers' | 'pac_script';

export interface ProxySettings {
  mode: ProxyMode;
  proxyRules: string;
  pacUrl: string;
  bypassList: string;
}

export const DEFAULT_PROXY_SETTINGS: ProxySettings = {
  mode: 'system',
  proxyRules: '',
  pacUrl: '',
  bypassList: 'localhost,127.0.0.1,<local>',
};

export function sanitizeProxySettings(raw: unknown): ProxySettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PROXY_SETTINGS };
  const r = raw as Partial<ProxySettings>;
  const mode: ProxyMode =
    r.mode === 'direct' || r.mode === 'fixed_servers' || r.mode === 'pac_script' || r.mode === 'system'
      ? r.mode
      : 'system';
  return {
    mode,
    proxyRules: typeof r.proxyRules === 'string' ? r.proxyRules.trim() : '',
    pacUrl: typeof r.pacUrl === 'string' ? r.pacUrl.trim() : '',
    bypassList: typeof r.bypassList === 'string' ? r.bypassList.trim() : DEFAULT_PROXY_SETTINGS.bypassList,
  };
}

export function getProxySettings(): ProxySettings {
  return sanitizeProxySettings(configGet().proxySettings);
}

export async function applyProxySettings(raw: unknown): Promise<ProxySettings> {
  const settings = sanitizeProxySettings(raw);
  configSet({ proxySettings: settings });
  const cfg: ElectronProxyConfig =
    settings.mode === 'direct'
      ? { mode: 'direct' }
      : settings.mode === 'fixed_servers' && settings.proxyRules
        ? {
            mode: 'fixed_servers',
            proxyRules: settings.proxyRules,
            proxyBypassRules: settings.bypassList || undefined,
          }
        : settings.mode === 'pac_script' && settings.pacUrl
          ? { mode: 'pac_script', pacScript: settings.pacUrl }
          : { mode: 'system' };

  await session.defaultSession.setProxy(cfg);
  return settings;
}
