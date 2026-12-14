import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../../../test-utils/renderWithProviders';
import { OfferFilters } from './OfferFilters';

const offersCalls = (m: { mock: { calls: unknown[][] } }) =>
  m.mock.calls
    .map((c) => new URL(String(c[0]), 'http://x'))
    .filter((u) => u.pathname === '/api/v1/offers');

describe('OfferFilters: opening date range', () => {
  afterEach(() => vi.restoreAllMocks());

  it('re-fetches offers with the chosen range', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(
        async () => new Response(JSON.stringify({ items: [], nextCursor: null, serverTime: '' })),
      );
    renderWithProviders(<OfferFilters />);

    fireEvent.change(screen.getByLabelText('Opens from'), {
      target: { value: '2026-12-14T10:00' },
    });
    fireEvent.change(screen.getByLabelText('Opens to'), { target: { value: '2026-12-14T12:00' } });

    await vi.waitFor(() => expect(offersCalls(fetchMock)).toHaveLength(1)); // debounced: one request
    const url = offersCalls(fetchMock)[0]!;
    expect(url.searchParams.get('opensFrom')).not.toBeNull();
    expect(url.searchParams.get('opensTo')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Clear dates' })).toBeInTheDocument();
  });

  it('shows an error and does not call the api when "from" is after "to"', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(<OfferFilters />);

    fireEvent.change(screen.getByLabelText('Opens from'), {
      target: { value: '2026-12-15T10:00' },
    });
    fireEvent.change(screen.getByLabelText('Opens to'), { target: { value: '2026-12-14T10:00' } });

    expect(await screen.findByText('Must be after "Opens from"')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 400)); // past the 300 ms debounce
    expect(offersCalls(fetchMock)).toHaveLength(0);
  });
});
