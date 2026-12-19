// Хайдаут — 3D-лендінг мерчу (v2).
// Заставка: 3D-знак гурту -> фото зі сцени, розкладене на шари -> світло гасне -> мерч під прожекторами.
import * as THREE from './three.module.min.js';

const CONFIG = {
  red: 0xcd3232,                                      // фірмовий червоний (аватарка Instagram)
  orderEndpoint: window.__ORDER_ENDPOINT || '',                                  // URL веб-застосунку Google Apps Script (backend/Code.gs). Порожньо = запасний режим
  instagram: 'https://ig.me/m/hideout_band_',
  telegram: 'https://t.me/hideout_band',
  spotifyTrack: '0HZMyV2j38gTAUGX6NlRRR',             // «Жити в моменті»
  currency: 'грн',
};

const A = window.__ASSETS || Object.fromEntries(
  ['hero_bg.jpg', 'hero_people.webp', 'smoke.png', 'fg_crowd.png', 'fg_console.png',
   'tee_white_a.webp', 'tee_black_a.webp', 'tee_white_b.webp', 'tee_black_b.webp', 'socks.webp', 'stickers.webp',
   'halo_tee_white_a.png', 'halo_tee_black_a.png', 'halo_tee_white_b.png', 'halo_tee_black_b.png', 'halo_socks.png', 'halo_stickers.png']
    .map(f => [f.replace(/\.\w+$/, ''), 'img/' + f]));
// відступ halo-текстури (частка ширини/висоти), з build-скрипта
const HALO_PAD = { tee_white_a: [.156, .159], tee_black_a: [.165, .156], tee_white_b: [.166, .156], tee_black_b: [.158, .156], socks: [.172, .156], stickers: [.235, .156] };
const PEOPLE_BOX = [411, 327, 2400, 1600, 2400, 1600]; // bbox шару музикантів у кадрі 2400x1600

const TEE_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const PRODUCTS = [
  { id: 'obrii', title: 'Футболка «АВС123»', price: null, x: -6.3, h: 2.8, y: 2.55, sizes: TEE_SIZES,
    variants: [{ id: 'black', label: 'Чорна', sw: '#0b0b0b', img: 'tee_black_a', dark: true }, { id: 'white', label: 'Біла', sw: '#f2f0ec', img: 'tee_white_a' }] },
  { id: 'sun', title: 'Футболка «АВС124»', price: null, x: -2.1, h: 2.8, y: 2.55, sizes: TEE_SIZES,
    variants: [{ id: 'white', label: 'Біла', sw: '#f2f0ec', img: 'tee_white_b' }, { id: 'black', label: 'Чорна', sw: '#0b0b0b', img: 'tee_black_b', dark: true }] },
  { id: 'socks', title: 'Шкарпетки', price: null, x: 2.1, h: 1.85, y: 1.85, sizes: [],
    variants: [{ id: 'white', label: 'Білі', sw: '#f2f0ec', img: 'socks' }] },
  { id: 'stickers', title: 'Стікерпак', price: null, x: 6.3, h: 2.0, y: 1.9, sizes: [],
    variants: [{ id: 'set', label: 'Набір', sw: '#cd3232', img: 'stickers', dark: true }] },
];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sandbox */ } } };

/* =========================== UI: products =========================== */
const sel = {};
const tpl = $('#tpl-product');
PRODUCTS.forEach((p, i) => {
  sel[p.id] = { variant: p.variants[0].id, size: null };
  const el = tpl.content.firstElementChild.cloneNode(true);
  el.dataset.id = p.id;
  $('.p-num', el).textContent = `0${i + 1} / 0${PRODUCTS.length}`;
  $('.p-title', el).textContent = p.title;
  $('.p-price', el).textContent = p.price ? `${p.price} ${CONFIG.currency}` : `АВС123 ${CONFIG.currency}`; // ціна-заглушка
  const vRow = $('.p-variants', el), sRow = $('.p-sizes', el);
  vRow.setAttribute('aria-label', 'Колір'); sRow.setAttribute('aria-label', 'Розмір');
  if (p.variants.length > 1) p.variants.forEach(v => vRow.append(chip(`<span class="sw" style="background:${v.sw}"></span><span>${v.label}</span>`, v.id === sel[p.id].variant, () => {
    sel[p.id].variant = v.id; radio(vRow, v.id); setVariant(p, v); }, v.id)));
  p.sizes.forEach(s => sRow.append(chip(`<span>${s}</span>`, false, () => { sel[p.id].size = s; radio(sRow, s); msg(el, ''); }, s)));
  $('.p-add', el).innerHTML = '<span>Додати в кошик</span>';
  $('.p-add', el).addEventListener('click', () => {
    if (p.sizes.length && !sel[p.id].size) { msg(el, 'Обери розмір', true); $('.chip', sRow).focus(); return; }
    cart.add(p.id, sel[p.id].variant, sel[p.id].size);
    const ab = $('.p-add', el); ab.classList.remove('done-ok'); void ab.offsetWidth; ab.classList.add('done-ok');
    ab.firstChild.textContent = 'Додано ✓'; clearTimeout(ab._t); ab._t = setTimeout(() => { ab.firstChild.textContent = 'Додати в кошик'; }, 1400);
    const v = p.variants.find(v => v.id === sel[p.id].variant);
    msg(el, `Додано: ${p.title}${p.variants.length > 1 ? ', ' + v.label.toLowerCase() : ''}${sel[p.id].size ? ', ' + sel[p.id].size : ''}`);
  });
  const fb = $('.p-fallback', el); fb.src = A[p.variants[0].img]; fb.alt = p.title;
  $(`[data-product="${p.id}"]`).append(el);
});
function chip(html, on, fn, val) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip btn'; b.setAttribute('role', 'radio'); b.dataset.val = val;
  b.setAttribute('aria-checked', String(on)); b.innerHTML = html; b.addEventListener('click', fn);
  return b;
}
function radio(row, val) { $$('.chip', row).forEach(c => c.setAttribute('aria-checked', String(c.dataset.val === val))); }
function msg(el, t, err) { const m = $('.p-msg', el); m.textContent = t; m.classList.toggle('err', !!err); }

