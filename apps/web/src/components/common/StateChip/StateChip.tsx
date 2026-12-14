import { Chip } from '@mui/material';
import type { Offer, OrderStatus } from '@dropvault/shared';

const offerColor = { LIVE: 'success', UPCOMING: 'info', SOLD_OUT: 'error' } as const;
const offerText = { LIVE: 'Live', UPCOMING: 'Upcoming', SOLD_OUT: 'Sold out' } as const;

export function OfferStateChip({ state }: { state: Offer['state'] }) {
  return <Chip size="small" color={offerColor[state]} label={offerText[state]} />;
}

const orderColor: Record<OrderStatus, 'default' | 'success' | 'error' | 'warning' | 'info'> = {
  PENDING: 'info',
  PAID: 'success',
  FAILED: 'error',
  REFUND_PENDING: 'warning',
  REFUNDED: 'default',
};
const orderText: Record<OrderStatus, string> = {
  PENDING: 'Awaiting payment',
  PAID: 'Paid',
  FAILED: 'Payment failed',
  REFUND_PENDING: 'Refund pending',
  REFUNDED: 'Refunded',
};

export function OrderStatusChip({ status }: { status: OrderStatus }) {
  return <Chip size="small" color={orderColor[status]} label={orderText[status]} />;
}
