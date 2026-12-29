// Shared helpers: safe templates, API calls, the bag, and the header/footer.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const escape = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const render = (v) => v == null || v === false ? '' : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(render).join('') : escape(v);
// Every interpolated value is escaped unless it came from html`` itself.
export const html = (parts, ...values) => new Safe(parts.reduce((out, part, i) => out + render(values[i - 1]) + part));

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const show = (el, content) => { el.innerHTML = String(content); };
export const money = (paise) => '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const ROOMS = { living: 'Living room', kitchen: 'Kitchen', bedroom: 'Bedroom', terrace: 'Terrace' };
export const closeIcon = html`<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>`;

export async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
  let res;
  try {
    res = await fetch('/api' + path, { method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error('We could not reach the store. Check your connection and try again.'), { status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: res.status, fields: data.fields });
  return data;
}

// The bag stores only ids and quantities; prices always come from the server.
export const bag = {
  items() {
    try {
      const saved = JSON.parse(localStorage.getItem('bag')) ?? [];
      return saved.filter((i) => Number.isInteger(i.productId) && Number.isInteger(i.quantity) && i.quantity >= 1 && i.quantity <= 10);
    } catch { return []; }
  },
  save(items) { localStorage.setItem('bag', JSON.stringify(items)); updateCount(); },
  set(productId, quantity) {
    const items = this.items();
    const found = items.find((i) => i.productId === productId);
    if (found) found.quantity = quantity; else items.push({ productId, quantity });
    this.save(items.filter((i) => i.quantity > 0));
  },
  quantity(productId) { return this.items().find((i) => i.productId === productId)?.quantity ?? 0; },
  count() { return this.items().reduce((n, i) => n + i.quantity, 0); },
};
function updateCount() {
  const link = $('#bag-link');
  if (link) { const n = bag.count(); link.textContent = n ? `Bag (${n})` : 'Bag'; }
}
addEventListener('storage', updateCount);

let toastTimer;
export function toast(message, link) {
  const el = $('.toast');
  show(el, html`<span>${message}</span>${link && html`<a href="${link.href}">${link.text}</a>`}`);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.replaceChildren(), 5000);
}

export const productCard = (p) => html`<a class="card" href="/product?p=${p.slug}">
  <div class="pic"><img src="${p.image}" alt="" width="640" height="800" loading="lazy"></div>
  <h3>${p.name}</h3>
  <p class="price">${money(p.price)}${p.mrp > p.price && html`<s><span class="sr">MRP </span>${money(p.mrp)}</s>`}</p>
  ${p.stock === 0 ? html`<p class="stock">Out of stock</p>` : p.stock <= 3 && html`<p class="stock">Only ${p.stock} left</p>`}
</a>`;

export const statusTag = (status) => html`<span class="tag ${({ delivered: 'good', paid: 'good', cancelled: 'bad', returned: 'bad', refunded: 'bad', void: 'bad', pending: 'wait', issued: 'wait' })[status] ?? ''}">${({ pending: 'Cash due', void: 'Not charged', issued: 'Unpaid' })[status] ?? status[0].toUpperCase() + status.slice(1)}</span>`;

export const taxRows = (t) => html`
  <div><dt>Taxable value</dt><dd>${money(t.taxable)}</dd></div>
  ${t.igst ? html`<div><dt>IGST</dt><dd>${money(t.igst)}</dd></div>` : html`<div><dt>CGST</dt><dd>${money(t.cgst)}</dd></div><div><dt>SGST</dt><dd>${money(t.sgst)}</dd></div>`}
  <div><dt>Delivery</dt><dd>Free</dd></div>
  <div class="total"><dt>Total</dt><dd>${money(t.total)}</dd></div>`;

// Puts each server error under its field and moves focus to the first one.
export function showErrors(form, err) {
  $$('[aria-invalid]', form).forEach((el) => { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); });
  $$('.error', form).forEach((el) => el.remove());
  const notice = $('.notice', form);
  notice.textContent = err ? err.message : '';
  if (!err) return;
  let first;
  for (const [name, message] of Object.entries(err.fields ?? {})) {
    const input = form.elements[name];
    if (!input) continue;
    const p = Object.assign(document.createElement('p'), { className: 'error', id: `${name}-error`, textContent: message });
    input.after(p);
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', p.id);
    first ??= input;
  }
  (first ?? notice).focus();
}
export async function submitting(form, work) {
  const button = $('[type=submit]', form);
  if (button.disabled) return;
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Please wait…';
  showErrors(form, null);
  try { await work(); } catch (err) { button.disabled = false; showErrors(form, err); }
  finally { button.disabled = false; button.textContent = label; }
}
export const formData = (form) => Object.fromEntries(new FormData(form));

export function failed(el, err, retry) {
  show(el, html`<div class="empty"><h2>This didn't load</h2><p>${err.message}</p><button class="btn" type="button">Try again</button></div>`);
  $('button', el).onclick = retry ?? (() => location.reload());
}
export const signInUrl = () => `/login?next=${encodeURIComponent(location.pathname + location.search)}`;

export const me = api('/auth/me').then((r) => r.user, () => null);
export async function requireUser() {
  const user = await me;
  if (!user) { location.replace(signInUrl()); return new Promise(() => {}); }
  return user;
}

const here = (path) => location.pathname.replace(/\.html$/, '') === path && html` aria-current="page"`;
show($('.site-header'), html`<div class="wrap">
  <a class="logo" href="/">Thehrav</a>
  <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="nav">Menu</button>
  <nav id="nav" aria-label="Main">
    <a href="/#promise">Our promise</a><a href="/#featured">Featured</a><a href="/#collections">Collections</a>
    <a class="push" href="/shop?search"${here('/shop')}>Search</a>
    <span id="account"><a href="/login"${here('/login')}>Sign in</a></span>
    <a id="bag-link" href="/bag"${here('/bag')}>Bag</a>
    <a class="btn" href="/shop">Shop now</a>
  </nav></div>`);
show($('.site-footer'), html`<div class="wrap"><div><a class="logo" href="/">Thehrav</a>
  <p>Thehrav is a portfolio project, not a real shop. Orders placed here are not delivered and no money is collected.</p></div>
  <ul><li><a href="/shop">Shop</a></li><li><a href="/orders">Your orders</a></li><li><a href="/credits">Photo credits</a></li></ul></div>`);
document.body.append(Object.assign(document.createElement('div'), { className: 'toast', role: 'status' }));
updateCount();

const toggle = $('.menu-toggle');
const setMenu = (open) => { $('#nav').classList.toggle('open', open); toggle.setAttribute('aria-expanded', open); };
toggle.onclick = () => setMenu(toggle.getAttribute('aria-expanded') !== 'true');
$('#nav').addEventListener('click', (e) => e.target.closest('a') && setMenu(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#nav').classList.contains('open')) { setMenu(false); toggle.focus(); } });
me.then((user) => {
  if (!user) return;
  show($('#account'), html`${user.role === 'admin' && html`<a href="/admin"${here('/admin')}>Admin</a>`}<a href="/orders"${here('/orders')}>Orders</a><button type="button">Sign out</button>`);
  $('#account button').onclick = async () => {
    try { await api('/auth/logout', {}); location.href = '/'; } catch (err) { toast(err.message); }
  };
});
