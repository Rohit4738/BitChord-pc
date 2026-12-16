import type { Vec3 } from '@/lib/meshPalette';

export type SongThemePresetId =
  | 'vice_hurricane'
  | 'p5_phantom'
  | 'p3_velvet'
  | 'cyber_glitch'
  | 'rain_noir'
  | 'sakura_drift'
  | 'solar_eclipse'
  | 'spotlight_concert'
  | 'crimson_inferno'
  | 'ocean_tide'
  | 'golden_record'
  | 'synth_horizon'
  | 'kinetic_prism'
  | 'anime_spark'
  | 'monolith_bass'
  | 'nordic_frost';

export type SongThemeSelection = 'auto' | 'off' | SongThemePresetId;

export type LyricEffectStyle = 'auto' | 'scroll' | 'popup' | 'kinetic' | 'typewriter' | 'spotlight' | 'glitch';
export type ConcreteLyricEffectStyle = Exclude<LyricEffectStyle, 'auto'>;

export type LyricPlacement = 'auto' | 'right' | 'center' | 'bottom' | 'split';
export type ConcreteLyricPlacement = Exclude<LyricPlacement, 'auto'>;

export interface SongThemePalette {
  deep: Vec3;
  prim: Vec3;
  acc: Vec3;
}

export interface SongThemeSpec {
  id: SongThemePresetId;
  label: string;
  tagline: string;
  palette: SongThemePalette | null;
  artBlend: number;
  baseSpeed: number;
  climaxSpeed: number;
  defaultLyricStyle: ConcreteLyricEffectStyle;
  defaultPlacement: ConcreteLyricPlacement;
}

export interface ResolvedSongTheme {
  spec: SongThemeSpec;
  matchedBy: 'song' | 'genre' | 'manual';
  matchedLabel: string;
  overridePalette?: SongThemePalette;
}

const rgb = (r: number, g: number, b: number): Vec3 => [r / 255, g / 255, b / 255];

