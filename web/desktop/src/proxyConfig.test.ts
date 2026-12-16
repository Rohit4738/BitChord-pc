import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  setProxyMock: vi.fn().mockResolvedValue(undefined),
  storedConfig: {} as Record<string, unknown>,
}));

vi.mock('electron', () => ({
  session: {
    defaultSession: {
      setProxy: state.setProxyMock,
    },
  },
}));

vi.mock('./configStore', () => ({
  configGet: () => state.storedConfig,
  configSet: (patch: Record<string, unknown>) => {
    state.storedConfig = { ...state.storedConfig, ...patch };
  },
}));

import { applyProxySettings, DEFAULT_PROXY_SETTINGS, getProxySettings, sanitizeProxySettings } from './proxyConfig';

describe('proxyConfig', () => {
  beforeEach(() => {
    state.storedConfig = {};
    state.setProxyMock.mockClear();
  });

  it('falls back to safe defaults for invalid or malformed values', () => {
    expect(sanitizeProxySettings(null)).toEqual(DEFAULT_PROXY_SETTINGS);
    expect(
      sanitizeProxySettings({
        mode: 'invalid-mode',
        proxyRules: '  http=127.0.0.1:7890  ',
        pacUrl: 123,
        bypassList: ' localhost, *.local ',
      }),
    ).toEqual({
      mode: 'system',
      proxyRules: 'http=127.0.0.1:7890',
      pacUrl: '',
      bypassList: 'localhost, *.local',
    });
  });

  it('persists and applies fixed_servers and pac_script proxy modes cleanly', async () => {
    const fixed = await applyProxySettings({
      mode: 'fixed_servers',
      proxyRules: 'socks5://127.0.0.1:1080',
      bypassList: 'localhost,127.0.0.1',
    });
    expect(fixed.mode).toBe('fixed_servers');
    expect(state.setProxyMock).toHaveBeenLastCalledWith({
      mode: 'fixed_servers',
      proxyRules: 'socks5://127.0.0.1:1080',
      proxyBypassRules: 'localhost,127.0.0.1',
    });
    expect(getProxySettings()).toEqual(fixed);

    await applyProxySettings({ mode: 'pac_script', pacUrl: 'https://example.com/proxy.pac' });
    expect(state.setProxyMock).toHaveBeenLastCalledWith({
      mode: 'pac_script',
      pacScript: 'https://example.com/proxy.pac',
    });
  });
});
