/**
 * Fidélité d'écriture — fiches mesurables par artiste + contrôle automatique des paroles.
 *
 * Principe : imiter un artiste = reproduire la longueur des lignes, le registre,
 * les schémas de répétition et la chantabilité, pas seulement le thème ou le ton.
 * Chaque artiste est rattaché à une fiche (archétype) dont les règles sont chiffrées.
 * analyzeLyrics() mesure l'écart entre des paroles et la fiche et produit des
 * consignes de correction précises, utilisées pour une passe de réécriture.
 *
 * Module pur (aucune dépendance), utilisé côté client (Gemini) et serveur (Grok).
 */

export type SheetId =
  | 'rnb-direct' | 'soul-intimate' | 'melodic-street' | 'street-rap'
  | 'drill' | 'lyrical-rap' | 'rai' | 'pop-hook' | 'club' | 'default';

export interface WritingSheet {
  id: SheetId;
  label: string;
  /** Syllabes par ligne (hors ad-libs), plage cible. */
  syllables: [number, number];
  /** Part minimale des lignes dans la plage. */
  minLinesInRange: number;
  /** Part minimale des lignes de refrain répétées (doublon dans le refrain ou répétition dans la ligne). */
  chorusRepetition: number;
  /** Nombre maximal de lignes par refrain. */
  chorusMaxLines: number;
  /** Mots « littéraires » tolérés pour 100 lignes (au-delà = écart). */
  maxLiteraryPer100: number;
  /** Part minimale des lignes de couplet avec un marqueur de rue (français uniquement), 0 = non mesuré. */
  minStreetRate: number;
  /** Ad-libs « (…) » minimum par section chantée/rappée. */
  minAdlibsPerSection: number;
  /** Part minimale des lignes de couplet qui riment avec une voisine. */
  minRhymeRate: number;
  /** Part minimale des lignes de couplet en rime multisyllabique (2 voyelles finales identiques ou plus). */
  minMultiRate: number;
  /** Consignes d'écriture lisibles par le modèle. */
  rules: string[];
}

export const WRITING_SHEETS: Record<SheetId, WritingSheet> = {
  'rnb-direct': {
    id: 'rnb-direct', label: 'R&B direct (lignes courtes, mots simples, répétition)',
    syllables: [4, 9], minLinesInRange: 0.7, chorusRepetition: 0.5, chorusMaxLines: 8,
    maxLiteraryPer100: 1, minStreetRate: 0, minAdlibsPerSection: 1, minRhymeRate: 0.5, minMultiRate: 0.15,
    rules: [
      'Short lines: 4 to 9 syllables. One idea per line. Spoken-everyday words only, as if texting the person.',
      'Talk TO the person ("tu", "toi", "you"). Direct emotional statements beat images: "j\'pense qu\'à toi" beats any metaphor.',
      'Immediate in-line repetition is the signature: repeat the key words inside the line ("reste avec moi, reste avec moi").',
      'Chorus: 4 to 8 lines, at least half of them repeated word for word. Simple enough to sing after one listen.',
      'At most one image or metaphor per section. NO literary vocabulary, NO rare words, NO complex syntax.',
    ],
  },
  'soul-intimate': {
    id: 'soul-intimate', label: 'Soul / R&B intimiste (confidence concrète)',
    syllables: [5, 11], minLinesInRange: 0.65, chorusRepetition: 0.4, chorusMaxLines: 8,
    maxLiteraryPer100: 2, minStreetRate: 0, minAdlibsPerSection: 1, minRhymeRate: 0.45, minMultiRate: 0.15,
    rules: [
      'Conversational confession: 5 to 11 syllables per line, natural speech rhythm, contractions.',
      'Concrete small details of a real moment (an object, a place, a time) instead of abstract feelings.',
      'Chorus: short, at least 40% repeated lines or repeated phrases; one emotional idea.',
      'Leave space for melisma: open vowels at line ends, no word-dense lines.',
      'Avoid poetic/literary vocabulary; understatement beats declaration.',
    ],
  },
  'melodic-street': {
    id: 'melodic-street', label: 'Rap mélodique / street chanté',
    syllables: [5, 11], minLinesInRange: 0.65, chorusRepetition: 0.4, chorusMaxLines: 8,
    maxLiteraryPer100: 1, minStreetRate: 0.2, minAdlibsPerSection: 2, minRhymeRate: 0.6, minMultiRate: 0.25,
    rules: [
      'Lines of 5 to 11 syllables, singable on autotune; contractions as heard ("j\'suis", "t\'as", "y\'a").',
      'Street everyday vocabulary and slang in at least 1 verse line out of 5; no academic words.',
      'Chorus: repeated hook lines (at least 40% repeated), one emotional idea, easy to sing along.',
      'Concrete life details (quartier, family, money, night drives) over abstract philosophy.',
    ],
  },
  'street-rap': {
    id: 'street-rap', label: 'Rap street / brut',
    syllables: [7, 14], minLinesInRange: 0.6, chorusRepetition: 0.35, chorusMaxLines: 8,
    maxLiteraryPer100: 2, minStreetRate: 0.35, minAdlibsPerSection: 2, minRhymeRate: 0.7, minMultiRate: 0.35,
    rules: [
      'Bars of 7 to 14 syllables, punchlines at line end, rhymes on the last 1-2 syllables.',
      'Street slang/verlan in at least 1 verse line out of 3; facts and scenes, not lessons.',
      'Chorus: chant-like, repeated lines (at least 35%), short and aggressive or anthemic.',
      'No poetic/literary vocabulary; raw and precise.',
    ],
  },
  'drill': {
    id: 'drill', label: 'Drill (phrases courtes, percussives)',
    syllables: [4, 10], minLinesInRange: 0.65, chorusRepetition: 0.5, chorusMaxLines: 8,
    maxLiteraryPer100: 0.5, minStreetRate: 0.4, minAdlibsPerSection: 2, minRhymeRate: 0.6, minMultiRate: 0.25,
    rules: [
      'Short percussive lines: 4 to 10 syllables, hard consonants, pauses between bars.',
      'Dense slang/verlan (at least 2 verse lines out of 5), territorial references, facts not metaphors.',
      'Hook: 3-6 syllable chant phrase repeated (at least half of chorus lines repeated).',
      'Zero literary vocabulary, zero melodic singing hook.',
    ],
  },
  'lyrical-rap': {
    id: 'lyrical-rap', label: 'Rap lyrique / technique',
    syllables: [8, 16], minLinesInRange: 0.55, chorusRepetition: 0.25, chorusMaxLines: 8,
    maxLiteraryPer100: 6, minStreetRate: 0, minAdlibsPerSection: 1, minRhymeRate: 0.7, minMultiRate: 0.45,
    rules: [
      'Dense bars of 8 to 16 syllables, multisyllabic and internal rhymes, references and wordplay.',
      'Verses carry the writing: images, double meanings, storytelling; vocabulary can be rich.',
      'Chorus can be shorter and partly repeated (at least 25% repeated).',
    ],
  },
  'rai': {
    id: 'rai', label: 'Raï / chant populaire',
    syllables: [4, 10], minLinesInRange: 0.65, chorusRepetition: 0.5, chorusMaxLines: 8,
    maxLiteraryPer100: 1, minStreetRate: 0, minAdlibsPerSection: 1, minRhymeRate: 0.5, minMultiRate: 0.15,
    rules: [
      'Short sung lines of 4 to 10 syllables, call-and-response feeling, invocations ("ya", "aïe", "habibi").',
      'French/darija mix when relevant; simple emotional statements (love, exile, mother country, party).',
      'Chorus: heavily repeated (at least half of the lines), meant to be sung by a crowd.',
      'No literary vocabulary.',
    ],
  },
  'pop-hook': {
    id: 'pop-hook', label: 'Pop / afro / latin (hook avant tout)',
    syllables: [4, 10], minLinesInRange: 0.65, chorusRepetition: 0.5, chorusMaxLines: 8,
    maxLiteraryPer100: 2, minStreetRate: 0, minAdlibsPerSection: 1, minRhymeRate: 0.5, minMultiRate: 0.15,
    rules: [
      'Lines of 4 to 10 syllables, rhythmic and danceable, everyday words.',
      'Chorus = the song: at least half of the chorus lines repeated, one catchphrase.',
      'Simple images, no dense or literary writing.',
    ],
  },
  'club': {
    id: 'club', label: 'Électro / club (peu de mots, boucles)',
    syllables: [2, 8], minLinesInRange: 0.7, chorusRepetition: 0.6, chorusMaxLines: 6,
    maxLiteraryPer100: 1, minStreetRate: 0, minAdlibsPerSection: 0, minRhymeRate: 0, minMultiRate: 0,
    rules: [
      'Very few words: 2 to 8 syllables per line, phrases built to loop.',
      'Hooks repeated many times (at least 60% of chorus lines repeated).',
      'No storytelling verses; mantra-like lines.',
    ],
  },
  'default': {
    id: 'default', label: 'Générique',
    syllables: [5, 13], minLinesInRange: 0.6, chorusRepetition: 0.35, chorusMaxLines: 10,
    maxLiteraryPer100: 3, minStreetRate: 0, minAdlibsPerSection: 1, minRhymeRate: 0.5, minMultiRate: 0.2,
    rules: [
      'Lines of 5 to 13 syllables, natural spoken rhythm.',
      'Chorus with repeated lines (at least 35%) and one central idea.',
      'Concrete details over abstract or literary vocabulary.',
    ],
  },
};

