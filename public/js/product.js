import { $, api, bag, failed, html, money, productCard, ROOMS, show, toast } from './core.js';

const root = $('#product');
try {
  const { product: p, related } = await api(`/products/${encodeURIComponent(new URLSearchParams(location.search).get('p') ?? '')}`);
  document.title = `${p.name} | Thehrav`;
  const limit = Math.min(10, p.stock);
  show(root, html`<a class="crumb" href="/shop?room=${p.room}">Back to ${ROOMS[p.room].toLowerCase()}</a>
    <div class="product"><div class="pic"><img src="${p.image}" alt="${p.name}" width="900" height="900"></div>
    <div class="info"><h1>${p.name}</h1>
      <div><p class="price">${money(p.price)}${p.mrp > p.price && html`<s><span class="sr">MRP </span>${money(p.mrp)}</s>`}</p><p class="muted">Includes ${p.gst_rate}% GST and free delivery</p></div>
      <p>${p.description}</p>
      ${limit ? html`<div class="buy"><div class="qty" role="group" aria-label="Quantity"><button class="icon-btn" type="button" data-step="-1" aria-label="One fewer">−</button><output>1</output><button class="icon-btn" type="button" data-step="1" aria-label="One more">+</button></div>
        <button class="btn" id="add" type="button">Add to bag</button></div>` : html`<p class="notice">This piece is out of stock right now.</p>`}
      ${limit > 0 && p.stock <= 3 && html`<p>Only ${p.stock} left in stock.</p>`}
      <dl class="specs"><div><dt>Material</dt><dd>${p.material}</dd></div><div><dt>Size (W × D × H)</dt><dd>${p.dimensions}</dd></div><div><dt>Payment</dt><dd>Cash on delivery</dd></div></dl>
    </div></div>
    ${related.length > 0 && html`<section class="section"><div class="section-head"><h2>Also for the ${ROOMS[p.room].toLowerCase()}</h2></div><div class="grid three">${related.map(productCard)}</div></section>`}`);
  let quantity = 1;
  root.querySelectorAll('[data-step]').forEach((b) => {
    b.onclick = () => { quantity = Math.max(1, Math.min(limit, quantity + Number(b.dataset.step))); $('output', root).textContent = quantity; };
  });
  if (limit) $('#add').onclick = () => {
    const had = bag.quantity(p.id);
    const now = Math.min(limit, had + quantity);
    if (now === had) return toast(`Your bag already has the most we can sell you (${limit}).`, { href: '/bag', text: 'View bag' });
    bag.set(p.id, now);
    toast(`${p.name} is in your bag.`, { href: '/bag', text: 'View bag' });
  };
} catch (err) {
  if (err.status === 404) show(root, html`<div class="empty"><h1>We couldn't find that piece</h1><p>It may no longer be sold.</p><a class="btn" href="/shop">Browse the shop</a></div>`);
  else failed(root, err);
}
