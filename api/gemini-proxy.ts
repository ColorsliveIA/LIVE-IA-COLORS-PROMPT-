import { VercelRequest, VercelResponse } from "@vercel/node";
import { GoogleGenAI } from "@google/genai";
import { createRateLimiter } from "../shared/rate-limit.js";
import { GEMINI_CHAIN, GEMINI_LEGACY_ALIASES, getGeminiChain } from "../shared/models.js";

function getApiKeys(): string[] {
  const keys: string[] = [];
  const multiKeys = process.env.GEMINI_API_KEYS;
  if (multiKeys) keys.push(...multiKeys.split(",").map(k => k.trim()).filter(Boolean));
  const singleKey = process.env.GEMINI_API_KEY;
  if (singleKey && !keys.includes(singleKey)) keys.push(singleKey);
  return keys;
}

const keysCooldown = new Map<string, number>();
const KEY_COOLDOWN_MS = 60_000;

function getAvailableKeyIndex(keys: string[]): number {
  const now = Date.now();
  for (let i = 0; i < keys.length; i++) {
    if (now >= (keysCooldown.get(keys[i]) || 0)) return i;
  }
  let bestIndex = 0, soonest = Infinity;
  for (let i = 0; i < keys.length; i++) {
    const t = keysCooldown.get(keys[i]) || 0;
    if (t < soonest) { soonest = t; bestIndex = i; }
  }
  return bestIndex;
}

function markKeyRateLimited(key: string): void {
  keysCooldown.set(key, Date.now() + KEY_COOLDOWN_MS);
}

const isRateLimited = createRateLimiter(10, 60);
const MAX_REQUEST_SIZE_BYTES = 500_000;

// ── Modèles : source unique dans shared/models.ts ──
const ALLOWED_MODELS = new Set<string>([...GEMINI_CHAIN, ...GEMINI_LEGACY_ALIASES]);

const ALLOWED_ORIGINS = [
  "https://live-ia-colors-prompt.vercel.app",
  "https://live-ia-colors-prompt-sn4y.vercel.app",
  "http://localhost:5173",
  "http://localhost:3000",
];

