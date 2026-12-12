/**
 * Appel xAI chat-completions avec :
 *  - effort de raisonnement réduit (les modèles grok-4.x raisonnent longuement par défaut :
 *    ~105-120 s mesurés le 2026-12-12 sur /api/grok-scan, au ras du maxDuration Vercel de 120 s) ;
 *  - repli sans le paramètre si xAI le refuse (HTTP 400/422 qui le mentionne) ;
 *  - délai maximal par tentative, pour laisser le temps d'essayer le modèle suivant.
 *
 * Effort surchargeable via la variable Vercel GROK_REASONING_EFFORT (none | low | medium | high | off).
 */
const XAI_URL = "https://api.x.ai/v1/chat/completions";

export const GROK_ATTEMPT_TIMEOUT_MS = 55_000;

function getReasoningEffort(): string | null {
  const v = (process.env.GROK_REASONING_EFFORT || "low").trim().toLowerCase();
  return v === "off" || v === "" ? null : v;
}

async function post(apiKey: string, body: Record<string, unknown>, signal: AbortSignal): Promise<Response> {
  return fetch(XAI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify(body),
    signal,
  });
}

export async function fetchGrok(
  apiKey: string,
  body: Record<string, unknown>,
  timeoutMs: number = GROK_ATTEMPT_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const effort = getReasoningEffort();
    if (!effort) return await post(apiKey, body, controller.signal);

    const first = await post(apiKey, { ...body, reasoning_effort: effort }, controller.signal);
    if (first.status !== 400 && first.status !== 422) return first;

    const errText = await first.text().catch(() => "");
    if (!/reasoning/i.test(errText)) {
      // Erreur sans rapport avec le paramètre : on la renvoie telle quelle.
      return new Response(errText, { status: first.status });
    }
    console.warn(`Grok: reasoning_effort refusé pour model=${body.model}, nouvel essai sans le paramètre`);
    return await post(apiKey, body, controller.signal);
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(`Grok timeout après ${Math.round(timeoutMs / 1000)} s (model=${body.model})`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
