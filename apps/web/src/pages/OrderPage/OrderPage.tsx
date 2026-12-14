import { Button, Typography } from '@mui/material';
import { Link as RouterLink, useParams } from 'react-router-dom';

/**
 * Where the payment page sends the player back. Placeholder until DVL-00012-web-checkout, which reads the order's
 * status from the API. The redirect itself never marks anything paid (invariant 5).
 */
export function OrderPage() {
  const { orderId } = useParams();
  return (
    <>
      <Typography variant="h4" gutterBottom>
        Order received
      </Typography>
      <Typography color="text.secondary" gutterBottom>
        Order {orderId}. Its payment status will be shown here soon.
      </Typography>
      <Button component={RouterLink} to="/purchases" variant="outlined" sx={{ mt: 2 }}>
        My purchases
      </Button>
    </>
  );
}