function setCorsHeaders(req: VercelRequest, res: VercelResponse): boolean {
  const origin = req.headers.origin || "";
  if (ALLOWED_ORIGINS.includes(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");
  if (req.method === "OPTIONS") { res.status(204).end(); return true; }
  return false;
}

const responseCache = new Map<string, { text: string; cachedAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getCacheKey(model: string, contents: any, config: any): string {
  if (typeof contents === "string" && contents.length < 500) {
    return `${model}:${contents}:${JSON.stringify(config?.responseSchema || "")}`;
  }
  return "";
}

// ── Normalize error status — handles both numeric 404 and string "NOT_FOUND" ──
function getErrorStatus(e: any): number | string {
  return e?.status ?? e?.error?.code ?? e?.error?.status ?? 0;
}

function is404Error(e: any): boolean {
  const s = getErrorStatus(e);
  return s === 404 || s === "NOT_FOUND" || String(s).toUpperCase() === "NOT_FOUND" ||
    (e?.message && (e.message.includes("not found") || e.message.includes("NOT_FOUND") ||
      e.message.includes("no longer available") || e.message.includes("deprecated")));
}

function is429Error(e: any): boolean {
  const s = getErrorStatus(e);
  return s === 429 || s === "RESOURCE_EXHAUSTED" ||
    (e?.message && (e.message.includes("429") || e.message.includes("RESOURCE_EXHAUSTED")));
}

function is503Error(e: any): boolean {
  const s = getErrorStatus(e);
  return s === 503 || s === "UNAVAILABLE" ||
    (e?.message && (e.message.includes("503") || e.message.includes("high demand")));
}

function isKeyInvalidError(e: any): boolean {
  const s = getErrorStatus(e);
  return (s === 400 || s === 403) && (
    (e?.message && (e.message.includes("API_KEY") || e.message.includes("API key"))) ||
    e?.error?.details?.some?.((d: any) => d?.reason === "API_KEY_INVALID")
  );
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCorsHeaders(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.socket?.remoteAddress || "unknown";
  const rateCheck = isRateLimited(ip);
  if (rateCheck.limited) {
    res.setHeader("Retry-After", String(rateCheck.retryAfter || 60));
    return res.status(429).json({ error: "Rate limit exceeded. Please wait.", retryAfter: rateCheck.retryAfter });
  }

  const contentLength = parseInt(req.headers["content-length"] || "0", 10);
  if (contentLength > MAX_REQUEST_SIZE_BYTES) return res.status(413).json({ error: "Request payload too large" });

  const apiKeys = getApiKeys();
  if (apiKeys.length === 0) {
    return res.status(500).json({ error: "GEMINI_API_KEY is not configured on server" });
  }

  try {
    const { model, contents, config } = req.body;
    if (!model || !contents) return res.status(400).json({ error: "Missing required fields: model and contents" });
    if (!ALLOWED_MODELS.has(model)) {
      return res.status(400).json({ error: `Model "${model}" is not allowed. Use: ${[...ALLOWED_MODELS].join(", ")}` });
    }

    const cacheKey = getCacheKey(model, contents, config);
    if (cacheKey) {
      const cached = responseCache.get(cacheKey);
      if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
        return res.status(200).json({ text: cached.text, cached: true });
      }
    }

    // Anciens noms → modèle principal ; puis chaîne de repli à partir du modèle demandé
    // La chaîne serveur (surchargeable via GEMINI_MODELS) fait foi ; le modèle demandé passe en tête s'il en fait partie.
    const chain = getGeminiChain(process.env.GEMINI_MODELS);
    const requested = GEMINI_LEGACY_ALIASES.includes(model) ? chain[0] : model;
    const modelsToTry = chain.includes(requested) ? [requested, ...chain.filter(m => m !== requested)] : chain;
    const tried: string[] = [];
    let lastError: any = null;

    for (let keyAttempt = 0; keyAttempt < apiKeys.length; keyAttempt++) {
      const keyIndex = getAvailableKeyIndex(apiKeys);
      const currentKey = apiKeys[keyIndex];
      const ai = new GoogleGenAI({ apiKey: currentKey });
      let keyHit429 = false;

      for (const currentModel of modelsToTry) {
        try {
          const response = await ai.models.generateContent({ model: currentModel, contents, config });
          const text = response.text || "";
          if (cacheKey && text.length < 10_000) {
            responseCache.set(cacheKey, { text, cachedAt: Date.now() });
            if (responseCache.size > 200) {
              const now = Date.now();
              for (const [k, v] of responseCache) { if (now - v.cachedAt > CACHE_TTL_MS) responseCache.delete(k); }
            }
          }
          return res.status(200).json({ text, model: currentModel, keyUsed: keyIndex + 1 });
        } catch (e: any) {
          lastError = e;
          if (is429Error(e) || isKeyInvalidError(e)) {
            keyHit429 = true;
            markKeyRateLimited(currentKey);
            console.warn(`Key #${keyIndex + 1} hit rate limit/invalid on ${currentModel}, rotating...`);
            break;
          }
          // Toute autre erreur (404, 400 modèle inconnu, 5xx, timeout…) → modèle suivant de la chaîne
          tried.push(`${currentModel}: ${String(e?.message || getErrorStatus(e)).slice(0, 120)}`);
          console.warn(`Model ${currentModel} failed (${getErrorStatus(e)}), trying next model...`);
          continue;
        }
      }

      if (keyHit429) continue;
      break;
    }

    console.error("Gemini API error (all attempts exhausted):", lastError?.message || lastError);
    let statusCode = 500;
    let message = `Gemini : tous les modèles ont échoué. ${tried.join(" | ") || lastError?.message || ""}`.trim();
    if (isKeyInvalidError(lastError)) { statusCode = 401; message = `Clé API Gemini refusée par Google (${apiKeys.length} clé(s) essayée(s)). Crée une nouvelle clé sur Google AI Studio et remplace GEMINI_API_KEY dans les variables Vercel, puis redéploie.`; }
    else if (is429Error(lastError)) { statusCode = 429; message = `Rate limit on all ${apiKeys.length} key(s). Please wait.`; }
    else if (is503Error(lastError)) { statusCode = 503; message = "Gemini API temporarily unavailable. Retry."; }
    return res.status(statusCode).json({ error: message });

  } catch (unexpectedError: any) {
    console.error("Unexpected proxy error:", unexpectedError?.message || unexpectedError);
    return res.status(500).json({ error: `Unexpected error: ${unexpectedError?.message || "Unknown error"}` });
  }
}
