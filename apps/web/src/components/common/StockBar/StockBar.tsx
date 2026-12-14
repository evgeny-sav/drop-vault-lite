import { Box, LinearProgress, Typography } from '@mui/material';
import type { StockLevels } from '@dropvault/shared';

export function StockBar({ stockLevels }: { stockLevels: StockLevels }) {
  const { stock, available, reserved, sold } = stockLevels;
  const pct = stock === 0 ? 0 : (available / stock) * 100;
  return (
    <Box>
      <LinearProgress
        variant="determinate"
        value={pct}
        color={pct < 20 ? 'error' : 'secondary'}
        sx={{ height: 6, borderRadius: 3 }}
      />
      <Typography variant="caption" color="text.secondary">
        {available} of {stock} left · {reserved} on hold · {sold} sold
      </Typography>
    </Box>
  );
}
