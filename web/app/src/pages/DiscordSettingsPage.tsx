import { RefreshCw, Radio } from 'lucide-react';
import { config } from '@/config';
import { desktop } from '@/desktop';
import { useDiscord } from '@/extension/useDiscord';
import { useDesktopDiscordState } from '@/playback/discordPresence';
import { PageHeader } from '@/components/PageHeader';
import { DiscordIntegration, DiscordSettings, Toggle } from './IntegrationSettings';
import { settingsUi } from './settingsStyles';

/** Discord rich presence: Native PC Desktop IPC (zero-login) + optional token gateway. */
export default function DiscordSettingsPage() {
  const status = useDiscord();
  const rpc = useDesktopDiscordState();
  const gatewayActive = status.state === 'ready' && status.discord.connected;
  const localActive = Boolean(rpc?.enabled);

  return (
    <div className={settingsUi.centered}>
      <PageHeader title="Discord" back fallback="/settings" />
      <div className={settingsUi.body}>
        {desktop?.discord && (
          <>
            <h2 className={settingsUi.sectionHeader}>Desktop App (Local IPC)</h2>
            <section className={settingsUi.group}>
              <Toggle
                label="Show Listening Activity in Discord App"
                detail="Displays the song name, cover art, active part (Intro / Verse / Best Part), and live song session time directly in Discord."
                icon={<Radio size={18} />}
                checked={rpc?.enabled ?? true}
                onChange={(on) => void desktop?.discord?.setEnabled(on)}
              />
              <div className={settingsUi.integrationPlain}>
                <span className={settingsUi.integrationName}>IPC Status</span>
                <span className={settingsUi.value}>
                  <span>
                    {!rpc?.enabled
                      ? 'Disabled'
                      : rpc.connected
                        ? `Connected${rpc.user ? ` (${rpc.user.globalName ?? rpc.user.username})` : ''}`
                        : rpc.connecting
                          ? 'Looking for Discord app…'
                          : 'Waiting for Discord desktop app'}
                  </span>
                  {rpc?.enabled && !rpc.connected && (
                    <button
                      type="button"
                      className={settingsUi.inlineButton}
                      onClick={() => void desktop?.discord?.reconnect()}
                    >
                      <RefreshCw size={12} className="mr-1 inline" />
                      Retry
                    </button>
                  )}
                </span>
              </div>
            </section>
          </>
        )}

        <h2 className={settingsUi.sectionHeader}>{desktop?.discord ? 'Legacy Web Account (Optional)' : 'Account'}</h2>
        <section className={settingsUi.group}>
          <div className={settingsUi.integrationPlain}>
            <span className={settingsUi.integrationName}>Account</span>
            <DiscordIntegration />
          </div>
        </section>
        {status.state === 'ready' && !status.discord.connected && (
          <p className={settingsUi.footer}>
            {config.desktop
              ? 'Only needed if you don’t run the Discord desktop app (opens discord.com in a window).'
              : 'Connect opens a page from the extension that reads your Discord session from a discord.com tab. The web player never sees it.'}
          </p>
        )}

        {(localActive || gatewayActive) && (
          <>
            <h2 className={settingsUi.sectionHeader}>Presence</h2>
            <DiscordSettings />
          </>
        )}
      </div>
    </div>
  );
}
