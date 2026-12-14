import { useCallback, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  CardContent,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { Offer } from '@dropvault/shared';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { Countdown } from '../../../components/common/Countdown';
import { ErrorAlert } from '../../../components/common/ErrorAlert';
import { useAppDispatch, useAppSelector } from '../../../hooks/storeHooks';
import { formatMoney } from '../../../utils/format';
import { checkoutActions } from '../checkoutSlice';

/** Reserve 1–3 units, then check out before the hold expires. The server decides everything (invariants 1–4). */
export function ReservePanel({ offer }: { offer: Offer }) {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const authStatus = useAppSelector((s) => s.auth.status);
  const { reservation, reservePending, checkoutPending, error } = useAppSelector((s) => s.checkout);
  const [quantity, setQuantity] = useState(1);
  const markExpired = useCallback(() => {
    if (reservation)
      dispatch(
        checkoutActions.reservationStatusChanged({
          reservationId: reservation.id,
          status: 'EXPIRED',
        }),
      );
  }, [dispatch, reservation]);

  const hold = reservation && reservation.offerId === offer.id ? reservation : null;

  if (authStatus !== 'authenticated') {
    return (
      <Button
        variant="contained"
        size="large"
        component={RouterLink}
        to={`/login?next=${encodeURIComponent(location.pathname)}`}
      >
        Log in to reserve
      </Button>
    );
  }

  if (hold?.status === 'ACTIVE') {
    return (
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6">
              {hold.quantity} × held for you ·{' '}
              {formatMoney({
                ...offer.price,
                amountCents: offer.price.amountCents * hold.quantity,
              })}
            </Typography>
            <Countdown until={hold.expiresAt} label="Hold expires in" onDone={markExpired} />
            <Typography variant="body2" color="text.secondary">
              The hold can't be extended. Pay before it runs out or the units go back to stock.
            </Typography>
            <ErrorAlert message={error} />
            <Button
              variant="contained"
              size="large"
              disabled={checkoutPending}
              onClick={() =>
                dispatch(
                  checkoutActions.checkoutRequested({
                    reservationId: hold.id,
                    idempotencyKey: crypto.randomUUID(),
                  }),
                )
              }
            >
              {checkoutPending ? 'Opening payment…' : 'Checkout and pay'}
            </Button>
          </Stack>
        </CardContent>
      </Card>
    );
  }

  const max = Math.min(3, offer.stockLevels.available);
  return (
    <Stack spacing={2}>
      {hold?.status === 'EXPIRED' && (
        <Alert severity="warning">
          Your hold expired and the units went back to stock. You can reserve again.
        </Alert>
      )}
      <ErrorAlert message={error} />
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <TextField
          select
          label="Quantity"
          size="small"
          value={Math.min(quantity, Math.max(max, 1))}
          onChange={(e) => setQuantity(Number(e.target.value))}
          disabled={offer.state !== 'LIVE'}
          sx={{ width: 120 }}
        >
          {[1, 2, 3].map((n) => (
            <MenuItem key={n} value={n} disabled={n > max}>
              {n}
            </MenuItem>
          ))}
        </TextField>
        <Button
          variant="contained"
          size="large"
          disabled={offer.state !== 'LIVE' || reservePending}
          onClick={() =>
            dispatch(
              checkoutActions.reserveRequested({
                offerId: offer.id,
                quantity: Math.min(quantity, Math.max(max, 1)),
                idempotencyKey: crypto.randomUUID(),
              }),
            )
          }
        >
          {reservePending
            ? 'Reserving…'
            : offer.state === 'UPCOMING'
              ? 'Not open yet'
              : offer.state === 'SOLD_OUT'
                ? 'Sold out'
                : 'Reserve'}
        </Button>
      </Stack>
    </Stack>
  );
}
