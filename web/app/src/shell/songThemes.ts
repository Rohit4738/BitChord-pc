import type { Vec3 } from '@/lib/meshPalette';

export type SongThemePresetId =
  | 'p5_phantom'
  | 'p3_velvet'
  | 'synth_grid'
  | 'kinetic_prism'
  | 'anime_spark'
  | 'cosmic_aurora'
  | 'ember_storm'
  | 'monolith_pulse'
  | 'amber_vinyl';

export type SongThemeSelection = 'auto' | 'off' | SongThemePresetId;

export interface SongThemeSpec {
  id: SongThemePresetId;
  label: string;
  tagline: string;
  /** Default signature palette when the theme owns a strong identity (e.g. Persona 5); null leans on album art. */
  palette: { deep: Vec3; prim: Vec3; acc: Vec3 } | null;
  /** How strongly album colors blend with signature palette (0 = pure signature, 1 = pure artwork). */
  artBlend: number;
  baseSpeed: number;
  climaxSpeed: number;
}

export interface ResolvedSongTheme {
  spec: SongThemeSpec;
  matchedBy: 'song' | 'genre' | 'manual';
  matchedLabel?: string;
}

const rgb = (r: number, g: number, b: number): Vec3 => [r / 255, g / 255, b / 255];

export const SONG_THEME_SPECS: Record<SongThemePresetId, SongThemeSpec> = {
  p5_phantom: {
    id: 'p5_phantom',
    label: 'Phantom Slash',
    tagline: 'Velvet noir halftone & crimson comic slashes',
    palette: { deep: rgb(11, 10, 14), prim: rgb(225, 18, 34), acc: rgb(248, 244, 236) },
    artBlend: 0.14,
    baseSpeed: 1.0,
    climaxSpeed: 3.1,
  },
  p3_velvet: {
    id: 'p3_velvet',
    label: 'Velvet Arcana',
    tagline: 'Midnight sapphire shards & golden moon halos',
    palette: { deep: rgb(6, 15, 38), prim: rgb(25, 188, 255), acc: rgb(255, 209, 102) },
    artBlend: 0.2,
    baseSpeed: 0.95,
    climaxSpeed: 2.75,
  },
  synth_grid: {
    id: 'synth_grid',
    label: 'Neon Synth Grid',
    tagline: 'Retro-horizon laser grid & overdrive warp',
    palette: { deep: rgb(18, 7, 36), prim: rgb(255, 46, 147), acc: rgb(0, 229, 255) },
    artBlend: 0.35,
    baseSpeed: 1.0,
    climaxSpeed: 2.8,
  },
  kinetic_prism: {
    id: 'kinetic_prism',
    label: 'Kinetic Prism',
    tagline: 'Orbiting shards & drop shockwave beams',
    palette: { deep: rgb(7, 11, 22), prim: rgb(124, 58, 237), acc: rgb(34, 211, 238) },
    artBlend: 0.48,
    baseSpeed: 1.05,
    climaxSpeed: 3.0,
  },
  anime_spark: {
    id: 'anime_spark',
    label: 'Hyper Anime Spark',
    tagline: 'Starlight pop bursts & neon speed ribbons',
    palette: { deep: rgb(14, 9, 36), prim: rgb(255, 64, 138), acc: rgb(255, 216, 77) },
    artBlend: 0.38,
    baseSpeed: 1.05,
    climaxSpeed: 2.95,
  },
  cosmic_aurora: {
    id: 'cosmic_aurora',
    label: 'Cosmic Aurora',
    tagline: 'Floating nebula curtains & supernova rays',
    palette: null,
    artBlend: 0.9,
    baseSpeed: 0.85,
    climaxSpeed: 2.35,
  },
  ember_storm: {
    id: 'ember_storm',
    label: 'Ember Storm',
    tagline: 'Smoldering magma glow & rapid spark updraft',
    palette: { deep: rgb(18, 7, 6), prim: rgb(249, 86, 34), acc: rgb(255, 195, 54) },
    artBlend: 0.36,
    baseSpeed: 0.95,
    climaxSpeed: 2.85,
  },
  monolith_pulse: {
    id: 'monolith_pulse',
    label: 'Monolith Bass',
    tagline: 'Liquid chrome horizon & concentric bass rings',
    palette: { deep: rgb(9, 9, 12), prim: rgb(210, 42, 62), acc: rgb(228, 232, 240) },
    artBlend: 0.55,
    baseSpeed: 0.95,
    climaxSpeed: 2.75,
  },
  amber_vinyl: {
    id: 'amber_vinyl',
    label: 'Amber Bokeh',
    tagline: 'Warm vinyl grooves & golden lens shimmer',
    palette: { deep: rgb(20, 12, 8), prim: rgb(235, 146, 46), acc: rgb(255, 222, 166) },
    artBlend: 0.65,
    baseSpeed: 0.8,
    climaxSpeed: 2.15,
  },
};

