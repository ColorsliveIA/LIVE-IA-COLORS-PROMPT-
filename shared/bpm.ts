/**
 * Cohérence du tempo : le BPM écrit dans un prompt de style doit tomber dans la plage
 * de l'artiste (sonic-dna). Les modèles l'ignorent parfois (ex. « 100 BPM » pour une plage 130-145).
 */

export function parseBpmRange(range?: string | null): [number, number] | null {
  const m = String(range || '').match(/(\d{2,3})\s*[-–à]\s*(\d{2,3})/);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]);
    return a <= b ? [a, b] : [b, a];
  }
  const one = String(range || '').match(/(\d{2,3})/);
  return one ? [Number(one[1]), Number(one[1])] : null;
}

const BPM_RE = /(\d{2,3})(\s*(?:-|–|to)\s*(\d{2,3}))?\s*bpm\b|\bbpm\s*[:=]?\s*(\d{2,3})/gi;

/**
 * Ramène chaque BPM du texte dans [min - slack, max + slack].
 * Un BPM en demi-temps ou double-temps de la plage (ex. 70 pour 130-145) est accepté tel quel.
 * Retourne le texte corrigé et la liste des corrections.
 */
export function alignBpm(text: string, range: [number, number] | null, slack = 0): { text: string; changes: string[] } {
  if (!text || !range) return { text, changes: [] };
  const lo = range[0] - slack, hi = range[1] + slack;
  const ok = (n: number) => (n >= lo && n <= hi) || (n * 2 >= lo && n * 2 <= hi) || (n / 2 >= lo && n / 2 <= hi);
  const fix = (n: number) => (ok(n) ? n : n < lo ? lo : hi);
  const changes: string[] = [];
  const out = text.replace(BPM_RE, (full, a, _r, b, after) => {
    if (after) {
      const n = Number(after), f = fix(n);
      if (f !== n) changes.push(`${n}→${f}`);
      return full.replace(after, String(f));
    }
    const n1 = Number(a);
    if (b) {
      // Plage écrite (« 95-105 BPM ») : si elle sort de la fiche, on écrit la plage de l'artiste.
      const n2 = Number(b);
      if (ok(n1) && ok(n2)) return full;
      changes.push(`${n1}-${n2}→${range[0]}-${range[1]}`);
      return `${range[0]}-${range[1]} BPM`;
    }
    const f1 = fix(n1);
    if (f1 !== n1) changes.push(`${n1}→${f1}`);
    return full.replace(a, String(f1));
  });
  return { text: out, changes };
}
