/**
 * Source unique des modèles d'IA utilisés par l'app (client + fonctions Vercel).
 * Changer un modèle = modifier ce fichier uniquement.
 *
 * Vérifié le 2026-12-12 :
 * - Gemini : gemini-3.8-flash GA le 2026-09-02 ; la famille 2.5 est réservée aux comptes
 *   l'ayant utilisée récemment depuis le 2026-09-18 ; 2.0 arrêtée le 2026-06-01.
 *   https://ai.google.dev/gemini-api/docs/changelog
 * - xAI : grok-3-mini et grok-2-1212 arrêtés le 2026-10-14 ; grok-4.7 documenté comme
 *   modèle courant, grok-4.3 cible des redirections xAI.
 *   https://docs.grok.com/developers/models — https://manifest.build/models/xai/
 */

export const GEMINI_PRIMARY = "gemini-3.8-flash";
export const GEMINI_FALLBACKS = ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-2.5-flash", "gemini-2.5-flash-lite"] as const;
/** Ordre d'essai côté serveur. Surchargeable via la variable Vercel GEMINI_MODELS (liste séparée par des virgules). */
export const GEMINI_CHAIN: readonly string[] = [GEMINI_PRIMARY, ...GEMINI_FALLBACKS];

export function getGeminiChain(envValue?: string): string[] {
  const fromEnv = (envValue || "").split(",").map(s => s.trim()).filter(Boolean);
  return fromEnv.length > 0 ? fromEnv : [...GEMINI_CHAIN];
}

/** Anciens noms encore envoyés par d'anciens clients en cache : redirigés vers le modèle principal. */
export const GEMINI_LEGACY_ALIASES: readonly string[] = [
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-2.5-pro",
  "gemini-2.5-flash-preview-05-20",
];

/** Ordre d'essai par défaut. Surchargeable sans toucher au code via la variable Vercel GROK_MODELS (liste séparée par des virgules). */
export const GROK_DEFAULT_CHAIN: readonly string[] = ["grok-4.3", "grok-4.7"];

export function getGrokChain(envValue?: string): string[] {
  const fromEnv = (envValue || "").split(",").map(s => s.trim()).filter(Boolean);
  return fromEnv.length > 0 ? fromEnv : [...GROK_DEFAULT_CHAIN];
}
