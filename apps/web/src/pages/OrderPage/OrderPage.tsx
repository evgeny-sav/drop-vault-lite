import { useEffect } from 'react';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { ErrorAlert } from '../../components/common/ErrorAlert';
import { FullPageLoader } from '../../components/common/FullPageLoader';
import { OrderStatusChip } from '../../components/common/StateChip';
import { ordersActions } from '../../features/orders/ordersSlice';
import { useAppDispatch, useAppSelector } from '../../hooks/storeHooks';
import { formatMoney } from '../../utils/format';

const explain = {
  PENDING: 'Waiting for the payment provider to confirm. This page updates by itself.',
  PAID: 'Payment confirmed. The items are yours.',
  FAILED: 'The payment failed. Your hold was released; you can try again.',
  REFUND_PENDING:
    'Your payment arrived after the hold expired and the drop sold out. A refund is on its way.',
  REFUNDED:
    'Your payment arrived after the hold expired and the drop sold out. It has been refunded.',
} as const;

/** Where the PSP sends the browser back. The status comes from the api (webhook-driven), never from the redirect. */
export function OrderPage() {
  const { orderId = '' } = useParams();
  const dispatch = useAppDispatch();
  const { order, orderError } = useAppSelector((s) => s.orders);
  useEffect(() => {
    dispatch(ordersActions.orderWatchStarted(orderId));
    return () => {
      dispatch(ordersActions.orderWatchStopped());
    };
  }, [dispatch, orderId]);

  if (orderError) return <ErrorAlert message={orderError} />;
  if (!order || order.id !== orderId) return <FullPageLoader />;

  return (
    <Card variant="outlined" sx={{ maxWidth: 560 }}>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Typography variant="h4">Order</Typography>
            <OrderStatusChip status={order.status} />
            {order.status === 'PENDING' && <CircularProgress size={20} />}
          </Stack>
          <Typography>
            {order.quantity} unit{order.quantity > 1 ? 's' : ''} · {formatMoney(order.total)}
          </Typography>
          <Alert
            severity={
              order.status === 'PAID' ? 'success' : order.status === 'PENDING' ? 'info' : 'warning'
            }
          >
            {explain[order.status]}
          </Alert>
          <Typography variant="caption" color="text.secondary">
            Order {order.id}
          </Typography>
          <Stack direction="row" spacing={2}>
            <Button component={RouterLink} to="/purchases" variant="contained">
              My purchases
            </Button>
            <Button component={RouterLink} to="/">
              Back to drops
            </Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
