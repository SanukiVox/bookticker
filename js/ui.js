// Ortak arayüz parçaları: kapaklar, kartlar, bildirim, alttan açılan paneller.
import { progressOf, fileSummary } from './files.js';
import { db } from './db.js';
import { state, displayTitle, statusInfo, genreColor, colorFor, computeScore, computeQuality } from './store.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const enc = encodeURIComponent;

export const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  filter: '<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  heartFill: '<svg viewBox="0 0 24 24" style="fill:currentColor"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};

// ---------- Kapaklar ----------
const urlCache = new Map();
async function coverUrl(key) {
  if (/^(https?:|data:)/.test(key)) return key; // internetten bulunan kapak (adres) ya da paylaşımda gömülü kapak
  if (urlCache.has(key)) return urlCache.get(key);
  const blob = key.startsWith('share:') ? await (await import('./share.js')).shareCoverBlob(key) : await db.getCover(key);
  const url = blob ? URL.createObjectURL(blob) : null;
  urlCache.set(key, url);
  return url;
}
export const coverUrlOf = key => coverUrl(key);
export function forgetCover(key) {
  const u = urlCache.get(key);
  if (u) URL.revokeObjectURL(u);
  urlCache.delete(key);
}

// Ayarlar → Kapak olarak göster (tr | orig); seçilen yoksa diğeri.
export function coverKeyOf(book, prefer = state.settings.coverPref || 'tr') {
  return prefer === 'orig' ? (book.coverOrig || book.coverTr) : (book.coverTr || book.coverOrig);
}

// Seri rozeti: "2/5" (kitabın serideki sırası / serideki kitap sayısı). Tek kitaplar rozet almaz.
const isSeries = b => !!b.series && !/^tek kitap$/i.test(b.series.trim());
let serCache = null, serLen = -1, serAt = 0;
function seriesTotals() {
  if (serCache && serLen === state.books.length && Date.now() - serAt < 4000) return serCache;
  const m = new Map();
  for (const b of state.books) if (isSeries(b)) {
    const e = m.get(b.series) || { n: 0, max: 0 }; const o = Number(b.seriesOrder);
    if (!o || Number.isInteger(o)) e.n++; if (Number.isInteger(o) && o > e.max) e.max = o; m.set(b.series, e);
  }
  serCache = m; serLen = state.books.length; serAt = Date.now(); return m;
}
export function seriesBadge(b) {
  if (!isSeries(b)) return '';
  const e = seriesTotals().get(b.series), tot = Math.max(e?.n || 0, e?.max || 0), o = b.seriesOrder;
  const num = o ? String(o).replace('.', ',') : '•';
  return `<span class="sbadge" title="${esc(b.series)}${o ? ` · ${num}. kitap` : ''}${tot ? ` · seride ${tot} kitap` : ''}">📚 ${num}${tot > 1 && !(Number(o) > tot) ? `<small>/${tot}</small>` : ''}</span>`;
}

// Kapak yoksa türün renginde, adı yazan zarif bir yer tutucu.
export function coverHTML(book, { key, badge = true } = {}) {
  const k = key === undefined ? coverKeyOf(book) : key;
  const c = `color-mix(in srgb, ${genreColor(book.genre)} 78%, ${colorFor(displayTitle(book))})`;
  const st = statusInfo(book.status);
  const ph = `<div class="ph" style="background:linear-gradient(160deg, ${c}, color-mix(in srgb, ${c} 55%, #000))"><b>${esc(displayTitle(book))}</b><i>${esc(book.author || '')}</i></div>`;
  // Sağ üst: Türkçesi varsa 🇹🇷, altında okuma durumu; sol üst: favori
  const tr = book.translation === 'Var';
  const badges = badge
    ? `${tr ? '<span class="badge tr" title="Türkçesi var">🇹🇷</span>' : ''}${book.status && book.status !== 'Okunacak' ? `<span class="badge${tr ? ' r2' : ''}" title="${esc(st.name)}">${st.emoji}</span>` : ''}${book.favorite ? `<span class="badge l${isSeries(book) ? ' l2' : ''}">❤️</span>` : ''}`
    : '';
  const pct = book.status === 'Okunuyor' ? progressOf(book) : null;
  const prog = badge && pct !== null ? `<div class="cprog"><span style="width:${pct}%"></span></div>` : '';
  // Sol alt: kitap dosyası (📄 bu cihazda, ☁️ Drive'da); iki dosya varsa sayı
  const fs = badge ? fileSummary(book) : null;
  const fb = fs && fs.where !== 'missing'
    ? `<span class="fbadge ${fs.where}${pct !== null ? ' up' : ''}" title="${esc(fileTitle(fs))}">${fs.where === 'local' ? '📄' : '☁️'} ${fileLangText(fs)}</span>` : '';
  // Sağ alt: sesli kitabı var
  const ab = badge && book.audio?.tracks?.length ? `<span class="abadge${pct !== null ? ' up' : ''}" title="Sesli kitabı var">🎧</span>` : '';
  return `<div class="cover"${k ? ` data-cover="${esc(k)}"` : ''}>${ph}${seriesBadge(book)}${badges}${prog}${fb}${ab}</div>`;
}

