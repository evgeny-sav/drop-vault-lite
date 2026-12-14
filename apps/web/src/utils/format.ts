import type { Money, OfferCategory } from '@dropvault/shared';

export function formatMoney({ amountCents, currency }: Money): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amountCents / 100);
}

/** "2d 03:04:05", "04:05" style countdown; "00:00" once passed. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86_400);
  const h = Math.floor((total % 86_400) / 3_600);
  const m = Math.floor((total % 3_600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const hms = h > 0 || d > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  return d > 0 ? `${d}d ${hms}` : hms;
}

export const categoryLabel: Record<OfferCategory, string> = {
  CURRENCY_PACK: 'Currency pack',
  SKIN: 'Skin',
  BUNDLE: 'Bundle',
};

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString();
}
