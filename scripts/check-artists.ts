/**
 * Vérifie que chaque artiste de la liste a un profil et une fiche Sonic DNA propres
 * (pas le profil générique), et que les noms proches ne se confondent pas.
 * Lancer : npx tsx scripts/check-artists.ts
 */
import { MUSIC_ARTISTS } from '../src/constants';
import { getArtistSpecificInstructions } from '../src/services/artist-profiles';
import { getArtistSonicDNA } from '../src/services/sonic-dna';
import { sameName } from '../shared/artist-match';

const failures: string[] = [];
for (const a of MUSIC_ARTISTS as Array<{ name: string }>) {
  if (a.name === 'CUSTOM') continue;
  const dna = getArtistSonicDNA(a.name);
  if (!dna || dna.artist === 'DEFAULT') failures.push(`${a.name} : aucune fiche Sonic DNA`);
  else if (!sameName(dna.artist, a.name)) failures.push(`${a.name} : fiche d'un autre artiste (${dna.artist})`);
  if (!getArtistSpecificInstructions(a.name)) failures.push(`${a.name} : aucun profil`);
}
const pairs: Array<[string, string]> = [['KALASH CRIMINEL', 'KALASH'], ['DINOS', 'PNL'], ['ANGÈLE', 'ANGELE'], ['ROSALÍA', 'ROSALIA'], ["RIM'K", 'RIMK']];
for (const [name, expected] of pairs) {
  const head = getArtistSpecificInstructions(name).split('\n')[0];
  const dna = getArtistSonicDNA(name)?.artist || '';
  if (name === 'KALASH CRIMINEL' || name === 'DINOS') {
    if (!sameName(dna, name)) failures.push(`${name} : fiche ${dna}`);
    if (/DANCEHALL|PNL|CLOUD/i.test(head)) failures.push(`${name} : profil de ${expected} (${head})`);
  } else if (!sameName(dna, expected)) failures.push(`${name} : fiche ${dna}, attendu ${expected}`);
}
console.log(failures.length ? failures.join('\n') : `OK : ${MUSIC_ARTISTS.length - 1} artistes, tous avec profil et fiche propres`);
process.exit(failures.length ? 1 : 0);