export const SONG_THEME_SPECS: Record<SongThemePresetId, SongThemeSpec> = {
  vice_hurricane: {
    id: 'vice_hurricane',
    label: 'Vice Cosmos',
    tagline: 'Obsidian purple cosmos, dense starfield & hyperspace time-warp at Best Part',
    palette: { deep: rgb(4, 2, 10), prim: rgb(148, 56, 255), acc: rgb(216, 98, 255) },
    artBlend: 0.25,
    baseSpeed: 1.35,
    climaxSpeed: 3.6,
    defaultLyricStyle: 'popup',
    defaultPlacement: 'bottom',
  },
  p5_phantom: {
    id: 'p5_phantom',
    label: 'Phantom Slash',
    tagline: 'Persona crimson comic halftone & kinetic cut-in slashes',
    palette: { deep: rgb(11, 10, 14), prim: rgb(232, 18, 36), acc: rgb(248, 244, 236) },
    artBlend: 0.1,
    baseSpeed: 1.4,
    climaxSpeed: 3.6,
    defaultLyricStyle: 'kinetic',
    defaultPlacement: 'split',
  },
  p3_velvet: {
    id: 'p3_velvet',
    label: 'Velvet Arcana',
    tagline: 'Midnight sapphire shards & Dark Hour moon clockwork',
    palette: { deep: rgb(5, 16, 40), prim: rgb(25, 194, 255), acc: rgb(255, 212, 102) },
    artBlend: 0.18,
    baseSpeed: 1.35,
    climaxSpeed: 3.3,
    defaultLyricStyle: 'spotlight',
    defaultPlacement: 'center',
  },
  cyber_glitch: {
    id: 'cyber_glitch',
    label: 'Cyber Glitch',
    tagline: 'Chromatic RGB slice bars & holographic neon pulses',
    palette: { deep: rgb(8, 8, 20), prim: rgb(0, 240, 255), acc: rgb(255, 34, 128) },
    artBlend: 0.28,
    baseSpeed: 1.45,
    climaxSpeed: 3.6,
    defaultLyricStyle: 'glitch',
    defaultPlacement: 'bottom',
  },
  rain_noir: {
    id: 'rain_noir',
    label: 'Rain Noir',
    tagline: 'Diagonal window rain streaks, street bokeh & lightning',
    palette: { deep: rgb(9, 13, 24), prim: rgb(72, 146, 214), acc: rgb(255, 186, 112) },
    artBlend: 0.48,
    baseSpeed: 1.25,
    climaxSpeed: 2.9,
    defaultLyricStyle: 'typewriter',
    defaultPlacement: 'right',
  },
  sakura_drift: {
    id: 'sakura_drift',
    label: 'Sakura Drift',
    tagline: 'Swirling cherry blossom gusts & warm lantern glow',
    palette: { deep: rgb(24, 10, 28), prim: rgb(255, 132, 178), acc: rgb(255, 224, 158) },
    artBlend: 0.28,
    baseSpeed: 1.3,
    climaxSpeed: 3.15,
    defaultLyricStyle: 'popup',
    defaultPlacement: 'bottom',
  },
  solar_eclipse: {
    id: 'solar_eclipse',
    label: 'Solar Eclipse',
    tagline: 'Burning corona ring & warp-speed orbital starfield',
    palette: { deep: rgb(6, 7, 16), prim: rgb(168, 122, 255), acc: rgb(255, 212, 138) },
    artBlend: 0.5,
    baseSpeed: 1.25,
    climaxSpeed: 3.2,
    defaultLyricStyle: 'spotlight',
    defaultPlacement: 'center',
  },
  spotlight_concert: {
    id: 'spotlight_concert',
    label: 'Stadium Spotlight',
    tagline: 'Sweeping stage light cones & shimmering arena confetti',
    palette: { deep: rgb(14, 11, 24), prim: rgb(255, 198, 92), acc: rgb(156, 132, 255) },
    artBlend: 0.42,
    baseSpeed: 1.35,
    climaxSpeed: 3.25,
    defaultLyricStyle: 'popup',
    defaultPlacement: 'center',
  },
  crimson_inferno: {
    id: 'crimson_inferno',
    label: 'Crimson Inferno',
    tagline: 'Forking storm lightning & roaring ember updraft',
    palette: { deep: rgb(20, 6, 6), prim: rgb(255, 78, 28), acc: rgb(255, 210, 74) },
    artBlend: 0.24,
    baseSpeed: 1.45,
    climaxSpeed: 3.5,
    defaultLyricStyle: 'kinetic',
    defaultPlacement: 'center',
  },
  ocean_tide: {
    id: 'ocean_tide',
    label: 'Tidal Caustics',
    tagline: 'Iridescent deep ocean swells & bioluminescent crests',
    palette: { deep: rgb(5, 18, 32), prim: rgb(24, 196, 218), acc: rgb(138, 232, 255) },
    artBlend: 0.55,
    baseSpeed: 1.3,
    climaxSpeed: 2.95,
    defaultLyricStyle: 'spotlight',
    defaultPlacement: 'right',
  },
  golden_record: {
    id: 'golden_record',
    label: 'Golden Vinyl',
    tagline: 'Brushed brass turntable grooves & warm lens bokeh',
    palette: { deep: rgb(22, 13, 8), prim: rgb(238, 152, 48), acc: rgb(255, 224, 168) },
    artBlend: 0.52,
    baseSpeed: 1.2,
    climaxSpeed: 2.7,
    defaultLyricStyle: 'typewriter',
    defaultPlacement: 'right',
  },
  synth_horizon: {
    id: 'synth_horizon',
    label: 'Synth Horizon',
    tagline: 'Outrun skyline mountains, laser sun & warp grid',
    palette: { deep: rgb(18, 6, 38), prim: rgb(255, 42, 146), acc: rgb(0, 228, 255) },
    artBlend: 0.3,
    baseSpeed: 1.35,
    climaxSpeed: 3.35,
    defaultLyricStyle: 'glitch',
    defaultPlacement: 'center',
  },
  kinetic_prism: {
    id: 'kinetic_prism',
    label: 'Kinetic Prism',
    tagline: '3D wireframe crystals & rapid drop shockwave beams',
    palette: { deep: rgb(8, 10, 24), prim: rgb(132, 62, 245), acc: rgb(32, 232, 212) },
    artBlend: 0.44,
    baseSpeed: 1.4,
    climaxSpeed: 3.5,
    defaultLyricStyle: 'kinetic',
    defaultPlacement: 'split',
  },
  anime_spark: {
    id: 'anime_spark',
    label: 'Hyper Idol Stage',
    tagline: 'Concert glow ribbons, 4-point stage stars & pop speedlines',
    palette: { deep: rgb(16, 8, 36), prim: rgb(255, 62, 144), acc: rgb(255, 222, 82) },
    artBlend: 0.32,
    baseSpeed: 1.45,
    climaxSpeed: 3.45,
    defaultLyricStyle: 'popup',
    defaultPlacement: 'bottom',
  },
  monolith_bass: {
    id: 'monolith_bass',
    label: 'Monolith Bass',
    tagline: 'Mirror-chrome bass pillars & heavy sub shockwaves',
    palette: { deep: rgb(8, 8, 11), prim: rgb(224, 44, 68), acc: rgb(230, 236, 245) },
    artBlend: 0.45,
    baseSpeed: 1.35,
    climaxSpeed: 3.25,
    defaultLyricStyle: 'kinetic',
    defaultPlacement: 'center',
  },
  nordic_frost: {
    id: 'nordic_frost',
    label: 'Frost Crystalline',
    tagline: 'Hexagonal ice crystals & winter aurora curtains',
    palette: { deep: rgb(8, 15, 26), prim: rgb(118, 204, 255), acc: rgb(232, 246, 255) },
    artBlend: 0.48,
    baseSpeed: 1.25,
    climaxSpeed: 2.85,
    defaultLyricStyle: 'spotlight',
    defaultPlacement: 'right',
  },
};

