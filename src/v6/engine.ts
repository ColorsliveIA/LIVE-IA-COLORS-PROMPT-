/**
 * Adaptateur V6 : une seule fonction de génération pour les deux moteurs.
 * Le moteur existant (services Gemini/Grok, profils, Sonic DNA, autocorrection) est réutilisé tel quel.
 */
import { generateMusicContext } from '../services/gemini';
import { generateGrokFull } from '../services/grok-lyrics';
import { getArtistSunoSettings } from '../services/sonic-dna';
import { MUSIC_ARTISTS } from '../constants';
import { SUNO_V6_RECOMMENDED, stripLeadingSectionTag, moveStyleNegations, cleanExclude, addColdOpen, COLD_OPEN } from '../../shared/suno-v6';
import { parseBpmRange, alignBpm } from '../../shared/bpm';

export type Engine = 'gemini' | 'grok';

export interface Artist { id: string; name: string; sub: string; weirdness?: number; styleInfluence?: number; }

export const ARTISTS: Artist[] = (MUSIC_ARTISTS as Artist[])
  .filter(a => a.name && a.name !== 'CUSTOM')
  .sort((a, b) => a.name.localeCompare(b.name, 'fr'));

export const LANGUAGES = [
  { value: 'AUCUNE', label: "Celle de l'artiste" },
  { value: 'FRANÇAIS', label: 'Français' },
  { value: 'ANGLAIS', label: 'Anglais' },
  { value: 'ESPAGNOL', label: 'Espagnol' },
  { value: 'ARABE', label: 'Arabe' },
  { value: 'PORTUGAIS', label: 'Portugais' },
  { value: 'ITALIEN', label: 'Italien' },
];

export interface Advanced {
  energy: number;            // 0-100
  intensity: number;         // 0-100
  secondArtist: string;      // '' = aucun
  extraExclude: string;      // ajouté au champ Exclude
  coldOpen: boolean;         // voix dès la 1re mesure, pas d'intro longue
}

export const DEFAULT_ADVANCED: Advanced = { energy: 60, intensity: 60, secondArtist: '', extraExclude: '', coldOpen: true };

export interface Section { id: string; type: string; text: string; }

export interface SongResult {
  id: string;
  createdAt: number;
  engine: Engine;
  model?: string;
  artist: string;
  theme: string;
  title: string;
  styles: string[];          // V1, V2, V3 (au moins 1)
  exclude: string;
  sections: Section[];
  settings: { weirdness: number | null; styleInfluence: number | null; variety: number; bpm?: string; key?: string };
  /** Fidélité d'écriture mesurée (0-100) et résumé lisible ; absent sur les anciens historiques. */
  fidelity?: { score: number; summary: string; rewritten: boolean };
}

export interface GenerateInput { artist: string; theme: string; language: string; engine: Engine; advanced: Advanced; }

const TIMEOUT_MS = 110_000;

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('La génération a dépassé 110 s. Relance, ou change de moteur.')), TIMEOUT_MS)),
  ]);
}

export async function generateSong(input: GenerateInput): Promise<SongResult> {
  const { artist, theme, language, engine, advanced } = input;
  const meta = ARTISTS.find(a => a.name === artist);
  const genre = meta?.sub || '';
  const dna = getArtistSunoSettings(artist);
  const weirdness = dna?.weirdness ?? meta?.weirdness ?? 20;
  const styleInfluence = dna?.styleInfluence ?? meta?.styleInfluence ?? 80;

  let raw: any;
  if (engine === 'grok') {
    raw = await withTimeout(generateGrokFull({
      theme: theme || 'freestyle',
      language: language === 'AUCUNE' ? 'FRANÇAIS' : language,
      artist,
      genre,
      energy: advanced.energy,
      mode: 'all',
      styleBlend: advanced.secondArtist ? `${advanced.secondArtist} (20-30%)` : '',
      negativePrompt: advanced.extraExclude,
      weirdness,
      styleInfluence,
      advancedTags: [],
    }));
  } else {
    raw = await withTimeout(generateMusicContext(
      genre, '', theme, artist, language, artist, '', false,
      advanced.energy, advanced.intensity,
      '', '', '', '', '', '', '', '', '', null,
      undefined, '', undefined, advanced.extraExclude,
      weirdness, styleInfluence, 'none', 'none',
      advanced.secondArtist || 'none', [], 'all',
    ));
  }

  const rawStyles: string[] = (Array.isArray(raw?.sunoPrompts) && raw.sunoPrompts.filter(Boolean).length > 0)
    ? raw.sunoPrompts.filter(Boolean).slice(0, 3)
    : [raw?.sunoPrompt].filter(Boolean);
  // Tempo cohérent avec la fiche : V1 strictement dans la plage, V2/V3 avec ±10 BPM de marge (variations voulues).
  const bpmRange = parseBpmRange(dna?.bpmRange);
  // Négations sorties du Style (vers l'Exclude), puis démarrage direct si demandé.
  const styleNegatives: string[] = [];
  const styles = rawStyles.map((t, i) => {
    const moved = moveStyleNegations(alignBpm(t, bpmRange, i === 0 ? 0 : 10).text);
    styleNegatives.push(...moved.negatives);
    return advanced.coldOpen !== false ? addColdOpen(moved.style) : moved.style;
  });
  const exclude = cleanExclude(raw?.negativePrompt || '', styles, [
    ...styleNegatives,
    ...(advanced.coldOpen !== false ? COLD_OPEN.exclude : []),
  ]);
  const sections: Section[] = (raw?.structuredLyrics || [])
    .map((v: any, i: number) => {
      const type = String(v.type || 'verse');
      return { id: v.id || `s${i}`, type, text: stripLeadingSectionTag(type, String(v.text || '').trim()) };
    })
    .filter((v: Section) => v.text.length > 0);

  if (styles.length === 0 || sections.length === 0) {
    throw new Error(raw?.quality?.message || 'Le moteur a renvoyé un résultat incomplet. Relance la génération.');
  }

  return {
    id: Math.random().toString(36).slice(2, 10),
    createdAt: Date.now(),
    engine,
    model: raw?.model,
    artist,
    theme,
    title: raw?.songTitle || 'Sans titre',
    styles,
    exclude,
    sections,
    settings: { weirdness, styleInfluence, variety: SUNO_V6_RECOMMENDED.variety, bpm: dna?.bpmRange, key: dna?.key },
    fidelity: toFidelity(raw?.fidelity || raw?._diagnostics?.fidelity),
  };
}

function toFidelity(f: any): SongResult['fidelity'] {
  return f && typeof f.score === 'number' ? { score: f.score, summary: String(f.summary || ''), rewritten: !!f.rewritten } : undefined;
}

/** Paroles au format du champ Lyrics de Suno. */
export function lyricsToText(sections: Section[]): string {
  return sections.map(s => `[${capitalize(s.type)}]\n${stripLeadingSectionTag(s.type, s.text)}`).join('\n\n');
}

function capitalize(t: string) {
  return t.replace(/(^|[\s-])([a-z])/g, (_m, p, c) => p + c.toUpperCase());
}

// ── Historique local (10 dernières chansons) ──
const HISTORY_KEY = 'suno.v6.history';
export function loadHistory(): SongResult[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
}
export function saveHistory(items: SongResult[]) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 10))); } catch { /* stockage plein ou indisponible */ }
}
