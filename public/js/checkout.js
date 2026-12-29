import { $, api, bag, failed, formData, html, money, requireUser, show, showErrors, submitting, taxRows } from './core.js';

const root = $('#checkout');
const user = await requireUser();
const items = bag.items();
if (!items.length) location.replace('/bag');
else start();

async function start() {
  try {
    const { states } = await api('/states');
    let quoted = await api('/cart/quote', { items, state: 'Madhya Pradesh' });
    if (quoted.unavailable.length || quoted.lines.some((l) => l.quantity > l.stock)) return location.replace('/bag');
    const input = (name, label, attrs) => html`<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" required ${attrs}></div>`;
    show(root, html`<form class="split" novalidate><div class="form"><p class="notice" role="alert" tabindex="-1"></p><h2>Where should it go?</h2>
        ${input('name', 'Full name', html`autocomplete="name" maxlength="80" value="${user.name}"`)}
        ${input('phone', 'Mobile number', html`type="tel" inputmode="tel" autocomplete="tel" maxlength="16"`)}
        <div class="field"><label for="address">House number, street and area</label><textarea id="address" name="address" required maxlength="300" autocomplete="street-address"></textarea></div>
        <div class="two">${input('city', 'City', html`autocomplete="address-level2" maxlength="80"`)}${input('pincode', 'PIN code', html`inputmode="numeric" autocomplete="postal-code" maxlength="6"`)}</div>
        <div class="field"><label for="state">State</label><select id="state" name="state" required autocomplete="address-level1">${states.map((s) => html`<option ${s === 'Madhya Pradesh' && 'selected'}>${s}</option>`)}</select></div>
        <h2>Payment</h2><p>Cash on delivery. Pay the full amount when your order arrives. You can cancel for free until we confirm it.</p></div>
      <aside class="summary"><h2>Your order</h2><ul class="mini">${quoted.lines.map((l) => html`<li class="line-item"><img src="${l.image}" alt=""><div>${l.name}<p class="muted">Quantity ${l.quantity}</p></div><p class="price">${money(l.lineTotal)}</p></li>`)}</ul>
        <dl class="sum" aria-live="polite">${taxRows(quoted)}</dl><button class="btn" type="submit">Place order</button></aside></form>`);
    const form = $('form', root);
    // One key per checkout, so a retry after a dropped connection can't order twice.
    let key = crypto.randomUUID?.() ?? uuid();
    form.elements.state.onchange = async () => {
      const state = form.elements.state.value;
      try {
        const next = await api('/cart/quote', { items, state });
        if (form.elements.state.value === state) { quoted = next; show($('.sum', form), taxRows(quoted)); }
      } catch (err) { showErrors(form, err); }
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      submitting(form, async () => {
        try {
          const { orderNo } = await api('/orders', { items, address: formData(form), expectedTotal: quoted.total, idempotencyKey: key });
          bag.save([]);
          location.replace(`/order?no=${orderNo}&new`);
        } catch (err) {
          if (err.status === 409) {
            quoted = await api('/cart/quote', { items, state: form.elements.state.value });
            show($('.sum', form), taxRows(quoted));
            key = crypto.randomUUID?.() ?? uuid();
          }
          throw err;
        }
      });
    };
  } catch (err) { failed(root, err); }
}
// crypto.randomUUID only exists on https and localhost.
function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