/** Rattachement artiste → fiche. Clé = nom en majuscules (sous-chaîne du nom saisi). */
const ARTIST_SHEET: Array<[string, SheetId]> = [
  // R&B direct
  ['JOSSMAN', 'rnb-direct'], ['DADJU', 'rnb-direct'], ['TAYC', 'rnb-direct'], ['ZAHO', 'rnb-direct'],
  ['MONSIEUR NOV', 'rnb-direct'], ['JOÉ DWÈT FILÉ', 'rnb-direct'], ['JOE DWET FILE', 'rnb-direct'],
  ['JUSTIN BIEBER', 'rnb-direct'], ['VACRA', 'rnb-direct'],
  // Soul intimiste
  ['JORJA SMITH', 'soul-intimate'], ['SZA', 'soul-intimate'], ['SNOH AALEGRA', 'soul-intimate'],
  ['SADE', 'soul-intimate'], ['LAURYN HILL', 'soul-intimate'], ['TEMS', 'soul-intimate'],
  ['LITHE', 'soul-intimate'], ['THE WEEKND', 'soul-intimate'], ['POMME', 'soul-intimate'],
  // Drill (avant street : KALASH CRIMINEL doit primer sur KALASH)
  ['KALASH CRIMINEL', 'drill'], ['GAZO', 'drill'], ['CENTRAL CEE', 'drill'], ['ZIAK', 'drill'],
  ['FAVÉ', 'drill'], ['FAVE', 'drill'], ['1PLIKE140', 'drill'], ['GUY2BEZBAR', 'drill'],
  ['PLAYBOI CARTI', 'drill'],
  // Rap lyrique
  ['NEKFEU', 'lyrical-rap'], ['ALPHA WANN', 'lyrical-rap'], ['FREEZE', 'lyrical-rap'],
  ['MÉDINE', 'lyrical-rap'], ['MEDINE', 'lyrical-rap'], ['KERY JAMES', 'lyrical-rap'],
  ['DINOS', 'lyrical-rap'], ['NAS', 'lyrical-rap'], ['KENDRICK', 'lyrical-rap'],
  ['JEDI MIND TRICKS', 'lyrical-rap'], ['ORELSAN', 'lyrical-rap'], ['VALD', 'lyrical-rap'],
  ['DAMSO', 'lyrical-rap'], ['STROMAE', 'lyrical-rap'], ['SCH', 'lyrical-rap'],
  // Mélodique street
  ['JUL', 'melodic-street'], ['NINHO', 'melodic-street'], ['WERENOI', 'melodic-street'],
  ['MAES', 'melodic-street'], ['SDM', 'melodic-street'], ['PNL', 'melodic-street'],
  ['NIRO', 'melodic-street'], ['HAMZA', 'melodic-street'], ['AUGXST', 'melodic-street'],
  ['DRAKE', 'melodic-street'], ['JUICE WRLD', 'melodic-street'], ['POST MALONE', 'melodic-street'],
  ['LOMEPAL', 'melodic-street'], ['LAYLOW', 'melodic-street'], ['TIF', 'melodic-street'],
  ['TRAVIS SCOTT', 'melodic-street'], ['KANYE', 'melodic-street'],
  // Street brut
  ['BOOBA', 'street-rap'], ['KAARIS', 'street-rap'], ['LACRIM', 'street-rap'], ['SALIF', 'street-rap'],
  ['DICIDENS', 'street-rap'], ['SOFIANE', 'street-rap'], ['RIMK', 'street-rap'], ['NISKA', 'street-rap'],
  ['MHD', 'street-rap'], ['KALASH', 'street-rap'], ['MOBB DEEP', 'street-rap'], ['DR. DRE', 'street-rap'],
  ['NATE DOGG', 'street-rap'],
  // Raï
  ['REDA TALIANI', 'rai'], ['CHEB HASNI', 'rai'], ['KHALED', 'rai'], ['SOOLKING', 'rai'],
  ['CHEB MAMI', 'rai'], ['BABYLONE', 'rai'], ['MOHAMED LAMINE', 'rai'], ['CHEBA ZAHOUANIA', 'rai'],
  ['BILAL SGHIR', 'rai'], ['DJALIL PALERMO', 'rai'], ['DJMAWI', 'rai'],
  // Pop / afro / latin / oriental
  ['AYA NAKAMURA', 'pop-hook'], ['TIAKOLA', 'pop-hook'], ['ANGÈLE', 'pop-hook'], ['ANGELE', 'pop-hook'],
  ['BILLIE EILISH', 'pop-hook'], ['ROSALÍA', 'pop-hook'], ['ROSALIA', 'pop-hook'], ['KAROL G', 'pop-hook'],
  ['BAD BUNNY', 'pop-hook'], ['J BALVIN', 'pop-hook'], ['BURNA BOY', 'pop-hook'], ['WIZKID', 'pop-hook'],
  ['REMA', 'pop-hook'], ['ASAKE', 'pop-hook'], ['AMR DIAB', 'pop-hook'], ['NANCY AJRAM', 'pop-hook'],
  ['FAIRUZ', 'pop-hook'], ['THEODORA', 'pop-hook'],
  // Club
  ['HUGEL', 'club'], ['FRED AGAIN', 'club'], ['PEGGY GOU', 'club'], ['DAFT PUNK', 'club'],
];

