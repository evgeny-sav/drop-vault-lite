import type { Game, OfferCategory, OfferPage, OfferWithServerTime } from '@dropvault/shared';
import { apiRequest } from '../../services/http';

export interface OfferFilters {
  q: string;
  gameId: string;
  category: OfferCategory | '';
  live: boolean;
  /** `<input type="datetime-local">` values (local time, "YYYY-MM-DDTHH:mm"), or "". */
  opensFrom: string;
  opensTo: string;
}

/** Local "YYYY-MM-DDTHH:mm" to an ISO instant. `endOfMinute` makes an inclusive upper bound cover the whole minute. */
export function localToIso(value: string, endOfMinute = false): string | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  if (Number.isNaN(ms)) return null;
  return new Date(ms + (endOfMinute ? 59_999 : 0)).toISOString();
}

/** True when both bounds are set and "from" is after "to" (the api would answer 400). */
export function isDateRangeInvalid(f: Pick<OfferFilters, 'opensFrom' | 'opensTo'>): boolean {
  const from = localToIso(f.opensFrom);
  const to = localToIso(f.opensTo, true);
  return from !== null && to !== null && from > to;
}

export const fetchGames = () => apiRequest<Game[]>('/games');

export function fetchOffers(filters: OfferFilters, cursor?: string | null): Promise<OfferPage> {
  const params = new URLSearchParams({ limit: '24' });
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.gameId) params.set('gameId', filters.gameId);
  if (filters.category) params.set('category', filters.category);
  if (filters.live) params.set('live', 'true');
  const opensFrom = localToIso(filters.opensFrom);
  const opensTo = localToIso(filters.opensTo, true);
  if (opensFrom) params.set('opensFrom', opensFrom);
  if (opensTo) params.set('opensTo', opensTo);
  if (cursor) params.set('cursor', cursor);
  return apiRequest<OfferPage>(`/offers?${params.toString()}`);
}

export const fetchOffer = (offerId: string) =>
  apiRequest<OfferWithServerTime>(`/offers/${encodeURIComponent(offerId)}`);
