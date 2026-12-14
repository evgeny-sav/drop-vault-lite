import { useEffect } from 'react';
import {
  Box,
  Button,
  Link,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { ErrorAlert } from '../../components/common/ErrorAlert';
import { FullPageLoader } from '../../components/common/FullPageLoader';
import { OrderStatusChip } from '../../components/common/StateChip';
import { ordersActions } from '../../features/orders/ordersSlice';
import { useAppDispatch, useAppSelector } from '../../hooks/storeHooks';
import { formatDateTime, formatMoney } from '../../utils/format';

/** The server returns only this player's orders (invariant 7); the page just lists them. */
export function PurchasesPage() {
  const dispatch = useAppDispatch();
  const { purchases, purchasesStatus, error, nextCursor } = useAppSelector((s) => s.orders);
  useEffect(() => {
    dispatch(ordersActions.purchasesRequested());
  }, [dispatch]);

  return (
    <>
      <Typography variant="h4" gutterBottom>
        My purchases
      </Typography>
      <ErrorAlert message={purchasesStatus === 'failed' ? error : null} />
      {purchasesStatus === 'loading' && purchases.length === 0 ? (
        <FullPageLoader />
      ) : purchases.length === 0 ? (
        <Typography color="text.secondary">No purchases yet.</Typography>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Item</TableCell>
                <TableCell>Game</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Date</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {purchases.map((p) => (
                <TableRow key={p.orderId} hover>
                  <TableCell>
                    <Link component={RouterLink} to={`/orders/${p.orderId}`}>
                      {p.offer.name}
                    </Link>
                  </TableCell>
                  <TableCell>{p.offer.gameName}</TableCell>
                  <TableCell align="right">{p.quantity}</TableCell>
                  <TableCell align="right">{formatMoney(p.total)}</TableCell>
                  <TableCell>
                    <OrderStatusChip status={p.status} />
                  </TableCell>
                  <TableCell>{formatDateTime(p.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {nextCursor && (
        <Box sx={{ textAlign: 'center', mt: 2 }}>
          <Button
            variant="outlined"
            onClick={() => dispatch(ordersActions.morePurchasesRequested())}
          >
            Load more
          </Button>
        </Box>
      )}
    </>
  );
}
