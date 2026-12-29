import { $, api, day, failed, html, money, requireUser, show, statusTag } from './core.js';

const root = $('#orders');
await requireUser();
try {
  const { orders } = await api('/orders');
  show(root, orders.length ? html`${orders.map((o) => html`<a class="order-row" href="/order?no=${o.order_no}">
      <img src="${o.items[0].image}" alt=""><div><h2>${o.items[0].name}${o.items.length > 1 && ` and ${o.items.length - 1} more`}</h2><p class="muted">${o.order_no}, ${day(o.created_at)}</p></div>
      <div class="end"><p class="price">${money(o.total)}</p>${statusTag(o.status)}</div></a>`)}`
    : html`<div class="empty"><h2>No orders yet</h2><p>Your orders and invoices will be kept here.</p><a class="btn" href="/shop">Browse the shop</a></div>`);
} catch (err) { failed(root, err); }
