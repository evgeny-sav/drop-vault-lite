import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { FullPageLoader } from '../components/common/FullPageLoader';
import { selectAuthStatus } from '../features/auth/authSelectors';
import { useAppSelector } from '../hooks/storeHooks';

/**
 * Pages that need a logged-in player. Waits for the start-up session check, then sends anonymous visitors to the
 * login page with `next` set. A convenience only: the server enforces access on every request (invariant 7).
 */
export function ProtectedRoute() {
  const status = useAppSelector(selectAuthStatus);
  const location = useLocation();
  if (status === 'unknown') return <FullPageLoader />;
  if (status === 'anonymous') {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Outlet />;
}
