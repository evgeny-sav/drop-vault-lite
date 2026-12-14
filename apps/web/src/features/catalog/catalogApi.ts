import type { Game, OfferCategory, OfferPage, OfferWithServerTime } from '@dropvault/shared';
import { apiRequest } from '../../services/http';

export interface OfferFilters {
  q: string;
  gameId: string;
  category: OfferCategory | '';
  live: boolean;
}

export const fetchGames = () => apiRequest<Game[]>('/games');

export function fetchOffers(filters: OfferFilters, cursor?: string | null): Promise<OfferPage> {
  const params = new URLSearchParams({ limit: '24' });
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.gameId) params.set('gameId', filters.gameId);
  if (filters.category) params.set('category', filters.category);
  if (filters.live) params.set('live', 'true');
  if (cursor) params.set('cursor', cursor);
  return apiRequest<OfferPage>(`/offers?${params.toString()}`);
}

export const fetchOffer = (offerId: string) =>
  apiRequest<OfferWithServerTime>(`/offers/${encodeURIComponent(offerId)}`);
