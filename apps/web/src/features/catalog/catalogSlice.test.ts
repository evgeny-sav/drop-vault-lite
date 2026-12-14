import type { Offer, OfferPage } from '@dropvault/shared';
import { catalogActions, catalogReducer, initialCatalogState } from './catalogSlice';

const offer = (id: string, available: number, opensAt = '2000-01-01T00:00:00Z'): Offer => ({
  id,
  game: { id: 'g', name: 'Game' },
  name: id,
  category: 'SKIN',
  price: { amountCents: 100, currency: 'USD' },
  opensAt,
  state: available ? 'LIVE' : 'SOLD_OUT',
  stockLevels: { stock: 5, available, reserved: 5 - available, sold: 0 },
});

const page = (items: Offer[]): OfferPage => ({
  items,
  nextCursor: null,
  serverTime: new Date().toISOString(),
});

describe('catalogSlice', () => {
  it('applies a live stock hint and recomputes the state', () => {
    let s = catalogReducer(
      initialCatalogState,
      catalogActions.offersLoaded(page([offer('a', 2), offer('b', 1)])),
    );
    s = catalogReducer(
      s,
      catalogActions.stockChanged({
        offerId: 'a',
        stockLevels: { stock: 5, available: 0, reserved: 5, sold: 0 },
      }),
    );
    expect(s.items[0]).toMatchObject({ state: 'SOLD_OUT', stockLevels: { available: 0 } });
    expect(s.items[1]!.state).toBe('LIVE');
    s = catalogReducer(
      s,
      catalogActions.stockChanged({
        offerId: 'a',
        stockLevels: { stock: 5, available: 3, reserved: 2, sold: 0 },
      }),
    );
    expect(s.items[0]!.state).toBe('LIVE');
  });

  it('turns an upcoming offer live when it opens', () => {
    const soon = new Date(Date.now() + 500).toISOString();
    let s = catalogReducer(
      initialCatalogState,
      catalogActions.offersLoaded(page([{ ...offer('a', 5, soon), state: 'UPCOMING' }])),
    );
    s = catalogReducer(s, catalogActions.offerOpened('a'));
    expect(s.items[0]!.state).toBe('LIVE');
  });

  it('appends the next page without duplicates', () => {
    let s = catalogReducer(initialCatalogState, catalogActions.offersLoaded(page([offer('a', 1)])));
    s = catalogReducer(s, catalogActions.moreLoaded(page([offer('a', 1), offer('b', 1)])));
    expect(s.items.map((o) => o.id)).toEqual(['a', 'b']);
  });
});
