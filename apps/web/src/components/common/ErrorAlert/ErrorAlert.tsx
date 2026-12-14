import { Alert } from '@mui/material';

export function ErrorAlert({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <Alert severity="error" variant="outlined">
      {message}
    </Alert>
  );
}
