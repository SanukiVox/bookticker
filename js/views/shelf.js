// 🏛 3D Kütüphane: ahşap dolaplar, raflarda kitap sırtları; dokununca kitap raftan çıkıp kapağını gösterir.
import { state, displayTitle, statusInfo, genreColor, colorFor } from '../store.js';
import { esc, enc, $, $$, coverKeyOf, coverUrlOf, fmtScore } from '../ui.js';
import { fileSummary, fileWhere, progressOf } from '../files.js';

const MODES = { genre: 'Tür', author: 'Yazar', status: 'Durum' };
const LS_MODE = 'shelf.mode', LS_COL = 'shelf.colors.v1';

export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; };
const collator = new Intl.Collator('tr', { sensitivity: 'base', numeric: true });
export const lastName = a => { const p = String(a || '').split('&')[0].trim().split(/\s+/); return p[p.length - 1] || ''; };

export let colors = {};
try { colors = JSON.parse(localStorage.getItem(LS_COL) || '{}'); } catch { colors = {}; }
let saveT = 0;
export const saveColors = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(LS_COL, JSON.stringify(colors)); } catch { /* dolu */ } }, 800); };

// ---------- Renk: kapağın baskın rengi ----------
export async function dominantColor(url) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const c = document.createElement('canvas'); c.width = 12; c.height = 18;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, 12, 18);
  const d = x.getImageData(0, 0, 12, 18).data; // CORS yoksa burada hata verir
  let r = 0, g = 0, b = 0, w = 0;
  for (let i = 0; i < d.length; i += 4) {
    const R = d[i], G = d[i + 1], B = d[i + 2];
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B), sat = mx ? (mx - mn) / mx : 0;
    const wt = 0.25 + sat * 2 + (mx < 30 || mn > 235 ? -0.2 : 0); // doygun renkler ağır basar
    r += R * wt; g += G * wt; b += B * wt; w += wt;
  }
  const k = 0.82; // sırt biraz koyu
  const hex = v => Math.round(Math.max(0, Math.min(255, (v / w) * k))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}
export const lum = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

// Seri: aynı yazarın aynı serisi tek renk (serinin ilk kitabının kapağından), aynı boy ve süs
export const seriesKey = b => (b.series ? `${b.author || ''}|${b.series}` : '');
let leads = new Map();
export function buildLeads() {
  leads = new Map();
  for (const b of state.books) {
    const sk = seriesKey(b); if (!sk) continue;
    const cur = leads.get(sk), o = Number(b.seriesOrder) || 999;
    if (!cur || o < (Number(cur.seriesOrder) || 999) || (!coverKeyOf(cur) && coverKeyOf(b))) leads.set(sk, b);
  }
}
export const colorKey = b => { const sk = seriesKey(b), L = sk && leads.get(sk); return (L && coverKeyOf(L)) || coverKeyOf(b); };
export function spineColor(b) {
  const k = colorKey(b);
  if (k && colors[k]) return colors[k];
  const sk = seriesKey(b);
  return `color-mix(in srgb, ${genreColor(b.genre)} 55%, ${colorFor(sk || displayTitle(b))})`;
}

// ---------- Gruplama ----------
function sortBooks(list) {
  return list.slice().sort((a, b) => collator.compare(lastName(a.author), lastName(b.author)) || collator.compare(a.author || '', b.author || '')
    || collator.compare(a.series || '~', b.series || '~') || (Number(a.seriesOrder) || 999) - (Number(b.seriesOrder) || 999) || collator.compare(displayTitle(a), displayTitle(b)));
}
export function groups(mode) {
  const books = state.books;
  const map = new Map();
  const add = (k, b) => { if (!map.has(k)) map.set(k, []); map.get(k).push(b); };
  if (mode === 'author') {
    for (const b of books) { const L = (lastName(b.author)[0] || '#').toLocaleUpperCase('tr'); add(/\p{L}/u.test(L) ? L : '#', b); }
    return [...map].sort((a, b) => collator.compare(a[0], b[0])).map(([k, v]) => ({ title: k, sub: `${new Set(v.map(x => x.author)).size} yazar`, books: sortBooks(v) }));
  }
  if (mode === 'status') {
    const order = state.options.statuses.map(s => s.name);
    for (const b of books) add(b.status || 'Okunacak', b);
    return [...map].sort((a, b) => (order.indexOf(a[0]) + 99) % 199 - (order.indexOf(b[0]) + 99) % 199).map(([k, v]) => ({ title: `${statusInfo(k).emoji} ${k}`, books: sortBooks(v) }));
  }
  for (const b of books) add(b.genre || 'Diğer', b);
  return [...map].sort((a, b) => b[1].length - a[1].length).map(([k, v]) => ({ title: k, books: sortBooks(v), color: genreColor(k) }));
}