export const SONG_THEME_LIST: readonly SongThemeSpec[] = Object.values(SONG_THEME_SPECS);

interface CuratedRule {
  theme: SongThemePresetId;
  label: string;
  title: RegExp;
  artist?: RegExp;
}

const CURATED_SONG_RULES: readonly CuratedRule[] = [
  // Persona 5 / Persona 5 Royal — signature red & noir comic slashes
  {
    theme: 'p5_phantom',
    label: 'Persona 5 · Last Surprise',
    title: /\b(last surprise|you'?ll never see it coming|never see it coming)\b/i,
  },
  {
    theme: 'p5_phantom',
    label: 'Persona 5',
    title: /\b(life will change|wake up,?\s*get up,?\s*get out there|take over|rivers in the desert|beneath the mask|i believe|throw away your mask|colors flying high|whims of fate|blooming villain)\b/i,
  },
  {
    theme: 'p5_phantom',
    label: 'Lyn · Phantom Thieves',
    title: /.+/,
    artist: /\b(lyn|shoji meguro|atlus sound team)\b/i,
  },

  // Persona 3 / Reload
  {
    theme: 'p3_velvet',
    label: 'Persona 3',
    title: /\b(it'?s going down now|color your night|full moon full life|mass destruction|burn my dread|memories of you|when the moon'?s reaching out stars)\b/i,
  },
  {
    theme: 'p3_velvet',
    label: 'Arcane / Nocturnal',
    title: /\b(enemy|playground)\b/i,
    artist: /\b(arcane|bea miller|imagine dragons)\b/i,
  },

  // Synthwave & 80s neon icons
  {
    theme: 'synth_grid',
    label: 'After Hours Synth',
    title: /\b(blinding lights|starboy|after hours|save your tears|out of time|is there someone else|i feel it coming|take my breath|sacrifice)\b/i,
    artist: /\bweeknd\b/i,
  },
  {
    theme: 'synth_grid',
    label: 'Synthwave Classic',
    title: /\b(midnight city|nightcall|resonance|a real hero|running up that hill|take on me|everybody wants to rule the world|levitating|physical|instant crush|digital love)\b/i,
  },
  {
    theme: 'synth_grid',
    label: 'Synth / Retrowave',
    title: /.+/,
    artist: /\b(kavinsky|m83|carpenter brut|pertubator|gunship|timecop1983|the midnight|daft punk)\b/i,
  },

  // High-voltage Anime / J-Pop / Vocaloid hits
  {
    theme: 'anime_spark',
    label: 'YOASOBI · Idol Pop',
    title: /\b(idol|yoru ni kakeru|racing into the night|kaibutsu|monster|yusha|undead|gunjou)\b/i,
  },
  {
    theme: 'anime_spark',
    label: 'Anime Anthems',
    title: /\b(kick back|bling[- ]bang[- ]bang[- ]born|specialz|gurenge|unravel|cruel angel|suzume|sparkle|zenzenzense|shinunoga e-wa|stay with me|plastic love|otonoke|blue bird)\b/i,
  },
  {
    theme: 'anime_spark',
    label: 'J-Pop / Vocaloid',
    title: /.+/,
    artist: /\b(yoasobi|ado|kenshi yonezu|fujii kaze|creepy nuts|lisa|eve|king gnu|radwimps|mrs\.?\s*green apple|hatsune miku)\b/i,
  },

  // EDM / Phonk / Club Drops
  {
    theme: 'kinetic_prism',
    label: 'EDM / Bass Drop',
    title: /\b(levels|strobe|clarity|wake me up|titanium|bangarang|scary monsters|don'?t you worry child|animals|around the world|one more time|sandstorm|faded|alone|spectre)\b/i,
  },
  {
    theme: 'kinetic_prism',
    label: 'Phonk Drift',
    title: /\b(metamorphosis|close eyes|neon blade|murder in my mind|sahara|rave|gigachad|vendetta|override|memory reboot)\b/i,
  },
  {
    theme: 'kinetic_prism',
    label: 'Electronic Artist',
    title: /.+/,
    artist: /\b(avicii|deadmau5|skrillex|interworld|dvrst|kordhell|fred again|martin garrix|calvin harris|alan walker|marshmello|porter robinson|madeon)\b/i,
  },

  // Ethereal / Space / Dream Pop / Cinematic
  {
    theme: 'cosmic_aurora',
    label: 'Cosmic Dream',
    title: /\b(space song|chamber of reflection|sweater weather|505|let it happen|the less i know the better|borderline|nights|self control|pink \+ white|glimpse of us|slow dancing in the dark|golden hour|end of beginning|midnight rain|interstellar|cornfield chase|experience)\b/i,
  },
  {
    theme: 'cosmic_aurora',
    label: 'Dream Pop / Ambient',
    title: /.+/,
    artist: /\b(beach house|tame impala|mac demarco|frank ocean|joji|cigrettes after sex|cigarettes after sex|lana del rey|hans zimmer|ludovico einaudi|billie eilish|djo)\b/i,
  },

  // Hip-Hop / Trap / Bass Heavy Anthems
  {
    theme: 'monolith_pulse',
    label: 'Bass Monolith',
    title: /\b(fe!n|fein|sicko mode|goosebumps|humble\.?|dna\.?|not like us|all the stars|money trees|lose yourself|mockingbird|god'?s plan|mask off|sunflower|runaway|heartless|flashing lights|timeless)\b/i,
  },
  {
    theme: 'monolith_pulse',
    label: 'Hip-Hop / Trap',
    title: /.+/,
    artist: /\b(travis scott|kendrick lamar|kanye west|playboi carti|metro boomin|future|drake|eminem|21 savage|sza)\b/i,
  },

  // Rock / Metal / High-Intensity Action
  {
    theme: 'ember_storm',
    label: 'Ember Rock',
    title: /\b(bohemian rhapsody|smells like teen spirit|in the end|numb|faint|what i'?ve done|the emptiness machine|mr\.?\s*brightside|everlong|enter sandman|master of puppets|bring me to life|believer|radioactive|bury the light|devil trigger)\b/i,
  },
  {
    theme: 'ember_storm',
    label: 'Rock / Metal',
    title: /.+/,
    artist: /\b(linkin park|nirvana|queen|metallica|foo fighters|evanescence|arctic monkeys|the killers|ac\/dc|system of a down|polyphia)\b/i,
  },

  // Lofi / Soul / Jazz / Warm Acoustic
  {
    theme: 'amber_vinyl',
    label: 'Warm Vinyl',
    title: /\b(aruarian dance|luv\s*\(?sic\)?|from the start|fly me to the moon|viva la vida|fix you|yellow|die with a smile|birds of a feather|espresso|lovers rock|apocalypse|here with me|vienna|put your records on|hotel california)\b/i,
  },
  {
    theme: 'amber_vinyl',
    label: 'Warm Jazz / Soul / Lofi',
    title: /.+/,
    artist: /\b(nujabes|laufey|coldplay|mitski|tv girl|bruno mars|lady gaga|sabrina carpenter|adele|sampha)\b/i,
  },
];

const GENRE_KEYWORD_RULES: readonly { theme: SongThemePresetId; pattern: RegExp; label: string }[] = [
  { theme: 'p5_phantom', pattern: /\b(persona|phantom|velvet room)\b/i, label: 'Persona OST' },
  { theme: 'kinetic_prism', pattern: /\b(phonk|dubstep|dnb|drum\s*&\s*bass|hardstyle|techno|trance|edm|club mix|rave|electro)\b/i, label: 'Electronic / Phonk' },
  { theme: 'synth_grid', pattern: /\b(synthwave|retrowave|vaporwave|outrun|cyberpunk|80s|disco|nu-disco|electro pop)\b/i, label: 'Synthwave' },
  { theme: 'anime_spark', pattern: /\b(opening|ending|\bop\b|\bed\b|anime|vocaloid|nightcore|j-?pop|j-?rock|k-?pop)\b/i, label: 'Anime / Pop' },
  { theme: 'ember_storm', pattern: /\b(metal|rock|punk|grunge|heavy|guitar solo|shred|ost|boss theme)\b/i, label: 'Rock / Metal' },
  { theme: 'amber_vinyl', pattern: /\b(lofi|lo-fi|chill|acoustic|unplugged|piano|jazz|bossa|ballad|study beats|sleep|rain)\b/i, label: 'Chill / Acoustic' },
  { theme: 'monolith_pulse', pattern: /\b(trap|drill|hip-?hop|rap|808|freestyle|cypher)\b/i, label: 'Hip-Hop / Bass' },
];

export function resolveSongTheme(input: {
  title?: string | null;
  artist?: string | null;
  album?: string | null;
  bpm?: number | null;
  selection?: SongThemeSelection;
}): ResolvedSongTheme | null {
  const selection = input.selection ?? 'auto';
  if (selection === 'off') return null;
  if (selection !== 'auto') {
    const manualSpec = SONG_THEME_SPECS[selection];
    if (manualSpec) {
      return { spec: manualSpec, matchedBy: 'manual', matchedLabel: manualSpec.label };
    }
  }

  const title = (input.title ?? '').trim();
  const artist = (input.artist ?? '').trim();
  const album = (input.album ?? '').trim();
  const combined = `${title} ${artist} ${album}`;

  for (const rule of CURATED_SONG_RULES) {
    if (!rule.title.test(title)) continue;
    if (rule.artist && !rule.artist.test(`${artist} ${album}`)) continue;
    return {
      spec: SONG_THEME_SPECS[rule.theme],
      matchedBy: 'song',
      matchedLabel: rule.label,
    };
  }

  for (const g of GENRE_KEYWORD_RULES) {
    if (g.pattern.test(combined)) {
      return {
        spec: SONG_THEME_SPECS[g.theme],
        matchedBy: 'genre',
        matchedLabel: g.label,
      };
    }
  }

  // Fallback by AutoMix tempo when analyzed, otherwise Cosmic Aurora (matches album art cleanly).
  const bpm = input.bpm ?? 0;
  if (bpm >= 134) {
    return { spec: SONG_THEME_SPECS.kinetic_prism, matchedBy: 'genre', matchedLabel: `${Math.round(bpm)} BPM Energy` };
  }
  if (bpm >= 112) {
    return { spec: SONG_THEME_SPECS.synth_grid, matchedBy: 'genre', matchedLabel: `${Math.round(bpm)} BPM Groove` };
  }
  if (bpm > 0 && bpm <= 92) {
    return { spec: SONG_THEME_SPECS.amber_vinyl, matchedBy: 'genre', matchedLabel: `${Math.round(bpm)} BPM Chill` };
  }
  return {
    spec: SONG_THEME_SPECS.cosmic_aurora,
    matchedBy: 'genre',
    matchedLabel: 'Ambient Flow',
  };
}