/** Repli par genre si l'artiste n'est pas connu (saisie libre). */
const GENRE_HINTS: Array<[RegExp, SheetId]> = [
  [/drill/i, 'drill'],
  [/ra[iï]\b|cha[aâ]bi/i, 'rai'],
  [/house|techno|electro|club|edm/i, 'club'],
  [/neo-?soul|soul|jazz/i, 'soul-intimate'],
  [/r&b|rnb|zouk|kompa/i, 'rnb-direct'],
  [/boom.?bap|conscient|lyrical|lyrique/i, 'lyrical-rap'],
  [/m[ée]lodique|melodic|cloud|autotune/i, 'melodic-street'],
  [/rap|trap|street/i, 'street-rap'],
  [/pop|afro|reggaeton|latin|dancehall/i, 'pop-hook'],
];

function wordMatch(haystack: string, needle: string): boolean {
  const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^A-Z0-9À-Ü])${esc}($|[^A-Z0-9À-Ü])`).test(haystack);
}

export function getWritingSheet(artist: string, genreHint = ''): WritingSheet {
  const upper = (artist || '').toUpperCase();
  if (upper && upper !== 'NONE') {
    for (const [key, id] of ARTIST_SHEET) if (wordMatch(upper, key)) return WRITING_SHEETS[id];
  }
  const hint = `${artist || ''} ${genreHint || ''}`;
  for (const [re, id] of GENRE_HINTS) if (re.test(hint)) return WRITING_SHEETS[id];
  return WRITING_SHEETS.default;
}

const RAP_SHEETS: SheetId[] = ['melodic-street', 'street-rap', 'drill', 'lyrical-rap'];

/**
 * Techniques d'écriture rap (francophone), synthèse de sources pédagogiques et d'analyse du flow :
 * superprof.fr/blog/ecriture-texte-rappeur, emastered.com/fr/blog/rap-rhyme-schemes,
 * mtosmt.org (Adams, « On the Metrical Techniques of Flow in Rap Music »).
 * Dosage par fiche : voir RAP_CRAFT_DOSAGE.
 */
const RAP_CRAFT_CORE = [
  'RHYME SCHEMES: vary them inside a verse — rimes suivies AABB for punch, croisées ABAB for storytelling, embrassées ABBA to frame a twist; a 4-bar monorime run (AAAA, same sound held) to build tension before the hook; at most 1 deliberately unrhymed bar per 8 (AAXA) to land a meaning.',
  'RICH RHYMES: no poor rhyme on a single vowel when a richer one exists — aim for 2-3 shared phonemes (vowel + consonant, "courir / couvrir"). MULTISYLLABIC: echo the last 2-4 syllables across bars ("j\'ai pas d\'regrets / j\'ai pas d\'reflet"), and chain the same multi over 2-4 bars.',
  'INTERNAL RHYMES: 1-2 rhymes inside the bar, not only at the end; move their position from bar to bar (start, middle, before the end) so the flow is not predictable; occasionally run a phrase over the bar line (enjambement).',
  'SOUND TEXTURE: assonance (same vowel repeated over 2-3 bars) and alliteration — hard consonants k/t/p/d for aggression, s/ch/z for menace or sensuality — at least once per verse.',
  'PUNCHLINES: formula = idea + unexpected image + short wording. Types: double meaning / paronomasia ("détracteur / d\'être acteur"), antithesis or chiasmus, brutal comparison, cold general truth. Place them at the end of bars 4, 8, 12, 16; the strongest one closes the verse.',
  'FIGURES: one extended metaphor (métaphore filée) over 2-4 bars per verse, anaphora (same opening words on consecutive bars) to build up, hyperbole for egotrip, litotes and oxymoron for coldness. Never a cliché image.',
  'VERSE ARCHITECTURE (12-16 bars): open with a strong line or a concrete scene, set the situation, develop with precise details (places, objects, gestures, numbers), turn (contradiction, flashback or confession), close on the best punchline.',
  'LEXICAL RICHNESS: no content word repeated inside a verse (except a deliberate anaphora), precise verbs over "être/avoir/faire", real places and slang of the artist\'s world; zero filler line.',
];

const RAP_CRAFT_DOSAGE: Partial<Record<SheetId, string>> = {
  'lyrical-rap': 'DOSAGE: maximum density — multisyllabic rhymes on most bars, 2 internal rhymes per bar, at least 4 punchlines and 1 extended metaphor per verse, wordplay and references.',
  'street-rap': 'DOSAGE: punch first — AABB and monorime runs, rich end rhymes on every pair, 1 internal rhyme per bar, at least 3 punchlines per verse, raw concrete images.',
  'drill': 'DOSAGE: short percussive bars — monorime runs and AABB, hard-consonant alliteration, internal rhyme on short bars, cold punchlines every 4 bars, chant hook; no long metaphors.',
  'melodic-street': 'DOSAGE: singable — rich rhymes on open vowels (é, a, i, o, ou), ABAB/AABB, anaphora in hooks, 1 internal rhyme every 2 bars, 2-3 punchlines per verse with emotional double meaning.',
};

export function buildRapCraftBlock(sheet: WritingSheet): string {
  if (!RAP_SHEETS.includes(sheet.id)) return '';
  return `# RAP WRITING CRAFT (French rap techniques)