// ---------- Sırtlar ----------
function spineHTML(b) {
  const h = hash(b.id), sk = seriesKey(b), hs = sk ? hash(sk) : h;
  const thick = 20 + (h % 15);                 // 20–34 px
  const tall = 84 + ((hs >> 5) % 13);          // rafın %84–96'sı (seride hepsi aynı boy)
  const col = spineColor(b);
  const light = col.startsWith('#') && lum(col) > 0.62;
  const st = b.status === 'Okunuyor' ? ' reading' : b.status === 'Okundu' ? ' done' : '';
  const k = colorKey(b);
  const band = sk ? 1 + (hs >> 9) % 2 : (h >> 9) % 3;  // seride hep aynı altın şerit
  const ord = sk && b.seriesOrder != null && b.seriesOrder !== '' ? `<span class="n">${esc(String(b.seriesOrder).replace('.', ','))}</span>` : '';
  return `<button class="spine${st}${light ? ' light' : ''}${sk ? ' ser' : ''} band${band}" data-id="${esc(b.id)}"${k && !colors[k] ? ` data-ck="${esc(k)}"` : ''} style="--w:${thick}px;--h:${tall};--c:${col}" aria-label="${esc(displayTitle(b))}${sk ? `, ${esc(b.series)} ${esc(b.seriesOrder ?? '')}` : ''}">
    ${ord}<span class="t">${esc(displayTitle(b))}</span><span class="a">${esc(lastName(b.author))}</span>${b.favorite ? '<i class="fav">♥</i>' : ''}</button>`;
}

function caseHTML(g, idx) {
  // Yazar değişince kalın kitap desteği; aynı yazarın serileri arasında ince ayraç
  let html = '', prevAuthor = null, prevSer = null, run = 0;
  for (const b of g.books) {
    const sk = seriesKey(b);
    if (prevAuthor !== null && b.author !== prevAuthor) { if (run >= 2) html += '<span class="bookend" aria-hidden="true"></span>'; run = 0; }
    else if (prevAuthor !== null && sk !== prevSer) html += '<span class="divider" aria-hidden="true"></span>';
    html += spineHTML(b);
    prevAuthor = b.author; prevSer = sk; run++;
  }
  return `<section class="bcase" data-i="${idx}">
    <div class="plaque"><b>${esc(g.title)}</b><span>${g.books.length} kitap${g.sub ? ` · ${esc(g.sub)}` : ''}</span></div>
    <div class="bcase-in"><div class="shelves">${html}</div></div>
  </section>`;
}

function deskHTML() {
  const reading = state.books.filter(b => b.status === 'Okunuyor');
  const favs = state.books.filter(b => b.favorite && b.status !== 'Okunuyor').slice(0, 12);
  const items = [...reading, ...favs];
  if (!items.length) return '';
  return `<section class="bcase desk" data-i="-1">
    <div class="plaque"><b>📖 Şu an okuduklarım</b><span>${reading.length ? `${reading.length} kitap` : ''}${favs.length ? `${reading.length ? ' · ' : ''}❤️ vitrin` : ''}</span></div>
    <div class="bcase-in"><div class="shelves face">${items.map(b => {
      const k = coverKeyOf(b), pct = b.status === 'Okunuyor' ? progressOf(b) : null;
      return `<button class="facebook" data-id="${esc(b.id)}" aria-label="${esc(displayTitle(b))}"><span class="fcover"${k ? ` data-fc="${esc(k)}"` : ''} style="--c:${spineColor(b)}"><b>${esc(displayTitle(b))}</b></span>${pct != null ? `<span class="fprog"><i style="width:${pct}%"></i></span>` : b.favorite ? '<span class="ffav">❤️</span>' : ''}</button>`;
    }).join('')}</div></div>
  </section>`;
}

