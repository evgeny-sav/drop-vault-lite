import { useEffect } from 'react';
import { Box, Button, Grid, Skeleton, Typography } from '@mui/material';
import { ErrorAlert } from '../../components/common/ErrorAlert';
import { catalogActions } from '../../features/catalog/catalogSlice';
import { OfferCard } from '../../features/catalog/components/OfferCard';
import { OfferFilters } from '../../features/catalog/components/OfferFilters';
import { useAppDispatch, useAppSelector } from '../../hooks/storeHooks';

export function OffersPage() {
  const dispatch = useAppDispatch();
  const { items, status, error, nextCursor, loadingMore } = useAppSelector((s) => s.catalog);
  useEffect(() => {
    dispatch(catalogActions.catalogOpened());
  }, [dispatch]);

  return (
    <>
      <Typography variant="h4" gutterBottom>
        Drops
      </Typography>
      <OfferFilters />
      <ErrorAlert message={status === 'failed' ? error : null} />
      <Grid container spacing={2}>
        {status === 'loading' && items.length === 0
          ? Array.from({ length: 6 }, (_, i) => (
              <Grid key={i} size={{ xs: 12, sm: 6, md: 4 }}>
                <Skeleton variant="rounded" height={200} />
              </Grid>
            ))
          : items.map((offer) => (
              <Grid key={offer.id} size={{ xs: 12, sm: 6, md: 4 }}>
                <OfferCard offer={offer} />
              </Grid>
            ))}
      </Grid>
      {status === 'loaded' && items.length === 0 && (
        <Typography color="text.secondary">No drops match these filters.</Typography>
      )}
      {nextCursor && (
        <Box sx={{ textAlign: 'center', mt: 3 }}>
          <Button
            variant="outlined"
            disabled={loadingMore}
            onClick={() => dispatch(catalogActions.moreRequested())}
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </Button>
        </Box>
      )}
    </>
  );
}