/* =========================== Cart =========================== */
const KEY = 'hideout-merch-cart-v1';
const cart = {
  items: (() => { const a = store.get(KEY, []); return Array.isArray(a) ? a.filter(i => i && PRODUCTS.some(p => p.id === i.id && p.variants.some(v => v.id === i.variant)) && i.qty > 0) : []; })(),
  add(id, variant, size) {
    const k = `${id}|${variant}|${size || ''}`;
    const it = this.items.find(i => i.k === k);
    it ? it.qty = Math.min(it.qty + 1, 20) : this.items.push({ k, id, variant, size, qty: 1 });
    this.save(true);
  },
  set(k, q) { const it = this.items.find(i => i.k === k); if (!it) return; it.qty = clamp(q, 1, 20); this.save(); },
  del(k) { this.items = this.items.filter(i => i.k !== k); this.save(); },
  clear() { this.items = []; this.save(); },
  save(bump) {
    store.set(KEY, this.items); renderCart();
    if (bump) { const b = $('#cartBtn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  },
};
const label = it => {
  const p = PRODUCTS.find(p => p.id === it.id), v = p.variants.find(v => v.id === it.variant);
  return { p, v, meta: [p.variants.length > 1 ? v.label : '', it.size ? `розмір ${it.size}` : ''].filter(Boolean).join(' · ') };
};
function renderCart() {
  const list = $('#cartList'); list.innerHTML = '';
  let n = 0;
  cart.items.forEach(it => {
    n += it.qty;
    const { p, v, meta } = label(it);
    const row = document.createElement('div'); row.className = 'ci';
    row.innerHTML = `<img alt=""><div><div class="ci-name"></div><div class="ci-meta"></div></div>
      <div class="qty"><button type="button" aria-label="Менше">−</button><output></output><button type="button" aria-label="Більше">+</button></div>
      <button type="button" class="ci-del">Прибрати</button>`;
    $('img', row).src = A[v.img];
    $('.ci-name', row).textContent = p.title;
    $('.ci-meta', row).textContent = meta;
    $('output', row).textContent = it.qty;
    const [minus, plus] = $$('.qty button', row);
    minus.disabled = it.qty <= 1; plus.disabled = it.qty >= 20;
    minus.addEventListener('click', () => cart.set(it.k, it.qty - 1));
    plus.addEventListener('click', () => cart.set(it.k, it.qty + 1));
    $('.ci-del', row).addEventListener('click', () => { cart.del(it.k); $('#cartTitle').focus(); });
    list.append(row);
  });
  $('#cartCount').textContent = n;
  $('#cartEmpty').hidden = n > 0;
  const okShown = !$('#orderOk').hidden;
  $('#orderForm').hidden = n === 0 || !$('#orderDone').hidden;
  if (n === 0 && !okShown) $('#orderDone').hidden = true;
  if (n === 0) $('#orderForm').hidden = true;
}
renderCart();

const drawer = $('#cart'); let lastFocus = null;
function openCart() {
  lastFocus = document.activeElement; drawer.hidden = false; document.body.style.overflow = 'hidden';
  if (!$('#orderOk').hidden && cart.items.length) { $('#orderOk').hidden = true; }
  renderCart(); $('.x', drawer).focus();
}
function closeCart() { drawer.hidden = true; document.body.style.overflow = ''; if (!$('#orderOk').hidden) { $('#orderOk').hidden = true; renderCart(); } lastFocus?.focus?.(); }
$('#cartBtn').addEventListener('click', openCart);
$$('[data-open-cart]').forEach(b => b.addEventListener('click', openCart));
$$('[data-close-cart]').forEach(b => b.addEventListener('click', closeCart));
addEventListener('keydown', e => {
  if (drawer.hidden) return;
  if (e.key === 'Escape') closeCart();
  if (e.key === 'Tab') {
    const f = $$('button:not([disabled]), input:not([tabindex="-1"]), textarea, a[href]', drawer).filter(x => x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  }
});
const form = $('#orderForm');
form.addEventListener('input', e => { e.target.removeAttribute('aria-invalid'); $('#formErr').textContent = ''; });
form.addEventListener('submit', async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form)); let bad = null;
  ['contact', 'name'].forEach(n => { if (!String(d[n] || '').trim()) { form.elements[n].setAttribute('aria-invalid', 'true'); bad = form.elements[n]; } });
  if (bad) { $('#formErr').textContent = 'Заповни ім’я і контакт'; bad.focus(); return; }
  if (!cart.items.length) return;
  const id = 'HD-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const items = cart.items.map(it => { const { p, v } = label(it); return { product: p.title, variant: p.variants.length > 1 ? v.label : '', size: it.size || '', qty: it.qty }; });
  const text = orderText(id, d);
  if (d.website) { showOk(id); return; } // honeypot: бот
  if (CONFIG.orderEndpoint) {
    const btn = $('#sendBtn'); btn.classList.add('busy'); btn.innerHTML = '<span>Надсилаємо…</span><i class="bar"></i>';
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch(CONFIG.orderEndpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl.signal,
        body: JSON.stringify({ id, items, name: d.name.trim(), contact: d.contact.trim(), city: (d.city || '').trim(), comment: (d.comment || '').trim(), page: location.href.slice(0, 200) }) });
      clearTimeout(to);
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || 'HTTP ' + r.status);
      showOk(id);
    } catch (err) {
      showFallback(text, 'Не вдалося надіслати. Скопіюй і надішли нам:');
    } finally { btn.classList.remove('busy'); btn.innerHTML = '<span>Надіслати замовлення</span>'; }
  } else showFallback(text, 'Скопіюй і надішли нам:');
});
function orderText(id, d) {
  const lines = cart.items.map((it, i) => { const { p, meta } = label(it); return `${i + 1}. ${p.title}${meta ? ' (' + meta + ')' : ''} × ${it.qty}`; });
  return [`Замовлення ${id}`, ...lines, '', `Ім’я: ${d.name.trim()}`, `Контакт: ${d.contact.trim()}`,
    d.city?.trim() ? `Доставка: ${d.city.trim()}` : '', d.comment?.trim() ? `Коментар: ${d.comment.trim()}` : ''].filter(Boolean).join('\n');
}
function showOk(id) {
  cart.clear(); form.reset();
  $('#orderForm').hidden = true; $('#orderDone').hidden = true; $('#orderOk').hidden = false;
  $('#orderNo').textContent = id; $('#cartEmpty').hidden = true;
}
function showFallback(text, note) {
  $('#orderText').value = text; $('#doneNote').textContent = note;
  form.hidden = true; $('#orderDone').hidden = false; $('#copyMsg').textContent = '';
  $('#dmLink').href = CONFIG.instagram; $('#tgLink').href = CONFIG.telegram;
  $('#copyOrder').focus();
}
$('#backToForm').addEventListener('click', () => { $('#orderDone').hidden = true; form.hidden = false; form.elements.name.focus(); });
$('#copyOrder').addEventListener('click', async () => {
  const ta = $('#orderText'); let ok = false;
  try { await navigator.clipboard.writeText(ta.value); ok = true; } catch (e) { ta.select(); try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } }
  $('#copyMsg').textContent = ok ? 'Скопійовано' : 'Виділи текст і скопіюй вручну';
});
$$('.btn').forEach(b => { if (!b.querySelector('span,svg,b') && b.textContent.trim()) b.innerHTML = `<span>${b.innerHTML}</span>`; });

/* =========================== Pointer: cursor firefly, magnet buttons, glass spot =========================== */
const ptr = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0, in: false, sx: 0, sy: 0, speed: 0, hx: 0, hy: 0, hsx: 0, hsy: 0 };
const cursorEl = $('.cursor');
if (fine) document.documentElement.classList.add('has-cursor');
let magnet = null;
addEventListener('pointermove', e => {
  const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
  ptr.speed = Math.min(1, ptr.speed + Math.hypot(dx, dy) / 400);
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.in = true;
  ptr.nx = ptr.x / innerWidth * 2 - 1; ptr.ny = -(ptr.y / innerHeight * 2 - 1);
  if (fine) { cursorEl.style.setProperty('--cx', ptr.x + 'px'); cursorEl.style.setProperty('--cy', ptr.y + 'px'); }
  const t = e.target.closest ? e.target : null;
  // над панеллю/кошиком HTML-паралакс завмирає, щоб кнопки не «тікали» з-під курсора
  if (!(t && t.closest('.panel,.drawer,.top,.player'))) { ptr.hx = ptr.nx; ptr.hy = ptr.ny; }
  const b = t && t.closest('.btn');
  cursorEl.classList.toggle('hot', !!(t && t.closest('a,button,input,.chip')));
  if (magnet && magnet !== b) { magnet.style.setProperty('--tx', '0px'); magnet.style.setProperty('--ty', '0px'); }
  magnet = b;
  if (b) {
    const r = b.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    b.style.setProperty('--x', x + 'px'); b.style.setProperty('--y', y + 'px');
    if (!reduce) { b.style.setProperty('--tx', ((x - r.width / 2) * .18).toFixed(1) + 'px'); b.style.setProperty('--ty', ((y - r.height / 2) * .3).toFixed(1) + 'px'); }
  }
  // червона пляма курсора на склі
  $$('.glass,.glass-pill').forEach(g => {
    const r = g.getBoundingClientRect();
    if (e.clientX > r.left - 240 && e.clientX < r.right + 240 && e.clientY > r.top - 240 && e.clientY < r.bottom + 240) {
      g.style.setProperty('--px', (e.clientX - r.left) + 'px'); g.style.setProperty('--py', (e.clientY - r.top) + 'px');
    }
  });
}, { passive: true });
document.addEventListener('pointerleave', () => { ptr.in = false; cursorEl.style.opacity = 0; });
document.addEventListener('pointerenter', () => { cursorEl.style.opacity = ''; });
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.btn'); if (!b || reduce) return; b.classList.remove('ck'); void b.offsetWidth; b.classList.add('ck'); setTimeout(() => b.classList.remove('ck'), 750); });

/* =========================== Equalizer nav + Spotify =========================== */
const BARS = mobile ? 22 : 34;
const eqBars = $('#eqBars'); const bars = [];
for (let i = 0; i < BARS; i++) {
  const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
  b.innerHTML = '<span></span>'; b.dataset.f = (i / (BARS - 1)).toFixed(4);
  b.addEventListener('click', () => scrollTo({ top: +b.dataset.f * (document.documentElement.scrollHeight - innerHeight), behavior: reduce ? 'auto' : 'smooth' }));
  eqBars.append(b); bars.push({ el: b, h: .2, v: .2 });
}
const audio = { playing: false, ctrl: null, loading: false };
const soundBtn = $('#soundBtn'), player = $('#player');
function setPlaying(on) {
  audio.playing = on; soundBtn.setAttribute('aria-pressed', String(on));
  soundBtn.setAttribute('aria-label', on ? 'Вимкнути трек «Жити в моменті»' : 'Увімкнути трек «Жити в моменті»');
  player.classList.toggle('show', on || (audio.ctrl && audio.wantShow));
}
soundBtn.addEventListener('click', () => {
  if (audio.ctrl) { audio.ctrl.togglePlay(); audio.wantShow = !audio.playing; setPlaying(!audio.playing); return; }
  if (audio.loading) return;
  audio.loading = true; audio.wantShow = true; setPlaying(true);
  const fail = () => { audio.loading = false; setPlaying(false); open('https://open.spotify.com/track/' + CONFIG.spotifyTrack, '_blank', 'noopener'); };
  const to = setTimeout(fail, 7000);
  window.onSpotifyIframeApiReady = api => {
    api.createController($('#spotifyEmbed'), { uri: 'spotify:track:' + CONFIG.spotifyTrack, width: '100%', height: 80, theme: 'dark' }, ctrl => {
      clearTimeout(to); audio.ctrl = ctrl; audio.loading = false;
      ctrl.addListener('playback_update', e => { const on = !e.data.isPaused; if (on !== audio.playing) setPlaying(on); });
      ctrl.addListener('ready', () => ctrl.play());
      player.classList.add('show');
    });
  };
  const s = document.createElement('script'); s.src = 'https://open.spotify.com/embed/iframe-api/v1'; s.async = true;
  s.onerror = () => { clearTimeout(to); fail(); };
  document.head.append(s);
});

