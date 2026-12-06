import { CARD_BRAND_LABELS, formatCents, type Payment } from '@workiz/shared';

export { formatCents };

/** "$1.2k" for chart labels; exact amounts everywhere else. */
export function formatCentsCompact(cents: number): string {
  const dollars = cents / 100;
  if (dollars >= 1000) {
    return `$${(dollars / 1000).toFixed(dollars >= 10_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  }
  return `$${Math.round(dollars)}`;
}

export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

function time(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Today, 14:32" · "Yesterday, 09:10" · "Dec 3, 11:00" in the device's time zone. */
export function formatPaymentTime(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return `Today, ${time(d)}`;
  if (sameDay(d, yesterday)) return `Yesterday, ${time(d)}`;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${time(d)}`;
}

/** "Updated just now" · "Updated 3 min ago" */
export function formatUpdatedAgo(updatedAtMs: number, nowMs: number = Date.now()): string {
  const s = Math.max(0, Math.round((nowMs - updatedAtMs) / 1000));
  if (s < 45) return 'Updated just now';
  const m = Math.round(s / 60);
  if (m < 60) return `Updated ${m} min ago`;
  return `Updated ${Math.round(m / 60)} h ago`;
}

/** Short, human-friendly reference for a payment (UUIDs are too long to read). */
export function shortId(id: string): string {
  return id.replace(/-/g, '').slice(0, 6).toUpperCase();
}

/** "Visa •••• 4242" · "Check #1001" */
export function methodDetail(p: Payment): string {
  if (p.method === 'card' && p.card) {
    return `${CARD_BRAND_LABELS[p.card.brand]} •••• ${p.card.last4}`;
  }
  if (p.method === 'check' && p.check) return `Check #${p.check.checkNumber}`;
  return p.method === 'card' ? 'Card' : 'Check';
}
