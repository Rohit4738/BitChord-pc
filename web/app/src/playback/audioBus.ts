import { Deck } from './automix/engine/deck';
import { MasterDspChain } from './audioDsp';

export interface AudioBus {
  ctx: AudioContext;
  /** User volume & sleep-fade gain node (all decks & loopDecks connect here). */
  master: GainNode;
  /** Preamp + 10-band EQ + Stereo Panner + Limiter + Analyser -> ctx.destination. */
  dsp: MasterDspChain;
  decks: Deck[];
}

/**
 * Lightweight Web Audio routing layer shared by the Equalizer/DSP chain,
 * Karaoke, and AutoMix so the two `<audio>` elements are only ever wrapped by
 * a single `MediaElementAudioSourceNode`.
 */
export function createAudioBus(audios: HTMLAudioElement[]): AudioBus {
  const ctx = new AudioContext({ latencyHint: 'playback' });
  void ctx.resume();
  const master = new GainNode(ctx, { gain: 1 });
  const dsp = new MasterDspChain(ctx);
  master.connect(dsp.input);
  const decks = audios.map((audio, n) => new Deck(n === 0 ? 'A' : 'B', ctx, audio, master));
  return { ctx, master, dsp, decks };
}
