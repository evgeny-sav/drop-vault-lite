import { Card, CardContent, Typography } from '@mui/material';
import { Navigate, useSearchParams } from 'react-router-dom';
import { LoginForm } from '../../features/auth/components/LoginForm';
import { selectAuthStatus } from '../../features/auth/authSelectors';
import { useAppSelector } from '../../hooks/storeHooks';
import { safeRedirectPath } from '../../utils/safeRedirect';

export function LoginPage() {
  const status = useAppSelector(selectAuthStatus);
  const [params] = useSearchParams();
  if (status === 'authenticated')
    return <Navigate to={safeRedirectPath(params.get('next'))} replace />;

  return (
    <Card sx={{ maxWidth: 420, mx: 'auto', mt: 6 }}>
      <CardContent sx={{ p: 4 }}>
        <Typography variant="h4" gutterBottom>
          Log in
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Reserve limited drops before they sell out.
        </Typography>
        <LoginForm />
      </CardContent>
    </Card>
  );
}
