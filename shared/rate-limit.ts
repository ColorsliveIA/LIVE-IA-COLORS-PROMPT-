/**
 * Limiteur d'appels en mémoire, partagé par les fonctions /api.
 * Limite : la mémoire est propre à chaque instance Vercel, donc la limite est
 * approximative sous forte charge. Elle bloque l'abus simple (boucle de script).
 */
interface RateBucket { count: number; resetAt: number; }

export function createRateLimiter(maxPerIpPerMinute: number, maxGlobalPerMinute: number) {
  const ipBuckets = new Map<string, RateBucket>();
  const globalBucket: RateBucket = { count: 0, resetAt: 0 };

  return function isRateLimited(ip: string): { limited: boolean; retryAfter?: number } {
    const now = Date.now();
    if (now > globalBucket.resetAt) { globalBucket.count = 0; globalBucket.resetAt = now + 60_000; }
    if (globalBucket.count >= maxGlobalPerMinute) {
      return { limited: true, retryAfter: Math.ceil((globalBucket.resetAt - now) / 1000) };
    }
    let bucket = ipBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) { bucket = { count: 0, resetAt: now + 60_000 }; ipBuckets.set(ip, bucket); }
    if (bucket.count >= maxPerIpPerMinute) {
      return { limited: true, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
    }
    bucket.count++; globalBucket.count++;
    if (ipBuckets.size > 1000) {
      for (const [key, b] of ipBuckets) { if (now > b.resetAt) ipBuckets.delete(key); }
    }
    return { limited: false };
  };
}
