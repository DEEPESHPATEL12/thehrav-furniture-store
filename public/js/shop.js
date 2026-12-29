import { $, $$, api, failed, html, productCard, ROOMS, show } from './core.js';

const grid = $('#grid'), search = $('#q'), sort = $('#sort');
let request = 0;

function read() {
  const url = new URLSearchParams(location.search);
  search.value = url.get('q') ?? '';
  sort.value = url.get('sort') ?? 'featured';
  if (!sort.value) sort.value = 'featured';
  return Object.hasOwn(ROOMS, url.get('room') ?? '') ? url.get('room') : '';
}
let room = read();
if (new URLSearchParams(location.search).has('search')) search.focus();

async function load() {
  $$('.chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.room === room));
  $('h1').textContent = room ? ROOMS[room] : 'All furniture';
  document.title = `${$('h1').textContent} | Thehrav`;
  const params = new URLSearchParams();
  if (room) params.set('room', room);
  if (search.value.trim()) params.set('q', search.value.trim());
  if (sort.value !== 'featured') params.set('sort', sort.value);
  const mine = ++request;
  try {
    const { products } = await api(`/products?${params}`);
    if (mine !== request) return; // a newer search has already started
    $('#count').textContent = `${products.length} ${products.length === 1 ? 'piece' : 'pieces'}`;
    show(grid, products.length ? html`<div class="grid">${products.map(productCard)}</div>`
      : html`<div class="empty"><h2>Nothing matches that</h2><p>Try a shorter word, or look through every room.</p><a class="btn" href="/shop">Show everything</a></div>`);
  } catch (err) { if (mine === request) { $('#count').textContent = ''; failed(grid, err, load); } }
  return params;
}
async function change(push) {
  const params = new URLSearchParams();
  if (room) params.set('room', room);
  if (search.value.trim()) params.set('q', search.value.trim());
  if (sort.value !== 'featured') params.set('sort', sort.value);
  const url = params.size ? `/shop?${params}` : '/shop';
  if (push) history.pushState(null, '', url); else history.replaceState(null, '', url);
  load();
}
$$('.chip').forEach((c) => { c.onclick = () => { room = c.dataset.room; change(true); }; });
sort.onchange = () => change(true);
let timer;
search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => change(false), 250); };
addEventListener('popstate', () => { room = read(); load(); });
load();
