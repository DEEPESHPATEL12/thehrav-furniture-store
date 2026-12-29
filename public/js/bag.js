import { $, api, bag, failed, html, money, show } from './core.js';

const root = $('#bag');
let request = 0;
async function load() {
  const items = bag.items();
  if (!items.length) {
    show(root, html`<div class="empty"><h2>Your bag is empty</h2><p>Pieces you add will wait here.</p><a class="btn" href="/shop">Browse the shop</a></div>`);
    return;
  }
  const mine = ++request;
  try {
    const q = await api('/cart/quote', { items });
    if (mine !== request) return;
    if (q.unavailable.length) {
      bag.save(items.filter((i) => !q.unavailable.includes(i.productId)));
      if (!q.lines.length) return load();
    }
    const blocked = q.lines.some((l) => l.quantity > l.stock);
    show(root, html`${q.unavailable.length > 0 && html`<p class="notice">We removed something that is no longer sold.</p>`}
      <div class="split"><ul>${q.lines.map((l) => html`<li class="line-item">
        <img src="${l.image}" alt=""><div><h2><a href="/product?p=${l.slug}">${l.name}</a></h2><p class="muted">${money(l.price)} each</p>
        ${l.quantity > l.stock && html`<p class="error">${l.stock ? `Only ${l.stock} left. Please lower the quantity.` : 'Out of stock. Please remove it.'}</p>`}
        <div class="row"><div class="qty" role="group" aria-label="Quantity of ${l.name}"><button class="icon-btn" type="button" data-id="${l.id}" data-q="${l.quantity - 1}" ${l.quantity === 1 && 'disabled'} aria-label="One fewer">−</button><output>${l.quantity}</output><button class="icon-btn" type="button" data-id="${l.id}" data-q="${l.quantity + 1}" ${l.quantity >= Math.min(10, l.stock) && 'disabled'} aria-label="One more">+</button></div>
        <button class="link" type="button" data-id="${l.id}" data-q="0" aria-label="Remove ${l.name}">Remove</button></div></div>
        <p class="price">${money(l.lineTotal)}</p></li>`)}</ul>
      <aside class="summary"><h2>Summary</h2><dl class="sum"><div><dt>Delivery</dt><dd>Free</dd></div><div class="total"><dt>Total</dt><dd>${money(q.total)}</dd></div></dl>
        <p class="muted">Prices include GST. You pay in cash at the door.</p>
        ${blocked ? html`<p class="error">Fix the stock problem above to continue.</p>` : html`<a class="btn" href="/checkout">Check out</a>`}</aside></div>`);
  } catch (err) { if (mine === request) failed(root, err, load); }
}
root.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-id]');
  if (!button) return;
  const label = button.getAttribute('aria-label');
  bag.set(Number(button.dataset.id), Number(button.dataset.q));
  const id = button.dataset.id;
  await load();
  // The list was redrawn, so put keyboard focus back where it was.
  ([...root.querySelectorAll(`[data-id="${id}"]`)].find((b) => b.getAttribute('aria-label') === label && !b.disabled) ?? $('h1')).focus();
});
load();