// ---------- Ekran ----------
export async function renderShelf(view) {
  let mode = localStorage.getItem(LS_MODE) || 'genre';
  if (!MODES[mode]) mode = 'genre';
  document.body.classList.add('shelf-mode');
  const draw = () => {
    buildLeads();
    const gs = groups(mode);
    view.innerHTML = `<div class="shelf-room">
      <div class="shelf-top">
        <a class="icon-btn" href="#/" aria-label="Geri"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></a>
        <b>Kütüphane</b><a class="icon-btn" href="#/hall" title="3D salon" aria-label="3D okuma salonu" style="font-size:19px">🏛</a>
        <div class="seg mini">${Object.entries(MODES).map(([k, l]) => `<button class="${k === mode ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>
      </div>
      <div class="aisle" id="aisle">${deskHTML()}${gs.map(caseHTML).join('')}</div>
      <div class="aisle-dots" id="dots"></div>
    </div>`;
    wire();
  };

  function wire() {
    const aisle = $('#aisle', view);
    $$('[data-mode]', view).forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; try { localStorage.setItem(LS_MODE, mode); } catch { /* yok */ } draw(); }));
    const cases = $$('.bcase', aisle);
    // Nokta göstergesi
    const dots = $('#dots', view);
    dots.innerHTML = cases.map((_, i) => `<i data-d="${i}"></i>`).join('');
    // Yürüyüş efekti: ortadaki dolap düz, kenardakiler dönük
    let raf = 0;
    const tilt = () => {
      raf = 0;
      const mid = aisle.scrollLeft + aisle.clientWidth / 2;
      let best = 0, bestD = 1e9;
      cases.forEach((c, i) => {
        const cm = c.offsetLeft + c.offsetWidth / 2, off = (cm - mid) / aisle.clientWidth;
        const o = Math.max(-1.5, Math.min(1.5, off));
        c.style.transform = `rotateY(${(-o * 38).toFixed(2)}deg) translateZ(${(-Math.abs(o) * 120).toFixed(1)}px)`;
        c.style.filter = `brightness(${(1 - Math.min(0.45, Math.abs(o) * 0.45)).toFixed(3)})`;
        if (Math.abs(off) < bestD) { bestD = Math.abs(off); best = i; }
      });
      $$('i', dots).forEach((d, i) => d.classList.toggle('on', i === best));
    };
    aisle.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(tilt); }, { passive: true });
    tilt();
    $$('i', dots).forEach(d => d.addEventListener('click', () => cases[Number(d.dataset.d)].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })));

    // Kapak renkleri ve vitrin kapakları (görünür oldukça)
    const queue = [];
    let active = 0;
    const pump = () => {
      while (active < 4 && queue.length) {
        const el = queue.shift(), k = el.dataset.ck;
        if (!k || colors[k]) continue;
        active++;
        coverUrlOf(k).then(u => (u ? dominantColor(u) : null)).then(col => {
          if (!col) return;
          colors[k] = col; saveColors();
          $$(`.spine[data-ck="${CSS.escape(k)}"]`, aisle).forEach(s => { s.style.setProperty('--c', col); s.classList.toggle('light', lum(col) > 0.62); s.removeAttribute('data-ck'); });
        }).catch(() => { colors[k] = colors[k] || null; }).finally(() => { active--; pump(); });
      }
    };
    const io = new IntersectionObserver(es => {
      for (const e of es) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        if (e.target.dataset.ck) { queue.push(e.target); pump(); }
        if (e.target.dataset.fc) coverUrlOf(e.target.dataset.fc).then(u => { if (u) { e.target.style.backgroundImage = `url("${u}")`; e.target.classList.add('img'); } }).catch(() => {});
      }
    }, { root: null, rootMargin: '200px' });
    $$('.spine[data-ck], .fcover[data-fc]', aisle).forEach(el => io.observe(el));

    aisle.addEventListener('click', e => {
      const sp = e.target.closest('.spine, .facebook');
      if (sp) openBook(sp, view);
    });
  }

  draw();
  return () => { document.body.classList.remove('shelf-mode'); document.querySelectorAll('.shelf-pop').forEach(x => x.remove()); };
}

// ---------- Kitap açılır pencere: raftan çıkar, döner, kapağı gösterir ----------
async function openBook(el, view) {
  const b = state.books.find(x => x.id === el.dataset.id);
  if (!b) return;
  el.classList.add('pulled');
  openBookPopup(b, { color: getComputedStyle(el).getPropertyValue('--c'), onClose: () => el.classList.remove('pulled') });
  void view;
}

export function openBookPopup(b, { color, onClose, onRead } = {}) {
  const h = hash(b.id), thick = 20 + (h % 15);
  const col = (color || '').trim() || spineColor(b);
  const k = coverKeyOf(b);
  const st = statusInfo(b.status);
  const pct = b.status === 'Okunuyor' ? progressOf(b) : null;
  const fs = fileSummary(b);
  const stars = n => (n ? `★ ${fmtScore(n)}` : '');
  // Okuma düğmeleri: bu cihazdaki her dosya için (Türkçe / orijinal ayrı)
  const local = [1, 2].filter(sl => (sl === 1 ? b.file : b.file2) && fileWhere(b, sl) === 'local');
  const hrefOf = sl => { const q = [sl === 2 ? 'f=2' : '', onRead ? 'room=1' : ''].filter(Boolean).join('&'); return `#/read/${enc(b.id)}${q ? `?${q}` : ''}`; };
  const labelOf = sl => { const l = (sl === 1 ? b.file : b.file2)?.lang; return local.length < 2 ? '📖 Oku' : l === 'tr' ? '📖 Türkçe oku' : l === 'orig' ? '📖 Orijinal oku' : `📖 Oku (${sl}. dosya)`; };
  const readBtns = local.length ? `<div class="btn-row" style="margin-bottom:8px">${local.map(sl => `<a class="btn" data-read href="${hrefOf(sl)}">${labelOf(sl)}</a>`).join('')}</div>` : '';
  void fs;
  const ov = document.createElement('div');
  ov.className = 'shelf-pop';
  ov.innerHTML = `<div class="pop-stage">
      <div class="book3d" style="--c:${esc(col)};--d:${thick * 1.6}px">
        <div class="f front">${k ? '' : `<span class="ph"><b>${esc(displayTitle(b))}</b><i>${esc(b.author || '')}</i></span>`}</div>
        <div class="f back"></div>
        <div class="f side spine3"><span>${esc(displayTitle(b))}</span></div>
        <div class="f side pages"></div>
        <div class="f cap top"></div><div class="f cap bottom"></div>
      </div>
    </div>
    <div class="pop-card">
      <div class="pc-t">${esc(displayTitle(b))}</div>
      ${b.originalTitle && b.originalTitle !== b.title ? `<div class="pc-o">${esc(b.originalTitle)}</div>` : ''}
      <div class="pc-a">${esc(b.author || '')}${b.series ? ` · ${esc(b.series)}${b.seriesOrder ? ` #${esc(b.seriesOrder)}` : ''}` : ''}</div>
      <div class="pc-chips"><span>${st.emoji} ${esc(st.name)}</span>${b.translation === 'Var' ? '<span>🇹🇷 Türkçesi var</span>' : ''}${b.goodreads ? `<span>${stars(b.goodreads)}</span>` : ''}${b.spicy != null && b.spicy !== '' ? `<span>🌶 ${fmtScore(b.spicy)}</span>` : ''}${b.myRating ? `<span>Benim: ${fmtScore(b.myRating)}</span>` : ''}</div>
      ${pct != null ? `<div class="progress" style="height:6px;margin:8px 0"><span style="width:${pct}%"></span></div>` : ''}
      ${b.review || b.summary ? `<p class="pc-r">${esc(b.review || b.summary)}</p>` : ''}
      ${readBtns}
      <div class="btn-row"><a class="btn primary" href="#/book/${enc(b.id)}">Kitaba git</a><button class="btn" data-x>Rafa koy</button></div>
    </div>`;
  document.body.appendChild(ov);
  if (k) coverUrlOf(k).then(u => { if (u) $('.front', ov).style.backgroundImage = `url("${u}")`; }).catch(() => {});
  const book = $('.book3d', ov);
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('in')));

  // Parmakla döndür
  let rot = -18, sx = null, base = 0;
  const apply = () => { book.style.transform = `rotateX(6deg) rotateY(${rot}deg)`; };
  setTimeout(() => { book.style.transition = 'none'; apply(); }, 950);
  const stage = $('.pop-stage', ov);
  stage.addEventListener('pointerdown', e => { sx = e.clientX; base = rot; stage.setPointerCapture(e.pointerId); book.style.transition = 'none'; });
  stage.addEventListener('pointermove', e => { if (sx == null) return; rot = base + (e.clientX - sx) * 0.6; apply(); });
  const up = () => { if (sx == null) return; sx = null; book.style.transition = 'transform .6s cubic-bezier(.2,.8,.2,1)'; rot = Math.round((rot + 18) / 180) * 180 - 18; apply(); };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);

  const close = () => {
    ov.classList.remove('in'); ov.classList.add('out');
    onClose?.();
    setTimeout(() => ov.remove(), 380);
  };
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-x]')) close(); });
  $$('a[data-read]', ov).forEach(a => a.addEventListener('click', () => { try { onRead?.(); } catch { /* yok */ } }));
  $$('a', ov).forEach(a => a.addEventListener('click', () => setTimeout(() => ov.remove(), 50)));
}