${RAP_CRAFT_CORE.map(r => `- ${r}`).join('\n')}
- ${RAP_CRAFT_DOSAGE[sheet.id] || ''}`;
}

/** Bloc de consignes à injecter dans le prompt de paroles. */
export function buildWritingSheetBlock(sheet: WritingSheet, artist: string): string {
  const rap = RAP_SHEETS.includes(sheet.id);
  const craft = [
    sheet.minAdlibsPerSection > 0
      ? `AD-LIBS: at least ${sheet.minAdlibsPerSection} ad-lib(s) in parentheses per section and at most 1 every 2 lines, in the artist's own manner (echo of the last word, signature shout, breath, laugh, "(yeah)", "(eh)", "(skrrt)" only if it fits). Vary them, no comma before the parenthesis, never on every line.`
      : 'AD-LIBS: optional, short vocal chops only.',
    sheet.minRhymeRate > 0
      ? `RHYMES: write rhymed couplets (AABB) or ABAB: the last vowel sound of each bar must match its pair. At least ${Math.round(sheet.minRhymeRate * 100)}% of verse lines rhyme with a neighbour line; at least ${Math.round(sheet.minMultiRate * 100)}% are MULTISYLLABIC rhymes (the last 2+ vowel sounds match, e.g. "j'ai pas d'regrets / j'ai pas d'reflet").${sheet.id === 'rnb-direct' || sheet.id === 'soul-intimate' || sheet.id === 'rai' || sheet.id === 'pop-hook' ? ' Keep the words simple: rich rhymes with everyday vocabulary.' : ' Add internal rhymes inside bars.'}`
      : '',
    rap
      ? 'PUNCHLINES: at least 1 punchline every 4 bars: a line that lands a twist, a double meaning, a brutal comparison or a cold fact at the end of the bar. Quotable, never a cliché.'
      : 'HOOK LINES: each section ends on a line that lands (a twist, a confession, a simple truth), never on filler.',
    'CHORUS & BRIDGE: the chorus is a 2-4 line hook (a main line + an answer or variation), repeated — never one single line repeated. The bridge brings 2-4 NEW lines (rupture, confession or twist), never a copy of the chorus.',
    'LABELS: never write craft words in the lyrics ("punchline", "hook", "rime", "ad-lib"), neither as a label nor inside a line: the punchline IS the line itself.',
    'NAMES: never write the name of the reference artist or of any real artist, label or song in the lyrics, title or artist name.',
  ].filter(Boolean);
  return `# ARTIST WRITING SHEET — reference style: ${sheet.label}
This sheet sets the MEASURED targets (line length, chorus, register, rhyme rate) and wins on those. It does NOT lower the writing quality: keep concrete images, punchlines, rich and multisyllabic rhymes, contradictions. It is measured automatically after writing.
${sheet.rules.map(r => `- ${r}`).join('\n')}
${craft.map(r => `- ${r}`).join('\n')}
- MEASURED TARGETS: ${sheet.syllables[0]}-${sheet.syllables[1]} syllables per line (ad-libs excluded) for at least ${Math.round(sheet.minLinesInRange * 100)}% of lines; chorus max ${sheet.chorusMaxLines} lines with at least ${Math.round(sheet.chorusRepetition * 100)}% repeated lines.${RAP_SHEETS.includes(sheet.id) ? `\n\n${buildRapCraftBlock(sheet)}` : ''}`;
}

// ── Mesures ──────────────────────────────────────────────────────────────

const VOWELS = 'aeiouyàâäéèêëîïôöùûüœæ';
const VOWEL_GROUP = new RegExp(`[${VOWELS}]+`, 'gi');

