import { Box, CircularProgress } from '@mui/material';

export function FullPageLoader() {
  return (
    <Box
      sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}
      role="status"
      aria-label="Loading"
    >
      <CircularProgress />
    </Box>
  );
}
