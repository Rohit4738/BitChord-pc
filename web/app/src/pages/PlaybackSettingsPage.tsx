import { AudioLines, AudioWaveform, FastForward, Gauge, ListMusic, RefreshCw, Scissors, Sliders, Speaker, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { CROSSFADE_CHOICES, usePlayer } from '@/state/player';
import { AUTOMIX_BARS } from '@/playback/automix/choices';
import { listAudioOutputDevices, MAX_SPEED, MIN_SPEED, useAudioDsp, type AudioOutputDevice } from '@/playback/audioDsp';
import { EQUALIZER_PRESETS } from '@/playback/equalizerCurve';
import { useTurnOnAutomix } from '@/shell/AutomixWarning';
import { Select } from '@/components/Select';
import { LinkRow } from './SettingsPage';
import { Toggle } from './IntegrationSettings';
import { settingsUi } from './settingsStyles';

const SPEED_PILLS = [0.75, 1.0, 1.25, 1.5, 2.0] as const;

/** Playback settings: equalizer, speed, output device, crossfade, automix, nerd stats. */
export default function PlaybackSettingsPage() {
  const autoplay = usePlayer((s) => s.autoplay);
  const crossfadeSec = usePlayer((s) => s.crossfadeSec);
  const automix = usePlayer((s) => s.automix);
  const automixBars = usePlayer((s) => s.automixBars);
  const showNerdStats = usePlayer((s) => s.showNerdStats);
  const { setAutoplay, setCrossfade, setAutomixBars, setShowNerdStats } = usePlayer.getState();
  const automixWarning = useTurnOnAutomix();

  const equalizer = useAudioDsp((s) => s.equalizer);
  const speed = useAudioDsp((s) => s.speed);
  const loudnessNorm = useAudioDsp((s) => s.loudnessNorm);
  const skipSilence = useAudioDsp((s) => s.skipSilence);
  const outputDeviceId = useAudioDsp((s) => s.outputDeviceId);
  const { setSpeed, setLoudnessNorm, setSkipSilence, setOutputDeviceId } = useAudioDsp.getState();

  const [outputs, setOutputs] = useState<AudioOutputDevice[]>([{ deviceId: 'default', label: 'System Default Output' }]);

  const refreshOutputs = () => {
    void listAudioOutputDevices().then(setOutputs);
  };

  useEffect(() => {
    refreshOutputs();
    const media = navigator.mediaDevices;
    if (!media?.addEventListener) return;
    media.addEventListener('devicechange', refreshOutputs);
    return () => media.removeEventListener('devicechange', refreshOutputs);
  }, []);

  const eqLabel = !equalizer.enabled
    ? 'Off'
    : `${equalizer.preset === 'CUSTOM' ? 'Custom' : (EQUALIZER_PRESETS.find((p) => p.id === equalizer.preset)?.label ?? 'Custom')}${equalizer.toneX || equalizer.toneY ? ' · Tone' : ''}`;

  return (
    <div className={settingsUi.centered}>
      <PageHeader title="Playback" back fallback="/settings" />
      <div className={settingsUi.body}>
        <section className={settingsUi.group}>
          <LinkRow
            to="/settings/equalizer"
            icon={<Sliders size={18} className="text-secondary" />}
            title="Equalizer & Tone"
            value={eqLabel}
          />
          <Toggle
            label="Loudness Normalization"
            detail="Balance track volume automatically across albums and playlists."
            icon={<Volume2 size={18} />}
            checked={loudnessNorm}
            onChange={setLoudnessNorm}
          />
          <Toggle
            label="Skip Silence"
            detail="Accelerate cleanly across long silent intros, outros, and pauses."
            icon={<Scissors size={18} />}
            checked={skipSilence}
            onChange={setSkipSilence}
          />
          <div className="flex flex-col gap-2 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className={settingsUi.rowIcon} aria-hidden="true">
                  <FastForward size={18} />
                </span>
                <span className={settingsUi.rowLabel}>Playback Speed</span>
              </div>
              <span className="type-subhead font-semibold tabular-nums text-primary">{speed.toFixed(2)}×</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-7">
              <input
                type="range"
                min={MIN_SPEED}
                max={MAX_SPEED}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                aria-label="Playback speed"
                className="h-1.5 min-w-[140px] flex-1 cursor-pointer accent-(--keyColor)"
              />
              <div className="flex flex-wrap gap-1">
                {SPEED_PILLS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    className={`rounded-pill px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                      Math.abs(speed - s) < 0.01 ? 'bg-key text-white' : 'bg-quinary text-secondary hover:text-primary'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>
          </div>
          <label className={settingsUi.controlRow}>
            <span className={settingsUi.rowIcon} aria-hidden="true">
              <Speaker size={18} />
            </span>
            <span className={settingsUi.rowLabel}>Audio Output</span>
            <div className="flex items-center gap-1.5">
              <Select
                label="Audio Output"
                value={outputs.some((o) => o.deviceId === outputDeviceId) ? outputDeviceId : 'default'}
                options={outputs.map((o) => ({ value: o.deviceId, label: o.label }))}
                onChange={setOutputDeviceId}
              />
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  refreshOutputs();
                }}
                className="grid size-7 place-items-center rounded-nav text-secondary hover:bg-quinary hover:text-primary"
                title="Refresh audio devices"
                aria-label="Refresh audio devices"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </label>
        </section>

        <section className={settingsUi.group}>
          <Toggle
            label="AutoPlay"
            detail="When the queue ends, keep playing similar music."
            icon={<ListMusic size={18} />}
            checked={autoplay}
            onChange={setAutoplay}
          />
          <label className={settingsUi.controlRow}>
            <span className={settingsUi.rowIcon} aria-hidden="true">
              <AudioLines size={18} />
            </span>
            <span className={settingsUi.rowLabel}>Crossfade</span>
            <Select<number | 'automix'>
              label="Crossfade"
              value={automix ? 'automix' : crossfadeSec}
              options={[
                ...CROSSFADE_CHOICES.map((seconds) => ({ value: seconds, label: seconds === 0 ? 'Off' : `${seconds} seconds` })),
                { value: 'automix', label: 'Automix' },
              ]}
              onChange={(value) => (value === 'automix' ? automixWarning.turnOn() : setCrossfade(value))}
            />
          </label>
          {automixWarning.dialog}
          {automix && (
            <label className={settingsUi.controlRow}>
              <span className={settingsUi.rowIcon} aria-hidden="true">
                <AudioWaveform size={18} />
              </span>
              <span className={settingsUi.rowLabel}>Blend Length</span>
              <Select
                label="Blend Length"
                value={automixBars}
                options={AUTOMIX_BARS.map((bars) => ({ value: bars, label: `Up to ${bars} bars` }))}
                onChange={setAutomixBars}
              />
            </label>
          )}
          <Toggle
            label="Show Stats for Nerds"
            detail="Codec, bitrate and sample rate under the artist in the full-screen player, and what Automix is doing."
            icon={<Gauge size={18} />}
            checked={showNerdStats}
            onChange={setShowNerdStats}
          />
        </section>
        {automix && (
          <p className={settingsUi.footer}>
            Automix finds each song’s tempo, key and phrases, then blends on the beat: the next song is time-stretched to match, and
            the bass swaps over halfway. Where it can, it loops a few instrumental bars of each song and ramps the tempo between
            them. Songs it can’t read in time play to the end and crossfade. Based on AutoMix by David Finnegan (AGPL-3.0).
          </p>
        )}
      </div>
    </div>
  );
}
