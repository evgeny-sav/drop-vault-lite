import type { Order } from '@dropvault/shared';
import { expectSaga } from 'redux-saga-test-plan';
import * as matchers from 'redux-saga-test-plan/matchers';
import { throwError } from 'redux-saga-test-plan/providers';
import { ApiError } from '../../services/http';
import { realtimeActions } from '../realtime/realtimeSlice';
import { fetchOrder } from './ordersApi';
import { watchOrder } from './ordersSaga';
import { ordersActions } from './ordersSlice';

const order = (status: Order['status']): Order => ({
  id: 'o1',
  reservationId: 'r1',
  offerId: 'f1',
  quantity: 1,
  total: { amountCents: 100, currency: 'USD' },
  status,
  createdAt: '2026-12-14T00:00:00Z',
  paidAt: null,
});

describe('watchOrder (order page)', () => {
  it('reads PENDING, then re-reads on the order.updated hint and stops at PAID', () => {
    let calls = 0;
    return expectSaga(watchOrder, ordersActions.orderWatchStarted('o1'))
      .provide({
        call(effect, next) {
          if (effect.fn === fetchOrder) return order(calls++ === 0 ? 'PENDING' : 'PAID');
          return next();
        },
      })
      .put(ordersActions.orderLoaded(order('PENDING')))
      .dispatch(realtimeActions.orderUpdated({ orderId: 'o1', status: 'PAID', at: '' }))
      .put(ordersActions.orderLoaded(order('PAID')))
      .run(500);
  });

  it("shows 'Order not found' for someone else's order (server answers 404)", () =>
    expectSaga(watchOrder, ordersActions.orderWatchStarted('o1'))
      .provide([
        [matchers.call.fn(fetchOrder), throwError(new ApiError(404, 'ORDER_NOT_FOUND', 'x'))],
      ])
      .put(ordersActions.orderFailed('Order not found.'))
      .run());
});