/** Estimation de syllabes chantées (heuristique : groupes de voyelles, e muet final). */
export function countSyllables(line: string, lang: 'fr' | 'en' = 'fr'): number {
  const words = line.toLowerCase().replace(/[’']/g, "' ").split(/[^a-zà-ÿœæ']+/).filter(Boolean);
  let total = 0;
  for (const raw of words) {
    const w = raw.replace(/'/g, '');
    if (!w) continue;
    let n = (w.match(VOWEL_GROUP) || []).length;
    if (n === 0) continue; // "j'", "t'", "l'" : élision
    if (lang === 'fr') {
      if (n > 1 && /[^aeiouyàâäéèêëîïôöùûü](e|es|ent)$/.test(w) && !/(ient|ment)$/.test(w)) n -= 1;
    } else {
      if (n > 1 && /[^aeiouy]e$/.test(w) && !/le$/.test(w)) n -= 1;
      if (n > 1 && /[^aeiouy]ed$/.test(w) && !/[td]ed$/.test(w)) n -= 1;
    }
    total += Math.max(1, n);
  }
  return total;
}

const FR_STOP = /\b(je|tu|il|elle|on|nous|vous|les|des|est|pas|que|qui|dans|avec|pour|mais|moi|toi|c'est|j'|t')\b/gi;
const EN_STOP = /\b(the|you|and|i'm|my|your|is|are|it's|that|with|for|but|me|don't|can't)\b/gi;

export function detectLang(text: string): 'fr' | 'en' {
  const fr = (text.match(FR_STOP) || []).length;
  const en = (text.match(EN_STOP) || []).length;
  return en > fr * 1.2 ? 'en' : 'fr';
}

/** Vocabulaire « littéraire » qui casse l'illusion chez les artistes à l'écriture directe. */
const LITERARY_FR = [
  'âme', 'âmes', 'éternel', 'éternelle', 'éternité', 'firmament', 'lueur', 'lueurs', 'abîme', 'abysses',
  'ténèbres', 'crépuscule', 'aurore', 'murmure', 'murmures', 'ineffable', 'symphonie', 'éphémère',
  'mélancolie', 'sillage', 'onirique', 'chimère', 'chimères', 'vestige', 'vestiges', 'brasier',
  'tourment', 'tourments', 'songe', 'songes', 'astre', 'astres', 'céleste', 'funeste', 'langueur',
  'velours', 'soupir', 'soupirs', 'flamboyant', 'nimbé', 'diaphane', 'infini', 'infinie', 'émoi',
  'tumulte', 'quiétude', 'volupté', 'pénombre', 'rivage', 'rivages', 'épopée', 'reflets', 'cendres',
];
const LITERARY_EN = [
  'soul', 'eternal', 'eternity', 'ethereal', 'whisper', 'whispers', 'abyss', 'twilight', 'celestial',
  'ephemeral', 'melancholy', 'tapestry', 'symphony', 'embers', 'ashes', 'serenade', 'reverie',
  'luminous', 'solace', 'yearning', 'tempest', 'labyrinth', 'velvet', 'infinite', 'shimmering',
];
const STREET_FR = [
  'wesh', 'frérot', 'frero', 'frère', 'gros', 'mula', 'moula', 'oseille', 'bédo', 'keufs', 'schmitts',
  'bendo', 'tieks', 'tess', 'quartier', 'hall', 'zone', 'charbon', 'gué', 'gue-shi', 'meuf', 'gova',
  'binks', 'reup', 'khey', 'sah', 'wallah', 'zehef', 'igo', 'poto', 'daronne', 'darons', 'bâtard',
  'ouf', 'chelou', 'relou', 'vénère', 'tise', 'teuf', 'thune', 'liasse', 'liasses', 'bail', 'bails',
  'pétou', 'zin', 'zinc', 'cité', 'bloc', 'rrari', 'kichta', 'mapess', 'nnem', 'dawa', 'gamos', 'flingue',
  'cagoule', 'stup', 'stups', 'ient', 'tieks', 'zbeul', 'bolosse', 'sheitan', 'haram', 'faya',
];

export interface FidelityReport {
  sheet: SheetId;
  lang: 'fr' | 'en';
  score: number;               // 0-100
  lines: number;
  medianSyllables: number;
  inRangeRate: number;          // 0-1
  chorusRepetition: number | null; // 0-1, null si aucun refrain trouvé
  chorusMaxLines: number;
  literaryPer100: number;
  literaryWords: string[];
  streetRate: number | null;
  adlibsPerSection: number;
  rhymeRate: number;            // 0-1, lignes de couplet qui riment avec une voisine
  multiRate: number;            // 0-1, rimes de 2 voyelles ou plus
  issues: string[];             // consignes en anglais, pour la réécriture
  summaryFr: string;            // résumé lisible
}

interface Section { tag: string; lines: string[]; adlibs: number }

const TAG_LINE = /^\s*\[([^\]]+)\]\s*$/;
const META_TAG = /^(vocal\s?style|vocal\s?effect|energy|mood|texture|instrument|tempo|bpm|key)\b/i;

/** Découpe un texte balisé « [Section]\nlignes » en sections. */
export function splitSections(text: string): Section[] {
  const out: Section[] = [];
  let cur: Section = { tag: 'Verse', lines: [], adlibs: 0 };
  for (const raw of (text || '').split(/\r?\n/)) {
    const m = raw.match(TAG_LINE);
    if (m) {
      if (META_TAG.test(m[1])) continue;
      if (cur.lines.length) out.push(cur);
      cur = { tag: m[1].trim(), lines: [], adlibs: 0 };
      continue;
    }
    cur.adlibs += (raw.match(/\([^)]+\)/g) || []).length;
    const line = cleanLine(raw);
    if (line) cur.lines.push(line);
  }
  if (cur.lines.length) out.push(cur);
  return out;
}

/** Texte balisé à partir d'un tableau de sections { type, text }. */
export function sectionsToText(sections: Array<{ type?: string; text?: string }>): string {
  return (sections || []).map(s => `[${s?.type || 'Verse'}]\n${s?.text || ''}`).join('\n\n');
}

function cleanLine(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, ' ')  // métatags en ligne
    .replace(/\([^)]*\)/g, ' ')   // ad-libs
    .replace(/[~*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function norm(line: string): string {
  return line.toLowerCase().replace(/[^a-zà-ÿœæ0-9' ]/g, '').replace(/\s+/g, ' ').trim();
}

/** Répétition dans la ligne : un mot (≥3 lettres) ou un groupe de 2 mots répété. */
function hasInLineRepetition(line: string): boolean {
  const w = norm(line).split(' ').filter(Boolean);
  for (let i = 0; i < w.length; i++) {
    if (w[i].length >= 3 && w.indexOf(w[i], i + 1) !== -1) return true;
  }
  const grams = w.slice(0, -1).map((x, i) => `${x} ${w[i + 1]}`);
  return new Set(grams).size < grams.length;
}

/**
 * Clés vocaliques de fin de ligne (approximation phonétique depuis l'orthographe).
 * Sert à repérer les rimes et les rimes multisyllabiques ; marge d'erreur assumée.
 */
export function endVowels(line: string, lang: 'fr' | 'en' = 'fr', n = 3): string[] {
  let t = norm(line).replace(/'/g, '').split(' ').slice(-3).join(' ');
  if (lang === 'fr') {
    t = t.split(' ').map(w => w
      .replace(/(ets?|ez|aient|ais|ait|ai|ées?|és|é|ers)$/, 'E')  // finales en /e/ ou /ɛ/
      .replace(/(?<=..)er$/, 'E')
      .replace(/[sx]$/, '')                                      // pluriels muets
      .replace(/(?<=[aeiouyéèêàâîôûE].*)[tdp]$/, '')              // consonnes finales muettes
      .replace(/(?<=[^aeiouyéèêàâîôûE])e$/, '')                   // e muet
    ).join(' ');
    t = t
      .replace(/eau|au|ô/g, 'O')
      .replace(/ou|où|oû/g, 'U')
      .replace(/oi/g, 'W')
      .replace(/(ain|ein|in|im|un)(?![aeiouyéèê])/g, 'I~')
      .replace(/(an|en|am|em)(?![aeiouyéèê])/g, 'A~')
      .replace(/(on|om)(?![aeiouyéèê])/g, 'O~')
      .replace(/ai|ei|é|è|ê|ë/g, 'E')
      .replace(/[àâ]/g, 'a').replace(/[îï]/g, 'i').replace(/[ùû]/g, 'u');
    const toks = t.match(/I~|A~|O~|[OUWE]|[aeiouy]+/g) || [];
    return toks.map(x => (x.length > 1 && !x.includes('~') ? x[x.length - 1] : x)).slice(-n);
  }
  const toks = t.replace(/e\b/g, '').match(/[aeiouy]+/g) || [];
  return toks.slice(-n);
}

function rhymeDepth(a: string[], b: string[]): number {
  let d = 0;
  while (d < a.length && d < b.length && a[a.length - 1 - d] === b[b.length - 1 - d]) d++;
  return d;
}

const CHORUS_RE = /chorus|refrain|hook|post-chorus/i;

export function analyzeLyrics(text: string, sheet: WritingSheet): FidelityReport {
  const sections = splitSections(text);
  const all = sections.flatMap(s => s.lines);
  const lang = detectLang(all.join('\n'));
  const syl = all.map(l => countSyllables(l, lang));
  const sorted = [...syl].sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const [lo, hi] = sheet.syllables;
  const inRange = syl.length ? syl.filter(n => n >= lo && n <= hi).length / syl.length : 0;
  const tooLong = all.filter((_, i) => syl[i] > hi);

  // Refrains : on mesure le refrain le plus long (les répétitions identiques de [Chorus] ne comptent qu'une fois).
  const choruses = sections.filter(s => CHORUS_RE.test(s.tag));
  let chorusRep: number | null = null;
  let chorusMax = 0;
  let chorusUnique = 0;
  if (choruses.length) {
    const ref = choruses.reduce((a, b) => (b.lines.length > a.lines.length ? b : a));
    chorusMax = ref.lines.length;
    chorusUnique = new Set(ref.lines.map(norm)).size;
    const counts = new Map<string, number>();
    ref.lines.forEach(l => counts.set(norm(l), (counts.get(norm(l)) || 0) + 1));
    const repeated = ref.lines.filter(l => (counts.get(norm(l)) || 0) > 1 || hasInLineRepetition(l)).length;
    chorusRep = ref.lines.length ? repeated / ref.lines.length : 0;
  }

  const words = norm(all.join(' ')).split(' ');
  const lexicon = lang === 'fr' ? LITERARY_FR : LITERARY_EN;
  const literaryWords = [...new Set(words.filter(w => lexicon.includes(w)))];
  const literaryHits = words.filter(w => lexicon.includes(w)).length;
  const literaryPer100 = all.length ? (literaryHits / all.length) * 100 : 0;

  let streetRate: number | null = null;
  if (sheet.minStreetRate > 0 && lang === 'fr') {
    const verseLines = sections.filter(s => !CHORUS_RE.test(s.tag)).flatMap(s => s.lines);
    const hit = verseLines.filter(l => norm(l).split(' ').some(w => STREET_FR.includes(w))).length;
    streetRate = verseLines.length ? hit / verseLines.length : 0;
  }

  // Ad-libs par section (hors sections instrumentales vides).
  const sung = sections.filter(s => s.lines.length > 0);
  const adlibsPerSection = sung.length ? sung.reduce((a, s) => a + s.adlibs, 0) / sung.length : 0;

  // Rimes dans les couplets : chaque ligne comparée à ses voisines (±1, ±2) de la même section.
  let rhymed = 0, multi = 0, verseCount = 0;
  const unrhymed: string[] = [];
  for (const s of sections.filter(x => !CHORUS_RE.test(x.tag))) {
    const keys = s.lines.map(l => endVowels(l, lang));
    keys.forEach((k, i) => {
      verseCount++;
      let best = 0;
      for (const j of [i - 2, i - 1, i + 1, i + 2]) if (j >= 0 && j < keys.length) best = Math.max(best, rhymeDepth(k, keys[j]));
      if (best >= 1) rhymed++;
      else if (unrhymed.length < 6) unrhymed.push(s.lines[i]);
      if (best >= 2) multi++;
    });
  }
  const rhymeRate = verseCount ? rhymed / verseCount : 0;
  const multiRate = verseCount ? multi / verseCount : 0;

  // Score pondéré : longueur 25, rimes 25, refrain 20, littéraire 15, ad-libs 10, argot 10.
  const parts: Array<[number, number]> = [];
  parts.push([25, Math.min(1, inRange / sheet.minLinesInRange)]);
  if (chorusRep !== null) {
    const repOk = Math.min(1, chorusRep / Math.max(0.01, sheet.chorusRepetition));
    const lenOk = chorusMax <= sheet.chorusMaxLines ? 1 : Math.max(0, 1 - (chorusMax - sheet.chorusMaxLines) / sheet.chorusMaxLines);
    parts.push([20, repOk * 0.8 + lenOk * 0.2]);
  } else {
    parts.push([20, 0.3]); // pas de refrain identifiable = écart
  }
  if (sheet.minRhymeRate > 0) {
    const r = Math.min(1, rhymeRate / sheet.minRhymeRate);
    const m = sheet.minMultiRate > 0 ? Math.min(1, multiRate / sheet.minMultiRate) : 1;
    parts.push([25, r * 0.5 + m * 0.5]);
  }
  const totalAdlibs = sections.reduce((a, s) => a + s.adlibs, 0);
  const adlibPerLine = all.length ? totalAdlibs / all.length : 0;
  if (sheet.minAdlibsPerSection > 0) {
    const enough = Math.min(1, adlibsPerSection / sheet.minAdlibsPerSection);
    parts.push([10, adlibPerLine > 0.7 ? enough * 0.5 : enough]); // ad-lib sur presque chaque ligne = mécanique
  }
  parts.push([15, literaryPer100 <= sheet.maxLiteraryPer100 ? 1 : Math.max(0, 1 - (literaryPer100 - sheet.maxLiteraryPer100) / 8)]);
  if (streetRate !== null) parts.push([10, Math.min(1, streetRate / sheet.minStreetRate)]);
  const weight = parts.reduce((a, [w]) => a + w, 0);
  const score = all.length ? Math.round(parts.reduce((a, [w, v]) => a + w * v, 0) / weight * 100) : 0;

  const issues: string[] = [];
  if (inRange < sheet.minLinesInRange) {
    const ex = tooLong.slice(0, 3).map(l => `"${l}"`).join(' / ');
    issues.push(`Only ${Math.round(inRange * 100)}% of lines are within ${lo}-${hi} syllables (target ${Math.round(sheet.minLinesInRange * 100)}%, median now ${median}). ${tooLong.length ? `Shorten or split lines such as: ${ex}.` : 'Lines are too short: develop them slightly.'}`);
  }
  if (chorusRep === null) {
    issues.push('No [Chorus] section found: add a short chorus with repeated lines.');
  } else {
    if (chorusRep < sheet.chorusRepetition) issues.push(`Chorus repetition is ${Math.round(chorusRep * 100)}% (target ≥${Math.round(sheet.chorusRepetition * 100)}%): repeat the hook line(s) word for word and/or repeat key words inside lines.`);
    if (chorusMax > sheet.chorusMaxLines) issues.push(`Chorus has ${chorusMax} lines (max ${sheet.chorusMaxLines}): cut it down to the hook.`);
  }
  if (literaryPer100 > sheet.maxLiteraryPer100) issues.push(`Too literary for this artist: replace ${literaryWords.slice(0, 8).map(w => `"${w}"`).join(', ')} with everyday words.`);
  if (streetRate !== null && streetRate < sheet.minStreetRate) issues.push(`Only ${Math.round(streetRate * 100)}% of verse lines carry street vocabulary (target ≥${Math.round(sheet.minStreetRate * 100)}%): use the artist's everyday slang naturally.`);

  if (sheet.minAdlibsPerSection > 0 && adlibsPerSection < sheet.minAdlibsPerSection) issues.push(`Only ${adlibsPerSection.toFixed(1)} ad-lib(s) per section (target ≥${sheet.minAdlibsPerSection}): add ad-libs in parentheses at line ends, in the artist's manner.`);
  if (sheet.minAdlibsPerSection > 0 && adlibPerLine > 0.7) issues.push(`Ad-libs on ${Math.round(adlibPerLine * 100)}% of lines: it sounds mechanical. Keep at most 1 ad-lib every 2 lines, varied, only where the voice breathes.`);
  if (sheet.minRhymeRate > 0 && rhymeRate < sheet.minRhymeRate) issues.push(`Only ${Math.round(rhymeRate * 100)}% of verse lines rhyme with a neighbour (target ≥${Math.round(sheet.minRhymeRate * 100)}%): rework line endings so they rhyme. Lines with no rhyme partner: ${unrhymed.slice(0, 6).map(l => `"${l}"`).join(' / ')}. Rewrite them (and their neighbour) as rhymed pairs with 2+ shared sounds, keeping the meaning.`);
  if (sheet.minMultiRate > 0 && multiRate < sheet.minMultiRate) issues.push(`Only ${Math.round(multiRate * 100)}% multisyllabic rhymes (target ≥${Math.round(sheet.minMultiRate * 100)}%): match the last 2-3 vowel sounds of paired lines.`);

  // Refrain d'une seule ligne répétée : monotone.
  const monotoneChorus = chorusRep !== null && sheet.id !== 'club' && chorusMax >= 3 && chorusUnique < 2;
  if (monotoneChorus) issues.push(`The chorus is a single line repeated ${chorusMax} times: write a 2-4 line hook (main line + answer/variation), then repeat it.`);
  // Étiquettes d'écriture recopiées dans le texte (« punchline », « hook »…).
  const craftLeaks = all.filter(l => /\b(punch ?lines?|multisyllabi\w*|ad-?libs?)\b/i.test(l));
  if (craftLeaks.length) issues.push(`Craft words written inside the lyrics (${craftLeaks.slice(0, 2).map(l => `"${l}"`).join(', ')}): a punchline is a line that lands, never the word "punchline". Rewrite those lines.`);
  // Bridge identique au refrain : pas de rupture.
  const bridge = sections.find(x => /bridge|pont/i.test(x.tag));
  const chorusSet = new Set(choruses.flatMap(c => c.lines.map(norm)));
  if (bridge && bridge.lines.length && bridge.lines.every(l => chorusSet.has(norm(l)))) issues.push('The bridge only repeats the chorus: write a real bridge (rupture, confession or twist), 2-4 new lines.');

  // Écart majeur = réécriture obligatoire, même si la moyenne pondérée est correcte.
  const majorGap = monotoneChorus || craftLeaks.length > 0
    || (sheet.minRhymeRate > 0 && rhymeRate < sheet.minRhymeRate * 0.85)
    || (sheet.minMultiRate > 0 && multiRate < sheet.minMultiRate * 0.5)
    || (streetRate !== null && streetRate < sheet.minStreetRate * 0.5)
    || literaryPer100 > sheet.maxLiteraryPer100 * 2;
  const capped = majorGap ? Math.min(score, FIDELITY_REWRITE_THRESHOLD - 1) : score;
  const finalScore = issues.length && capped >= 100 ? 99 : capped;

  const summaryFr = [
    `Fidélité ${finalScore}/100 (${sheet.label})`,
    `${Math.round(inRange * 100)}% des lignes entre ${lo} et ${hi} syllabes, médiane ${median}`,
    chorusRep === null ? 'aucun refrain détecté' : `refrain répété à ${Math.round(chorusRep * 100)}%`,
    literaryWords.length ? `mots littéraires : ${literaryWords.slice(0, 5).join(', ')}` : 'aucun mot littéraire',
    streetRate === null ? '' : `argot dans ${Math.round(streetRate * 100)}% des lignes de couplet`,
    `${adlibsPerSection.toFixed(1)} ad-lib(s) par section`,
    `rimes ${Math.round(rhymeRate * 100)}% dont multisyllabiques ${Math.round(multiRate * 100)}%`,
  ].filter(Boolean).join(' · ');

  return {
    sheet: sheet.id, lang, score: finalScore, lines: all.length, medianSyllables: median,
    inRangeRate: inRange, chorusRepetition: chorusRep, chorusMaxLines: chorusMax,
    literaryPer100, literaryWords, streetRate, adlibsPerSection, rhymeRate, multiRate, issues, summaryFr,
  };
}

/** Seuil sous lequel une passe de réécriture est demandée. */
export const FIDELITY_REWRITE_THRESHOLD = 80;

export function buildFidelityFixInstruction(report: FidelityReport, sheet: WritingSheet, artist: string): string {
  return `[STYLE FIDELITY FIX — measured score ${report.score}/100 for "${artist}"]
The lyrics do not yet match how this artist writes. Fix ONLY these measured gaps, keep the theme, story, title, section tags and language:
${report.issues.map((i, n) => `${n + 1}. ${i}`).join('\n')}

${buildWritingSheetBlock(sheet, artist)}`;
}

// ── Noms d'artistes : jamais dans les sorties ───────────────────────────

/** Noms d'artistes connus (fiches) — utilisés pour nettoyer les champs de style. */
export const KNOWN_ARTIST_NAMES: string[] = [...new Set(ARTIST_SHEET.map(([k]) => k))];

/** Noms qui sont aussi des mots courants dans des paroles : jamais retirés des paroles. */
const COMMON_WORD_NAMES = new Set(['KALASH', 'SADE', 'GROS', 'TIF', 'REMA']);

function nameRegex(name: string): RegExp {
  const esc = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s.-]*');
  return new RegExp(`(^|[^\\p{L}\\p{N}])(${esc})(?=$|[^\\p{L}\\p{N}])`, 'giu');
}

/** Morceaux de noms trop courants pour être retirés seuls (« Smith », « West »…). */
const NAME_PART_STOP = new Set(['SMITH', 'JAMES', 'SCOTT', 'WEST', 'DEEP', 'MOBB', 'CHEB', 'CHEBA', 'BABY', 'MONSIEUR',
  'FRED', 'AGAIN', 'PUNK', 'DAFT', 'KING', 'MIND', 'TRICKS', 'HILL', 'CENTRAL', 'ALPHA', 'BURNA', 'BAD', 'THE', 'POST',
  'JUICE', 'TRAVIS', 'KANYE', 'MOHAMED', 'BILAL', 'NANCY', 'PEGGY', 'NATE', 'FREEZE', 'KALASH', 'CRIMINEL', 'LAMINE']);

function requestedNames(names: string[]): string[] {
  const full = names
    .flatMap(n => (n || '').split(/\s*(?:,|&|\/| x | feat\.? | ft\.? )\s*/i))
    .map(n => n.trim()).filter(n => n.length >= 2 && n.toLowerCase() !== 'none' && n.toLowerCase() !== 'custom');
  // Prénom / nom seuls (« Jorja », « Aalegra ») : retirés aussi, sauf mots trop courants.
  const parts = full.flatMap(n => n.split(/\s+/).length > 1 ? n.split(/\s+/) : [])
    .filter(p => p.length >= 4 && !NAME_PART_STOP.has(p.toUpperCase().replace(/[^A-ZÀ-Ü]/g, '')));
  return [...new Set([...full, ...parts])].sort((a, b) => b.length - a.length);
}

/** Retourne les noms trouvés dans un texte (insensible à la casse). */
export function findArtistNames(text: string, names: string[]): string[] {
  if (!text) return [];
  return names.filter(n => nameRegex(n).test(text));
}

/**
 * Retire les noms d'artistes d'un prompt de style (anglais) : « in the style of X », « X-style », « like X », « X ».
 * Nettoie aussi la ponctuation laissée orpheline.
 */
export function stripNamesFromStyle(text: string, names: string[]): string {
  if (!text) return text;
  let out = text;
  for (const n of names) {
    const esc = n.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s.-]*');
    out = out
      .replace(new RegExp(`\\b(in the (vein|style|spirit|mold) of|inspired by|reminiscent of|à la|a la|like|similar to|influenced by|style of)\\s+${esc}('s)?`, 'giu'), ' ')
      .replace(new RegExp(`${esc}('s)?[\\s-]*(style|inspired|esque|like|type|vibes?)\\b`, 'giu'), ' ')
      .replace(nameRegex(n), '$1');
  }
  return out
    .replace(/\(\s*\)|\[\s*\]/g, '')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/([,;:])\s*([,;:])+/g, '$1')
    .replace(/^\s*[,;:]\s*|\s*[,;:]\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Retire les étiquettes d'écriture que le modèle recopie parfois (« Punchline froide : … »). */
export function stripCraftLabels(text: string): string {
  if (!text) return text;
  return text.replace(/^([ \t]*)(punch(?:line)?|hook|ad-?lib|rime|refrain|multisyllabique)s?\b[^:\n]{0,25}:\s*/gimu, '$1');
}

/** Retire des paroles les noms demandés (artiste de référence + 2e artiste). */
export function stripNamesFromLyrics(text: string, names: string[]): string {
  if (!text) return text;
  let out = text;
  for (const n of names) {
    if (COMMON_WORD_NAMES.has(n.toUpperCase())) continue;
    out = out.replace(nameRegex(n), '$1');
  }
  return out
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.!?)])/g, '$1')
    .replace(/[ \t]+$/gm, '');
}

/**
 * Retire des paroles le vocabulaire de prompt que le modèle recopie depuis le Style
 * (vu dans des chansons réelles : « (Yeah, X style, wallah) », « 130 BPM dans la tête », « baritone qui perce »).
 * Ne touche pas aux lignes de balises [ … ].
 */
export function stripPromptJargon(text: string, knownNames: string[] = KNOWN_ARTIST_NAMES): string {
  if (!text) return text;
  const names = knownNames
    .filter(n => n && n.length >= 3 && !COMMON_WORD_NAMES.has(n.toUpperCase()))
    .map(n => n.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s.-]*'));
  const known = names.length ? new RegExp(`(?:\\b(?:style|façon|à la)\\s+(?:${names.join('|')})|(?:${names.join('|')})[\\s-]*style)(?=$|[^\\p{L}\\p{N}])`, 'giu') : null;
  const clean = (line: string) => {
    if (/^\s*\[[^\]]*\]\s*$/.test(line)) return line;
    let out = line;
    if (known) out = out.replace(known, ' ');
    out = out
      // « Nom style » dans un ad-lib (…) : nom inconnu des fiches, mais forme sans ambiguïté entre parenthèses
      .replace(/\([^)]*\)/g, m => m.replace(/(^|[^\p{L}\p{N}])(?:\p{Lu}[\p{L}\p{N}'’.-]*\s+){1,3}style(?=$|[^\p{L}\p{N}])/gu, '$1'))
      .replace(/\b\d{2,3}\s*BPM\b|\bBPM\b/gi, ' ')
      .replace(/(^|[^\p{L}])(?:baritone|baryton|ad-?libs?)(?=$|[^\p{L}])/giu, '$1');
    if (out === line) return line;
    return out
      .replace(/\(\s*[,;]?\s*/g, '(').replace(/\s*[,;]?\s*\)/g, ')')
      .replace(/\(\s*\)/g, '')
      .replace(/([,;:])\s*([,;:])+/g, '$1')
      .replace(/^(\s*)[,;:]\s*/, '$1')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/ +([,.!?)])/g, '$1')
      .replace(/[ \t]+$/, '');
  };
  return text.split('\n').map(clean).join('\n');
}

export interface NameGuardResult { found: string[]; }

/**
 * Garde-fou « jamais de nom d'artiste » sur une sortie complète (objet générique).
 * Champs de style : noms demandés + tous les noms connus. Paroles/titre : noms demandés.
 * Modifie l'objet en place et renvoie les noms trouvés avant nettoyage.
 */
export function enforceNoArtistNames(out: any, refNames: string[]): NameGuardResult {
  const requested = requestedNames(refNames);
  const styleNames = [...new Set([...requested, ...KNOWN_ARTIST_NAMES])].filter(n => !COMMON_WORD_NAMES.has(n.toUpperCase()) || requested.includes(n));
  const lyricNames = requested.filter(n => !COMMON_WORD_NAMES.has(n.toUpperCase()));
  const found = new Set<string>();
  const style = (v: any) => {
    if (typeof v !== 'string') return v;
    findArtistNames(v, styleNames).forEach(n => found.add(n));
    return stripNamesFromStyle(v, styleNames);
  };
  const lyr = (v: any) => {
    if (typeof v !== 'string') return v;
    findArtistNames(v, lyricNames).forEach(n => found.add(n));
    return stripCraftLabels(stripNamesFromLyrics(stripPromptJargon(v, [...KNOWN_ARTIST_NAMES, ...lyricNames]), lyricNames));
  };
  if (!out || typeof out !== 'object') return { found: [] };
  for (const k of ['sunoPrompt', 'negativePrompt', 'weirdnessGuidance']) if (k in out) out[k] = style(out[k]);
  if (Array.isArray(out.sunoPrompts)) out.sunoPrompts = out.sunoPrompts.map(style);
  for (const k of ['lyrics', 'rawLyricsText', 'lipSyncExcerpt', 'songTitle', 'title', 'artistName']) if (k in out) out[k] = lyr(out[k]);
  if (Array.isArray(out.structuredLyrics)) {
    out.structuredLyrics = out.structuredLyrics.map((s: any) => (s && typeof s.text === 'string' ? { ...s, text: lyr(s.text), prompt: style(s.prompt) } : s));
  }
  // Nom d'artiste fictif vidé par le nettoyage : on garde une valeur neutre.
  if ('artistName' in out && !String(out.artistName || '').trim()) out.artistName = 'Artiste';
  for (const k of ['songTitle', 'title']) if (k in out && !String(out[k] || '').trim()) out[k] = 'Sans titre';
  return { found: [...found] };
}