const io = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); fillCover(e.target); }
    }, { rootMargin: '300px' })
  : null;

async function fillCover(el) {
  const url = await coverUrl(el.dataset.cover);
  if (!url) return;
  const img = new Image();
  img.alt = '';
  img.decoding = 'async';
  img.onload = () => {
    if (el.querySelector('img')) return;
    const ph = el.querySelector('.ph');
    if (ph) ph.replaceWith(img); else el.prepend(img);
  };
  img.src = url; // yüklenemezse yer tutucu kalır
}

export function hydrateCovers(root = document) {
  for (const el of $$('.cover[data-cover]', root)) {
    if (el.querySelector('img')) continue;
    if (io) io.observe(el); else fillCover(el);
  }
}

// ---------- Kitap kartı ve satırı ----------
// Orijinal ad Türkçe addan farklıysa (ve ayar açıksa) gösterilir.
const origOf = b => (state.settings.showOriginal !== false && b.title && b.originalTitle && b.originalTitle !== b.title ? b.originalTitle : '');

export function bookCard(b, extra = '', note = '') {
  const o = origOf(b);
  return `<a class="card ${extra}" href="#/book/${enc(b.id)}">${coverHTML(b)}<div class="t">${esc(displayTitle(b))}</div>${o ? `<div class="o">${esc(o)}</div>` : ''}<div class="a">${esc(b.author || '')}</div>${note ? `<div class="why-note">${esc(note)}</div>` : ''}</a>`;
}

// Liste satırında puan: Ayarlar → "Listede gösterilecek puan" (romance | quality | both)
function rowScore(b, s) {
  const mode = state.settings.listScore || 'both';
  const q = computeQuality(b);
  const rs = s !== null ? `<span class="score" title="Romantizm puanı">${s.toFixed(1)}</span>` : '';
  const qs = q !== null ? `<span class="score q" title="Genel puan">${q.toFixed(2).replace('.', ',')}</span>` : '';
  if (mode === 'romance') return rs;
  if (mode === 'quality') return qs;
  return rs && qs ? `${rs}<div style="margin-top:4px">${qs}</div>` : rs || qs;
}

// Dosyanın dili: ORJ (orijinal metin) / TR (çeviri); dili işaretlenmemişse dosya türü (EPUB/PDF)
function fileLangText(fs) {
  const l = [fs.langs.has('orig') ? 'ORJ' : '', fs.langs.has('tr') ? 'TR' : ''].filter(Boolean);
  if (l.length) return l.join('+');
  return fs.count > 1 ? '2' : esc((fs.type || '').toUpperCase());
}
function fileTitle(fs) {
  const l = [fs.langs.has('orig') ? 'orijinal metin' : '', fs.langs.has('tr') ? 'Türkçe çeviri' : ''].filter(Boolean).join(' ve ');
  return `${l ? `Dosya: ${l}` : 'Kitap dosyası'} · ${fs.where === 'local' ? 'bu cihazda' : "Google Drive'da"}`;
}
function fileMark(b) {
  const fs = fileSummary(b);
  const au = b.audio?.tracks?.length ? ' · 🎧' : '';
  if (!fs || fs.where === 'missing') return au;
  return ` · ${fs.where === 'drive' ? '☁️' : '📄'} ${fileLangText(fs)}${au}`;
}

export function bookRow(b, { sub } = {}) {
  const s = computeScore(b);
  const st = statusInfo(b.status);
  const subline = sub ?? [b.author, b.series ? `${b.series}${b.seriesOrder ? ' #' + b.seriesOrder : ''}` : ''].filter(Boolean).join(' · ');
  return `<a class="row" href="#/book/${enc(b.id)}">${coverHTML(b, { badge: false })}
    <div class="body"><div class="t">${b.favorite ? '❤️ ' : ''}${esc(displayTitle(b))}</div>${origOf(b) ? `<div class="o">${esc(origOf(b))}</div>` : ''}<div class="s">${esc(subline)}</div>
    <div class="s">${st.emoji} ${esc(st.name)}${progressOf(b) != null && b.status === 'Okunuyor' ? ` · %${Math.floor(progressOf(b))}` : ''}${fileMark(b)}</div></div>
    <div class="end">${rowScore(b, s)}${b.goodreads ? `<div class="small" style="margin-top:4px">★ ${b.goodreads.toFixed(2).replace('.', ',')}</div>` : ''}</div></a>`;
}

export function booksView(books, view) {
  if (view === 'list') return `<div class="list">${books.map(b => bookRow(b)).join('')}</div>`;
  return `<div class="grid">${books.map(b => bookCard(b)).join('')}</div>`;
}

