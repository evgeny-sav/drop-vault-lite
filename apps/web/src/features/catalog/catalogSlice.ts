import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Game, Offer, OfferPage, OfferWithServerTime, StockLevels } from '@dropvault/shared';
import type { OfferFilters } from './catalogApi';

type LoadStatus = 'idle' | 'loading' | 'loaded' | 'failed';

export interface CatalogState {
  games: Game[];
  filters: OfferFilters;
  items: Offer[];
  nextCursor: string | null;
  status: LoadStatus;
  loadingMore: boolean;
  error: string | null;
  /** serverTime - local time, from the last response; countdowns run on the server's clock. */
  serverOffsetMs: number;
  /** Offer detail page. */
  current: OfferWithServerTime | null;
  currentStatus: LoadStatus;
}

export const initialCatalogState: CatalogState = {
  games: [],
  filters: { q: '', gameId: '', category: '', live: false, opensFrom: '', opensTo: '' },
  items: [],
  nextCursor: null,
  status: 'idle',
  loadingMore: false,
  error: null,
  serverOffsetMs: 0,
  current: null,
  currentStatus: 'idle',
};

function stateFor(offer: Offer, stockLevels: StockLevels, nowMs: number): Offer['state'] {
  if (new Date(offer.opensAt).getTime() > nowMs) return 'UPCOMING';
  return stockLevels.available === 0 ? 'SOLD_OUT' : 'LIVE';
}

const offset = (serverTime: string) => new Date(serverTime).getTime() - Date.now();

const catalogSlice = createSlice({
  name: 'catalog',
  initialState: initialCatalogState,
  reducers: {
    catalogOpened: () => undefined,
    gamesLoaded(state, action: PayloadAction<Game[]>) {
      state.games = action.payload;
    },
    filtersChanged(state, action: PayloadAction<Partial<OfferFilters>>) {
      state.filters = { ...state.filters, ...action.payload };
    },
    offersRequested(state) {
      state.status = 'loading';
      state.error = null;
    },
    offersLoaded(state, action: PayloadAction<OfferPage>) {
      state.items = action.payload.items;
      state.nextCursor = action.payload.nextCursor;
      state.status = 'loaded';
      state.serverOffsetMs = offset(action.payload.serverTime);
    },
    offersFailed(state, action: PayloadAction<string>) {
      state.status = 'failed';
      state.loadingMore = false;
      state.error = action.payload;
    },
    moreRequested(state) {
      state.loadingMore = true;
    },
    moreLoaded(state, action: PayloadAction<OfferPage>) {
      const known = new Set(state.items.map((o) => o.id));
      state.items.push(...action.payload.items.filter((o) => !known.has(o.id)));
      state.nextCursor = action.payload.nextCursor;
      state.loadingMore = false;
    },
    offerRequested(state, _action: PayloadAction<string>) {
      state.currentStatus = 'loading';
      state.error = null;
    },
    offerLoaded(state, action: PayloadAction<OfferWithServerTime>) {
      state.current = action.payload;
      state.currentStatus = 'loaded';
      state.serverOffsetMs = offset(action.payload.serverTime);
    },
    offerFailed(state, action: PayloadAction<string>) {
      state.currentStatus = 'failed';
      state.error = action.payload;
    },
    /** Live hint (offer.stock). Ignored if older than what we already have. */
    stockChanged(state, action: PayloadAction<{ offerId: string; stockLevels: StockLevels }>) {
      const now = Date.now() + state.serverOffsetMs;
      const apply = (o: Offer) => {
        if (o.id !== action.payload.offerId) return;
        o.stockLevels = action.payload.stockLevels;
        o.state = stateFor(o, action.payload.stockLevels, now);
      };
      state.items.forEach(apply);
      if (state.current) apply(state.current);
    },
    /** Live hint (offer.opened), or a countdown reaching zero. */
    offerOpened(state, action: PayloadAction<string>) {
      const now = Date.now() + state.serverOffsetMs + 1_000;
      const apply = (o: Offer) => {
        if (o.id === action.payload) o.state = stateFor(o, o.stockLevels, now);
      };
      state.items.forEach(apply);
      if (state.current) apply(state.current);
    },
  },
});

export const catalogActions = catalogSlice.actions;
export const catalogReducer = catalogSlice.reducer;
