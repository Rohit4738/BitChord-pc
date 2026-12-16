import { Check, ExternalLink, LogOut, Music2, Radio } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import {
  DEFAULT_LASTFM_ENDPOINT,
  DEFAULT_LISTENBRAINZ_ENDPOINT,
  exchangeLastFmSession,
  fetchLastFmAuthToken,
  useScrobbleSettings,
  validateListenBrainzToken,
} from '@/scrobbling/scrobble';
import { toast } from '@/state/toast';
import { Toggle } from './IntegrationSettings';
import { settingsUi } from './settingsStyles';

export default function ScrobbleSettingsPage() {
  const s = useScrobbleSettings();
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [busyLfm, setBusyLfm] = useState(false);
  const [busyLb, setBusyLb] = useState(false);

  const startLastFmAuth = async () => {
    if (!s.lastFmApiKey.trim() || !s.lastFmApiSecret.trim()) {
      toast('Enter your Last.fm API Key and Secret first');
      return;
    }
    setBusyLfm(true);
    try {
      const token = await fetchLastFmAuthToken(
        s.lastFmEndpoint || DEFAULT_LASTFM_ENDPOINT,
        s.lastFmApiKey.trim(),
        s.lastFmApiSecret.trim(),
      );
      setPendingToken(token);
      const approveUrl = `https://www.last.fm/api/auth/?api_key=${encodeURIComponent(s.lastFmApiKey.trim())}&token=${encodeURIComponent(token)}`;
      window.open(approveUrl, '_blank', 'noopener,noreferrer');
      toast('Approve BitChord in your browser, then click Complete Sign-In');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not start Last.fm auth');
    } finally {
      setBusyLfm(false);
    }
  };

  const completeLastFmAuth = async () => {
    if (!pendingToken) return;
    setBusyLfm(true);
    try {
      const session = await exchangeLastFmSession(
        s.lastFmEndpoint || DEFAULT_LASTFM_ENDPOINT,
        s.lastFmApiKey.trim(),
        s.lastFmApiSecret.trim(),
        pendingToken,
      );
      s.setLastFm({
        lastFmSessionKey: session.key,
        lastFmUsername: session.name,
        lastFmEnabled: true,
      });
      setPendingToken(null);
      toast(`Connected Last.fm as ${session.name}`);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Authorization not confirmed yet');
    } finally {
      setBusyLfm(false);
    }
  };

  const verifyListenBrainz = async () => {
    setBusyLb(true);
    try {
      const res = await validateListenBrainzToken(
        s.listenBrainzEndpoint || DEFAULT_LISTENBRAINZ_ENDPOINT,
        s.listenBrainzToken,
      );
      if (!res.valid) {
        toast('ListenBrainz rejected this token');
        return;
      }
      s.setListenBrainz({
        listenBrainzUsername: res.username ?? 'Connected',
        listenBrainzEnabled: true,
      });
      toast(`Connected ListenBrainz as ${res.username ?? 'user'}`);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'ListenBrainz verification failed');
    } finally {
      setBusyLb(false);
    }
  };

  return (
    <div className={settingsUi.centered}>
      <PageHeader title="Scrobbling" back fallback="/settings/account" />
      <div className={settingsUi.body}>
        {/* Last.fm / Libre.fm */}
        <section className={settingsUi.group}>
          <Toggle
            label="Last.fm / Libre.fm Scrobbling"
            detail={
              s.lastFmUsername
                ? `Connected as ${s.lastFmUsername}`
                : 'Submit Now Playing & completed tracks via AudioScrobbler API v2.'
            }
            icon={<Radio size={18} />}
            checked={s.lastFmEnabled}
            onChange={(on) => s.setLastFm({ lastFmEnabled: on })}
          />
          <div className="flex flex-col gap-3 px-4 py-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="type-caption-1 text-secondary">API Endpoint</span>
                <input
                  type="url"
                  value={s.lastFmEndpoint}
                  onChange={(e) => s.setLastFm({ lastFmEndpoint: e.target.value })}
                  placeholder={DEFAULT_LASTFM_ENDPOINT}
                  className="h-9 rounded-[8px] border border-search-border bg-page px-3 type-subhead text-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-caption-1 text-secondary">API Key</span>
                <input
                  type="text"
                  value={s.lastFmApiKey}
                  onChange={(e) => s.setLastFm({ lastFmApiKey: e.target.value })}
                  placeholder="Your Last.fm API key"
                  className="h-9 rounded-[8px] border border-search-border bg-page px-3 type-subhead text-primary"
                />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="type-caption-1 text-secondary">Shared Secret</span>
                <input
                  type="password"
                  value={s.lastFmApiSecret}
                  onChange={(e) => s.setLastFm({ lastFmApiSecret: e.target.value })}
                  placeholder="Your Last.fm shared secret"
                  className="h-9 rounded-[8px] border border-search-border bg-page px-3 type-subhead text-primary"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {!s.lastFmSessionKey ? (
                <>
                  <button
                    type="button"
                    disabled={busyLfm}
                    onClick={() => void startLastFmAuth()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-key px-3.5 type-caption-1 font-semibold text-white disabled:opacity-50"
                  >
                    <ExternalLink size={13} />
                    <span>Authorize with Last.fm</span>
                  </button>
                  {pendingToken && (
                    <button
                      type="button"
                      disabled={busyLfm}
                      onClick={() => void completeLastFmAuth()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-quinary px-3.5 type-caption-1 font-semibold text-primary hover:bg-quaternary"
                    >
                      <Check size={13} />
                      <span>Complete Sign-In</span>
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={s.disconnectLastFm}
                  className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-quinary px-3.5 type-caption-1 font-medium text-red hover:bg-quaternary"
                >
                  <LogOut size={13} />
                  <span>Disconnect {s.lastFmUsername}</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* ListenBrainz */}
        <section className={`${settingsUi.group} mt-4`}>
          <Toggle
            label="ListenBrainz Scrobbling"
            detail={
              s.listenBrainzUsername
                ? `Connected as ${s.listenBrainzUsername}`
                : 'Open-source scrobbling via ListenBrainz API (also supports Maloja/custom servers).'
            }
            icon={<Music2 size={18} />}
            checked={s.listenBrainzEnabled}
            onChange={(on) => s.setListenBrainz({ listenBrainzEnabled: on })}
          />
          <div className="flex flex-col gap-3 px-4 py-3">
            <label className="flex flex-col gap-1">
              <span className="type-caption-1 text-secondary">Server URL</span>
              <input
                type="url"
                value={s.listenBrainzEndpoint}
                onChange={(e) => s.setListenBrainz({ listenBrainzEndpoint: e.target.value })}
                placeholder={DEFAULT_LISTENBRAINZ_ENDPOINT}
                className="h-9 rounded-[8px] border border-search-border bg-page px-3 type-subhead text-primary"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="type-caption-1 text-secondary">User Token</span>
              <input
                type="password"
                value={s.listenBrainzToken}
                onChange={(e) => s.setListenBrainz({ listenBrainzToken: e.target.value })}
                placeholder="Paste your ListenBrainz User Token"
                className="h-9 rounded-[8px] border border-search-border bg-page px-3 type-subhead text-primary"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busyLb || !s.listenBrainzToken.trim()}
                onClick={() => void verifyListenBrainz()}
                className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-key px-3.5 type-caption-1 font-semibold text-white disabled:opacity-50"
              >
                <Check size={13} />
                <span>Verify & Connect</span>
              </button>
              {s.listenBrainzUsername && (
                <button
                  type="button"
                  onClick={s.disconnectListenBrainz}
                  className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-quinary px-3.5 type-caption-1 font-medium text-red hover:bg-quaternary"
                >
                  <LogOut size={13} />
                  <span>Disconnect {s.listenBrainzUsername}</span>
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