/* =========================== 3D =========================== */
const canvas = $('#gl');
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { renderer = null; }
if (!renderer || !renderer.capabilities.isWebGL2) {
  document.body.classList.add('nogl'); document.body.classList.remove('intro-on');
  document.body.style.setProperty('--stage-bg', `url("${A.hero_bg}")`);
  $('#loader').classList.add('done');
  $$('.panel').forEach(p => p.classList.add('in'));
  throw new Error('WebGL2 недоступний: статична версія');
}
const DPR = Math.min(devicePixelRatio, mobile ? 1.3 : 1.75);
renderer.setPixelRatio(DPR);
renderer.shadowMap.enabled = !mobile;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020202);
scene.fog = new THREE.FogExp2(0x030303, 0.022);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 90);
const tmpF = new THREE.Vector3();
scene.add(camera);
const RED = new THREE.Color(CONFIG.red), WARM = new THREE.Color(0xff8a3a), WHITE = new THREE.Color(0xfff4ea);

// render target with MSAA -> post pass (CA, cursor glow, vignette, tone mapping)
const rt = new THREE.WebGLRenderTarget(4, 4, { samples: mobile ? 2 : 4, type: THREE.HalfFloatType });
rt.depthTexture = new THREE.DepthTexture(4, 4); rt.depthTexture.type = THREE.UnsignedIntType;
const post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { tDiff: { value: rt.texture }, uMouse: { value: new THREE.Vector2(.5, .5) }, uAsp: { value: 1 }, uGlow: { value: 0 }, uCA: { value: 1 }, uRed: { value: new THREE.Color(0xff3a2e) }, uFade: { value: 1 }, tDepth: { value: rt.depthTexture }, uDof: { value: 0 }, uFocus: { value: 6 }, uNF: { value: new THREE.Vector2(.1, 90) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `uniform sampler2D tDiff, tDepth; uniform vec2 uMouse, uNF; uniform float uAsp, uGlow, uCA, uFade, uDof, uFocus; uniform vec3 uRed; varying vec2 vUv;
    float lin(vec2 uv){ float d = texture2D(tDepth, uv).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
    float coc(vec2 uv){ float z = lin(uv); return clamp(abs(z - uFocus) / max(z, .001) * 2.2, 0., 1.) * uDof; }
    // глибина різкості: мерч у фокусі, фон (сцена, фото) розмитий
    vec3 tap(vec2 uv, vec2 off){
      vec3 c; c.r = texture2D(tDiff, uv + off).r; c.g = texture2D(tDiff, uv).g; c.b = texture2D(tDiff, uv - off).b;
      if (uDof < .001) return c;
      float k = coc(uv); if (k < .02) return c;
      vec2 R = vec2(.011 / uAsp, .011) * k; vec3 acc = c; float w = 1.;
      for (int j = 0; j < 16; j++) {
        float a = float(j) * 2.39996, rr = sqrt((float(j) + .5) / 16.);
        vec2 o = vec2(cos(a), sin(a)) * rr * R; vec2 q = uv + o;
        float wk = smoothstep(.0, .35, coc(q) + .15);   // різкий передній об'єкт не розтікається на фон
        acc += texture2D(tDiff, q).rgb * wk; w += wk;
      }
      return acc / w;
    }
    void main(){
      vec2 c = vUv - .5; float r2 = dot(c * vec2(uAsp, 1.), c * vec2(uAsp, 1.)) / max(uAsp * uAsp * .25 + .25, .01);
      vec2 dm = (vUv - uMouse) * vec2(uAsp, 1.); float md = length(dm);
      float lens = exp(-md * md * 26.) * uGlow;
      vec2 dirC = normalize(c + 1e-5), dirM = normalize(dm + 1e-5) / vec2(uAsp, 1.);
      vec2 off = dirC * (.0045 * r2 * r2 * 2.2 * uCA) + dirM * (.007 * lens);
      vec3 col = tap(vUv, off);
      col += uRed * uGlow * (.11 * exp(-md * md * 90.) + .045 * exp(-md * md * 9.));
      col *= mix(1., .32, smoothstep(.35, 1.25, r2));
      col *= uFade;
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  depthTest: false, depthWrite: false, toneMapped: true,
}));
const postScene = new THREE.Scene(); postScene.add(post);
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const manager = new THREE.LoadingManager();
const loaderEl = $('#loader');
let loaded = false;
manager.onProgress = (u, l, t) => loaderEl.style.setProperty('--p', (l / t).toFixed(2));
manager.onLoad = () => { loaded = true; };
setTimeout(() => { loaded = true; }, 10000);
const texLoader = new THREE.TextureLoader(manager);
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const tex = {};
const loadTex = (k, srgb = true, cb) => tex[k] || (tex[k] = texLoader.load(A[k], t => { cb?.(t); }, undefined, () => {}), srgb && (tex[k].colorSpace = THREE.SRGBColorSpace), tex[k].anisotropy = maxAniso, tex[k]);
const smokeTex = loadTex('smoke', false); smokeTex.wrapS = smokeTex.wrapT = THREE.RepeatWrapping;

scene.add(new THREE.HemisphereLight(0x9a9a9a, 0x080808, 0.05));

/* ---------- stage: floor, risers, truss ---------- */
const floorMat = new THREE.MeshStandardMaterial({ color: 0x101010, roughness: .38, metalness: .15, transparent: true, opacity: .9 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 34), floorMat);
floor.rotation.x = -Math.PI / 2; floor.position.z = 5; floor.receiveShadow = true; scene.add(floor);
const ledMat = new THREE.MeshBasicMaterial({ color: RED, toneMapped: false });
const edge = new THREE.Mesh(new THREE.BoxGeometry(24, .025, .025), ledMat); edge.position.set(0, .013, 3.4); scene.add(edge);
const metal = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: .45, metalness: .85 });
const truss = new THREE.Group(); scene.add(truss);
[[11.55, 3.9], [11.55, 3.4], [11.55, -3.1], [11.55, -3.6]].forEach(([y, z]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(24, .07, .07), metal); b.position.set(0, y, z); truss.add(b); });

/* ---------- hero: photo split into depth layers ---------- */
const PW = 16, PH = 10.67, PZ = -6, PY = 5.0, DZ_PEOPLE = 2.4, DZ_BEAM = 1.1;
const photoMat = new THREE.MeshBasicMaterial({ map: loadTex('hero_bg'), fog: false });
const photoBg = new THREE.Mesh(new THREE.PlaneGeometry(PW * 1.12, PH * 1.12), photoMat);
photoBg.position.set(0, PY, PZ - .01); scene.add(photoBg);
const peopleMat = new THREE.MeshBasicMaterial({ map: loadTex('hero_people'), transparent: true, fog: false, depthWrite: false });
const people = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), peopleMat); scene.add(people);
const imgToWorld = (u, v) => new THREE.Vector3(-PW / 2 + u * PW, PY + PH / 2 - v * PH, PZ);

/* ---------- beams (volumetric) ---------- */
const beamMat = color => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { uColor: { value: new THREE.Color(color) }, uI: { value: 0 }, uT: { value: 0 }, uSmoke: { value: smokeTex }, uLen: { value: 1 } },
  vertexShader: `varying vec2 vUv; varying vec3 vN, vV, vW;
    void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vV=-mv.xyz; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 uColor; uniform float uI, uT, uLen; uniform sampler2D uSmoke; varying vec2 vUv; varying vec3 vN, vV, vW;
    void main(){
      float f = abs(dot(normalize(vN), normalize(vV)));
      float along = 1. - vUv.y;                       // 0 біля лампи, 1 на підлозі
      float edge = pow(f, 2.6) * .7;                 // м'якший край, без «мультяшного» контуру
      float fall = 1. / (1. + along * along * 3.5);    // світло розсіюється з відстанню
      float n1 = texture2D(uSmoke, vW.xy * .09 + vec2(uT * .012, uT * .02)).r;
      float n2 = texture2D(uSmoke, vW.zy * .13 - vec2(uT * .02, uT * .008)).r;
      float smoke = .3 + 1.5 * n1 * n2 + .3 * n1;
      float core = smoothstep(.25, 1., f) * .55;
      float a = (edge + core) * fall * smoke * uI * .3 * smoothstep(0., .22, along) * (1. - smoothstep(.88, 1., along) * .7);
      gl_FragColor = vec4(uColor * a, 1.);
    }`,
});
const flareTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.15, 'rgba(255,240,230,.6)'); r.addColorStop(.45, 'rgba(255,200,180,.12)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); return t; })();
const beams = []; // for dust & smoke lighting
function makeBeam(color, from, to, rTop, rBottom) {
  const len = from.distanceTo(to);
  const g = new THREE.CylinderGeometry(rTop, rBottom, len, 56, 12, true); g.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(g, beamMat(color));
  m.position.copy(from); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
  m.renderOrder = 2; scene.add(m);
  const info = { from: from.clone(), dir: to.clone().sub(from).normalize(), cos: Math.cos(Math.atan2(rBottom, len)), mesh: m, i: 0 };
  beams.push(info); return info;
}
// prожектор, що вже є на фото: перетворюємо на справжній обʼємний промінь
const heroSrc = imgToWorld(-.06, -.08), heroDst = imgToWorld(.37, .66);
const heroBeam = makeBeam(0xf3efe8, heroSrc.clone().setZ(PZ + DZ_BEAM), heroDst.clone().setZ(PZ + DZ_BEAM + .6), .35, 2.3);

function rig(color, from, to, { angle = .3, power = 180, shadow = false, r = 1.8, light = true } = {}) {
  let L = null;
  if (light) {
    L = new THREE.SpotLight(color, 0, 0, angle, .7, 1.5);
    L.position.copy(from); L.target.position.copy(to);
    if (shadow && !mobile) { L.castShadow = true; L.shadow.mapSize.set(1024, 1024); L.shadow.bias = -.0004; L.shadow.radius = 5; }
    scene.add(L, L.target);
  }
  const B = makeBeam(color, from, to, .09, r);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(.17, .21, .36, 20), metal);
  lamp.position.copy(from); lamp.quaternion.copy(B.mesh.quaternion); truss.add(lamp);
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, fog: false }));
  flare.position.copy(from).addScaledVector(B.dir, .22); flare.scale.setScalar(.01); scene.add(flare);
  return { L, B, flare, power, cur: 0, target: 0, base: new THREE.Color(color), col: new THREE.Color(color) };
}

/* ---------- materials: selective colour (ЧБ + червоний), reveal, rim ---------- */
const COMMON = `
  uniform sampler2D uAlt; uniform float uHasAlt, uRevR, uT, uAspI, uRim; uniform vec2 uHit; uniform vec3 uRimC; uniform sampler2D uSmoke;
  float gRing; vec3 keepRed(vec3 c){
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), s = (mx - mn) / max(mx, .001);
    float hueRed = c.r >= mx - .001 ? smoothstep(.55, .9, 1. - abs(c.g - c.b) / max(mx - mn, .001) * .5) : 0.;
    float k = smoothstep(.32, .5, s) * hueRed * smoothstep(.12, .22, mx);
    float l = dot(c, vec3(.299, .587, .114));
    return mix(vec3(l), c * vec3(1.05, .92, .92), k);
  }`;
function stageMat(opts, { reveal = false } = {}) {
  const m = new THREE.MeshStandardMaterial(opts);
  m.userData.u = { uAlt: { value: null }, uHasAlt: { value: 0 }, uRevR: { value: 0 }, uT: { value: 0 }, uAspI: { value: 1 }, uHit: { value: new THREE.Vector2(.5, .5) }, uRim: { value: 0 }, uRimC: { value: new THREE.Color(1, 1, 1) }, uSmoke: { value: smokeTex } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON)
      .replace('#include <map_fragment>', `
        vec4 texA = texture2D(map, vMapUv);
        ${reveal ? `
        vec4 texB = texture2D(uAlt, vMapUv);
        float n = texture2D(uSmoke, vMapUv * 1.7 + vec2(uT * .05, -uT * .03)).r;
        vec2 dv = (vMapUv - uHit) * vec2(uAspI, 1.);
        float d = length(dv) + (n - .5) * .16 * min(uRevR * 6., 1.);
        float k = (1. - smoothstep(uRevR - .045, uRevR, d)) * uHasAlt;
        gRing = (smoothstep(uRevR - .05, uRevR - .015, d) - smoothstep(uRevR - .015, uRevR + .005, d)) * uHasAlt * step(.01, uRevR);
        vec4 tx = mix(texA, texB, k);` : 'vec4 tx = texA; gRing = 0.;'}
        float aE = min(min(texture2D(map, vMapUv + vec2(.012, 0.)).a, texture2D(map, vMapUv - vec2(.012, 0.)).a), min(texture2D(map, vMapUv + vec2(0., .012)).a, texture2D(map, vMapUv - vec2(0., .012)).a));
        float rimEdge = clamp(tx.a - aE, 0., 1.);
        tx.rgb = keepRed(tx.rgb);
        diffuseColor *= tx;
        gRing += 0.;
        float gRim = rimEdge;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1., .22, .18) * gRing * 2.2 + uRimC * gRim * uRim * 1.6;`);
  };
  m.customProgramCacheKey = () => 'stage' + (reveal ? 'R' : '');
  return m;
}

/* ---------- merch ---------- */
const items = [];
const variantOf = p => p.variants.find(v => v.id === sel[p.id].variant);
PRODUCTS.forEach((p, i) => {
  const v0 = p.variants[0];
  p.variants.forEach(v => { loadTex(v.img); loadTex('halo_' + v.img, true); });
  const geo = new THREE.PlaneGeometry(1, 1, 32, 1);
  const pos = geo.attributes.position;
  for (let k = 0; k < pos.count; k++) { const x = pos.getX(k); pos.setZ(k, -.14 * (x * 2) ** 2); }
  geo.computeVertexNormals();
  const reveal = p.variants.length > 1;
  const mat = stageMat({ map: tex[v0.img], alphaTest: .35, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .82, metalness: 0 }, { reveal });
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex[v0.img], alphaTest: .4 });
  const g = new THREE.Group(); g.position.set(p.x, p.y, 0); g.add(mesh); scene.add(g);
  const haloMat = new THREE.MeshBasicMaterial({ map: tex['halo_' + v0.img], color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), haloMat); halo.position.z = -.32; halo.renderOrder = 1; g.add(halo);
  const rmat = new THREE.MeshBasicMaterial({ map: tex[v0.img], transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, alphaTest: .05, color: 0x9a9a9a });
  const refl = new THREE.Mesh(geo, rmat); scene.add(refl);
  // подіум («сходинка») під річчю
  const riser = new THREE.Group(); riser.position.set(p.x, 0, 0); scene.add(riser);
  const rm = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: .32, metalness: .35 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(2.5, .55, 1.6), rm); box.position.y = .275; box.castShadow = box.receiveShadow = true; riser.add(box);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(2.5, .02, .02), ledMat.clone()); strip.position.set(0, .55, .8); riser.add(strip);
  const strip2 = strip.clone(); strip2.position.set(0, .02, .81); riser.add(strip2);
  const front = rig(0xfff3e6, new THREE.Vector3(p.x + .7, 11.5, 3.9), new THREE.Vector3(p.x, .55, .25), { shadow: true, angle: .2, r: 2.3, power: 620 });
  const back = rig(0xffffff, new THREE.Vector3(p.x - .5, 11.5, -3.4), new THREE.Vector3(p.x + .2, 0, 1.9), { angle: .18, r: 2.0, power: 230, light: !mobile });
  const it = { p, i, g, mesh, mat, halo, haloMat, refl, rmat, riser, strip, strip2, front, back, w: 1, h: p.h, phase: i * 1.7, rev: 0, revT: 0, hit: new THREE.Vector2(.5, .5), hitT: new THREE.Vector2(.5, .5), rim: 0 };
  items.push(it);
  applyVariant(it, v0);
});
function applyVariant(it, v) {
  const p = it.p, t = tex[v.img];
  it.mat.map = t; it.rmat.map = t; it.mesh.customDepthMaterial.map = t;
  const alt = p.variants.find(x => x !== v);
  const u = it.mat.userData.u;
  if (alt) { u.uAlt.value = tex[alt.img]; u.uHasAlt.value = 1; } else { u.uAlt.value = t; u.uHasAlt.value = 0; }
  it.haloMat.map = tex['halo_' + v.img];
  it.mat.needsUpdate = it.rmat.needsUpdate = it.mesh.customDepthMaterial.needsUpdate = it.haloMat.needsUpdate = true;
  // контрове світло: за білими речами червоне, за чорними біле
  const rimC = v.dark ? WHITE : RED;
  it.rimColor = rimC; u.uRimC.value.copy(rimC);
  it.back.base.copy(v.dark ? new THREE.Color(0xf4f6ff) : RED);
  it.back.B.mesh.material.uniforms.uColor.value.copy(it.back.base);
  if (it.back.L) it.back.L.color.copy(it.back.base);
  it.haloMat.color.copy(rimC);
  it.frontGain = v.dark ? 1.7 : 1;
  fit(it);
}
function fit(it) {
  const t = it.mat.map;
  if (!t || !t.image) return;
  const a = t.image.width / t.image.height, v = variantOf(it.p);
  it.w = it.h * a; it.mesh.scale.set(it.w, it.h, 1);
  it.mat.userData.u.uAspI.value = a;
  const [px, py] = HALO_PAD[v.img] || [.16, .16];
  it.halo.scale.set(it.w * (1 + 2 * px) * 1.06, it.h * (1 + 2 * py) * 1.06, 1);
}
function setVariant(p, v) {
  const it = items.find(i => i.p.id === p.id);
  applyVariant(it, v);
  it.front.cur *= .4; // прожектор «перемикається»
  const fb = $(`.panel[data-id="${p.id}"] .p-fallback`); if (fb) fb.src = A[v.img];
}

const center = rig(CONFIG.red, new THREE.Vector3(0, 11.5, 2.6), new THREE.Vector3(0, 0, 1.2), { angle: .2, power: 560, r: 2.4 });
const rigs = [center, ...items.flatMap(it => [it.front, it.back])];

/* ---------- smoke ---------- */
const smokes = [];
const smokeMatProto = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uSmoke: { value: smokeTex }, uT: { value: 0 }, uB: { value: 0 }, uSeed: { value: 0 }, uC: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D uSmoke; uniform float uT, uB, uSeed; uniform vec3 uC; varying vec2 vUv;
    void main(){ vec2 c = vUv - .5; float r = length(c); float mask = smoothstep(.5, .12, r);
      float n = texture2D(uSmoke, vUv * .8 + vec2(uSeed, uSeed * .7) + vec2(uT * .006, uT * .011)).r;
      float n2 = texture2D(uSmoke, vUv * 1.4 - vec2(uT * .01, uSeed)).r;
      float a = mask * n * (.6 + n2) * uB;
      gl_FragColor = vec4(uC * a, 1.); }`,
});
const SM = mobile ? 14 : 26;
for (let i = 0; i < SM; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), smokeMatProto.clone());
  const hero = i < 7;
  const p = hero ? heroSrc.clone().lerp(heroDst, .25 + i * .11).setZ(PZ + DZ_BEAM + .3 + (i % 3) * .35) : new THREE.Vector3((Math.random() - .5) * 20, .6 + Math.random() * 5.5, -4.5 + Math.random() * 7.5);
  m.position.copy(p); const s = hero ? 3.5 + Math.random() * 2.5 : 4 + Math.random() * 4; m.scale.set(s, s * .7, 1);
  m.material.uniforms.uSeed.value = Math.random() * 10; m.renderOrder = 3;
  scene.add(m); smokes.push({ m, base: p.clone(), hero, drift: Math.random() * 6.28 });
}

