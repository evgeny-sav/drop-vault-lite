import { useEffect } from 'react';
import { Button, Card, CardContent, Stack, Typography } from '@mui/material';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { Countdown } from '../../components/common/Countdown';
import { ErrorAlert } from '../../components/common/ErrorAlert';
import { FullPageLoader } from '../../components/common/FullPageLoader';
import { OfferStateChip } from '../../components/common/StateChip';
import { StockBar } from '../../components/common/StockBar';
import { catalogActions } from '../../features/catalog/catalogSlice';
import { checkoutActions } from '../../features/checkout/checkoutSlice';
import { ReservePanel } from '../../features/checkout/components/ReservePanel';
import { useAppDispatch, useAppSelector } from '../../hooks/storeHooks';
import { categoryLabel, formatDateTime, formatMoney } from '../../utils/format';

export function OfferPage() {
  const { offerId = '' } = useParams();
  const dispatch = useAppDispatch();
  const { current, currentStatus, error } = useAppSelector((s) => s.catalog);
  useEffect(() => {
    dispatch(checkoutActions.reset());
    dispatch(catalogActions.offerRequested(offerId));
  }, [dispatch, offerId]);

  if (currentStatus === 'failed') return <ErrorAlert message={error} />;
  if (!current || current.id !== offerId) return <FullPageLoader />;

  return (
    <Stack spacing={3} sx={{ maxWidth: 640 }}>
      <Button component={RouterLink} to="/" sx={{ alignSelf: 'flex-start' }}>
        ← All drops
      </Button>
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="overline" color="text.secondary">
                {current.game.name} · {categoryLabel[current.category]}
              </Typography>
              <OfferStateChip state={current.state} />
            </Stack>
            <Typography variant="h4">{current.name}</Typography>
            <Typography variant="h5" color="secondary" sx={{ fontWeight: 800 }}>
              {formatMoney(current.price)}{' '}
              <Typography component="span" color="text.secondary">
                per unit
              </Typography>
            </Typography>
            {current.state === 'UPCOMING' ? (
              <>
                <Countdown
                  until={current.opensAt}
                  label="Opens in"
                  onDone={() => dispatch(catalogActions.offerRequested(current.id))}
                />
                <Typography variant="body2" color="text.secondary">
                  Opens {formatDateTime(current.opensAt)}
                </Typography>
              </>
            ) : (
              <StockBar stockLevels={current.stockLevels} />
            )}
            <ReservePanel offer={current} />
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
