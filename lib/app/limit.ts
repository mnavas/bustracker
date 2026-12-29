/* Slows down guessing. Counts per key in memory: one server process per company, and
   a restart only forgives a few tries. Keyed by the account being guessed, not by
   the caller's address, which behind a proxy can be anything the caller writes. */

const hits = new Map<string, number[]>();

/** True while `key` is still under `max` tries in the last `windowMs`; counts this try. */
export function allow(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return false; }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > 3600_000) hits.delete(k);
  return true;
}
export const forgive = (key: string) => { hits.delete(key); };
