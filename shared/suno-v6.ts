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
