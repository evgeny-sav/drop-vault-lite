import { Card, CardActionArea, CardContent, Stack, Typography } from '@mui/material';
import type { Offer } from '@dropvault/shared';
import { Link as RouterLink } from 'react-router-dom';
import { Countdown } from '../../../components/common/Countdown';
import { OfferStateChip } from '../../../components/common/StateChip';
import { StockBar } from '../../../components/common/StockBar';
import { useAppDispatch } from '../../../hooks/storeHooks';
import { categoryLabel, formatMoney } from '../../../utils/format';
import { catalogActions } from '../catalogSlice';

export function OfferCard({ offer }: { offer: Offer }) {
  const dispatch = useAppDispatch();
  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardActionArea component={RouterLink} to={`/offers/${offer.id}`} sx={{ height: '100%' }}>
        <CardContent>
          <Stack spacing={1.5}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="overline" color="text.secondary">
                {offer.game.name} · {categoryLabel[offer.category]}
              </Typography>
              <OfferStateChip state={offer.state} />
            </Stack>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {offer.name}
            </Typography>
            <Typography variant="h5" color="secondary" sx={{ fontWeight: 800 }}>
              {formatMoney(offer.price)}
            </Typography>
            {offer.state === 'UPCOMING' ? (
              <Countdown
                until={offer.opensAt}
                label="Opens in"
                onDone={() => dispatch(catalogActions.offerOpened(offer.id))}
              />
            ) : (
              <StockBar stockLevels={offer.stockLevels} />
            )}
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}
