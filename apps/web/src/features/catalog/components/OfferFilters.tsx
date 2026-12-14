import { Button, FormControlLabel, MenuItem, Stack, Switch, TextField } from '@mui/material';
import type { OfferCategory } from '@dropvault/shared';
import { useAppDispatch, useAppSelector } from '../../../hooks/storeHooks';
import { categoryLabel } from '../../../utils/format';
import { isDateRangeInvalid } from '../catalogApi';
import { catalogActions } from '../catalogSlice';

export function OfferFilters() {
  const dispatch = useAppDispatch();
  const { filters, games } = useAppSelector((s) => s.catalog);
  const rangeInvalid = isDateRangeInvalid(filters);
  const change = (patch: Parameters<typeof catalogActions.filtersChanged>[0]) =>
    dispatch(catalogActions.filtersChanged(patch));

  return (
    <Stack
      direction={{ xs: 'column', md: 'row' }}
      spacing={2}
      useFlexGap
      sx={{ mb: 3, flexWrap: 'wrap', alignItems: { md: 'flex-start' } }}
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
      <TextField
        label="Opens from"
        type="datetime-local"
        value={filters.opensFrom}
        onChange={(e) => change({ opensFrom: e.target.value })}
        size="small"
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <TextField
        label="Opens to"
        type="datetime-local"
        value={filters.opensTo}
        onChange={(e) => change({ opensTo: e.target.value })}
        size="small"
        error={rangeInvalid}
        helperText={rangeInvalid ? 'Must be after "Opens from"' : undefined}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      {(filters.opensFrom || filters.opensTo) && (
        <Button size="small" onClick={() => change({ opensFrom: '', opensTo: '' })}>
          Clear dates
        </Button>
      )}
      <FormControlLabel
        control={
          <Switch checked={filters.live} onChange={(e) => change({ live: e.target.checked })} />
        }
        label="Live now"
      />
    </Stack>
  );
}
