import { $, $$, api, closeIcon, failed, html, money, productCard, show } from './core.js';
import { scenes } from './scenes.js';

const hero = $('.hero'), spots = $('.spots'), stage = $('.stage');
let products = new Map(), card, active;

api('/products').then(({ products: list }) => {
  products = new Map(list.map((p) => [p.slug, p]));
  show($('#featured-grid'), html`${list.filter((p) => p.featured).slice(0, 8).map(productCard)}`);
  drawSpots();
}).catch((err) => failed($('#featured-grid'), err));

function closeCard(refocus) {
  if (!card) return;
  card.remove(); card = null;
  active.setAttribute('aria-expanded', 'false');
  if (refocus) active.focus();
}
function openCard(button, p) {
  closeCard();
  active = button;
  button.setAttribute('aria-expanded', 'true');
  card = Object.assign(document.createElement('div'), { className: 'spot-card' });
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', p.name);
  show(card, html`<button class="icon-btn close" type="button" aria-label="Close">${closeIcon}</button>
    <a href="/product?p=${p.slug}"><img src="${p.image}" alt=""><h2>${p.name}</h2><p>${p.description}</p>
    <div class="price">${money(p.price)}${p.mrp > p.price && html`<s>${money(p.mrp)}</s>`}</div></a>`);
  button.after(card); // next in tab order
  $('.close', card).onclick = () => closeCard(true);
  // Position beside the dot, kept inside the visible hero.
  const h = hero.getBoundingClientRect(), s = stage.getBoundingClientRect(), b = button.getBoundingClientRect();
  const x = b.left + 22 - h.left, y = b.top + 22 - h.top;
  const left = Math.max(16, Math.min(x + 14, h.width - card.offsetWidth - 16));
  const below = y + 24 + card.offsetHeight < h.height - 16;
  const top = Math.max(84, below ? y + 24 : y - 24 - card.offsetHeight);
  card.style.left = `${left + h.left - s.left}px`;
  card.style.top = `${top + h.top - s.top}px`;
}

let room = 'living';
function drawSpots() {
  closeCard();
  spots.replaceChildren();
  stage.style.setProperty('--focus', scenes[room].focus);
  for (const [slug, x, y] of scenes[room].spots) {
    const p = products.get(slug);
    if (!p) continue;
    const button = Object.assign(document.createElement('button'), { className: 'spot', type: 'button' });
    button.setAttribute('aria-label', `${p.name}, ${money(p.price)}`);
    button.setAttribute('aria-expanded', 'false');
    button.style.left = `${x}%`;
    button.style.top = `${y}%`;
    button.onclick = () => (active === button && card ? closeCard() : openCard(button, p));
    spots.append(button);
  }
  hideCropped();
}
// The photo is cropped to fill the screen, so skip dots that land off-screen or under the text.
function hideCropped() {
  const h = hero.getBoundingClientRect();
  const blocks = $$('.rooms, .hero h1, .hero p, .hero-copy .btn').map((el) => el.getBoundingClientRect());
  for (const dot of $$('.spot')) {
    dot.hidden = false;
    const r = dot.getBoundingClientRect();
    dot.hidden = r.left < h.left + 4 || r.right > h.right - 4 || r.top < h.top + 84 || r.bottom > h.bottom - 4
      || blocks.some((b) => r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom);
  }
}
new ResizeObserver(() => { closeCard(); hideCropped(); }).observe(hero);

$$('.rooms button').forEach((button) => {
  button.onclick = () => {
    room = button.dataset.room;
    $$('.rooms button').forEach((b) => b.setAttribute('aria-pressed', b === button));
    $$('.stage > img').forEach((img) => {
      const on = img.dataset.room === room;
      if (on && img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; }
      img.classList.toggle('on', on);
      img.toggleAttribute('aria-hidden', !on);
    });
    drawSpots();
  };
});
addEventListener('keydown', (e) => e.key === 'Escape' && closeCard(true));
hero.addEventListener('click', (e) => { if (!e.target.closest('.spot-card, .spot')) closeCard(); });
