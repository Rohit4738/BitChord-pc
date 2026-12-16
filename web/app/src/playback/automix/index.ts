import { createAudioBus, type AudioBus } from '@/playback/audioBus';
import { AutoDJ, type AutomixHost, type AutoDJSnapshot } from './engine/autodj';
import { Deck } from './engine/deck';
import { LoopDeck } from './engine/loopDeck';
import type { TransitionPlan } from './engine/transition-scheduler';

export type { AutomixHost, AutoDJSnapshot, TransitionPlan };
export type { MixWindow } from './engine/autodj';
export type { LoopMixPlan, SungSpans } from './engine/loopMix';
export { sungSpansFromLines } from './engine/loopMix';
export { analyzer } from './analysis/analyzer';

export { AUTOMIX_BARS } from './choices';

export interface AutomixGraph extends AudioBus {
  dj: AutoDJ;
}

/**
 * Attaches AutoMix's beat-matched DJ scheduler onto the shared [AudioBus] (or
 * constructs a fresh bus if none exists yet). A media element can be routed
 * only once, so sharing the bus lets Equalizer, Karaoke, and AutoMix coexist.
 */
export function createAutomixGraph(
  audios: HTMLAudioElement[],
  host: (decks: Deck[]) => Omit<AutomixHost, 'ctx' | 'loopDecks'>,
  onUpdate?: (snap: AutoDJSnapshot) => void,
  existingBus?: AudioBus | null,
): AutomixGraph {
  const bus = existingBus ?? createAudioBus(audios);
  const { ctx, master, dsp, decks } = bus;
  void ctx.resume();
  // the loop mix's stretch decks (AutoMix's own), built the first time a loop mix is prepared
  let loops: Promise<[LoopDeck, LoopDeck]> | null = null;
  const loopDecks = () => (loops ??= Promise.all([LoopDeck.create(ctx, master), LoopDeck.create(ctx, master)]));
  const dj = new AutoDJ({ ctx, loopDecks, ...host(decks) }, onUpdate);
  return { ctx, master, dsp, decks, dj };
}
