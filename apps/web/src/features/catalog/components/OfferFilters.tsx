import { FormControlLabel, MenuItem, Stack, Switch, TextField } from '@mui/material';
import type { OfferCategory } from '@dropvault/shared';
import { useAppDispatch, useAppSelector } from '../../../hooks/storeHooks';
import { categoryLabel } from '../../../utils/format';
import { catalogActions } from '../catalogSlice';

export function OfferFilters() {
  const dispatch = useAppDispatch();
  const { filters, games } = useAppSelector((s) => s.catalog);
  const change = (patch: Parameters<typeof catalogActions.filtersChanged>[0]) =>
    dispatch(catalogActions.filtersChanged(patch));

  return (
    <Stack
      direction={{ xs: 'column', md: 'row' }}
      spacing={2}
      sx={{ mb: 3, alignItems: { md: 'center' } }}
    >
      <TextField
        label="Search"
        value={filters.q}
        onChange={(e) => change({ q: e.target.value })}
        size="small"
        sx={{ minWidth: 240 }}
      />
      <TextField
        select
        label="Game"
        value={filters.gameId}
        onChange={(e) => change({ gameId: e.target.value })}
        size="small"
        sx={{ minWidth: 180 }}
      >
        <MenuItem value="">All games</MenuItem>
        {games.map((g) => (
          <MenuItem key={g.id} value={g.id}>
            {g.name}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        label="Category"
        value={filters.category}
        onChange={(e) => change({ category: e.target.value as OfferCategory | '' })}
        size="small"
        sx={{ minWidth: 180 }}
      >
        <MenuItem value="">All categories</MenuItem>
        {(Object.keys(categoryLabel) as OfferCategory[]).map((c) => (
          <MenuItem key={c} value={c}>
            {categoryLabel[c]}
          </MenuItem>
        ))}
      </TextField>
      <FormControlLabel
        control={
          <Switch checked={filters.live} onChange={(e) => change({ live: e.target.checked })} />
        }
        label="Live now"
      />
    </Stack>
  );
}
