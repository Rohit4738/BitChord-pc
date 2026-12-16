import { Sliders, RotateCcw } from 'lucide-react';
import { useCallback, useMemo, useRef } from 'react';
import { LiquidSwitch } from '@/components/LiquidSwitch';
import { PageHeader } from '@/components/PageHeader';
import { useAudioDsp } from '@/playback/audioDsp';
import {
  EQUALIZER_PRESETS,
  evaluateEqCurve,
  MANUAL_BAND_LABELS,
  MANUAL_RANGE_DB,
  TONE_STEPS,
} from '@/playback/equalizerCurve';
import { settingsUi } from './settingsStyles';

const CURVE_WIDTH = 440;
const CURVE_HEIGHT = 132;
const CURVE_MAX_DB = 15;

function dbToY(db: number): number {
  const norm = Math.max(-1, Math.min(1, db / CURVE_MAX_DB));
  return CURVE_HEIGHT / 2 - norm * (CURVE_HEIGHT / 2 - 12);
}

/** 2D Dynamic Tone Pad matching Android EqualizerScreen.kt. */
function TonePad({
  x,
  y,
  enabled,
  character,
  onChange,
  onCharacterChange,
}: {
  x: number;
  y: number;
  enabled: boolean;
  character: 'focused' | 'broad';
  onChange: (x: number, y: number) => void;
  onCharacterChange: (c: 'focused' | 'broad') => void;
}) {
  const padRef = useRef<HTMLDivElement>(null);

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const rect = padRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = 1 - ((clientY - rect.top) / rect.height) * 2;
      onChange(
        Math.round(Math.max(-1, Math.min(1, nx)) * TONE_STEPS),
        Math.round(Math.max(-1, Math.min(1, ny)) * TONE_STEPS),
      );
    },
    [onChange],
  );

  const puckLeftPct = 50 + (x / TONE_STEPS) * 42;
  const puckTopPct = 50 - (y / TONE_STEPS) * 42;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="type-body-emphasized text-primary">Tone</p>
          <p className="type-caption-1 text-secondary">
            {x === 0 && y === 0
              ? 'Neutral'
              : `${x < 0 ? 'Warm' : x > 0 ? 'Bright' : 'Balanced'} ${x !== 0 ? (x > 0 ? `+${x}` : x) : ''} · ${y > 0 ? 'Forward' : y < 0 ? 'Scooped' : 'Flat'} ${y !== 0 ? (y > 0 ? `+${y}` : y) : ''}`}
          </p>
        </div>
        {(x !== 0 || y !== 0) && (
          <button
            type="button"
            className="rounded-pill bg-quinary px-2.5 py-1 type-caption-1 text-secondary hover:text-primary"
            onClick={() => onChange(0, 0)}
          >
            Center
          </button>
        )}
      </div>

      <div
        ref={padRef}
        role="slider"
        tabIndex={0}
        aria-label="Dynamic tone pad"
        aria-valuetext={`Warm-Bright ${x}, Contour ${y}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons & 1) updateFromPointer(e.clientX, e.clientY);
        }}
        onDoubleClick={() => onChange(0, 0)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(x - 1, y);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(x + 1, y);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(x, y + 1);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(x, y - 1);
          }
        }}
        className={`relative aspect-square w-full cursor-crosshair touch-none select-none overflow-hidden rounded-card border border-divider bg-[radial-gradient(circle_at_center,color-mix(in_srgb,var(--keyColor)_14%,transparent),transparent_72%)] transition-opacity ${
          enabled ? 'opacity-100' : 'opacity-55'
        }`}
      >
        {/* Crosshair grid */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-divider" />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-divider" />
        <span className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 text-[10px] font-semibold tracking-wider text-tertiary uppercase">
          Forward
        </span>
        <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] font-semibold tracking-wider text-tertiary uppercase">
          Vocal Cut
        </span>
        <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-[10px] font-semibold tracking-wider text-tertiary uppercase">
          Warm
        </span>
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] font-semibold tracking-wider text-tertiary uppercase">
          Bright
        </span>

        {/* Active glow + puck */}
        <div
          className="pointer-events-none absolute size-16 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--keyColor)_36%,transparent),transparent_70%)] transition-[left,top] duration-75"
          style={{ left: `${puckLeftPct}%`, top: `${puckTopPct}%` }}
        />
        <div
          className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-key shadow-[0_2px_10px_rgb(0_0_0/0.35)] transition-[left,top] duration-75"
          style={{ left: `${puckLeftPct}%`, top: `${puckTopPct}%` }}
        />
      </div>

      {/* Focused vs Broad Q selector matching Android EqualizerScreen */}
      <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-quinary p-1">
        {(['focused', 'broad'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={character === mode}
            onClick={() => onCharacterChange(mode)}
            className={`rounded-[7px] py-1.5 type-subhead transition-colors ${
              character === mode
                ? 'bg-elevated text-primary shadow-sm font-semibold'
                : 'text-secondary hover:text-primary'
            }`}
          >
            {mode === 'focused' ? 'Focused' : 'Broad'}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 7 vertical graphic EQ sliders with double-click and scroll wheel support. */
function BandSlider({
  label,
  valueDb,
  enabled,
  onChange,
}: {
  label: string;
  valueDb: number;
  enabled: boolean;
  onChange: (db: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);

  const setFromY = (clientY: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return;
    const norm = 1 - ((clientY - rect.top) / rect.height) * 2;
    const db = Math.round(Math.max(-1, Math.min(1, norm)) * MANUAL_RANGE_DB * 2) / 2;
    onChange(db);
  };

  const thumbTopPct = 50 - (valueDb / MANUAL_RANGE_DB) * 50;
  const fillTopPct = valueDb >= 0 ? thumbTopPct : 50;
  const fillHeightPct = Math.abs(thumbTopPct - 50);

  return (
    <div className="flex flex-col items-center gap-2">
      <span className="h-4 text-[11px] font-medium tabular-nums text-secondary">
        {valueDb > 0 ? `+${valueDb.toFixed(1)}` : valueDb.toFixed(1)}
      </span>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={`${label} Hz gain`}
        aria-valuemin={-MANUAL_RANGE_DB}
        aria-valuemax={MANUAL_RANGE_DB}
        aria-valuenow={valueDb}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setFromY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons & 1) setFromY(e.clientY);
        }}
        onDoubleClick={() => onChange(0)}
        onWheel={(e) => {
          e.preventDefault();
          onChange(valueDb + (e.deltaY < 0 ? 0.5 : -0.5));
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(valueDb + 0.5);
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(valueDb - 0.5);
          }
        }}
        className={`relative flex h-40 w-8 cursor-ns-resize touch-none justify-center select-none transition-opacity ${
          enabled ? 'opacity-100' : 'opacity-55'
        }`}
      >
        <div className="relative h-full w-1.5 rounded-full bg-quinary">
          <div className="pointer-events-none absolute inset-x-[-4px] top-1/2 h-px bg-divider" />
          <div
            className="pointer-events-none absolute inset-x-0 rounded-full bg-key"
            style={{ top: `${fillTopPct}%`, height: `${Math.max(1, fillHeightPct)}%` }}
          />
          <div
            className="pointer-events-none absolute left-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-key shadow-md"
            style={{ top: `${thumbTopPct}%` }}
          />
        </div>
      </div>
      <span className="type-caption-1 font-medium text-secondary">{label}</span>
    </div>
  );
}

export default function EqualizerPage() {
  const equalizer = useAudioDsp((s) => s.equalizer);
  const balance = useAudioDsp((s) => s.balance);
  const {
    setEqEnabled,
    setEqPreset,
    setEqBand,
    setTonePad,
    setToneCharacter,
    resetEqualizer,
    setBalance,
  } = useAudioDsp.getState();

  const curve = useMemo(
    () => evaluateEqCurve({ ...equalizer, enabled: true }),
    [equalizer],
  );

  const curvePaths = useMemo(() => {
    const pts = curve.points;
    if (!pts.length) return { line: '', fill: '' };
    const stepX = CURVE_WIDTH / Math.max(1, pts.length - 1);
    const coords = pts.map((pt, i) => [i * stepX, dbToY(pt.db)] as const);
    const line = coords
      .map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`)
      .join(' ');
    const midY = (CURVE_HEIGHT / 2).toFixed(1);
    const fill = `${line} L${CURVE_WIDTH},${midY} L0,${midY} Z`;
    return { line, fill };
  }, [curve]);

  const activePreamp = equalizer.enabled ? curve.preampDb : 0;

  return (
    <div className={settingsUi.centered}>
      <PageHeader title="Equalizer" back fallback="/settings/playback" />

      <div className="flex flex-col gap-5 pb-6">
        {/* Master power & preset status */}
        <section className="glass-card rounded-card p-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="inline-grid size-9 place-items-center rounded-[9px] bg-[color-mix(in_srgb,var(--keyColor)_16%,transparent)] text-key">
                <Sliders size={18} />
              </span>
              <div>
                <p className="type-body-emphasized text-primary">BitChord Equalizer</p>
                <p className="type-caption-1 text-secondary">
                  {equalizer.enabled
                    ? `${equalizer.preset === 'CUSTOM' ? 'Custom curve' : EQUALIZER_PRESETS.find((p) => p.id === equalizer.preset)?.label ?? 'Custom'}${activePreamp < 0 ? ` · Preamp ${activePreamp.toFixed(1)} dB` : ''}`
                    : 'Disabled — direct flat pass-through'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={resetEqualizer}
                className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-quinary px-3 type-caption-1 font-medium text-secondary hover:text-primary"
                title="Reset all bands and Tone pad to flat"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
              <LiquidSwitch checked={equalizer.enabled} onChange={setEqEnabled} />
            </div>
          </div>

          {/* 16 Android Presets */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {EQUALIZER_PRESETS.map((preset) => {
              const selected = equalizer.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    if (!equalizer.enabled) setEqEnabled(true);
                    setEqPreset(preset.id);
                  }}
                  className={`rounded-pill px-3 py-1 type-caption-1 font-medium transition-colors ${
                    selected
                      ? 'bg-key text-white shadow-sm'
                      : 'bg-quinary text-secondary hover:text-primary'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {equalizer.preset === 'CUSTOM' && (
              <span className="rounded-pill border border-key/40 bg-[color-mix(in_srgb,var(--keyColor)_14%,transparent)] px-3 py-1 type-caption-1 font-semibold text-key">
                Custom
              </span>
            )}
          </div>
        </section>

        {/* Responsive 2-column DSP workbench */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[240px_minmax(0,1fr)]">
          <section className="glass-card rounded-card p-4">
            <TonePad
              x={equalizer.toneX}
              y={equalizer.toneY}
              enabled={equalizer.enabled}
              character={equalizer.toneCharacter}
              onChange={(nx, ny) => {
                if (!equalizer.enabled) setEqEnabled(true);
                setTonePad(nx, ny);
              }}
              onCharacterChange={setToneCharacter}
            />
          </section>

          <section className="glass-card flex flex-col justify-between gap-4 rounded-card p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="type-body-emphasized text-primary">Frequency Response</p>
                <p className="type-caption-1 text-secondary">Double-click or scroll any slider · ±12 dB range</p>
              </div>
              <span className="rounded-pill bg-quinary px-2.5 py-0.5 type-caption-1 font-medium tabular-nums text-secondary">
                Preamp {activePreamp < 0 ? `${activePreamp.toFixed(1)} dB` : '0.0 dB'}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-[10px] border border-divider bg-black/15 px-2 py-1">
              <svg
                viewBox={`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}`}
                className={`block h-32 w-full transition-opacity ${equalizer.enabled ? 'opacity-100' : 'opacity-45'}`}
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="eqCurveFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--keyColor)" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="var(--keyColor)" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <line
                  x1={0}
                  y1={CURVE_HEIGHT / 2}
                  x2={CURVE_WIDTH}
                  y2={CURVE_HEIGHT / 2}
                  stroke="currentColor"
                  strokeOpacity="0.18"
                  strokeDasharray="3 4"
                />
                <path d={curvePaths.fill} fill="url(#eqCurveFill)" />
                <path
                  d={curvePaths.line}
                  fill="none"
                  stroke="var(--keyColor)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div className="grid grid-cols-7 gap-1 pt-1">
              {MANUAL_BAND_LABELS.map((label, idx) => (
                <BandSlider
                  key={label}
                  label={label}
                  valueDb={equalizer.bandsDb[idx] ?? 0}
                  enabled={equalizer.enabled}
                  onChange={(db) => {
                    if (!equalizer.enabled) setEqEnabled(true);
                    setEqBand(idx, db);
                  }}
                />
              ))}
            </div>
          </section>
        </div>

        {/* Stereo L/R Balance */}
        <section className="glass-card rounded-card p-4">
          <div className="mb-2 flex items-center justify-between gap-4">
            <div>
              <p className="type-body-emphasized text-primary">Left / Right Balance</p>
              <p className="type-caption-1 text-secondary">Shift stereo channel bias smoothly to either ear.</p>
            </div>
            <button
              type="button"
              onClick={() => setBalance(0)}
              className="rounded-pill bg-quinary px-2.5 py-1 type-caption-1 font-medium tabular-nums text-secondary hover:text-primary"
            >
              {balance === 0 ? 'Center' : balance < 0 ? `L ${Math.round(-balance * 100)}%` : `R ${Math.round(balance * 100)}%`}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="type-caption-1 font-semibold text-tertiary">L</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.02}
              value={balance}
              onDoubleClick={() => setBalance(0)}
              onChange={(e) => setBalance(Number(e.target.value))}
              aria-label="Stereo left right balance"
              className="h-1.5 flex-1 cursor-pointer accent-(--keyColor)"
            />
            <span className="type-caption-1 font-semibold text-tertiary">R</span>
          </div>
        </section>
      </div>
    </div>
  );
}
