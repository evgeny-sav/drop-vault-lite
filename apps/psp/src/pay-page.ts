import type { Payment } from './payments.js';

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

function formatMoney({ amountCents, currency }: Payment['amount']): string {
  return `${(amountCents / 100).toFixed(2)} ${currency}`;
}

/** The fake checkout page. Not a real payment form: it collects nothing but the outcome. */
export function renderPayPage(payment: Payment, notice?: string): string {
  const done = payment.status !== 'CREATED';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mock PSP · test payment</title>
<style>
  body { font-family: system-ui, sans-serif; background: #f4f4f5; color: #18181b; display: grid; place-items: center; min-height: 100vh; margin: 0; }
  main { background: #fff; border-radius: 12px; padding: 2rem; width: min(420px, 90vw); box-shadow: 0 1px 3px rgb(0 0 0 / .1); }
  .banner { background: #fef3c7; color: #92400e; border-radius: 6px; padding: .5rem .75rem; font-size: .85rem; margin-bottom: 1rem; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: .25rem 1rem; font-size: .9rem; }
  dt { color: #71717a; } dd { margin: 0; word-break: break-all; }
  .amount { font-size: 2rem; font-weight: 600; margin: 1rem 0; }
  .buttons { display: flex; gap: .75rem; margin-top: 1rem; }
  button { flex: 1; padding: .75rem; border: 0; border-radius: 8px; font-size: 1rem; cursor: pointer; color: #fff; }
  .succeed { background: #16a34a; } .fail { background: #dc2626; }
  label { font-size: .9rem; display: flex; gap: .5rem; align-items: center; margin-top: 1rem; }
</style>
</head>
<body>
<main>
  <div class="banner">Mock payment provider for local testing. No real money moves.</div>
  ${notice ? `<p>${escape(notice)}</p>` : ''}
  <div class="amount">${escape(formatMoney(payment.amount))}</div>
  <dl>
    <dt>Payment</dt><dd>${escape(payment.id)}</dd>
    <dt>Order</dt><dd>${escape(payment.orderId)}</dd>
    <dt>Status</dt><dd>${escape(payment.status)}</dd>
  </dl>
  ${
    done
      ? `<p><a href="${escape(payment.returnUrl)}">Back to the store</a></p>`
      : `<form method="post" action="/pay/${encodeURIComponent(payment.id)}/complete">
    <label><input type="checkbox" name="deliverTwice" value="true"> Deliver the webhook twice (idempotency demo)</label>
    <div class="buttons">
      <button class="succeed" name="outcome" value="succeed">Succeed</button>
      <button class="fail" name="outcome" value="fail">Fail</button>
    </div>
  </form>`
  }
</main>
</body>
</html>`;
}