// ---------- Bildirim ----------
let toastT;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------- Alttan açılan panel ----------
export function sheet({ title, body, foot = '', onMount, onClose }) {
  const root = $('#sheet-root');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-backdrop';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Kapat">${ICON.close}</button></div>
    <div class="sheet-body">${body}</div>${foot ? `<div class="sheet-foot">${foot}</div>` : ''}</div>`;
  root.appendChild(wrap);
  document.body.style.overflow = 'hidden';
  const close = () => {
    wrap.remove();
    if (!root.children.length) document.body.style.overflow = '';
    onClose?.();
  };
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  onMount?.(wrap, close);
  return close;
}

export function confirmSheet(title, message, okLabel = 'Evet', danger = true) {
  return new Promise(resolve => {
    let answered = false;
    sheet({
      title,
      body: `<p>${esc(message)}</p>`,
      foot: `<button class="btn" data-close>Vazgeç</button><button class="btn ${danger ? 'primary' : 'primary'}" data-ok style="${danger ? 'background:var(--danger)' : ''}">${esc(okLabel)}</button>`,
      onMount: (el, close) => el.querySelector('[data-ok]').addEventListener('click', () => { answered = true; resolve(true); close(); }),
      onClose: () => { if (!answered) resolve(false); },
    });
  });
}

export function promptSheet(title, { value = '', placeholder = '', okLabel = 'Kaydet' } = {}) {
  return new Promise(resolve => {
    let answered = false;
    sheet({
      title,
      body: `<div class="form-group"><div class="field"><input id="prompt-in" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"></div></div>`,
      foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" data-ok>${esc(okLabel)}</button>`,
      onMount: (el, close) => {
        const inp = el.querySelector('#prompt-in');
        setTimeout(() => inp.focus(), 50);
        const ok = () => { const v = inp.value.trim(); if (!v) return; answered = true; resolve(v); close(); };
        el.querySelector('[data-ok]').addEventListener('click', ok);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
      },
      onClose: () => { if (!answered) resolve(null); },
    });
  });
}

export const fmtScore = v => (v === null || v === undefined || v === '' ? '' : String(Math.round(Number(v) * 100) / 100).replace('.', ','));
export const peppers = n => (n === null || n === undefined || n === '' ? '—' : Number(n) === 0 ? '0 · yok'
  : `${'🌶️'.repeat(Math.floor(n))}${Number(n) % 1 ? '½' : ''}`);

export function applyTheme() {
  const t = state.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $$('meta[name="theme-color"]').forEach(m => m.setAttribute('content', dark ? '#16131a' : '#f7f3ee'));
}

// 📏 Puanlama rehberi (DEGERLENDIRME_SISTEMI.md ile aynı içerik)
export async function openGuide() {
  const { CRITERIA, SPICY_LABELS, GUIDE_FIT, QUALITY, QUALITY_SCALE, GUIDE_QUALITY, LEVELS, BASIS } = await import('./store.js');
  const lv = k => (LEVELS[k] ? `<table class="lv-table">${LEVELS[k].map((t, i) => `<tr><th>${i + 1}</th><td>${esc(t)}</td></tr>`).join('')}</table>` : '');
  sheet({
    title: 'Puanlama rehberi',
    body: `<h3 style="margin:0 0 6px">💗 Romantizm puanı</h3><p class="muted small">Senin zevkine göre: her kriter 1–5 (buçuklu verilebilir) ve birbirinden bağımsızdır.</p>
      ${CRITERIA.map((c, i) => `<details class="section lv" style="margin-bottom:10px"><summary><b>${i + 1}. ${esc(c.title || c.label)}</b> <span class="muted small">%${state.settings.weights?.[c.key] ?? c.weight} · 1–5 tablosu ▾</span></summary><div class="small muted" style="margin-top:4px">${esc(c.desc || '')}</div>${lv(c.key)}</details>`).join('')}
      <div class="section" style="margin-bottom:10px"><b>🌶️ Spicy / +18 (0–5)</b>
        <div class="small muted" style="margin:4px 0 6px">Sadece açık yetişkin içeriğin yoğunluğunu ölçer; ilişkinin kalitesini ya da kitabın başarısını göstermez.</div>
        ${SPICY_LABELS.map((l, i) => `<div class="small"><b>${i}</b> — ${esc(l)}</div>`).join('')}</div>
      <div class="section"><b>Romantizm puanı nasıl hesaplanır?</b><div class="small muted" style="margin-top:4px">${esc(GUIDE_FIT)}</div></div>
      <h3 style="margin:18px 0 6px">⭐ Genel puan</h3><p class="muted small">${esc(GUIDE_QUALITY)}</p>
      ${QUALITY.map((c, i) => `<details class="section lv" style="margin-bottom:10px"><summary><b>${i + 1}. ${esc(c.label)}</b> <span class="muted small">%${c.weight} · 1–5 tablosu ▾</span></summary><div class="small muted" style="margin-top:4px">${esc(c.desc)}</div>${lv(c.key)}</details>`).join('')}
      <div class="section">${QUALITY_SCALE.map(([n, l]) => `<div class="small"><b>${n}</b> — ${esc(l)}</div>`).join('')}</div>
      <h3 style="margin:18px 0 6px">ℹ️ Puanların dayanağı</h3><p class="muted small">Her kitabın sayfasında puanın neye dayandığı yazar.</p>
      <div class="section">${BASIS.map(([n, l]) => `<div class="small" style="margin-bottom:6px"><b>${esc(n)}</b> — ${esc(l)}</div>`).join('')}</div>`,
  });
}
