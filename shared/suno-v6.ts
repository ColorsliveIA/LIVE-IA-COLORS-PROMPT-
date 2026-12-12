/**
 * Format de sortie Suno v6.
 *
 * Faits (vérifiés le 2026-12-12) :
 * - Suno v6 sorti le 2026-09-09 ; les modèles antérieurs sont retirés pour les nouvelles générations.
 * - Suno n'a publié aucune documentation sur les métatags entre crochets en v6. Les métatags
 *   « avancés » de v5.5 ([Vocal Style: …], [Mood: …], etc.) ont donc un effet non garanti.
 * - Le slider Variety (v6) réécrit le prompt de style ; Suno recommande 0 pour garder le style tel quel.
 * - Le champ Exclude (Advanced Options) est le moyen documenté d'exclure des éléments.
 */

/** Clés des métatags v5.5 « avancés » (une ligne entière du type [Clé: valeur]). */
export const ADVANCED_METATAG_KEYS = [
  "Vocal Style",
  "Vocal Effect",
  "Mood",
  "Energy",
  "Texture",
  "Instrument",
] as const;

const ADVANCED_LINE = new RegExp(
  String.raw`^\s*\[\s*(?:${ADVANCED_METATAG_KEYS.map(k => k.replace(/ /g, "\\s+")).join("|")})\s*:[^\]]*\]\s*$`,
  "i",
);

/** Retire les lignes qui ne contiennent qu'un métatag avancé. Les balises de structure ([Verse], [Chorus]…) sont conservées. */
export function stripAdvancedMetatags(text: string): string {
  return text
    .split("\n")
    .filter(line => !ADVANCED_LINE.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Réglages Suno v6 recommandés par l'app, en plus de Weirdness et Style Influence (calculés par artiste). */
export const SUNO_V6_RECOMMENDED = {
  variety: 0,
} as const;

// ── Nettoyage de sortie (issu de l'analyse des 195 chansons Suno du compte, 2026-12-12) ──

const SECTION_TAG_LINE = /^\s*\[([^\]]+)\]\s*$/;

function normTag(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * Retire une balise de section déjà présente en tête du texte quand elle répète le type
 * (évite « [Intro]\n[Intro] », trouvé dans 33 chansons).
 */
export function stripLeadingSectionTag(type: string, text: string): string {
  const lines = text.split('\n');
  const m = lines[0]?.match(SECTION_TAG_LINE);
  if (m && normTag(m[1]) === normTag(type)) return lines.slice(1).join('\n').trim();
  return text;
}

const NEGATION = /^\s*(?:no|non|without|sans|avoid|pas de)\s+/i;

function splitList(text: string): string[] {
  return text.split(/[,;\n]/).map(s => s.trim().replace(/^[-‑–•]\s*/, '').replace(/\.$/, '').trim()).filter(Boolean);
}

/**
 * Déplace les clauses négatives (« no EDM drop », « without autotune ») du Style vers l'Exclude.
 * Suno v6 peut réécrire le Style : une négation y risque d'être lue comme une consigne positive.
 */
export function moveStyleNegations(style: string): { style: string; negatives: string[] } {
  const negatives: string[] = [];
  const parts = style.split(/(?<=[,;])/); // garde le séparateur à la fin de chaque morceau
  const kept: string[] = [];
  for (const part of parts) {
    const clause = part.replace(/[,;]\s*$/, '').trim().replace(/\.$/, '');
    if (NEGATION.test(clause) && clause.split(/\s+/).length <= 8) {
      negatives.push(clause.replace(NEGATION, '').trim());
    } else {
      kept.push(part);
    }
  }
  const out = kept.join('').replace(/\s{2,}/g, ' ').replace(/\s*[,;]\s*$/, '').trim();
  return { style: out, negatives: negatives.filter(Boolean) };
}

/**
 * Champ Exclude propre : sans « no » en tête (double négation, vue dans 41 chansons),
 * sans doublon, et sans élément demandé dans le Style (cas d'un Exclude identique au Style).
 */
export function cleanExclude(exclude: string, styles: string[] = [], extra: string[] = []): string {
  const styleItems = new Set(styles.flatMap(splitList).map(normTag));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...splitList(exclude || ''), ...extra]) {
    const item = raw.replace(NEGATION, '').trim();
    const key = normTag(item);
    if (!key || seen.has(key) || styleItems.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.join(', ');
}

/** Démarrage direct : voix dès la première mesure (besoin récurrent, chanson n°1 du compte). */
export const COLD_OPEN = {
  style: 'cold open, vocals on bar one',
  exclude: ['long intro', 'instrumental intro'],
} as const;

export function addColdOpen(style: string): string {
  if (/cold open|vocals on bar one/i.test(style)) return style;
  return `${COLD_OPEN.style}, ${style}`;
}