/* ---------- dust lit by beams ---------- */
const N = mobile ? 3500 : 9000;
const dPos = new Float32Array(N * 3), dSeed = new Float32Array(N);
for (let i = 0; i < N; i++) {
  let p;
  if (i < N * .3) { p = heroSrc.clone().lerp(heroDst, Math.random()).setZ(PZ + DZ_BEAM + .6 * Math.random()); p.x += (Math.random() - .5) * 2.4; p.y += (Math.random() - .5) * 2.4; }
  else p = new THREE.Vector3((Math.random() - .5) * 24, Math.random() * 9, -5.5 + Math.random() * 12);
  dPos.set([p.x, p.y, p.z], i * 3); dSeed[i] = Math.random();
}
const dGeo = new THREE.BufferGeometry();
dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3)); dGeo.setAttribute('seed', new THREE.BufferAttribute(dSeed, 1));
const NB = 10;
const dustMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uT: { value: 0 }, uPR: { value: DPR }, uBase: { value: .05 }, uBP: { value: Array.from({ length: NB }, () => new THREE.Vector3()) }, uBD: { value: Array.from({ length: NB }, () => new THREE.Vector3(0, -1, 0)) },
    uBC: { value: new Float32Array(NB).fill(.95) }, uBI: { value: new Float32Array(NB) }, uBCol: { value: Array.from({ length: NB }, () => new THREE.Color()) } },
  vertexShader: `attribute float seed; uniform float uT, uPR, uBase; uniform vec3 uBP[${NB}], uBD[${NB}], uBCol[${NB}]; uniform float uBC[${NB}], uBI[${NB}];
    varying vec3 vC; varying float vK;
    void main(){
      vec3 p = position;
      float kind = fract(seed * 73.13);              // <.12 боке, .12-.19 мікроіскри, решта чіткі пилинки
      float spark = step(kind, .05), bokeh = 0.;  // боке прибрано (Mykola: лише дрібні чіткі частинки)
      p.y += spark * mod(uT * .35 * (.5 + seed), 3.);
      p.x += sin(uT * .11 + seed * 40.) * .5 + sin(uT * .37 + seed * 9.) * .08;
      p.y += mod(uT * .04 * (.2 + seed) + seed * 9., 9.) - 4.5 + sin(uT * .5 + seed * 13.) * .05;
      p.z += cos(uT * .09 + seed * 21.) * .4;
      vec3 lit = vec3(uBase);
      for (int i = 0; i < ${NB}; i++) {
        vec3 d = p - uBP[i]; float L = length(d);
        float c = dot(d / max(L, .001), uBD[i]);
        float inCone = smoothstep(uBC[i], uBC[i] + (1. - uBC[i]) * .5, c);
        lit += uBCol[i] * inCone * uBI[i] * 1.8 / (1. + L * .12);
      }
      vC = lit * (.35 + .65 * seed);
      float tw = .5 + .5 * sin(uT * (6. + seed * 9.) + seed * 50.);
      vC = mix(vC, (vec3(1., .55, .3) * (.6 + lit * .8)) * tw * 1.6, spark);     // теплі іскри мерехтять
      vC *= mix(1., .32, bokeh);
      vK = bokeh;
      vec4 mv = modelViewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      float sz = (.7 + seed * 1.3) * mix(1., .8, spark);
      gl_PointSize = min(sz * uPR * (12. / -mv.z), 90. * uPR);
    }`,
  fragmentShader: `varying vec3 vC; varying float vK; void main(){ float d = length(gl_PointCoord - .5);
    float sharp = smoothstep(.5, .15, d);
    float bk = smoothstep(.5, .44, d) * (.55 + .45 * smoothstep(.25, .46, d));   // диск боке зі світлішим краєм
    float a = mix(sharp, bk, vK); gl_FragColor = vec4(vC * a * .8, 1.); }`,
});
scene.add(new THREE.Points(dGeo, dustMat));

