/**
 * Correspondance des noms d'artistes, commune à tous les profils.
 *
 * Deux défauts corrigés :
 *  - les accents et apostrophes cassaient la recherche (ANGÈLE ≠ ANGELE, ROSALÍA ≠ ROSALIA,
 *    RIM'K ≠ RIMK) : l'artiste tombait sur le profil générique ;
 *  - la recherche par sous-chaîne donnait le mauvais profil (DINOS contient NOS → profil PNL,
 *    KALASH CRIMINEL contient KALASH → profil dancehall martiniquais).
 */

/** Majuscules, sans accents, sans apostrophes ni points, espaces normalisés. */
export function foldName(s: string): string {
  return (s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/['’`.]/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

/** Vrai si `key` apparaît comme mot(s) entier(s) dans `haystack` (comparaison repliée). */
export function nameMatches(haystack: string, key: string): boolean {
  const h = ` ${foldName(haystack)} `;
  const k = foldName(key);
  return !!k && h.includes(` ${k} `);
}

/** Vrai si les deux noms sont identiques une fois repliés. */
export function sameName(a: string, b: string): boolean {
  const fa = foldName(a);
  return !!fa && fa === foldName(b);
}
