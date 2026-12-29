import { $, api, day, failed, html, money, requireUser, show, statusTag, taxRows, toast } from './core.js';

const root = $('#order'), query = new URLSearchParams(location.search);
const path = `/orders/${encodeURIComponent(query.get('no') ?? '')}`;
const STEPS = ['placed', 'confirmed', 'shipped', 'delivered'];
await requireUser();

function draw(o) {
  document.title = `Order ${o.order_no} | Thehrav`;
  const reached = STEPS.indexOf(o.status);
  show(root, html`<a class="crumb" href="/orders">Back to your orders</a>
    ${query.has('new') && o.status === 'placed' && html`<p class="notice ok">Thank you. Your order is placed and invoice ${o.invoice_no} is ready.</p>`}
    <h1 tabindex="-1">Order ${o.order_no}</h1><p class="muted">Placed on ${day(o.created_at)}</p>
    ${reached >= 0 ? html`<ol class="steps">${STEPS.map((s, i) => html`<li class="${i <= reached && 'done'}" ${i === reached && html`aria-current="step"`}>${s[0].toUpperCase() + s.slice(1)}</li>`)}</ol>` : html`<p>${statusTag(o.status)}</p>`}
    <div class="actions"><a class="btn" href="/api${path}/invoice.pdf" target="_blank" rel="noopener">Open invoice (PDF)</a>${o.status === 'placed' && html`<button class="btn danger" type="button">Cancel order</button>`}</div>
    <div class="split"><ul>${o.items.map((i) => html`<li class="line-item"><img src="${i.image}" alt=""><div><h2>${i.name}</h2><p class="muted">Quantity ${i.quantity} at ${money(i.unit_price)}</p></div><p class="price">${money(i.line_total)}</p></li>`)}</ul>
      <aside class="summary"><h2>Payment</h2><p>${statusTag(o.payment_status)}</p><dl class="sum">${taxRows(o)}</dl>
      <div><p class="label">Delivering to</p><p>${o.ship_name}<br>${o.ship_address}<br>${o.ship_city}, ${o.ship_state} ${o.ship_pincode}<br>${o.ship_phone}</p></div></aside></div>`);
  const cancel = $('.danger', root);
  if (cancel) cancel.onclick = async () => {
    if (!confirm(`Cancel order ${o.order_no}? This can't be undone.`)) return;
    cancel.disabled = true;
    try { draw((await api(`${path}/cancel`, {})).order); $('h1').focus(); toast('Your order is cancelled.'); }
    catch (err) { cancel.disabled = false; toast(err.message); }
  };
}
try { draw((await api(path)).order); } catch (err) {
  if (err.status === 404) show(root, html`<div class="empty"><h1>We couldn't find that order</h1><a class="btn" href="/orders">Your orders</a></div>`);
  else failed(root, err);
}
