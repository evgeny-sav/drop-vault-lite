import type { Checkout, Reservation } from '@dropvault/shared';
import { apiRequest } from '../../services/http';

export const createReservation = (offerId: string, quantity: number, idempotencyKey: string) =>
  apiRequest<Reservation>('/reservations', {
    method: 'POST',
    body: { offerId, quantity },
    idempotencyKey,
  });

export const fetchReservation = (reservationId: string) =>
  apiRequest<Reservation>(`/reservations/${encodeURIComponent(reservationId)}`);

export const createOrder = (reservationId: string, idempotencyKey: string) =>
  apiRequest<Checkout>('/orders', { method: 'POST', body: { reservationId }, idempotencyKey });

/** Leaves the app for the PSP's pay page. A function so tests can stub it. */
export function goToPayPage(url: string): void {
  window.location.assign(url);
}
