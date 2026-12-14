import { fetchOffers, isDateRangeInvalid, localToIso, type OfferFilters } from './catalogApi';

const none: OfferFilters = {
  q: '',
  gameId: '',
  category: '',
  live: false,
  opensFrom: '',
  opensTo: '',
};

describe('catalogApi: opening date range', () => {
  afterEach(() => vi.restoreAllMocks());

  it('converts local picker values to ISO; "to" covers its whole minute', () => {
    const from = localToIso('2026-12-14T10:00')!;
    const to = localToIso('2026-12-14T10:00', true)!;
    expect(new Date(from).getTime()).toBe(new Date('2026-12-14T10:00').getTime());
    expect(new Date(to).getTime() - new Date(from).getTime()).toBe(59_999);
    expect(localToIso('')).toBeNull();
    expect(localToIso('not a date')).toBeNull();
  });

  it('flags "from" after "to" only when both are set', () => {
    expect(isDateRangeInvalid({ opensFrom: '2026-12-15T00:00', opensTo: '2026-12-14T00:00' })).toBe(
      true,
    );
    expect(isDateRangeInvalid({ opensFrom: '2026-12-14T00:00', opensTo: '2026-12-14T00:00' })).toBe(
      false,
    );
    expect(isDateRangeInvalid({ opensFrom: '2026-12-15T00:00', opensTo: '' })).toBe(false);
  });

  it('sends opensFrom / opensTo to GET /offers only when set', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(
        async () => new Response(JSON.stringify({ items: [], nextCursor: null, serverTime: '' })),
      );

    await fetchOffers(none);
    let url = new URL(fetchMock.mock.calls[0]![0] as string, 'http://x');
    expect(url.searchParams.has('opensFrom')).toBe(false);
    expect(url.searchParams.has('opensTo')).toBe(false);

    await fetchOffers({ ...none, opensFrom: '2026-12-14T10:00', opensTo: '2026-12-14T12:30' });
    url = new URL(fetchMock.mock.calls[1]![0] as string, 'http://x');
    expect(url.searchParams.get('opensFrom')).toBe(localToIso('2026-12-14T10:00'));
    expect(url.searchParams.get('opensTo')).toBe(localToIso('2026-12-14T12:30', true));
  });
});