export const SONG_THEME_LIST: readonly SongThemeSpec[] = Object.values(SONG_THEME_SPECS);

interface CuratedRule {
  theme: SongThemePresetId;
  label: string;
  title: RegExp;
  artist?: RegExp;
  palette?: SongThemePalette;
}

const CURATED_SONG_RULES: readonly CuratedRule[] = [
  // GTA VI / Vice City / Neon Tropical Storms (matches screenshot: "Flower In A Hurricane"!)
  {
    theme: 'vice_hurricane',
    label: 'GTAVI · Flower In A Hurricane',
    title: /\b(flower in a hurricane|gtavi|gta\s*vi|vice city|miami vice)\b/i,
    palette: { deep: rgb(4, 2, 10), prim: rgb(148, 56, 255), acc: rgb(222, 96, 255) },
  },
  {
    theme: 'vice_hurricane',
    label: 'Vice City Tropical',
    title: /.+/,
    artist: /\b(grand theft auto|rockstar|miami nights|gunship|fm-84)\b/i,
  },

  // Persona 5 / Royal — signature Phantom Thieves
  {
    theme: 'p5_phantom',
    label: 'Persona 5 · Last Surprise',
    title: /\b(last surprise|you'?ll never see it coming|never see it coming)\b/i,
  },
  {
    theme: 'p5_phantom',
    label: 'Persona 5 · Phantom',
    title: /\b(life will change|wake up,?\s*get up,?\s*get out there|take over|rivers in the desert|beneath the mask|i believe|throw away your mask|colors flying high|whims of fate|blooming villain)\b/i,
  },
  {
    theme: 'p5_phantom',
    label: 'Lyn · Persona 5',
    title: /.+/,
    artist: /\b(lyn|shoji meguro|atlus sound team)\b/i,
  },

  // Persona 3 / Reload
  {
    theme: 'p3_velvet',
    label: 'Persona 3 · Dark Hour',
    title: /\b(it'?s going down now|color your night|full moon full life|mass destruction|burn my dread|memories of you|when the moon'?s reaching out stars)\b/i,
    palette: { deep: rgb(5, 14, 38), prim: rgb(26, 206, 255), acc: rgb(118, 255, 168) },
  },

  // Cyberpunk / Electronic / Justice / Glitch
  {
    theme: 'cyber_glitch',
    label: 'Cyberpunk · Night City',
    title: /\b(i really want to stay at your house|rebel path|chippin'? in|never fade away|major crimes|let you down|who'?s ready for tomorrow)\b/i,
    palette: { deep: rgb(10, 8, 24), prim: rgb(0, 234, 255), acc: rgb(255, 224, 54) },
  },
  {
    theme: 'cyber_glitch',
    label: 'Justice · Electro',
    title: /\b(genesis|phantom|d\.?a\.?n\.?c\.?e|neverender|one night\/all night|generator|safe and sound|stress|civilization)\b/i,
  },
  {
    theme: 'cyber_glitch',
    label: 'Hyper Phonk Glitch',
    title: /\b(metamorphosis|close eyes|neon blade|murder in my mind|sahara|rave|gigachad|vendetta|override|memory reboot)\b/i,
  },
  {
    theme: 'cyber_glitch',
    label: 'Electronic / Glitch',
    title: /.+/,
    artist: /\b(justice|gesaffelstein|interworld|dvrst|kordhell|hyper|lazerhawk|pertubator|carpenter brut)\b/i,
  },

  // Synthwave & 80s Outrun Icons
  {
    theme: 'synth_horizon',
    label: 'After Hours Synth',
    title: /\b(blinding lights|starboy|after hours|save your tears|out of time|is there someone else|i feel it coming|take my breath|sacrifice|less than zero)\b/i,
    artist: /\bweeknd\b/i,
  },
  {
    theme: 'synth_horizon',
    label: 'Synthwave Classic',
    title: /\b(nightcall|midnight city|resonance|a real hero|running up that hill|take on me|everybody wants to rule the world|levitating|physical|instant crush|digital love|veridis quo)\b/i,
  },
  {
    theme: 'synth_horizon',
    label: 'Retrowave',
    title: /.+/,
    artist: /\b(kavinsky|m83|the midnight|timecop1983|daft punk|chromatics)\b/i,
  },

  // Rain Noir (Melancholic Indie / Late Night / Lofi Rain)
  {
    theme: 'rain_noir',
    label: 'Late Night Rain',
    title: /\b(chamber of reflection|slow dancing in the dark|glimpse of us|after dark|stan|daddy issues|cry|505|revenge|moonlight|sad!|joji|someone you loved|when i was your man|the night we met)\b/i,
  },
  {
    theme: 'rain_noir',
    label: 'Nocturnal Indie',
    title: /.+/,
    artist: /\b(joji|mr\.?kitty|cigarettes after sex|the neighbourhood|mac demarco|lord huron|deftones)\b/i,
  },

  // Anime / Japanese / Sakura
  {
    theme: 'sakura_drift',
    label: 'Sakura · Shinkai / Ghibli',
    title: /\b(suzume|sparkle|zenzenzense|nandemonaiya|grand escape|shinunoga e-wa|stay with me|plastic love|blue bird|merry[- ]go[- ]round of life|one summer'?s day)\b/i,
  },
  {
    theme: 'sakura_drift',
    label: 'Japanese City Pop / OST',
    title: /.+/,
    artist: /\b(radwimps|joe hisaishi|fujii kaze|miki matsubara|mariya takeuchi|ikimono-?gakari)\b/i,
  },
  {
    theme: 'anime_spark',
    label: 'Anime · High Energy OP',
    title: /\b(idol|yoru ni kakeru|racing into the night|kaibutsu|kick back|bling[- ]bang[- ]bang[- ]born|specialz|gurenge|unravel|cruel angel|otonoke|ussee?wa|new genesis|show)\b/i,
  },
  {
    theme: 'anime_spark',
    label: 'J-Pop / Vocaloid',
    title: /.+/,
    artist: /\b(yoasobi|ado|kenshi yonezu|creepy nuts|lisa|eve|king gnu|mrs\.?\s*green apple|hatsune miku)\b/i,
  },

  // Solar Eclipse & Space Cinema
  {
    theme: 'solar_eclipse',
    label: 'Space / Eclipse',
    title: /\b(space song|cornfield chase|interstellar|time|experience|let it happen|eventually|the less i know the better|borderline|black hole sun|starlight|skyfall|supermassive black hole)\b/i,
    palette: { deep: rgb(7, 5, 18), prim: rgb(166, 98, 255), acc: rgb(255, 206, 120) },
  },
  {
    theme: 'solar_eclipse',
    label: 'Space & Psychedelic',
    title: /.+/,
    artist: /\b(tame impala|beach house|hans zimmer|ludovico einaudi|muse|pink floyd)\b/i,
  },

  // Stadium Spotlight / Arena Pop & Queen
  {
    theme: 'spotlight_concert',
    label: 'Stadium Spotlight',
    title: /\b(bohemian rhapsody|don'?t stop me now|cruel summer|anti-hero|espresso|as it was|mr\.?\s*brightside|viva la vida|good luck,?\s*babe|hot to go|blinding|shape of you|uptown funk)\b/i,
  },
  {
    theme: 'spotlight_concert',
    label: 'Pop / Arena Headliner',
    title: /.+/,
    artist: /\b(queen|taylor swift|sabrina carpenter|chappell roan|dua lipa|harry styles|the killers|bruno mars)\b/i,
  },

  // Crimson Inferno / Metal & Rock Anthems
  {
    theme: 'crimson_inferno',
    label: 'Inferno Action',
    title: /\b(bury the light|devil trigger|rules of nature|only thing i know for real|in the end|numb|faint|what i'?ve done|the emptiness machine|enter sandman|master of puppets|bring me to life|believer|radioactive|enemy|seven nation army|smells like teen spirit|chop suey)\b/i,
  },
  {
    theme: 'crimson_inferno',
    label: 'Rock & Metal',
    title: /.+/,
    artist: /\b(linkin park|casey edwards|metallica|nirvana|evanescence|imagine dragons|system of a down|ac\/dc|foo fighters|polyphia|avenged sevenfold)\b/i,
  },

  // Tidal Caustics / Ocean / Smooth R&B
  {
    theme: 'ocean_tide',
    label: 'Oceanic Flow',
    title: /\b(ocean eyes|lovely|birds of a feather|nights|self control|pink \+ white|golden hour|drivers license|see you again|snooze|kill bill|all the stars|waves)\b/i,
  },
  {
    theme: 'ocean_tide',
    label: 'Atmospheric R&B',
    title: /.+/,
    artist: /\b(sza|frank ocean|billie eilish|daniel caesar|jvke|olivia rodrigo|khalid|h\.?e\.?r\.?)\b/i,
  },

  // Kinetic Prism / EDM Festival
  {
    theme: 'kinetic_prism',
    label: 'EDM Prism',
    title: /\b(levels|strobe|clarity|wake me up|titanium|bangarang|scary monsters|don'?t you worry child|animals|around the world|one more time|sandstorm|faded|shelter|sad machine)\b/i,
  },
  {
    theme: 'kinetic_prism',
    label: 'EDM / Festival',
    title: /.+/,
    artist: /\b(avicii|deadmau5|skrillex|fred again|martin garrix|calvin harris|alan walker|porter robinson|madeon|illenium|zedd)\b/i,
  },

  // Monolith Bass / Hip-Hop & Trap
  {
    theme: 'monolith_bass',
    label: '808 Monolith',
    title: /\b(fe!n|fein|sicko mode|goosebumps|humble\.?|dna\.?|not like us|money trees|lose yourself|without me|mockingbird|god'?s plan|mask off|sunflower|runaway|heartless|flashing lights|timeless|am i dreaming)\b/i,
  },
  {
    theme: 'monolith_bass',
    label: 'Hip-Hop / Trap',
    title: /.+/,
    artist: /\b(travis scott|kendrick lamar|kanye west|playboi carti|metro boomin|future|drake|eminem|21 savage|post malone|j\.?\s*cole)\b/i,
  },

  // Nordic Frost / Winter Chill
  {
    theme: 'nordic_frost',
    label: 'Winter Crystalline',
    title: /\b(sweater weather|snowfall|fix you|the scientist|fade into you|white winter|let it go|cornelia|holocene)\b/i,
  },
  {
    theme: 'nordic_frost',
    label: 'Arctic / Ambient Folk',
    title: /.+/,
    artist: /\b(øneheart|coldplay|bon iver|mazzy star|phoebe bridgers)\b/i,
  },

  // Golden Vinyl / Jazz, Lofi & Classics
  {
    theme: 'golden_record',
    label: 'Golden Vinyl Classics',
    title: /\b(aruarian dance|luv\s*\(?sic\)?|from the start|fly me to the moon|die with a smile|yellow|vienna|put your records on|hotel california|careless whisper|la vie en rose)\b/i,
  },
  {
    theme: 'golden_record',
    label: 'Jazz / Lofi / Soul',
    title: /.+/,
    artist: /\b(nujabes|laufey|lady gaga|adele|sampha|amy winehouse|norah jones|louis armstrong)\b/i,
  },
];

const GENRE_KEYWORD_RULES: readonly { theme: SongThemePresetId; pattern: RegExp; label: string }[] = [
  { theme: 'vice_hurricane', pattern: /\b(gta|vice|tropical house|miami|sunset|palm|hurricane)\b/i, label: 'Tropical Neon' },
  { theme: 'p5_phantom', pattern: /\b(persona|phantom|rebel)\b/i, label: 'Persona OST' },
  { theme: 'cyber_glitch', pattern: /\b(phonk|cyberpunk|glitch|breakcore|dnb|drum\s*&\s*bass|hardstyle|industrial)\b/i, label: 'Cyber / Phonk' },
  { theme: 'kinetic_prism', pattern: /\b(dubstep|techno|trance|edm|club mix|rave|electro|house|festival)\b/i, label: 'Electronic Drop' },
  { theme: 'synth_horizon', pattern: /\b(synthwave|retrowave|vaporwave|outrun|80s|disco|nu-disco|synth)\b/i, label: 'Synthwave' },
  { theme: 'anime_spark', pattern: /\b(opening|\bop\b|\bed\b|anime|vocaloid|nightcore|j-?pop|k-?pop)\b/i, label: 'Anime / Pop' },
  { theme: 'sakura_drift', pattern: /\b(sakura|ghibli|studio|shiro|city pop)\b/i, label: 'Sakura OST' },
  { theme: 'crimson_inferno', pattern: /\b(metal|rock|punk|grunge|heavy|guitar solo|shred|boss theme|battle)\b/i, label: 'Rock / Metal' },
  { theme: 'golden_record', pattern: /\b(lofi|lo-fi|jazz|bossa|acoustic|unplugged|soul|swing)\b/i, label: 'Vinyl / Lofi' },
  { theme: 'rain_noir', pattern: /\b(rain|midnight|noir|sad|slowed|reverb|dream|melancholy)\b/i, label: 'Noir Rain' },
  { theme: 'nordic_frost', pattern: /\b(snow|winter|frost|ambient|sleep|meditation)\b/i, label: 'Nordic Ambient' },
  { theme: 'monolith_bass', pattern: /\b(trap|drill|hip-?hop|rap|808|freestyle|cypher)\b/i, label: 'Hip-Hop / Bass' },
  { theme: 'ocean_tide', pattern: /\b(ocean|sea|tide|waves|r&b|ballad)\b/i, label: 'Tidal Flow' },
];

const UPBEAT_FALLBACKS: readonly SongThemePresetId[] = ['kinetic_prism', 'cyber_glitch', 'synth_horizon', 'spotlight_concert'];
const GROOVE_FALLBACKS: readonly SongThemePresetId[] = ['vice_hurricane', 'synth_horizon', 'monolith_bass', 'anime_spark'];
const CHILL_FALLBACKS: readonly SongThemePresetId[] = ['rain_noir', 'ocean_tide', 'golden_record', 'nordic_frost', 'solar_eclipse'];

function hashTitle(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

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
      overridePalette: rule.palette,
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

  const hash = hashTitle(`${title.toLowerCase()}|${artist.toLowerCase()}`);
  const bpm = input.bpm ?? 0;
  if (bpm >= 132) {
    const id = UPBEAT_FALLBACKS[hash % UPBEAT_FALLBACKS.length]!;
    return { spec: SONG_THEME_SPECS[id], matchedBy: 'genre', matchedLabel: `${Math.round(bpm)} BPM Energy` };
  }
  if (bpm >= 106) {
    const id = GROOVE_FALLBACKS[hash % GROOVE_FALLBACKS.length]!;
    return { spec: SONG_THEME_SPECS[id], matchedBy: 'genre', matchedLabel: `${Math.round(bpm)} BPM Groove` };
  }
  if (bpm > 0 && bpm < 95) {
    const id = CHILL_FALLBACKS[hash % CHILL_FALLBACKS.length]!;
    return { spec: SONG_THEME_SPECS[id], matchedBy: 'genre', matchedLabel: `${Math.round(bpm)} BPM Chill` };
  }

  // Spread uncategorized songs deterministically across visually distinct themes so songs never look identical.
  const allFallback = [...GROOVE_FALLBACKS, ...CHILL_FALLBACKS];
  const picked = allFallback[hash % allFallback.length]!;
  return {
    spec: SONG_THEME_SPECS[picked],
    matchedBy: 'genre',
    matchedLabel: SONG_THEME_SPECS[picked].label,
  };
}

export function resolveLyricStyle(
  pref: LyricEffectStyle,
  theme: ResolvedSongTheme | null,
): ConcreteLyricEffectStyle {
  if (pref !== 'auto') return pref;
  return theme?.spec.defaultLyricStyle ?? 'scroll';
}

export function resolveLyricPlacement(
  pref: LyricPlacement,
  theme: ResolvedSongTheme | null,
): ConcreteLyricPlacement {
  if (pref !== 'auto') return pref;
  return theme?.spec.defaultPlacement ?? 'right';
}
