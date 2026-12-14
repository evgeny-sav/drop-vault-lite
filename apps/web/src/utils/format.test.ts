import { formatCountdown, formatMoney } from './format';

describe('format', () => {
  it('formats money from cents', () => {
    expect(formatMoney({ amountCents: 499, currency: 'USD' })).toBe('$4.99');
  });

  it.each([
    [-5, '00:00'],
    [65_000, '01:05'],
    [3_725_000, '01:02:05'],
    [90_061_000, '1d 01:01:01'],
  ])('countdown %d ms → %s', (ms, text) => {
    expect(formatCountdown(ms)).toBe(text);
  });
});
