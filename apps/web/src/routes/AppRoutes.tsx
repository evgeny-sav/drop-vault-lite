import { Route, Routes } from 'react-router-dom';
import { MainLayout } from '../layouts/MainLayout';
import { LoginPage } from '../pages/LoginPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { OfferPage } from '../pages/OfferPage';
import { OffersPage } from '../pages/OffersPage';
import { OrderPage } from '../pages/OrderPage';
import { PurchasesPage } from '../pages/PurchasesPage';
import { ProtectedRoute } from './ProtectedRoute';

export const paths = {
  offers: '/',
  login: '/login',
  purchases: '/purchases',
  order: (orderId: string) => `/orders/${orderId}`,
} as const;

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<OffersPage />} />
        <Route path="offers/:offerId" element={<OfferPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="purchases" element={<PurchasesPage />} />
          {/* The mock PSP sends the browser back here after paying (WEB_PUBLIC_URL/orders/{id}). */}
          <Route path="orders/:orderId" element={<OrderPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