/* ---------- cursor firefly: light + particles ---------- */
const fly = new THREE.PointLight(0xff5040, 0, 0, 2); scene.add(fly);
const flyPos = new THREE.Vector3(0, 3, 2), flyT = new THREE.Vector3(0, 3, 2);
const FP = fine ? 150 : 0;
const fpPos = new Float32Array(Math.max(FP, 1) * 3), fpVel = new Float32Array(Math.max(FP, 1) * 3), fpOff = [];
for (let i = 0; i < FP; i++) { fpOff.push(new THREE.Vector3((Math.random() - .5), (Math.random() - .5), (Math.random() - .5)).multiplyScalar(.9)); }
const fpGeo = new THREE.BufferGeometry(); fpGeo.setAttribute('position', new THREE.BufferAttribute(fpPos, 3));
const fpMat = new THREE.PointsMaterial({ color: 0xff6a5a, size: .05, sizeAttenuation: true, map: flareTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
const fpPts = new THREE.Points(fpGeo, fpMat); fpPts.frustumCulled = false; if (FP) scene.add(fpPts);

/* ---------- foreground: crowd / sound desk in blur ---------- */
const fgCrowd = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: loadTex('fg_crowd'), transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0 }));
const fgDesk = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: loadTex('fg_console'), transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0 }));
fgCrowd.renderOrder = fgDesk.renderOrder = 10; camera.add(fgCrowd, fgDesk);
// туман на передньому плані екранів мерчу: «сцена в диму», підсвічується курсором
const fgFog = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uSmoke: { value: smokeTex }, uT: { value: 0 }, uO: { value: 0 }, uM: { value: new THREE.Vector2(.5, .5) }, uAsp: { value: 1 }, uC: { value: new THREE.Color(1, .82, .78) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D uSmoke; uniform float uT, uO, uAsp; uniform vec2 uM; uniform vec3 uC; varying vec2 vUv;
    void main(){
      vec2 p = vUv * vec2(uAsp, 1.);
      float n1 = texture2D(uSmoke, p * .32 + vec2(uT * .012, -uT * .004)).r;
      float n2 = texture2D(uSmoke, p * .6 - vec2(uT * .02, uT * .007)).r;
      float n3 = texture2D(uSmoke, p * 1.3 + vec2(-uT * .03, uT * .01)).r;
      float dens = n1 * .6 + n1 * n2 * 1.1 + n3 * .25;
      float low = 1. - smoothstep(.05, .62, vUv.y);                 // стелиться знизу
      float side = .55 + .45 * smoothstep(.0, .35, abs(vUv.x - .5)); // густіше по краях, мерч у центрі не тоне
      vec2 d = (vUv - uM) * vec2(uAsp, 1.); float m = exp(-dot(d, d) * 7.);
      float a = dens * (low * side * .07 + m * .24 * (.35 + low)) * uO;
      gl_FragColor = vec4(uC * a + vec3(.8, .12, .1) * m * dens * .06 * uO, 1.);
    }`,
}));
fgFog.renderOrder = 9; camera.add(fgFog);

/* ---------- 3D logo intro ---------- */
const MARK = [[[23, 9], [29.5, 9], [64.6, 85.5], [58.1, 85.5]], [[43, 9], [49.5, 9], [84, 86], [77.5, 86]], [[43, 9], [49.5, 9], [42, 24], [35.5, 24]], [[25, 48], [76, 48], [81, 58], [13, 58]], [[5, 79], [61, 79], [63, 85.5], [2, 85.5]]];
const logo = new THREE.Group(); scene.add(logo);
const logoMat = new THREE.MeshStandardMaterial({ color: 0xf2f0ec, roughness: .45, metalness: .2, emissive: 0x000000 });
const logoParts = MARK.map((poly, i) => {
  const s = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2((x - 43) / 100, (50 - y) / 100)));
  const g = new THREE.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelThickness: .012, bevelSize: .008, bevelSegments: 2 });
  g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z);
  const m = new THREE.Mesh(g, logoMat.clone()); m.userData.home = c; m.userData.from = new THREE.Vector3((Math.random() - .5) * 4, (Math.random() - .5) * 3, -2 - Math.random() * 3);
  m.userData.rot = new THREE.Euler((Math.random() - .5) * 3, (Math.random() - .5) * 3, (Math.random() - .5) * 2); m.userData.delay = i * .13;
  logo.add(m); return m;
});
const logoLight = new THREE.PointLight(0xff3a2e, 0, 0, 2); scene.add(logoLight);
const logoKey = new THREE.SpotLight(0xffffff, 0, 0, .5, .8, 1.5); scene.add(logoKey, logoKey.target);
// spray dust around strokes
const SP = 900, spPos = new Float32Array(SP * 3), spV = [];
const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
const spMat = new THREE.PointsMaterial({ color: 0xffe9e4, size: .018, map: flareTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 });
const spray = new THREE.Points(spGeo, spMat); spray.frustumCulled = false; logo.add(spray);
for (let i = 0; i < SP; i++) {
  const poly = MARK[i % 5]; const a = poly[0], b = poly[2], t = Math.random(), w = Math.random();
  const x = lerp(lerp(a[0], poly[1][0], w), lerp(poly[3][0], b[0], w), t), y = lerp(lerp(a[1], poly[1][1], w), lerp(poly[3][1], b[1], w), t);
  const home = new THREE.Vector3((x - 43) / 100 + (Math.random() - .5) * .04, (50 - y) / 100 + (Math.random() - .5) * .04, .05 + Math.random() * .06);
  spV.push({ home, vel: new THREE.Vector3((Math.random() - .5), (Math.random() - .5), Math.random()).multiplyScalar(.6 + Math.random()), d: (i % 5) * .13 });
}

/* =========================== Choreography =========================== */
const secs = $$('.sec');
let anchors = [], vw = 1, vh = 1, aspect = 1, maxScroll = 1, heroD = 10;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let K = [];
function layout() {
  vw = innerWidth; vh = innerHeight; aspect = vw / vh;
  renderer.setSize(vw, vh, false); rt.setSize(Math.floor(vw * DPR), Math.floor(vh * DPR));
  camera.aspect = aspect; camera.fov = aspect < .9 ? 52 : 40; camera.updateProjectionMatrix();
  post.material.uniforms.uAsp.value = aspect;
  maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
  anchors = secs.map((s, i) => i === 0 ? 0 : Math.min(maxScroll, s.offsetTop + (s.offsetHeight - vh) / 2));
  const portrait = aspect < .9;
  const hv = Math.min(PH, PW / aspect) * .97;
  heroD = hv / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const heroX = portrait ? 1.3 : 0;
  K = [
    { pos: V(heroX, PY, PZ + heroD), tgt: V(heroX, PY, PZ) },
    { pos: portrait ? V(0, 4.6, 22) : V(0, 3.6, 13.5), tgt: V(0, 2.4, 0) },
  ];
  PRODUCTS.forEach(p => K.push(portrait
    ? { pos: V(p.x + .15, p.y + .6, 7.4), tgt: V(p.x, p.y - 1.15, 0) }
    : { pos: V(p.x + .3, p.y + .55, 6.1), tgt: V(p.x + 1.35, p.y - .2, 0) }));
  K.push({ pos: portrait ? V(0, 6, 26) : V(0, 4.8, 16.5), tgt: V(0, 3.4, 0) });
  // шар музикантів: зсуваємо ближче до камери, але так, щоб у першому кадрі він збігався з фото
  const [x0, y0, x1, y1, W, H] = PEOPLE_BOX;
  const s = (heroD - DZ_PEOPLE) / heroD;
  const c = imgToWorld((x0 + x1) / 2 / W, (y0 + y1) / 2 / H);
  people.position.set(heroX + (c.x - heroX) * s, PY + (c.y - PY) * s, PZ + DZ_PEOPLE);
  people.scale.set((x1 - x0) / W * PW * s, (y1 - y0) / H * PH * s, 1);
  // передній план
  const fd = 1.3, fh = 2 * fd * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), fw = fh * aspect;
  const cw = Math.max(fw * 1.2, fh * 1.4);
  fgCrowd.scale.set(cw, cw * 600 / 2400, 1);
  fgCrowd.position.set(0, -fh / 2 + fgCrowd.scale.y * .3, -fd);   // голови займають лише нижню ~чверть кадру
  fgFog.scale.set(fw * 1.02, fh * 1.02, 1); fgFog.position.set(0, 0, -fd * .98); fgFog.material.uniforms.uAsp.value = fw / fh;
  fgDesk.scale.set(fw * 1.3, fw * 1.3 * 520 / 2400, 1);
  fgDesk.position.set(0, -fh / 2 + fgDesk.scale.y * .08, -fd);   // менший: видно лише верхній край пульта
}
addEventListener('resize', layout);
layout();

function stageAt(y) {
  let i = 0;
  while (i < anchors.length - 2 && y >= anchors[i + 1]) i++;
  const span = Math.max(1, anchors[i + 1] - anchors[i]);
  const t = clamp((y - anchors[i]) / span, 0, 1);
  return { i, t, e: smooth(.08, .92, t) };
}
// стан світла для кожного «кадру»: [center, front x4, back x4]
function lightState(k) {
  if (k === 0) return { c: 0, f: [0, 0, 0, 0], b: [0, 0, 0, 0], ph: 1 };
  if (k === 1) return { c: 1, f: [0, 0, 0, 0], b: [.55, .55, .55, .55], ph: .13 };
  if (k === 6) return { c: 1.7, f: [.6, .6, .6, .6], b: [.55, .55, .55, .55], ph: .2 };   // фінал: акцентний червоний промінь на знак
  const n = k - 2;
  return { c: .12, f: [0, 1, 2, 3].map(j => j === n ? 1 : .1), b: [0, 1, 2, 3].map(j => j === n ? 1 : .4), ph: .11 };
}
const mixState = (a, b, e) => ({ c: lerp(a.c, b.c, e), f: a.f.map((v, j) => lerp(v, b.f[j], e)), b: a.b.map((v, j) => lerp(v, b.b[j], e)), ph: lerp(a.ph, b.ph, e) });

// згасання світла (за часом): лампи остигають, тиша, удар першого прожектора
let outT = 0, outDir = 0;
function blackout(t) {
  if (reduce) return { ph: lerp(1, 0, t), stage: t };
  let ph = Math.exp(-t * 9);                       // розжарювання остигає
  if (t > .07 && t < .11) ph *= .35;               // один «провал» напруги
  const tail = t > .55 ? 0 : 0;
  const stage = t < .55 ? 0 : smooth(.55, .75, t); // після паузи сцена оживає
  return { ph: ph + tail, stage };
}

const panels = $$('.panel'), mlines = $$('.m-line');
const introCopy = $('.intro-copy');
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1.1), hitP = new THREE.Vector3();

// intro
let introT = 0, introDone = false, introSkip = false;
const INTRO_LEN = reduce ? .6 : 4.2;
function endIntro() {
  if (introDone) return; introDone = true;
  document.body.classList.remove('intro-on'); logo.visible = false; logoLight.intensity = 0; logoKey.intensity = 0;
}
['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(ev => addEventListener(ev, () => { if (loaded && !introDone && introT > .3) introSkip = true; }, { passive: true }));

const clock = new THREE.Clock();
const tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3(), cur = { pos: new THREE.Vector3(), tgt: new THREE.Vector3() };
let first = true, smoothY = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), .1), time = clock.elapsedTime;
  if (!loaded) { renderer.setRenderTarget(null); return; }
  loaderEl.classList.add('done');
  smoothY += (scrollY - smoothY) * (reduce ? 1 : 1 - Math.exp(-dt * 7));
  const y = smoothY;
  const { i, t, e } = stageAt(y);
  const a = K[i], b = K[i + 1];
  tmpP.lerpVectors(a.pos, b.pos, e); tmpT.lerpVectors(a.tgt, b.tgt, e);
  if (i >= 2 && i <= 4) { const arc = Math.sin(Math.PI * e); tmpP.z += arc * 2.4; tmpP.y += arc * .6; }
  const kf = i + e, k = Math.round(kf);
  if (first) { cur.pos.copy(tmpP); cur.tgt.copy(tmpT); first = false; }

  /* ---- intro ---- */
  let introFade = 1;
  if (!introDone) {
    introT += dt * (introSkip ? 3.2 : 1);
    const T = introT / INTRO_LEN;
    logo.visible = true;
    const camZ = K[0].pos.z; logo.position.set(K[0].pos.x, PY, camZ - 6.2);
    const sc = 3.4 * (aspect < .9 ? .7 : 1); logo.scale.setScalar(sc);
    logoParts.forEach(m => {
      const u = smooth(.04 + m.userData.delay / INTRO_LEN, .32 + m.userData.delay / INTRO_LEN, T);
      m.position.copy(m.userData.from).lerp(m.userData.home, u);
      m.rotation.set(m.userData.rot.x * (1 - u), m.userData.rot.y * (1 - u), m.userData.rot.z * (1 - u));
      m.material.opacity = 1; m.material.transparent = T > .72;
      m.material.opacity = 1 - smooth(.78, .95, T);
      m.material.emissive.setRGB(.16, .16, .16).lerp(RED, smooth(.45, .55, T) * (1 - smooth(.62, .8, T))).multiplyScalar(1 + smooth(.45, .55, T) * (1 - smooth(.62, .8, T)));
    });
    logo.rotation.y = Math.sin(T * 3) * .12 * (1 - T); logo.rotation.x = -.08 * (1 - T);
    const dive = smooth(.7, 1, T); logo.position.z += dive * 5.5;
    logoKey.position.set(logo.position.x + 2, PY + 3, logo.position.z + 4); logoKey.target.position.copy(logo.position); logoKey.intensity = 220 * smooth(.02, .2, T) * (1 - dive);
    const sweep = smooth(.36, .66, T);
    logoLight.position.set(logo.position.x - 2 + sweep * 4, PY + .4, logo.position.z + 1); logoLight.intensity = 9 * Math.sin(Math.PI * sweep);
    spMat.opacity = smooth(.05, .15, T) * (1 - smooth(.5, .75, T)) * .9;
    spV.forEach((s, n) => {
      const u = smooth(.04 + s.d / INTRO_LEN, .36 + s.d / INTRO_LEN, T);
      spPos[n * 3] = s.home.x + s.vel.x * (1 - u) * .8 + Math.sin(time * 3 + n) * .004; spPos[n * 3 + 1] = s.home.y + s.vel.y * (1 - u) * .8; spPos[n * 3 + 2] = s.home.z + s.vel.z * (1 - u) * 1.2 + u * .03;
    });
    spGeo.attributes.position.needsUpdate = true;
    introFade = smooth(.72, 1, T);
    if (T >= 1) endIntro();
  }

  /* ---- blackout trigger ---- */
  const wantOut = i > 0 || t > .22;
  if (wantOut && outDir <= 0 && outT < 1) outDir = 1;
  if (!wantOut && outT > 0) outDir = -1;
  if (outDir === 1) { outT = Math.min(1, outT + dt / (reduce ? .5 : 1.9)); if (outT >= 1) outDir = 0; }
  if (outDir === -1) { outT = Math.max(0, outT - dt / .7); if (outT <= 0) outDir = 0; }
  const bo = outDir === -1 ? { ph: lerp(1, 0, outT), stage: outT } : blackout(outT);
  const sA = lightState(i), sB = lightState(i + 1), st = mixState(sA, sB, e);
  const stageOn = bo.stage;

  // фото-шари
  const phPerc = (i === 0 && e < .5 ? lerp(1, st.ph, 0) * bo.ph : 0) + st.ph * stageOn + (i === 0 ? bo.ph * (1 - e) : 0) * 0;
  const ph = Math.pow(clamp((i === 0 ? bo.ph : 0) + st.ph * stageOn, 0, 1) * introFade, 2.2);
  photoMat.color.setRGB(ph, ph * (k >= 6 ? .62 : 1), ph * (k >= 6 ? .58 : 1));
  peopleMat.color.copy(photoMat.color).multiplyScalar(1.05);
  heroBeam.mesh.material.uniforms.uI.value = (i === 0 ? bo.ph : 0) * introFade * 1.15;
  const showStage = stageOn > .01;
  truss.visible = showStage;
  items.forEach(it => { it.g.visible = it.refl.visible = it.riser.visible = showStage; });

  // прожектори
  center.target = st.c * stageOn;
  items.forEach((it, n) => { it.front.target = st.f[n] * stageOn; it.back.target = st.b[n] * stageOn; it.front.power = 210 * it.frontGain; });
  const up = 1 - Math.exp(-dt * 7), down = 1 - Math.exp(-dt * 3.2);
  rigs.forEach(r => {
    const rising = r.target > r.cur;
    r.cur += (r.target - r.cur) * (rising ? up : down);
    const warm = clamp(1 - r.cur / Math.max(r.target, .001), 0, 1); // при розігріві/остиганні лампа тепліша
    r.col.copy(r.base).lerp(WARM, rising ? warm * .5 : (1 - r.cur) * .35);
    const v = r.cur;
    if (r.L) { r.L.intensity = r.power * v; r.L.color.copy(r.col); }
    r.B.mesh.material.uniforms.uI.value = v; r.B.mesh.material.uniforms.uColor.value.copy(r.col);
    r.flare.scale.setScalar(.2 + v * 1.4); r.flare.material.opacity = v; r.flare.material.color.copy(r.col);
  });
  // LED-смуги подіумів
  const led = .25 + stageOn * .75;
  items.forEach((it, n) => { const on = .35 + st.f[n] * .65; it.strip.material.color.copy(RED).multiplyScalar(led * on * 1.6); it.strip2.material.color.copy(RED).multiplyScalar(led * on * .8); });
  edge.material.color.copy(RED).multiplyScalar(.3 + stageOn * 1.2);

  // промені -> пил
  const bu = dustMat.uniforms;
  beams.slice(0, NB).forEach((bm, n) => { bu.uBP.value[n].copy(bm.from); bu.uBD.value[n].copy(bm.dir); bu.uBC.value[n] = bm.cos; bu.uBI.value[n] = bm.mesh.material.uniforms.uI.value; bu.uBCol.value[n].copy(bm.mesh.material.uniforms.uColor.value); });
  bu.uT.value = time; bu.uBase.value = .03 + stageOn * .02;

  // дим: підсвічений найближчими променями
  smokes.forEach(s => {
    const u = s.m.material.uniforms; u.uT.value = time;
    s.m.position.copy(s.base); s.m.position.x += Math.sin(time * .05 + s.drift) * .8; s.m.position.y += Math.sin(time * .07 + s.drift * 2) * .3;
    s.m.quaternion.copy(camera.quaternion);
    let l = .02; const col = u.uC.value.setRGB(0, 0, 0);
    beams.forEach(bm => { const I = bm.mesh.material.uniforms.uI.value; if (I < .01) return; const d = s.m.position.clone().sub(bm.from); const L = d.length(); const c = d.divideScalar(L).dot(bm.dir); const w = smooth(bm.cos - .08, bm.cos + .02, c) * I / (1 + L * .08); l += w; const bc = bm.mesh.material.uniforms.uColor.value; col.r += bc.r * w; col.g += bc.g * w; col.b += bc.b * w; });
    if (l > .021) col.multiplyScalar(1 / (l - .02)); else col.setRGB(1, 1, 1);
    u.uB.value = clamp(l, 0, 1.1) * (s.hero ? .45 : .2) * introFade;
  });

  /* ---- pointer: raycast for firefly + reveal ---- */
  ndc.set(ptr.nx, ptr.ny);
  raycaster.setFromCamera(ndc, camera);
  let hitItem = null, hitUv = null;
  if (ptr.in && showStage) {
    const hits = raycaster.intersectObjects(items.map(it => it.mesh), false);
    for (const h of hits) { const it = items.find(x => x.mesh === h.object); if (it && h.uv) { hitItem = it; hitUv = h.uv; flyT.copy(h.point).add(new THREE.Vector3(0, 0, .7)); break; } }
  }
  if (!hitItem && raycaster.ray.intersectPlane(zPlane, hitP)) flyT.copy(hitP);
  flyPos.lerp(flyT, 1 - Math.exp(-dt * 10));
  fly.position.copy(flyPos);
  const flyOn = ptr.in && fine && introDone ? 1 : 0;
  fly.intensity = lerp(fly.intensity, flyOn * (2.2 + ptr.speed * 3), 1 - Math.exp(-dt * 6));
  ptr.speed *= Math.exp(-dt * 3);
  items.forEach(it => {
    const on = it === hitItem;
    if (on) it.hitT.copy(hitUv);
    it.revT = on ? 1 : 0;
    it.rev += (it.revT - it.rev) * (1 - Math.exp(-dt * (on ? 5 : 3)));
    it.hit.lerp(it.hitT, 1 - Math.exp(-dt * 12));
    const u = it.mat.userData.u;
    u.uHit.value.copy(it.hit); u.uRevR.value = it.rev * (.2 + Math.sin(time * 2.2) * .012); u.uT.value = time;
    it.rim += ((.35 + it.back.cur * 1.1) * stageOn - it.rim) * .1;
    u.uRim.value = it.rim;
    it.haloMat.opacity = clamp(it.back.cur * 1.15, 0, 1) * (variantOf(it.p).dark ? .55 : .8);
  });
  // particles around cursor
  if (FP) {
    const k2 = 1 - Math.exp(-dt * 4);
    for (let n = 0; n < FP; n++) {
      const o = fpOff[n], ang = time * (.6 + (n % 7) * .15) + n;
      const tx = flyPos.x + o.x + Math.cos(ang) * .25, ty = flyPos.y + o.y + Math.sin(ang * 1.3) * .25, tz = flyPos.z + o.z;
      const j = n * 3;
      fpVel[j] += (tx - fpPos[j]) * k2 * (.4 + (n % 5) * .15); fpVel[j + 1] += (ty - fpPos[j + 1]) * k2 * (.4 + (n % 3) * .2); fpVel[j + 2] += (tz - fpPos[j + 2]) * k2 * .5;
      fpVel[j] *= .86; fpVel[j + 1] *= .86; fpVel[j + 2] *= .86;
      fpPos[j] += fpVel[j]; fpPos[j + 1] += fpVel[j + 1]; fpPos[j + 2] += fpVel[j + 2];
    }
    fpGeo.attributes.position.needsUpdate = true;
    fpMat.opacity = fly.intensity / 3;
    fpMat.size = .045 + ptr.speed * .04;
  }

  /* ---- merch motion ---- */
  items.forEach(it => {
    const sway = reduce ? 0 : Math.sin(time * .5 + it.phase) * .12 + (it === hitItem ? (ptr.nx) * .08 : 0);
    it.g.rotation.y = sway;
    it.g.position.y = it.p.y + (reduce ? 0 : Math.sin(time * .8 + it.phase) * .035);
    it.refl.position.set(it.g.position.x, -it.g.position.y + 1.1, it.g.position.z); it.refl.rotation.y = sway; it.refl.scale.set(it.w, -it.h, 1);
    it.rmat.opacity = .03 + it.front.cur * .12;
  });

  /* ---- foreground ---- */
  const crowdO = (1 - smooth(1.05, 1.6, kf)) + smooth(5.6, 6, kf);
  const deskO = smooth(1.3, 2.1, kf) * (1 - smooth(5.2, 5.8, kf)) * .95;
  fgCrowd.material.opacity = clamp(crowdO, 0, 1) * Math.max(stageOn, kf < 1.6 ? 1 : 0) * (introDone ? 1 : 0); fgDesk.material.opacity = deskO * stageOn;
  ptr.sx += (ptr.nx - ptr.sx) * (1 - Math.exp(-dt * 3)); ptr.sy += (ptr.ny - ptr.sy) * (1 - Math.exp(-dt * 3));
  { const fu = fgFog.material.uniforms; fu.uT.value = time; fu.uM.value.set(ptr.x / vw, 1 - ptr.y / vh);
    fu.uO.value = smooth(1.4, 1.9, kf) * (1 - smooth(5.2, 5.6, kf)) * stageOn; }
  fgCrowd.position.x = -ptr.sx * .09; fgDesk.position.x = -ptr.sx * .07;

  /* ---- HTML: continuous fades + parallax ---- */
  ptr.hsx += (ptr.hx - ptr.hsx) * (1 - Math.exp(-dt * 3)); ptr.hsy += (ptr.hy - ptr.hsy) * (1 - Math.exp(-dt * 3));
  document.documentElement.style.setProperty('--mpx', ptr.hsx.toFixed(3)); document.documentElement.style.setProperty('--mpy', (-ptr.hsy).toFixed(3));
  introCopy.style.opacity = (1 - smooth(.02, .2, kf)).toFixed(3);
  const ms = secs[1]; const mt = clamp((y - ms.offsetTop + vh * .35) / Math.max(1, ms.offsetHeight - vh * .3), 0, 1);
  mlines.forEach((l, n) => { const s0 = .12 + n * .13; l.style.setProperty('--o', (smooth(s0, s0 + .12, mt) * (1 - smooth(.82, .95, mt))).toFixed(3)); });
  panels.forEach(pn => {
    const kk = +pn.parentElement.dataset.k; const o = clamp(1 - Math.abs(kf - kk) * 2.4, 0, 1);
    pn.style.setProperty('--o', o.toFixed(3)); pn.classList.toggle('in', o > .5);
  });
  // eq
  const prog = y / maxScroll;
  bars.forEach((bb, n) => {
    const f = n / (BARS - 1);
    const target = audio.playing ? .2 + Math.abs(Math.sin(time * (2.3 + n * .37) + n * 1.7)) * (.45 + .4 * Math.abs(Math.sin(time * 1.1 + n))) * (1 - f * .35) : .14 + .06 * Math.sin(time * 1.5 + n * .5);
    bb.v += (target - bb.v) * (audio.playing ? .35 : .1);
    bb.el.firstChild.style.setProperty('--h', bb.v.toFixed(3));
    bb.el.classList.toggle('on', f <= prog + .001); bb.el.classList.toggle('cur', Math.abs(f - prog) < .5 / BARS);
  });

  /* ---- camera ---- */
  const f = reduce ? 1 : 1 - Math.exp(-dt * 4.5);
  cur.pos.lerp(tmpP, f); cur.tgt.lerp(tmpT, f);
  camera.position.copy(cur.pos);
  const par = i === 0 && e < .5 ? .55 : .4;
  camera.position.x += ptr.sx * par; camera.position.y += ptr.sy * par * .5;
  camera.lookAt(cur.tgt);

  /* ---- post ---- */
  const pu = post.material.uniforms;
  pu.uMouse.value.set(ptr.x / vw, 1 - ptr.y / vh);
  pu.uGlow.value = lerp(pu.uGlow.value, flyOn ? .9 + ptr.speed : 0, 1 - Math.exp(-dt * 5));
  pu.uFade.value = 1;
  { // фокус на поточній позиції мерчу, розмиття лише на окремих позиціях
    const pi = clamp(Math.round(kf) - 2, 0, PRODUCTS.length - 1), pr = PRODUCTS[pi];
    const want = 0; // DOF вимкнено: Mykola 2026-12-20 попросив мерч як раніше
    pu.uDof.value = lerp(pu.uDof.value, want, 1 - Math.exp(-dt * 4));
    tmpF.set(pr.x, pr.y, 0); pu.uFocus.value = lerp(pu.uFocus.value, camera.position.distanceTo(tmpF), 1 - Math.exp(-dt * 6));
    pu.uNF.value.set(camera.near, camera.far);
  }
  beams.forEach(bm => bm.mesh.material.uniforms.uT.value = time);

  renderer.setRenderTarget(rt); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}
requestAnimationFrame(frame);
// re-fit when textures arrive
manager.onLoad = () => { loaded = true; items.forEach(fit); layout(); };
window.__hideout = { cart, items, K: () => K, state: () => ({ outT, introDone, loaded }), skip: () => { introSkip = true; }, fg: () => ({ o: fgCrowd.material.opacity, p: fgCrowd.position.toArray(), s: fgCrowd.scale.toArray(), img: !!(fgCrowd.material.map && fgCrowd.material.map.image), par: !!fgCrowd.parent }) };
