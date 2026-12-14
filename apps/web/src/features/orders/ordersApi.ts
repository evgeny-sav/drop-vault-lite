import type { Order, PurchasePage } from '@dropvault/shared';
import { apiRequest } from '../../services/http';

export const fetchOrder = (orderId: string) =>
  apiRequest<Order>(`/orders/${encodeURIComponent(orderId)}`);

export function fetchPurchases(cursor?: string | null): Promise<PurchasePage> {
  const params = new URLSearchParams({ limit: '20' });
  if (cursor) params.set('cursor', cursor);
  return apiRequest<PurchasePage>(`/me/purchases?${params.toString()}`);
}
