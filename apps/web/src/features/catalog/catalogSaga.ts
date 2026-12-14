import type { PayloadAction } from '@reduxjs/toolkit';
import type { Game, OfferPage, OfferWithServerTime } from '@dropvault/shared';
import { all, call, debounce, put, select, takeLatest } from 'redux-saga/effects';
import type { RootState } from '../../store';
import { realtimeActions } from '../realtime/realtimeSlice';
import {
  fetchGames,
  fetchOffer,
  fetchOffers,
  isDateRangeInvalid,
  type OfferFilters,
} from './catalogApi';
import { catalogActions } from './catalogSlice';

const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');
const selectFilters = (s: RootState) => s.catalog.filters;

function* loadGames() {
  try {
    const games: Game[] = yield call(fetchGames);
    yield put(catalogActions.gamesLoaded(games));
  } catch {
    // The filter just shows no games.
  }
}

export function* loadOffers() {
  const current: OfferFilters = yield select(selectFilters);
  if (isDateRangeInvalid(current)) return;
  yield put(catalogActions.offersRequested());
  try {
    const filters: OfferFilters = yield select(selectFilters);
    const page: OfferPage = yield call(fetchOffers, filters);
    yield put(catalogActions.offersLoaded(page));
  } catch (err) {
    yield put(catalogActions.offersFailed(message(err)));
  }
}

function* loadMore() {
  const { filters, nextCursor }: RootState['catalog'] = yield select((s: RootState) => s.catalog);
  if (!nextCursor) return;
  try {
    const page: OfferPage = yield call(fetchOffers, filters, nextCursor);
    yield put(catalogActions.moreLoaded(page));
  } catch (err) {
    yield put(catalogActions.offersFailed(message(err)));
  }
}

function* loadOffer(action: PayloadAction<string>) {
  try {
    const offer: OfferWithServerTime = yield call(fetchOffer, action.payload);
    yield put(catalogActions.offerLoaded(offer));
  } catch (err) {
    yield put(catalogActions.offerFailed(message(err)));
  }
}

/** After a (re)connect we may have missed hints: REST is the truth, so re-fetch what is on screen. */
function* refreshAfterReconnect() {
  const { status, current }: RootState['catalog'] = yield select((s: RootState) => s.catalog);
  if (status === 'loaded') yield call(loadOffers);
  if (current) yield put(catalogActions.offerRequested(current.id));
}

export function* catalogSaga() {
  yield all([
    takeLatest(catalogActions.catalogOpened.type, function* () {
      yield all([call(loadGames), call(loadOffers)]);
    }),
    debounce(300, catalogActions.filtersChanged.type, loadOffers),
    takeLatest(catalogActions.moreRequested.type, loadMore),
    takeLatest(catalogActions.offerRequested.type, loadOffer),
    takeLatest(realtimeActions.connected.type, refreshAfterReconnect),
    takeLatest(
      realtimeActions.offerStock.type,
      function* (a: ReturnType<typeof realtimeActions.offerStock>) {
        yield put(catalogActions.stockChanged(a.payload));
      },
    ),
    takeLatest(
      realtimeActions.offerOpened.type,
      function* (a: ReturnType<typeof realtimeActions.offerOpened>) {
        yield put(catalogActions.offerOpened(a.payload.offerId));
      },
    ),
  ]);
}
