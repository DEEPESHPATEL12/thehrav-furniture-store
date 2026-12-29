import { $, $$, api, closeIcon, day, failed, formData, html, money, requireUser, ROOMS, show, statusTag, submitting, toast } from './core.js';

const root = $('#view'), dialog = $('dialog');
const user = await requireUser();
if (user.role !== 'admin') {
  $('#tabs').hidden = true;
  show(root, html`<div class="empty"><h2>This page is for store admins</h2><a class="btn" href="/shop">Go to the shop</a></div>`);
}

const table = (heads, rows, empty) => rows.length
  ? html`<div class="table" tabindex="0" role="region" aria-label="Results"><table><thead><tr>${heads.map(([h, num]) => html`<th scope="col" class="${num && 'num'}">${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`
  : html`<div class="empty"><p>${empty}</p></div>`;
const pager = (data) => (data.page > 1 || data.hasMore) && html`<div class="actions"><button class="btn line small" data-page="${data.page - 1}" ${data.page === 1 && 'disabled'}>Newer</button><button class="btn line small" data-page="${data.page + 1}" ${!data.hasMore && 'disabled'}>Older</button></div>`;
const num = (v) => html`<td class="num">${money(v)}</td>`;
const NEXT = { placed: ['confirmed', 'Confirm'], confirmed: ['shipped', 'Mark shipped'], shipped: ['delivered', 'Mark delivered'], delivered: ['returned', 'Mark returned'] };
let filter = '';

const views = {
  async overview() {
    const s = await api('/admin/summary');
    const max = Math.max(...s.days.map((d) => d.total), 1);
    const label = (d) => new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    show(root, html`<dl class="stats"><div><dt>Cash collected</dt><dd>${money(s.collected)}</dd></div><div><dt>Cash still due</dt><dd>${money(s.due)}</dd></div><div><dt>GST billed</dt><dd>${money(s.gst)}</dd></div><div><dt>Live orders</dt><dd>${s.orders}</dd></div><div><dt>Waiting to ship</dt><dd>${s.to_ship}</dd></div></dl>
      <div class="panels"><section class="panel"><h2>Order value, last 14 days</h2><div class="bars" role="img" aria-label="Daily order value. Highest day ${money(Math.max(...s.days.map((d) => d.total)))}, 14-day total ${money(s.days.reduce((n, d) => n + d.total, 0))}.">${s.days.map((d) => html`<div data-h="${(d.total / max) * 100}" title="${label(d.day)}: ${money(d.total)}"></div>`)}</div><div class="axis"><span>${label(s.days[0].day)}</span><span>Peak ${money(Math.max(...s.days.map((d) => d.total)))}</span><span>Today</span></div></section>
      <section class="panel"><h2>Running low</h2>${s.lowStock.length ? html`<dl class="sum">${s.lowStock.map((p) => html`<div><dt>${p.name}</dt><dd>${p.stock} left</dd></div>`)}</dl>` : html`<p>Every product has more than 3 in stock.</p>`}</section></div>`);
    $$('[data-h]').forEach((b) => { b.style.height = `${b.dataset.h}%`; });
  },
  async orders(page) {
    const data = await api(`/admin/orders?page=${page}&status=${filter}`);
    show(root, html`<div class="filters"><div class="field"><label for="status">Show</label><select id="status"><option value="">All orders</option>${['placed', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'].map((s) => html`<option value="${s}" ${s === filter && 'selected'}>${s[0].toUpperCase() + s.slice(1)}</option>`)}</select></div></div>
      ${table([['Order'], ['Date'], ['Customer'], ['Status'], ['Payment'], ['Total', true], ['Actions']], data.rows.map((o) => html`<tr><td>${o.order_no}</td><td>${day(o.created_at)}</td><td>${o.ship_name}, ${o.ship_city}</td><td>${statusTag(o.status)}</td><td>${statusTag(o.payment_status)}</td>${num(o.total)}<td><button class="btn line small" data-order="${o.order_no}" aria-label="Manage order ${o.order_no}">Manage</button></td></tr>`), 'No orders here yet.')}${pager(data)}`);
    $('#status').onchange = (e) => { filter = e.target.value; open('orders'); };
  },
  async invoices(page) {
    const data = await api(`/admin/invoices?page=${page}`);
    show(root, html`${table([['Invoice'], ['Date'], ['Billed to'], ['Status'], ['Taxable', true], ['CGST', true], ['SGST', true], ['IGST', true], ['Total', true], ['PDF']], data.rows.map((i) => html`<tr><td>${i.invoice_no}</td><td>${day(i.issued_at)}</td><td>${i.ship_name}</td><td>${statusTag(i.status)}</td>${num(i.taxable)}${num(i.cgst)}${num(i.sgst)}${num(i.igst)}${num(i.total)}<td><a href="/api/orders/${i.order_no}/invoice.pdf" target="_blank" rel="noopener" aria-label="Open invoice ${i.invoice_no}">Open</a></td></tr>`), 'An invoice is created automatically with every order.')}${pager(data)}`);
  },
  async transactions(page) {
    const data = await api(`/admin/transactions?page=${page}`);
    show(root, html`${table([['No.'], ['Date'], ['Type'], ['Order'], ['Invoice'], ['Note'], ['Recorded by'], ['Amount', true]], data.rows.map((t) => html`<tr><td>${t.id}</td><td>${day(t.created_at)}</td><td>${t.type === 'refund' ? 'Refund' : 'Cash received'}</td><td>${t.order_no}</td><td>${t.invoice_no}</td><td>${t.note || 'None'}</td><td>${t.recorded_by}</td><td class="num">${t.type === 'refund' && '−'}${money(t.amount)}</td></tr>`), 'Cash you record against an order appears here.')}${pager(data)}`);
  },
  async products() {
    const { products } = await api('/admin/products');
    show(root, html`<div class="actions"><button class="btn" id="new" type="button">Add product</button></div>
      ${table([['Product'], ['Room'], ['GST', true], ['Price', true], ['Stock', true], ['Shown in shop'], ['Edit']], products.map((p) => html`<tr><td>${p.name}</td><td>${ROOMS[p.room]}</td><td class="num">${p.gst_rate}%</td>${num(p.price)}<td class="num">${p.stock}</td><td>${p.active ? 'Yes' : 'Hidden'}</td><td><button class="btn line small" data-edit="${p.id}" aria-label="Edit ${p.name}">Edit</button></td></tr>`), 'No products yet.')}`);
    $('#new').onclick = () => editProduct();
    $$('[data-edit]').forEach((b) => { b.onclick = () => editProduct(products.find((p) => p.id === Number(b.dataset.edit))); });
  },
  async checks() {
    const { checks } = await api('/admin/integrity');
    const bad = checks.filter((c) => !c.ok).length;
    show(root, html`<p class="notice ${!bad && 'ok'}">${bad ? `${bad} of ${checks.length} checks found a problem.` : 'All billing records agree with each other.'}</p>
      ${table([['Check'], ['Result'], ['Records to look at']], checks.map((c) => html`<tr><td>${c.name}</td><td>${c.ok ? html`<span class="tag good">Pass</span>` : html`<span class="tag bad">${c.count} found</span>`}</td><td>${c.records.join(', ') || 'None'}</td></tr>`), '')}
      <button class="btn" type="button" id="again">Run again</button>`);
    $('#again').onclick = () => open('checks');
  },
};

let current, currentPage, request = 0;
async function open(name, page = 1) {
  if (!Object.hasOwn(views, name)) name = 'overview';
  current = name; currentPage = page;
  history.replaceState(null, '', `#${name}`);
  $$('#tabs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === name));
  const mine = ++request;
  try { await views[name](page); } catch (err) { if (mine === request) failed(root, err, () => open(name, page)); }
  if (mine !== request && current !== name) open(current, currentPage); // a slower tab finished late
}

function openDialog(title, content) {
  show(dialog, html`<div class="dialog-head"><h2 id="dialog-title">${title}</h2><button class="icon-btn" type="button" aria-label="Close">${closeIcon}</button></div>${content}`);
  $('.icon-btn', dialog).onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
}

function drawOrder(o) {
  const next = NEXT[o.status];
  openDialog(`Order ${o.order_no}`, html`<div class="form"><p class="notice" role="alert"></p><p>${statusTag(o.status)} ${statusTag(o.payment_status)}</p>
    <p>${o.ship_name}, ${o.ship_phone}<br>${o.ship_address}, ${o.ship_city}, ${o.ship_state} ${o.ship_pincode}</p>
    <dl class="sum">${o.items.map((i) => html`<div><dt>${i.quantity} × ${i.name}</dt><dd>${money(i.line_total)}</dd></div>`)}${taxRowsFor(o)}</dl>
    <div class="actions">${next && html`<button class="btn small" data-status="${next[0]}">${next[1]}</button>`}
      ${o.payment_status === 'pending' && ['shipped', 'delivered'].includes(o.status) && html`<button class="btn small" id="pay">Record ${money(o.total)} cash</button>`}
      <a class="btn line small" href="/api/orders/${o.order_no}/invoice.pdf" target="_blank" rel="noopener">Invoice</a>
      ${['placed', 'confirmed', 'shipped'].includes(o.status) && html`<button class="btn danger small" data-status="cancelled">Cancel order</button>`}</div></div>`);
  const act = (path, body) => async () => {
    const paid = o.payment_status === 'paid';
    if (body.status === 'cancelled' || body.status === 'returned') {
      if (!confirm(`Mark ${o.order_no} as ${body.status}? Stock goes back${paid ? ` and a ${money(o.total)} refund is recorded` : ''}. This can't be undone.`)) return;
    }
    $$('.actions button', dialog).forEach((b) => { b.disabled = true; });
    try { drawOrder((await api(`/admin/orders/${o.order_no}/${path}`, body)).order); toast('Order updated.'); open(current, currentPage); }
    catch (err) { $$('.actions button', dialog).forEach((b) => { b.disabled = false; }); $('.notice', dialog).textContent = err.message; }
  };
  $$('[data-status]', dialog).forEach((b) => { b.onclick = act('status', { status: b.dataset.status }); });
  if ($('#pay')) $('#pay').onclick = act('payment', {});
}
const taxRowsFor = (o) => html`<div><dt>GST included</dt><dd>${money(o.cgst + o.sgst + o.igst)}</dd></div><div class="total"><dt>Total</dt><dd>${money(o.total)}</dd></div>`;

function editProduct(p = { gst_rate: 18, room: 'living', stock: 0, active: true, hsn_code: '9403', image: '/images/placeholder.svg' }) {
  const field = (name, label, value, attrs) => html`<div class="field"><label for="p-${name}">${label}</label><input id="p-${name}" name="${name}" value="${value ?? ''}" ${attrs}></div>`;
  openDialog(p.id ? `Edit ${p.name}` : 'Add product', html`<form class="form" novalidate><p class="notice" role="alert" tabindex="-1"></p>
    ${field('name', 'Name', p.name)}
    <div class="two"><div class="field"><label for="p-room">Room</label><select id="p-room" name="room">${Object.entries(ROOMS).map(([k, v]) => html`<option value="${k}" ${k === p.room && 'selected'}>${v}</option>`)}</select></div>${field('stock', 'In stock', p.stock, html`inputmode="numeric"`)}</div>
    <div class="two">${field('price', 'Price in ₹, including GST', p.price && p.price / 100, html`inputmode="decimal"`)}${field('mrp', 'MRP in ₹', p.mrp && p.mrp / 100, html`inputmode="decimal"`)}</div>
    <div class="two"><div class="field"><label for="p-gst">GST rate</label><select id="p-gst" name="gst_rate">${[0, 5, 18, 40].map((r) => html`<option value="${r}" ${r === p.gst_rate && 'selected'}>${r}%</option>`)}</select></div>${field('hsn_code', 'HSN code', p.hsn_code, html`inputmode="numeric"`)}</div>
    <div class="field"><label for="p-desc">Description</label><textarea id="p-desc" name="description">${p.description ?? ''}</textarea></div>
    <div class="two">${field('material', 'Material', p.material)}${field('dimensions', 'Size (W × D × H)', p.dimensions)}</div>
    ${field('image', 'Picture path or https link', p.image)}
    <label class="check"><input type="checkbox" name="featured" ${p.featured && 'checked'}> Feature on the home page</label>
    <label class="check"><input type="checkbox" name="active" ${p.active && 'checked'}> Show in the shop</label>
    <button class="btn" type="submit">Save product</button></form>`);
  const form = $('form', dialog);
  form.onsubmit = (e) => {
    e.preventDefault();
    submitting(form, async () => {
      const d = formData(form);
      const paise = (v) => (v.trim() === '' ? NaN : Math.round(Number(v.replace(/,/g, '')) * 100));
      const body = { ...d, price: paise(d.price), mrp: paise(d.mrp), stock: d.stock.trim() === '' ? NaN : Number(d.stock), featured: form.elements.featured.checked, active: form.elements.active.checked, seen_stock: p.stock };
      for (const k of ['price', 'mrp', 'stock']) if (Number.isNaN(body[k])) body[k] = -1; // NaN would be sent as null, which reads as 0
      await api(p.id ? `/admin/products/${p.id}` : '/admin/products', body, p.id ? 'PUT' : 'POST');
      dialog.close(); toast('Product saved.'); open('products');
    });
  };
}

root.addEventListener('click', async (e) => {
  const page = e.target.closest('[data-page]'), order = e.target.closest('[data-order]');
  if (page) open(current, Number(page.dataset.page));
  if (order) try { drawOrder((await api(`/orders/${order.dataset.order}`)).order); } catch (err) { toast(err.message); }
});
$$('#tabs button').forEach((b) => { b.onclick = () => open(b.dataset.view); });
if (user.role === 'admin') open(location.hash.slice(1));
