import type { Customer } from '@workiz/shared';

/** "dana  Levi " → "dana levi": how names are compared (as on the server). */
export const customerKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** The customer whose name this is, if they've paid before. */
export function findCustomer(list: readonly Customer[], name: string): Customer | undefined {
  const key = customerKey(name);
  return key ? list.find((c) => customerKey(c.name) === key) : undefined;
}

/**
 * Customers matching what's typed: any word of the name starting with it ("lev"
 * finds Dana Levi), whole-name prefixes first, then the most recent.
 */
export function matchCustomers(list: readonly Customer[], query: string, limit = 4): Customer[] {
  const q = customerKey(query);
  if (!q) return list.slice(0, limit);
  const scored: { c: Customer; score: number }[] = [];
  list.forEach((c, i) => {
    const key = customerKey(c.name);
    if (key === q) return; // already chosen: nothing to suggest
    const score = key.startsWith(q)
      ? 0
      : key.split(' ').some((w) => w.startsWith(q))
        ? 1
        : key.includes(q)
          ? 2
          : -1;
    if (score >= 0) scored.push({ c, score: score * 10_000 + i });
  });
  return scored
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((s) => s.c);
}

/** "Dana Levi" → "DL", "cher" → "C". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]![0], words.at(-1)![0]] : [words[0]?.[0]];
  return letters.join('').toUpperCase();
}
