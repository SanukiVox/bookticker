// Kitap okuyucu: EPUB (epub.js) ve PDF (pdf.js). İlerleme, yer imleri, okuma süresi.
import { state, getBook, saveBook, saveSettings, displayTitle, statusInfo } from '../store.js';
import { db } from '../db.js';
import { esc, ICON, sheet, toast, $, $$ } from '../ui.js';
import { getFileBlob, addReadingTime, formatDuration, slotBook, slotFile, langLabel, realBook } from '../files.js';
import { watchSelection, SEL_DELAYS, openTranslate } from './wordpick.js';
import { addWord, findWord } from './vocab.js';
import { HL_COLORS, newHighlight, removeHighlight } from './highlights.js';
import { openFinished } from './finished.js';

const loaded = {};
function loadScript(src) {
  return (loaded[src] ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('Okuyucu yüklenemedi')); };
    document.head.appendChild(s);
  }));
}

const THEMES = {
  light: { bg: '#fffdf9', fg: '#24202a', label: 'Beyaz' },
  sepia: { bg: '#f4ecd8', fg: '#4b3a2a', label: 'Sepya' },
  dark: { bg: '#121014', fg: '#e6dfe8', label: 'Koyu' },
};
const FONTS = {
  publisher: ['Yayıncı', ''],
  serif: ['Serif', 'Georgia, "Iowan Old Style", "Times New Roman", serif'],
  sans: ['Sans', '-apple-system, "Helvetica Neue", Arial, sans-serif'],
};
// Sayfa çevirme efekti: açıkça seçildiyse her zaman; seçilmediyse cihazın "Hareketi azalt" ayarına uyar
const wantCurl = () => { const p = rs().pageTurn; return p ? p === 'curl' : !matchMedia('(prefers-reduced-motion: reduce)').matches; };
const rs = () => (state.settings.reader ||= { theme: 'light', fontSize: 100, font: 'publisher', pdfZoom: 1 });
// Yatay tablette iki sayfa yan yana: ayar 'auto' (varsayılan) ya da 'off'. Ekran yatay ve tablet boyutundaysa açılır.
const spreadOn = () => (rs().spread || 'auto') !== 'off' && window.innerWidth > window.innerHeight && window.innerWidth >= 900 && window.innerHeight >= 560;
const spreadBlock = s => `<div class="f-block"><h3>Yatayda iki sayfa</h3><div class="chip-wrap"><button class="chip ${(s.spread || 'auto') !== 'off' ? 'on' : ''}" data-spread="auto">📖📖 Otomatik</button><button class="chip ${s.spread === 'off' ? 'on' : ''}" data-spread="off">📄 Tek sayfa</button></div><p class="small muted" style="margin-top:6px">Tablet yan çevrildiğinde iki sayfa kitap gibi yan yana gösterilir.</p></div>`;
// Okuyucu ince ayarları (EPUB)
const LINE_HEIGHTS = [['pub', 'Yayıncı'], ['1.4', '1,4'], ['1.6', '1,6'], ['1.8', '1,8'], ['2', '2,0']];
const MARGINS = { s: ['Dar', 0], m: ['Orta', 14], l: ['Geniş', 30] };
const ALIGNS = [['pub', 'Yayıncı'], ['left', 'Sola yaslı'], ['justify', 'İki yana']];
function typoBlocks(st) {
  const chips = (key, list, cur) => list.map(([k, l]) => `<button class="chip ${String(cur) === k ? 'on' : ''}" data-${key}="${k}">${l}</button>`).join('');
  return `<div class="f-block"><h3>Satır aralığı</h3><div class="chip-wrap">${chips('lh', LINE_HEIGHTS, st.lineHeight || 'pub')}</div></div>
    <div class="f-block"><h3>Kenar boşluğu</h3><div class="chip-wrap">${chips('mg', Object.entries(MARGINS).map(([k, [l]]) => [k, l]), st.margin || 's')}</div></div>
    <div class="f-block"><h3>Hizalama</h3><div class="chip-wrap">${chips('al', ALIGNS, st.align || 'pub')}</div></div>
    <div class="f-block"><h3>Seçim penceresi (vurgula, not, çeviri)</h3><div class="chip-wrap">${chips('sd', SEL_DELAYS, st.selDelay || '1.5')}</div>
      <div class="muted small" style="margin-top:6px">Kelimeye basılı tutup seçtikten sonra pencerenin açılması için seçimin bu kadar süre kalması gerekir.</div></div>`;
}
function wireTypo(el, st, apply) {
  for (const [key, prop] of [['lh', 'lineHeight'], ['mg', 'margin'], ['al', 'align'], ['sd', 'selDelay']]) {
    $$(`[data-${key}]`, el).forEach(b => b.addEventListener('click', () => {
      st[prop] = b.dataset[key];
      $$(`[data-${key}]`, el).forEach(x => x.classList.toggle('on', x === b));
      apply(); saveSettings();
    }));
  }
}
// Hizalamayı kitabın kendi paragraflarına uygula (başlıklar ve ortalanmış satırlar korunur)
function applyAlign(doc) {
  if (!doc?.body) return;
  const mode = rs().align || 'pub';
  for (const el of doc.body.querySelectorAll('p, div, li, blockquote')) {
    if (el.dataset.kjAlign) { el.style.removeProperty('text-align'); el.style.removeProperty('hyphens'); el.style.removeProperty('-webkit-hyphens'); delete el.dataset.kjAlign; }
  }
  if (mode === 'pub') return;
  for (const el of doc.body.querySelectorAll('p, div, li, blockquote')) {
    const ta = doc.defaultView.getComputedStyle(el).textAlign;
    const swap = mode === 'left' ? (ta === 'justify') : (ta === 'left' || ta === 'start');
    if (!swap || (mode === 'justify' && el.children.length && !el.textContent.trim())) continue;
    el.dataset.kjAlign = '1';
    el.style.setProperty('text-align', mode, 'important');
    if (mode === 'justify') { el.style.setProperty('hyphens', 'auto'); el.style.setProperty('-webkit-hyphens', 'auto'); }
  }
}

export async function renderReader(view, [id], query) {
  if (query.get('split') === '1') return renderSplit(view, id);
  // ?f=2 → kitabın ikinci dosyası (ör. çeviri); ilerleme ve yer imleri ayrı tutulur
  const slot = query.get('f') === '2' ? 2 : 1;
  const book = slotBook(getBook(id), slot);
  const otherFile = book ? slotFile(realBook(book), slot === 2 ? 1 : 2) : null;
  const slotQ = slot === 2 ? 'f=2&' : '';
  if (!book?.file?.key) { location.replace(book ? `#/book/${encodeURIComponent(id)}` : '#/'); return; }
  const blob = await getFileBlob(book);
  if (!blob) {
    if (book.file.driveId) {
      view.innerHTML = `<div class="empty"><div class="big">☁️</div><h2>Dosya Google Drive'da</h2><p>Bu cihaza indirip okumaya devam edebilirsin; ilerlemen korunur.</p><button class="btn primary" id="r-dl">☁️ Drive'dan indir</button><br><a class="btn" style="margin-top:10px" href="#/book/${encodeURIComponent(id)}">Kitap sayfasına dön</a></div>`;
      $('#r-dl', view).addEventListener('click', async e => {
        const ok = await (await import('./bookfile.js')).driveDownload(realBook(book), slot, e.currentTarget);
        if (ok) renderReader(view, [id], query);
      });
      return;
    }
    view.innerHTML = `<div class="empty"><div class="big">📄</div><h2>Dosya bu cihazda yok</h2><p>Kitap dosyası eklendiği cihazda duruyor. O cihazda Google Drive bağlıysa Drive'a yüklenir ve buradan indirebilirsin; ya da kitap sayfasından yeniden ekle.</p><a class="btn primary" href="#/book/${encodeURIComponent(id)}">Kitap sayfasına dön</a></div>`;
    return;
  }

  const s = rs();
  // 🛋 Oda modu: arka planda çalışma odası, önde kitap sayfası (salondan "Oku" ya da Aa → Okuma yeri)
  // Okuma arka planı: salondan gelindiyse oda; yoksa ayar (varsayılan: sıcak ışık)
  const bgKind = query.get('room') === '1' ? 'room' : (s.bg || 'warm');
  const roomOn = bgKind !== 'plain';
  view.innerHTML = `
    <div class="reader ${book.file.type}${book.file.type === 'epub' && s.flow === 'scroll' ? ' scroll' : ''}${roomOn ? ' room' : ''}" id="reader" data-rtheme="${s.theme}">
      <div class="r-roombg" aria-hidden="true"></div>
      <div class="r-stage" id="stage"></div>
      ${book.file.type === 'epub' && s.flow !== 'scroll' ? '<div class="r-tap r-tap-l" data-zone="left"></div><div class="r-tap r-tap-r" data-zone="right"></div>' : ''}
      <div class="r-status" id="r-status"><span id="r-chap"></span><span id="r-pct"></span></div>
      <div class="r-top">
        <button class="icon-btn" id="r-close" aria-label="Kapat">${ICON.back}</button>
        <div class="r-title">${esc(displayTitle(book))}${otherFile ? `<div class="small muted" style="font-weight:500">${esc(langLabel(book.file))}</div>` : ''}</div>
        ${otherFile ? `<button class="icon-btn" id="r-split" aria-label="İkisini aynı anda göster" title="Orijinal ve çeviri aynı anda" style="font-size:20px">◫</button>` : ''}
        ${otherFile ? `<button class="icon-btn" id="r-swap" aria-label="Diğer dosyaya geç" title="${esc(langLabel(otherFile))} dosyasına geç" style="font-size:12px;font-weight:700;width:auto;padding:0 8px;white-space:nowrap">⇄ ${otherFile.lang === 'tr' ? 'Çeviri' : otherFile.lang === 'orig' ? 'Orijinal' : 'Diğer'}</button>` : ''}
        ${book.audio?.tracks?.length ? '<button class="icon-btn" id="r-audio" aria-label="Sesli kitabı çal/durdur" style="font-size:20px">🎧</button>' : ''}
        <button class="icon-btn r-amb" id="r-amb" aria-label="Okuma sesleri ve müzik" style="font-size:19px">🎵</button>
        <button class="icon-btn" id="r-ai" aria-label="Yapay zekâya gönder" style="font-size:20px">🤖</button>
        <button class="icon-btn" id="r-toc" aria-label="İçindekiler"><svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg></button>
        <button class="icon-btn" id="r-bm" aria-label="Yer imi"><svg viewBox="0 0 24 24"><path d="M6 4h12v17l-6-4-6 4z"/></svg></button>
        <button class="icon-btn" id="r-set" aria-label="Görünüm" style="font-weight:700;font-family:var(--serif)">Aa</button>
      </div>
      <div class="r-bottom">
        <div class="r-info"><span id="r-label"></span><span id="r-time"></span></div>
        <div class="r-nav">${book.file.type === 'epub' ? '<button class="icon-btn" id="r-prev" aria-label="Önceki sayfa">‹</button>' : ''}<input type="range" id="r-range" min="0" max="1000" value="0" aria-label="Kitapta konum">${book.file.type === 'epub' ? '<button class="icon-btn" id="r-next" aria-label="Sonraki sayfa">›</button>' : ''}</div>
      </div>
      <div class="r-finish hidden" id="r-finish"><div>🎉 <b>Kitabı bitirdin mi?</b></div>
        <div class="btn-row"><button class="btn" id="r-fin-no">Henüz değil</button><button class="btn primary" id="r-fin-yes">✅ Okundu olarak işaretle</button></div></div>
      <div class="r-loading" id="r-loading">Kitap açılıyor…</div>
      ${book.file.type === 'epub' ? '<button class="r-menu-fab" id="r-menu" aria-label="Menü">⋯</button>' : ''}
    </div>`;
  const root = $('#reader', view);
  const stage = $('#stage', root);
  let curBg = null;
  async function setBg(kind) {
    const on = kind !== 'plain';
    const was = root.classList.contains('room');
    root.classList.toggle('room', on);
    root.dataset.atmos = kind;
    if (on && kind !== curBg) {
      let u = null;
      if (kind === 'room') u = window.__roomBg || (await db.getMeta('roomBg').catch(() => null))?.url;
      if (!u) u = (await import('../atmos.js')).makeAtmos(kind === 'room' ? 'warm' : kind);
      if (u) root.style.setProperty('--roombg', `url("${u}")`);
    }
    curBg = kind;
    if (was !== on) requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }
  if (roomOn) setBg(bgKind);

  // ---------- Okuma süresi ----------
  const goalCheck = () => {
    const goal = Number(state.settings.dailyGoalMin) || 0;
    const day = new Date().toDateString();
    if (!goal || state.settings.goalHitDay === day) return;
    const log = state.settings.readLog || {};
    const d = new Date(), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if ((log[key] || 0) >= goal * 60) { state.settings.goalHitDay = day; saveSettings(); toast(`🎯 Bugünkü ${goal} dakikalık hedef tamam! 🔥`); }
  };
  let lastActivity = Date.now();
  const activity = () => { lastActivity = Date.now(); };
  const sessionStart = book.readingSeconds || 0;
  const tick = setInterval(() => {
    if (document.visibilityState === 'visible' && Date.now() - lastActivity < 5 * 60 * 1000) {
      addReadingTime(book, 10);
      goalCheck();
      $('#r-time', root).textContent = `⏱ ${formatDuration(book.readingSeconds - sessionStart)} bu oturumda`;
    }
  }, 10000);

  // ---------- İlk açış: Okunuyor ----------
  if (book.status !== 'Okunuyor' && book.status !== 'Okundu') {
    book.status = 'Okunuyor';
    await saveBook(book);
    toast(`${statusInfo('Okunuyor').emoji} Okunuyor olarak işaretlendi`);
  }

  // ---------- İlerleme kaydı (sık yazar, GitHub'a kapanışta gider) ----------
  let saveT = null, finishDismissed = false, dragging = false;
  const persist = () => db.putBook(book);
  function onLocation(p) {
    activity();
    book.progress = { ...p, updatedAt: Date.now() };
    $('#r-chap', root).textContent = p.chapter || '';
    $('#r-pct', root).textContent = p.percent != null ? `%${Math.floor(p.percent)}` : '';
    $('#r-label', root).textContent = p.label || '';
    if (!dragging && ctrl) $('#r-range', root).value = ctrl.rangeValue();
    updateBookmarkBtn();
    clearTimeout(saveT); saveT = setTimeout(persist, 1500);
    const atEnd = p.atEnd || (p.percent != null && p.percent >= 99.5);
    if (atEnd && book.status !== 'Okundu' && !finishDismissed) $('#r-finish', root).classList.remove('hidden');
  }

  // ---------- Kontroller ----------
  let ctrl;
  try {
    ctrl = book.file.type === 'epub'
      ? await openEpub(stage, blob, book, { onLocation, onTap: zone => tap(zone), start: query.get('loc') || book.progress?.loc, onStuck: () => switchFlow('scroll', true) })
      : await openPdf(stage, blob, book, { onLocation, onTap: () => toggleChrome(), start: query.get('loc') || book.progress?.loc, onActivity: activity });
  } catch (e) {
    clearInterval(tick);
    $('#r-loading', root).innerHTML = `⚠️ Kitap açılamadı<br><span class="small">${esc(e.message || '')}</span><br><a class="btn" style="margin-top:12px" href="#/book/${encodeURIComponent(book.id)}">Geri dön</a>`;
    return () => {};
  }
  $('#r-loading', root).remove();
  $('#r-range', root).max = ctrl.rangeMax();

  // Sayfa sayfa / kaydırarak: okuyucuyu aynı yerden yeniden açar
  function switchFlow(flow, auto) {
    if ((rs().flow || 'paged') === flow) return;
    rs().flow = flow; saveSettings();
    if (auto) toast('Sayfa çevrilemedi; "Kaydırarak oku" moduna geçildi (Aa menüsünden değiştirebilirsin)', 4500);
    const loc = book.progress?.loc;
    location.replace(`#/read/${encodeURIComponent(book.id)}?${slotQ}${loc ? `loc=${encodeURIComponent(loc)}&` : ''}m=${Date.now()}`);
  }

  // ---------- Üst/alt çubuklar ----------
  let chromeT;
  function toggleChrome(show) {
    const on = show ?? !root.classList.contains('chrome');
    root.classList.toggle('chrome', on);
    clearTimeout(chromeT);
  }
  function tap(zone) {
    activity();
    if (zone === 'left') ctrl.prev();
    else if (zone === 'right') ctrl.next();
    else toggleChrome();
  }
  toggleChrome(true);
  chromeT = setTimeout(() => toggleChrome(false), 2500);
  $('#r-status', root).addEventListener('click', () => toggleChrome());
  $('#r-menu', root)?.addEventListener('click', () => toggleChrome());

  // iPhone, kitabın açıldığı korumalı çerçevedeki dokunmaları bildirmiyor. Bu yüzden:
  //  - metin seçimi iPhone'un kendisine bırakılır (büyüteç, Kopyala, Çeviri → DeepL); seçimi yoklayıp çeviri kartı gösteririz
  //  - sayfa sayfa modunda sayfayı sol/sağ kenardaki şeritler çevirir; menüyü ⋯ açar
  //  - kaydırma modunda yukarı kaydırınca menü açılır, aşağı okurken kapanır
  let stopSel = null;
  if (book.file.type === 'epub') {
    stopSel = watchSelection(stage, root, { lang: () => book.file.lang, onSave: e => addWord(book, e), isSaved: w => !!findWord(book, w),
      onHighlight: async opts => { const h = await newHighlight(book, ctrl, opts); if (h) toast(h.note ? '📝 Not eklendi' : '🖍 Vurgulandı'); return !!h; } });
    $$('.r-tap', root).forEach(strip => {
      let t0 = null, swiped = false, wheelAt = 0, curling = false;
      strip.addEventListener('touchstart', e => { const t = e.changedTouches[0]; t0 = { x: t.clientX, y: t.clientY, at: performance.now() }; swiped = false; curling = false; }, { passive: true });
      strip.addEventListener('touchmove', e => {
        e.preventDefault();
        if (!t0) return;
        const t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y;
        if (curling) { ctrl.curlMove?.(dx, dy); return; }
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) && ctrl.curlBegin) {
          // sağ şeritte sola çekmek ileri, sol şeritte sağa çekmek geri
          const dir = dx < 0 ? 1 : -1;
          if (ctrl.curlBegin(dir, t0.y)) { curling = true; swiped = true; activity(); ctrl.curlMove(dx, dy); }
        }
      }, { passive: false });
      strip.addEventListener('touchend', e => {
        if (!t0) return;
        const t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y, dt = performance.now() - t0.at;
        t0 = null;
        if (curling) { curling = false; ctrl.curlEnd(dx, dt); return; }
        if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) { swiped = true; activity(); dx < 0 ? ctrl.next() : ctrl.prev(); }
        else if (Math.abs(dy) > 50) { swiped = true; activity(); dy < 0 ? ctrl.next() : ctrl.prev(); }
      });
      strip.addEventListener('touchcancel', () => { t0 = null; if (curling) { curling = false; ctrl.curlEnd(0, 1e9); } });
      strip.addEventListener('click', () => { if (swiped) { swiped = false; return; } tap(strip.dataset.zone); });
      strip.addEventListener('wheel', e => {
        e.preventDefault();
        if (Date.now() - wheelAt < 450 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 8) return;
        wheelAt = Date.now(); activity();
        (e.deltaY || e.deltaX) > 0 ? ctrl.next() : ctrl.prev();
      }, { passive: false });
    });
    if (rs().flow === 'scroll') watchScrollChrome(stage, toggleChrome, () => root.classList.contains('chrome'));
    $('#r-prev', root).addEventListener('click', () => { activity(); ctrl.prev(); });
    $('#r-next', root).addEventListener('click', () => { activity(); ctrl.next(); });
  }

  const range = $('#r-range', root);
  if (book.file.type === 'pdf') range.min = 1;
  range.value = ctrl.rangeValue();
  range.addEventListener('input', () => { dragging = true; $('#r-label', root).textContent = ctrl.previewLabel(Number(range.value)); });
  range.addEventListener('change', async () => { dragging = false; await ctrl.gotoRange(Number(range.value)); });

  // ---------- Yer imleri ----------
  function updateBookmarkBtn() {
    const on = !!ctrl && ctrl.isBookmarked(book.bookmarks || []);
    $('#r-bm', root).classList.toggle('on', on);
  }
  $('#r-bm', root).addEventListener('click', () => {
    book.bookmarks ||= [];
    const existing = ctrl.isBookmarked(book.bookmarks);
    if (existing) { book.bookmarks = book.bookmarks.filter(b => b !== existing); (book.bookmarksDel ||= {})[`${existing.loc}|${existing.createdAt}`] = Date.now(); toast('Yer imi kaldırıldı'); }
    else {
      const p = book.progress || {};
      book.bookmarks.push({ loc: p.loc, percent: p.percent ?? null, label: [p.chapter, p.label].filter(Boolean).join(' · '), createdAt: Date.now() });
      toast('🔖 Yer imi eklendi');
    }
    updateBookmarkBtn(); persist();
  });

  // ---------- İçindekiler + yer imleri ----------
  $('#r-toc', root).addEventListener('click', async () => {
    const toc = await ctrl.toc();
    const bms = [...(book.bookmarks || [])].sort((a, b) => (a.percent ?? 0) - (b.percent ?? 0));
    const hls = [...(book.highlights || [])].sort((a, b) => a.at - b.at);
    sheet({
      title: displayTitle(book),
      body: `<div class="seg"><button class="on" data-tab="toc">İçindekiler</button><button data-tab="bm">Yer imleri · ${bms.length}</button>${book.file.type === 'epub' ? `<button data-tab="hl">Vurgular · ${hls.length}</button>` : ''}</div>
        <div data-pane="toc">${toc.length ? `<div class="list">${toc.map((t, i) => `<button class="row" data-toc="${i}" style="width:100%;border:0;background:none;text-align:left;padding-left:${14 + t.depth * 16}px"><div class="body"><div class="t" style="font-weight:${t.depth ? 400 : 600}">${esc(t.label)}</div></div>${t.page ? `<span class="end">${t.page}</span>` : ''}</button>`).join('')}</div>` : '<div class="empty">Bu dosyada içindekiler listesi yok.</div>'}</div>
        <div data-pane="bm" class="hidden">${bms.length ? `<div class="list">${bms.map((b, i) => `<div class="row"><button data-bm="${i}" class="body" style="border:0;background:none;text-align:left;padding:0"><div class="t">🔖 ${esc(b.label || 'Yer imi')}</div><div class="s">${b.percent != null ? `%${Math.floor(b.percent)} · ` : ''}${new Date(b.createdAt).toLocaleDateString('tr-TR')}</div></button><button class="icon-btn" data-bmdel="${i}" aria-label="Sil" style="color:var(--text-3)">✕</button></div>`).join('')}</div>` : '<div class="empty">Henüz yer imi yok. Okurken üstteki 🔖 düğmesine dokun.</div>'}</div>
        <div data-pane="hl" class="hidden">${hls.length ? `<div class="list">${hls.map((h, i) => `<div class="row"><button data-hl="${i}" class="body" style="border:0;background:none;text-align:left;padding:0"><div class="t hl-quote" style="border-left-color:${HL_COLORS[h.color] || HL_COLORS.yellow}">${esc(h.text)}</div>${h.note ? `<div class="s">📝 ${esc(h.note)}</div>` : ''}</button><button class="icon-btn" data-hldel="${i}" aria-label="Sil" style="color:var(--text-3)">✕</button></div>`).join('')}</div>` : '<div class="empty">Henüz vurgu yok. Metni seç, alttaki kartta 🖍 Vurgula ya da 📝 Not\'a dokun.</div>'}</div>`,
      onMount: (el, close) => {
        $$('[data-tab]', el).forEach(t => t.addEventListener('click', () => {
          $$('[data-tab]', el).forEach(x => x.classList.toggle('on', x === t));
          $$('[data-pane]', el).forEach(p => p.classList.toggle('hidden', p.dataset.pane !== t.dataset.tab));
        }));
        $$('[data-toc]', el).forEach(b => b.addEventListener('click', async () => { close(); await ctrl.gotoToc(toc[Number(b.dataset.toc)]); toggleChrome(false); }));
        $$('[data-bm]', el).forEach(b => b.addEventListener('click', async () => { close(); await ctrl.goto(bms[Number(b.dataset.bm)].loc); toggleChrome(false); }));
        $$('[data-hl]', el).forEach(b => b.addEventListener('click', async () => { close(); await ctrl.goto(hls[Number(b.dataset.hl)].cfi); toggleChrome(false); }));
        $$('[data-hldel]', el).forEach(b => b.addEventListener('click', async () => {
          const h = hls[Number(b.dataset.hldel)];
          ctrl.unhighlight?.(h.cfi); await removeHighlight(book, h.id); b.closest('.row').remove();
        }));
        $$('[data-bmdel]', el).forEach(b => b.addEventListener('click', () => {
          const bm = bms[Number(b.dataset.bmdel)];
          book.bookmarks = book.bookmarks.filter(x => x !== bm);
          (book.bookmarksDel ||= {})[`${bm.loc}|${bm.createdAt}`] = Date.now();
          b.closest('.row').remove(); updateBookmarkBtn(); persist();
        }));
      },
    });
  });

  // ---------- Okuma sesleri (ortam sesi / müzik) ----------
  import('../ambience.js').then(AM => {
    const b = $('#r-amb', root); if (!b) return;
    const sync = () => b.classList.toggle('on', AM.isPlaying());
    b.addEventListener('click', () => AM.openAmbience());
    const off = AM.onAmb(sync); sync();
    const obs = new MutationObserver(() => { if (!root.isConnected) { off(); obs.disconnect(); } }); obs.observe(document.body, { childList: true, subtree: true });
  });

  // ---------- Görünüm ayarları ----------
  $('#r-set', root).addEventListener('click', () => {
    const isEpub = book.file.type === 'epub';
    sheet({
      title: 'Görünüm',
      body: `<div class="f-block"><h3>Arka plan</h3><div class="r-themes">${Object.entries(THEMES).map(([k, t]) => `<button data-th="${k}" class="${s.theme === k ? 'on' : ''}" style="background:${t.bg};color:${t.fg}">${t.label}</button>`).join('')}</div></div>
        <div class="f-block"><h3>Okuma yeri</h3><div class="chip-wrap">${[['plain', '▢ Düz'], ['warm', '🕯 Sıcak ışık'], ['fire', '🔥 Şömine'], ['rain', '🌧 Yağmur'], ['room', '🛋 Çalışma odası']].map(([k, l]) => `<button class="chip ${(curBg || 'plain') === k ? 'on' : ''}" data-rbg="${k}">${l}</button>`).join('')}</div></div>
        ${isEpub ? `<div class="f-block"><h3>Yazı boyutu</h3><div class="range-row"><button class="btn" data-fs="-10">A−</button><b id="fs-val" style="flex:1;text-align:center">%${s.fontSize}</b><button class="btn" data-fs="10">A+</button></div></div>
        <div class="f-block"><h3>Okuma düzeni</h3><div class="chip-wrap"><button class="chip ${s.flow !== 'scroll' ? 'on' : ''}" data-flow="paged">📖 Sayfa sayfa</button><button class="chip ${s.flow === 'scroll' ? 'on' : ''}" data-flow="scroll">📜 Kaydırarak oku</button></div><p class="small muted" style="margin-top:6px">Sayfa çevrilemiyorsa "Kaydırarak oku"yu seç: metin web sayfası gibi parmakla aşağı kaydırılır.</p></div>
        ${s.flow !== 'scroll' ? `<div class="f-block"><h3>Sayfa çevirme</h3><div class="chip-wrap"><button class="chip ${(s.pageTurn || 'curl') === 'curl' ? 'on' : ''}" data-pturn="curl">📜 Yaprak döner</button><button class="chip ${s.pageTurn === 'slide' ? 'on' : ''}" data-pturn="slide">➡️ Anında</button></div></div>` : ''}
        <div class="f-block"><h3>Yazı tipi</h3><div class="chip-wrap">${Object.entries(FONTS).map(([k, [l]]) => `<button class="chip ${s.font === k ? 'on' : ''}" data-ff="${k}">${l}</button>`).join('')}</div></div>
        ${s.flow !== 'scroll' ? spreadBlock(s) : ''}
        ${typoBlocks(s)}`
        : `<div class="f-block"><h3>Okuma düzeni</h3><div class="chip-wrap"><button class="chip ${(s.pdfFlow || 'paged') === 'paged' ? 'on' : ''}" data-pflow="paged">📖 Sayfa sayfa</button><button class="chip ${s.pdfFlow === 'scroll' ? 'on' : ''}" data-pflow="scroll">📜 Kaydırarak</button></div></div>
        <div class="f-block"><h3>Yakınlaştırma</h3><div class="chip-wrap">${[1, 1.25, 1.5, 2].map(z => `<button class="chip ${s.pdfZoom === z ? 'on' : ''}" data-zoom="${z}">%${z * 100}</button>`).join('')}</div></div>
        ${(s.pdfFlow || 'paged') === 'paged' ? `<div class="f-block"><h3>Sayfa çevirme</h3><div class="chip-wrap"><button class="chip ${(s.pageTurn || 'curl') === 'curl' ? 'on' : ''}" data-pturn="curl">📜 Kıvrılarak</button><button class="chip ${s.pageTurn === 'slide' ? 'on' : ''}" data-pturn="slide">➡️ Kayarak</button></div></div>` : ''}
        ${(s.pdfFlow || 'paged') === 'paged' ? spreadBlock(s) : ''}
        ${pdfInfoBlock(ctrl)}
        <div class="f-block"><h3>Sayfaya git</h3><div class="range-row"><input id="goto-p" type="number" inputmode="numeric" min="1" max="${ctrl.rangeMax()}" placeholder="1–${ctrl.rangeMax()}" style="flex:1;height:44px;border-radius:10px;border:1px solid var(--line);padding:0 12px;background:var(--surface)"><button class="btn primary" id="goto-go">Git</button></div></div>`}`,
      onMount: (el, close) => {
        $$('[data-rbg]', el).forEach(b => b.addEventListener('click', () => {
          s.bg = b.dataset.rbg; saveSettings();
          $$('[data-rbg]', el).forEach(x => x.classList.toggle('on', x === b));
          setBg(s.bg);
        }));
        $$('[data-th]', el).forEach(b => b.addEventListener('click', () => {
          s.theme = b.dataset.th; root.dataset.rtheme = s.theme; ctrl.applyStyle();
          $$('[data-th]', el).forEach(x => x.classList.toggle('on', x === b)); saveSettings();
        }));
        $$('[data-fs]', el).forEach(b => b.addEventListener('click', () => {
          s.fontSize = Math.max(70, Math.min(200, s.fontSize + Number(b.dataset.fs)));
          $('#fs-val', el).textContent = `%${s.fontSize}`; ctrl.applyStyle(); saveSettings();
        }));
        wireTypo(el, s, () => ctrl.applyStyle());
        $$('[data-ff]', el).forEach(b => b.addEventListener('click', () => {
          s.font = b.dataset.ff; $$('[data-ff]', el).forEach(x => x.classList.toggle('on', x === b)); ctrl.applyStyle(); saveSettings();
        }));
        $$('[data-flow]', el).forEach(b => b.addEventListener('click', () => { close(); switchFlow(b.dataset.flow); }));
        $$('[data-pturn]', el).forEach(b => b.addEventListener('click', () => { rs().pageTurn = b.dataset.pturn; $$('[data-pturn]', el).forEach(x => x.classList.toggle('on', x === b)); saveSettings(); }));
        $$('[data-pflow]', el).forEach(b => b.addEventListener('click', () => {
          close();
          if ((rs().pdfFlow || 'paged') === b.dataset.pflow) return;
          rs().pdfFlow = b.dataset.pflow; saveSettings();
          const loc = book.progress?.loc;
          location.replace(`#/read/${encodeURIComponent(book.id)}?${slotQ}${loc ? `loc=${encodeURIComponent(loc)}&` : ''}m=${Date.now()}`);
        }));
        $$('[data-zoom]', el).forEach(b => b.addEventListener('click', () => {
          s.pdfZoom = Number(b.dataset.zoom); $$('[data-zoom]', el).forEach(x => x.classList.toggle('on', x === b)); ctrl.applyStyle(); saveSettings();
        }));
        $$('[data-spread]', el).forEach(b => b.addEventListener('click', () => {
          s.spread = b.dataset.spread; $$('[data-spread]', el).forEach(x => x.classList.toggle('on', x === b)); ctrl.applyStyle(); saveSettings();
          if (!spreadOn() && s.spread !== 'off') toast('İki sayfa, cihaz yan çevrildiğinde ve ekran yeterince genişken açılır');
        }));
        $('#goto-go', el)?.addEventListener('click', () => { const n = Number($('#goto-p', el).value); if (n) { ctrl.goto(n); close(); } });
      },
    });
  });

  // ---------- Yapay zekâya gönder (önce ilerlemeyi kaydet ki "okuduğum yere kadar" güncel olsun) ----------
  // Sesli kitap: okurken dinle. 🎧 → alttaki denetim çubuğunu aç/kapat (gerekirse çalmaya başlar)
  const rAudio = $('#r-audio', root);
  if (rAudio) {
    const A = await import('../audio.js');
    const real = getBook(book.id) || book;
    const bar = document.createElement('div');
    bar.className = 'r-abar';
    bar.innerHTML = `<button data-a="back" aria-label="15 saniye geri"><span>↺</span><small>15</small></button>
      <button data-a="play" class="main" aria-label="Çal / durdur">▶</button>
      <button data-a="fwd" aria-label="30 saniye ileri"><span>↻</span><small>30</small></button>
      <button data-a="rate" class="rate" aria-label="Hız">1×</button>
      <span class="r-at"></span>
      <button data-a="open" aria-label="Oynatıcıyı aç">⤢</button>
      <button data-a="hide" aria-label="Çubuğu gizle">✕</button>`;
    root.appendChild(bar);
    const mine = () => A.player.book?.id === real.id;
    const show = v => { bar.classList.toggle('on', v); rAudio.classList.toggle('on', v); paint(); };
    // Yalnızca değişen yazıyı güncelle (saniyede en çok bir kez): sık DOM değişikliği iPhone'da kitabın yeniden çizilmesini engelliyordu
    const set = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    const paint = () => {
      if (!bar.isConnected || !bar.classList.contains('on')) return;
      set($('[data-a=play]', bar), mine() && A.player.playing ? '⏸' : '▶');
      set($('[data-a=rate]', bar), `${String(mine() ? A.player.rate : real.audioPos?.rate || state.settings.audioRate || 1).replace('.', ',')}×`);
      const n = real.audio?.tracks?.length || 0;
      set($('.r-at', bar), mine() ? `${n > 1 ? `${A.player.idx + 1}/${n} · ` : ''}${A.fmtTime(A.player.time)}` : '');
    };
    const off = A.onPlayer(() => { if (!bar.isConnected) off(); else paint(); });
    paint();
    A.prepare(real); // ▶ dokunuşunda beklemeden çalabilsin diye dosyayı önceden hazırla
    if (mine() && A.player.started) show(true); // bu kitabın sesi zaten çalıyorsa çubuk açık gelsin
    const ensure = async (autoplay = false) => {
      if (mine()) return true;
      try { await A.resume(real, autoplay); return true; } catch (e) { toast(e.message); return false; }
    };
    rAudio.addEventListener('click', async () => {
      A.unlock();
      if (bar.classList.contains('on')) { show(false); return; }
      show(true);
      if (mine() && !A.isPreparing()) { if (!A.player.playing) A.play(); return; }
      await A.whenPrepared();
      if (mine()) A.play(); else await ensure(true);
    });
    bar.addEventListener('click', async e => {
      const a = e.target.closest('button')?.dataset.a;
      if (!a) return;
      e.stopPropagation();
      A.unlock();
      if (a === 'hide') { show(false); return; }
      if (a === 'open') { location.hash = `#/listen/${encodeURIComponent(real.id)}`; return; }
      if (a === 'play') { if (mine() && !A.isPreparing()) A.toggle(); else { await A.whenPrepared(); if (mine()) A.play(); else await ensure(true); } return; }
      if (!(await ensure())) return;
      if (a === 'back') A.seek(-15);
      else if (a === 'fwd') A.seek(30);
      else if (a === 'rate') { const R = A.RATES, i = R.findIndex(r => Math.abs(r - A.player.rate) < 0.01); A.setRate(R[(i + 1) % R.length]); }
    });
  }
  $('#r-ai', root).addEventListener('click', async () => {
    await persist();
    const send = async () => (await import('./sendbook.js')).openSendBook(book);
    const onTranslate = async () => {
      const { openChapterTranslate } = await import('./chaptr.js');
      if (book.file.type === 'epub') openChapterTranslate(book, { lang: book.file.lang, getText: async () => (await import('../booktext.js')).chapterText(book, { which: 'current', full: true }) });
      else openChapterTranslate(book, { lang: book.file.lang, title: 'Bu sayfa', getText: () => pdfPageText(stage) });
    };
    (await import('./chapsum.js')).openAiMenu(book, { onSendBook: send, onTranslate });
  });

  // ---------- Bitirme ----------
  $('#r-fin-no', root).addEventListener('click', () => { finishDismissed = true; $('#r-finish', root).classList.add('hidden'); });
  $('#r-fin-yes', root).addEventListener('click', async () => {
    book.status = 'Okundu'; $('#r-finish', root).classList.add('hidden'); finishDismissed = true;
    await saveBook(book); toast('✅ Okundu! Tebrikler 🎉');
    openFinished(book);
  });

  // ---------- Kapatma ----------
  const onKey = e => { if (e.key === 'ArrowRight') ctrl.next(); if (e.key === 'ArrowLeft') ctrl.prev(); };
  document.addEventListener('keyup', onKey);
  const onHide = () => { if (document.visibilityState === 'hidden') { saveBook(book); saveSettings(); } };
  document.addEventListener('visibilitychange', onHide);
  $('#r-close', root).addEventListener('click', () => closeReader(book.id));
  $('#r-split', root)?.addEventListener('click', async () => {
    await persist();
    location.replace(`#/read/${encodeURIComponent(book.id)}?split=1`);
  });
  // Orijinal ⇄ çeviri: diğer dosya kendi kaldığı yerden açılır
  $('#r-swap', root)?.addEventListener('click', async () => {
    await persist();
    location.replace(`#/read/${encodeURIComponent(book.id)}${slot === 2 ? '' : '?f=2'}`);
  });

  // Sayfadan çıkınca çağrılır
  return async () => {
    stopSel?.();
    clearInterval(tick); clearTimeout(saveT); clearTimeout(chromeT);
    document.removeEventListener('keyup', onKey);
    document.removeEventListener('visibilitychange', onHide);
    ctrl.destroy();
    await saveBook(book);
    await saveSettings();
  };
}

// =====================================================================
// EPUB
// =====================================================================
async function openEpub(stage, blob, book, { onLocation, onTap, start, onStuck }) {
  const scroll = rs().flow === 'scroll';
  await loadScript('vendor/jszip.min.js');
  await loadScript('vendor/epub.min.js');
  const ePub = window.ePub;
  const buf = await checkEpub(await blob.arrayBuffer());
  const eb = ePub(buf);
  const rendition = eb.renderTo(stage, scroll
    ? { width: '100%', height: '100%', manager: 'continuous', flow: 'scrolled', allowScriptedContent: false }
    : { width: '100%', height: '100%', flow: 'paginated', spread: spreadOn() ? 'always' : 'none', minSpreadWidth: 0, allowScriptedContent: false });
  // Ekran dönünce tek/iki sayfa arasında geç
  let spreadNow = !scroll && spreadOn();
  const applySpread = () => {
    if (scroll || spreadOn() === spreadNow) return;
    spreadNow = spreadOn();
    try { rendition.spread(spreadNow ? 'always' : 'none', 0); rendition.resize(); } catch { /* yok */ }
  };
  const onSpreadResize = () => setTimeout(applySpread, 150);
  window.addEventListener('resize', onSpreadResize);
  // Kaydırma modunda dokunma katmanı yok: ortaya dokunmak menüyü açsın
  {
    // Ortaya dokununca menü (Android/bilgisayar; iPhone korumalı çerçevedeki dokunmaları bildirmediği için orada ⋯ düğmesi var)
    let lastTouch = 0;
    rendition.hooks.content.register(contents => {
      const d = contents.document;
      let t0 = null;
      d.addEventListener('touchstart', e => {
        if (e.touches.length !== 1) { t0 = null; return; }
        const t = e.touches[0]; t0 = { x: t.screenX, y: t.screenY, at: Date.now() };
      }, { passive: true });
      d.addEventListener('touchend', e => {
        lastTouch = Date.now();
        if (!t0) return;
        const t = e.changedTouches[0];
        const moved = Math.hypot(t.screenX - t0.x, t.screenY - t0.y), dt = Date.now() - t0.at;
        t0 = null;
        if (moved > 10 || dt > 350) return; // kaydırma ya da basılı tutma
        if (String(d.getSelection?.() || '').length) return; // metin seçiliyor
        if (e.target?.closest?.('a[href]')) return; // bağlantı
        onTap('center');
      }, { passive: true });
    });
    // Fare / dokunmatik olmayan cihazlar için
    rendition.on('click', e => {
      if (Date.now() - lastTouch < 800) return;
      const sel = e.view?.getSelection?.();
      if (!(sel && String(sel).length)) onTap('center');
    });
  }
  const locKey = `loc:${book.file.key}`;
  let locationsReady = false;
  let last = null;

  function applyStyle() {
    applySpread();
    const s = rs(), t = THEMES[s.theme];
    rendition.themes.register(s.theme, {
      body: { background: `${t.bg} !important`, color: `${t.fg} !important` },
      'p, div, span, li, h1, h2, h3, h4, h5, h6, blockquote, td': { color: `${t.fg} !important`, 'background-color': 'transparent !important' },
      a: { color: `${s.theme === 'dark' ? '#d68fb4' : '#7b3f61'} !important` },
    });
    rendition.themes.select(s.theme);
    rendition.themes.fontSize(`${s.fontSize}%`);
    if (FONTS[s.font]?.[1]) rendition.themes.override('font-family', FONTS[s.font]?.[1], true);
    else rendition.themes.removeOverride('font-family');
    // Satır aralığı: paragraflara (başlıklar kitabın kendi aralığında kalır)
    const lh = s.lineHeight && s.lineHeight !== 'pub' ? s.lineHeight : null;
    rendition.getContents().forEach(c => {
      const d = c.document;
      let st = d.getElementById('kj-typo');
      if (!st) { st = d.createElement('style'); st.id = 'kj-typo'; d.head.appendChild(st); }
      st.textContent = lh ? `p, li, blockquote { line-height: ${lh} !important; }` : '';
      applyAlign(d);
    });
    // Kenar boşluğu: okuma alanını daralt
    const mg = (MARGINS[s.margin || 's'] || MARGINS.s)[1];
    if (stage.dataset.mg !== String(mg)) {
      const first = stage.dataset.mg == null;
      stage.dataset.mg = String(mg);
      stage.style.marginLeft = stage.style.marginRight = `${mg}px`;
      if (!first) requestAnimationFrame(() => { try { rendition.resize(); } catch { /* yok */ } });
    }
  }
  // Yeni yüklenen bölümlere de uygula
  rendition.hooks.content.register(contents => {
    const s = rs(), lh = s.lineHeight && s.lineHeight !== 'pub' ? s.lineHeight : null;
    const st = contents.document.createElement('style'); st.id = 'kj-typo';
    st.textContent = lh ? `p, li, blockquote { line-height: ${lh} !important; }` : '';
    contents.document.head.appendChild(st);
    applyAlign(contents.document);
  });

  await eb.ready;
  applyStyle();
  // Kapak gibi linear="no" işaretli bölümlerde epub.js ileri/geri gidemiyor (kapakta takılma).
  // Bu bölümlerden en yakın okunur bölüme geçilsin.
  const items = eb.spine.spineItems;
  for (const sec of items) {
    if (sec.linear) continue;
    sec.next = () => items.slice(sec.index + 1).find(x => x.linear) || items[sec.index + 1];
    sec.prev = () => items.slice(0, sec.index).reverse().find(x => x.linear) || items[sec.index - 1];
  }
  // Yedek: sayfa çevirme konumu değiştirmediyse sonraki/önceki bölümü doğrudan aç.
  let turning = false, stuck = 0;
  const within = (p, ms) => Promise.race([p, new Promise(res => setTimeout(res, ms))]);
  // ---- Sayfa çevirme efekti: görünen sayfanın kopyası sırttan 3D döner ----
  const flipOn = () => !scroll && wantCurl();
  function capture() {
    const src = stage.querySelector('iframe'), cont = stage.querySelector('.epub-container') || stage;
    const doc = src?.contentDocument;
    if (!doc?.documentElement) return null;
    const sr = stage.getBoundingClientRect(), fr = src.getBoundingClientRect(), cr = cont.getBoundingClientRect();
    return { html: `<!doctype html>${doc.documentElement.outerHTML}`, fx: fr.left - cr.left, fy: fr.top - cr.top, fw: fr.width, fh: fr.height, box: { x: cr.left - sr.left, y: cr.top - sr.top, w: cr.width, h: cr.height } };
  }
  // Kopyanın bir bölgesini (clipX..clipX+clipW) gösteren yüz
  function face(cap, clipX, clipW, cls = '') {
    const el = document.createElement('div');
    el.className = `flip-face ${cls}`;
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-same-origin'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    Object.assign(f.style, { position: 'absolute', left: `${cap.fx - clipX}px`, top: `${cap.fy}px`, width: `${cap.fw}px`, height: `${cap.fh}px`, border: '0', pointerEvents: 'none', background: 'transparent' });
    const ready = new Promise(res => { f.onload = res; setTimeout(res, 700); });
    f.srcdoc = cap.html;
    el.appendChild(f);
    el.ready = ready;
    return el;
  }
  function flipLayer(cap) {
    const w = document.createElement('div');
    w.className = 'flip-wrap';
    Object.assign(w.style, { left: `${cap.box.x}px`, top: `${cap.box.y}px`, width: `${cap.box.w}px`, height: `${cap.box.h}px` });
    stage.appendChild(w);
    return w;
  }
  const place = (el, x, w) => Object.assign(el.style, { left: `${x}px`, width: `${w}px` });
  async function flipTurn(dir, navigate) {
    const A = capture();
    if (!A) return navigate();
    const W = A.box.w, H = A.box.h, two = spreadNow, half = W / 2;
    const layer = flipLayer(A);
    // Önce eski görüntüyü örtü olarak koy (gezinirken değişim görünmesin)
    const cover = face(A, 0, W); place(cover, 0, W); layer.appendChild(cover);
    await cover.ready;
    await navigate();
    const B = capture();
    if (!B) { layer.remove(); return; }
    // Dönen yaprak: sırt çizgisi tek sayfada sol kenar, iki sayfada orta
    const spineX = two ? half : 0, leafW = two ? half : W;
    const leaf = document.createElement('div'); leaf.className = 'flip-leaf'; place(leaf, spineX, leafW);
    let front, back, under = null;
    if (dir > 0) {
      front = face(A, spineX, leafW, 'front');               // eski sağ sayfa (ya da tek sayfa) kalkar
      back = two ? face(B, 0, half, 'back') : face(B, 0, 0, 'back paper'); // arkası: yeni sol sayfa
      if (two) { under = face(A, 0, half); place(under, 0, half); }      // sol: eski sol sayfa, yaprak inene dek
    } else {
      front = face(B, spineX, leafW, 'front');               // önceki sağ sayfa (ya da tek sayfa) iner
      back = two ? face(A, 0, half, 'back') : face(A, 0, 0, 'back paper');
      under = two ? face(A, half, half) : face(A, 0, W);     // eski sayfa yaprak kapatana dek görünür
      place(under, two ? half : 0, two ? half : W);
    }
    leaf.append(front, back);
    const shadow = document.createElement('div'); shadow.className = 'flip-shadow';
    layer.append(...(under ? [under] : []), shadow, leaf);
    await Promise.all([front.ready, back.ready, under?.ready].filter(Boolean));
    cover.remove();
    const a0 = dir > 0 ? 0 : -180, a1 = dir > 0 ? -180 : 0, ms = 560 * (window.__flipSlow || 1);
    await new Promise(res => {
      const t0 = performance.now();
      const step = now => {
        const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const a = a0 + (a1 - a0) * e, rad = a * Math.PI / 180;
        leaf.style.transform = `rotateY(${a}deg)`;
        const k = Math.abs(Math.sin(rad));
        leaf.style.setProperty('--shade', (k * 0.45).toFixed(3));
        // yaprağın kenarının düştüğü yerde gölge
        const edge = spineX + leafW * Math.cos(rad);
        Object.assign(shadow.style, { left: `${Math.min(edge, spineX + leafW) - (a < -90 ? 0 : 0)}px`, opacity: (k * 0.9).toFixed(3) });
        shadow.classList.toggle('rev', a < -90);
        if (under && dir > 0 && a < -90) under.style.visibility = 'hidden';
        if (under && dir < 0 && two && a > -90) under.style.visibility = 'hidden';
        if (t < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    layer.remove();
  }

  // Görünen sayfayı tuvale çiz (kelime kelime, kitabın kendi yazı tipiyle; resimler dahil)
  function rasterize() {
    const cap = capture();
    const src = stage.querySelector('iframe');
    const d = src?.contentDocument, win = src?.contentWindow;
    if (!cap || !d?.body) return null;
    const W = Math.round(cap.box.w), H = Math.round(cap.box.h), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const c = d.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const x = c.getContext('2d'); x.scale(dpr, dpr);
    x.fillStyle = win.getComputedStyle(d.body).backgroundColor || THEMES[rs().theme].bg;
    if (/rgba\(0, 0, 0, 0\)|transparent/.test(x.fillStyle)) x.fillStyle = THEMES[rs().theme].bg;
    x.fillRect(0, 0, W, H);
    const ox = cap.fx, oy = cap.fy;
    const vis = q => q.width > 0 && q.right + ox > 0 && q.left + ox < W && q.bottom + oy > 0 && q.top + oy < H;
    for (const img of [...d.images, ...d.querySelectorAll('image')]) {
      try {
        const q = img.getBoundingClientRect(); if (!vis(q)) continue;
        if (img.tagName.toLowerCase() === 'image') { const href = img.getAttribute('href') || img.getAttributeNS('http://www.w3.org/1999/xlink', 'href'); const im = new Image(); im.src = href; if (im.complete) x.drawImage(im, q.left + ox, q.top + oy, q.width, q.height); }
        else if (img.complete) x.drawImage(img, q.left + ox, q.top + oy, q.width, q.height);
      } catch { /* yok */ }
    }
    const rg = d.createRange(), wk = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT);
    let n;
    const fontOf = cs => `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    while ((n = wk.nextNode())) {
      const t = n.nodeValue; if (!t || !t.trim()) continue;
      rg.selectNodeContents(n);
      let any = false; for (const q of rg.getClientRects()) if (vis(q)) { any = true; break; }
      if (!any) continue;
      const cs = win.getComputedStyle(n.parentElement);
      if (cs.visibility === 'hidden') continue;
      x.font = fontOf(cs); x.fillStyle = cs.color; x.textBaseline = 'alphabetic';
      const mt = x.measureText('Hgİ'), asc = mt.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.8, desc = mt.fontBoundingBoxDescent || parseFloat(cs.fontSize) * 0.22;
      const draw = (w, q) => x.fillText(w, q.left + ox, q.top + oy + (q.height - (asc + desc)) / 2 + asc);
      const re = /\S+/g; let m;
      while ((m = re.exec(t))) {
        rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
        const qs = rg.getClientRects();
        if (qs.length === 1) { if (vis(qs[0])) draw(m[0], qs[0]); }
        else for (let k = 0; k < m[0].length; k++) { rg.setStart(n, m.index + k); rg.setEnd(n, m.index + k + 1); const q = rg.getBoundingClientRect(); if (vis(q)) draw(m[0][k], q); }
      }
    }
    return { canvas: c, cap };
  }

  // ---- Kıvırarak çevirme (tek sayfa): parmak takip eder ----
  let curl = null, curlReady = null, curlBusy = false, pend = null;
  const curlOk = () => flipOn();
  function curlBegin(dir, y) {
    if (!curlOk() || curlBusy || turning || flipping) return false;
    curlBusy = true;
    curlReady = (async () => {
      const A = rasterize();
      if (!A) return false;
      const layer = flipLayer(A.cap);
      Object.assign(A.canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
      layer.appendChild(A.canvas);
      const rect = layer.getBoundingClientRect();
      try { await turnRaw(dir); } catch { /* yok */ }
      const B = rasterize();
      if (!B) { layer.remove(); return false; }
      const { createCurl, createSpreadCurl } = await import('../pagecurl.js');
      const cy = y == null ? rect.height * 0.92 : (y - rect.top > rect.height / 2 ? rect.height : 0);
      if (spreadNow) {
        // açılımı ikiye böl (sol/sağ sayfa)
        const halfOf = (cv, side) => { const h = document.createElement('canvas'); h.width = Math.floor(cv.width / 2); h.height = cv.height; h.getContext('2d').drawImage(cv, side ? cv.width - h.width : 0, 0, h.width, h.height, 0, 0, h.width, h.height); return h; };
        curl = createSpreadCurl({ L: halfOf(A.canvas, 0), R: halfOf(A.canvas, 1), nL: halfOf(B.canvas, 0), nR: halfOf(B.canvas, 1), rect, dir, cornerY: cy, host: stage.parentElement });
      } else {
        curl = createCurl({ top: dir > 0 ? A.canvas : B.canvas, bottom: dir > 0 ? B.canvas : A.canvas, rect, mode: dir > 0 ? 'fwd' : 'back', cornerY: cy, host: stage.parentElement });
      }
      curl.dir = dir;
      layer.remove();
      if (pend) curl.move(pend[0], pend[1]);
      return true;
    })().catch(() => false);
    return true;
  }
  function curlMove(dx, dy) { if (curl) curl.move(dx, dy); else pend = [dx, dy]; }
  async function curlEnd(dx, dt) {
    const ok = await curlReady;
    if (!ok || !curl) { curl = null; pend = null; curlBusy = false; stage.querySelectorAll('.flip-wrap').forEach(x => x.remove()); return; }
    const c = curl, fast = dt < 300 && Math.abs(dx) > 30;
    const complete = (await import('../pagecurl.js')).shouldComplete(c, dx, fast);
    await c.finish(complete);
    if (!complete) { try { await turnRaw(-c.dir); } catch { /* yok */ } }
    c.destroy(); curl = null; pend = null; curlBusy = false;
  }
  async function curlAuto(dir) {
    if (!curlBegin(dir, null)) return false;
    const ok = await curlReady;
    if (!ok || !curl) { curl = null; curlBusy = false; stage.querySelectorAll('.flip-wrap').forEach(x => x.remove()); return true; }
    await curl.auto(); curl.destroy(); curl = null; pend = null; curlBusy = false;
    return true;
  }

  let flipping = false;
  async function turn(dir) {
    if (turning || flipping || curlBusy) return;
    if (curlOk()) { if (await curlAuto(dir)) return; }
    if (flipOn()) {
      flipping = true;
      try { await flipTurn(dir, () => turnRaw(dir)); } catch (e) { console.warn('çevirme efekti', e); stage.querySelectorAll('.flip-wrap').forEach(x => x.remove()); }
      finally { flipping = false; }
      return;
    }
    return turnRaw(dir);
  }
  async function turnRaw(dir) {
    if (turning) return;
    turning = true;
    const before = last?.start?.cfi;
    try {
      // Konum bildirimi (relocated) sayfa çevrildikten biraz sonra gelir; onu bekle.
      const moved = new Promise(res => { const h = () => { rendition.off('relocated', h); res(true); }; rendition.on('relocated', h); setTimeout(() => { rendition.off('relocated', h); res(false); }, 1500); });
      try { await within(dir > 0 ? rendition.next() : rendition.prev(), 2500); } catch (e) { console.warn('sayfa çevirme', e); }
      await moved;
      if (last?.start?.cfi === before && !(dir > 0 ? last?.atEnd : last?.atStart)) {
        const cur = last?.start?.index ?? rendition.location?.start?.index;
        const target = cur == null ? null : items[cur + dir];
        if (target) {
          try { await within(rendition.display(target.href), 4000); }
          catch (e) { toast(`⚠️ ${cur + dir + 1}. bölüm açılamadı: ${e?.message || e}`); }
        }
        // Hiçbir şekilde ilerlenemiyorsa (bazı iPhone/EPUB birleşimleri) kaydırma moduna geç
        if (last?.start?.cfi === before && !scroll && ++stuck >= 2) onStuck?.();
      } else stuck = 0;
    } finally { turning = false; }
  }
  const nav = await eb.loaded.navigation;
  const flat = [];
  (function walk(items, depth) { for (const it of items || []) { flat.push({ label: (it.label || '').trim(), href: it.href, depth }); walk(it.subitems, depth + 1); } })(nav.toc, 0);
  const chapterOf = href => {
    const base = (href || '').split('#')[0];
    let found = null;
    for (const t of flat) if (t.href.split('#')[0].endsWith(base) || base.endsWith(t.href.split('#')[0])) { found = t; break; }
    return found?.label || '';
  };

  function report(loc) {
    if (!loc?.start) return;
    last = loc;
    const percent = loc.atEnd ? 100 : locationsReady ? eb.locations.percentageFromCfi(loc.start.cfi) * 100 : null;
    const d = loc.start.displayed || {};
    onLocation({
      loc: loc.start.cfi,
      percent: percent ?? book.progress?.percent ?? null,
      chapter: chapterOf(loc.start.href),
      label: d.total ? `Bölümde ${d.page}/${d.total}. sayfa` : '',
      atEnd: !!loc.atEnd,
    });
  }
  rendition.on('relocated', report);
  // iPhone: sayfa çevrilince (özellikle sesli kitap çalarken) kitap çerçevesi bazen yeniden çizilmiyor;
  // konum değişince çerçeveyi zorla yeniden çizdir.
  rendition.on('relocated', () => {
    const c = stage.querySelector('.epub-container');
    if (!c) return;
    requestAnimationFrame(() => {
      c.style.opacity = '0.999'; void c.offsetHeight;
      requestAnimationFrame(() => { c.style.opacity = ''; });
    });
  });

  rendition.on('keyup', e => { if (e.key === 'ArrowRight') turn(1); if (e.key === 'ArrowLeft') turn(-1); });

  try { await rendition.display(start || undefined); } catch { await rendition.display(); }
  // Vurgular (kitabın üstüne çizilir; her bölüm açıldığında epub.js yeniden çizer)
  const drawHl = h => { try { rendition.annotations.highlight(h.cfi, { id: h.id }, () => {}, 'kj-hl', { fill: HL_COLORS[h.color] || HL_COLORS.yellow, 'fill-opacity': '0.38', 'mix-blend-mode': 'multiply' }); } catch { /* yok */ } };
  (book.highlights || []).forEach(drawHl);

  // Yüzde için konum haritası (ilk açışta hesaplanır, sonra hatırlanır)
  const cached = await db.getMeta(locKey);
  const ready = () => { locationsReady = true; if (last) report(last); };
  if (cached) { eb.locations.load(cached); ready(); }
  else {
    setTimeout(() => { try { eb.locations.generate(1200).then(() => { db.putMeta(locKey, eb.locations.save()); ready(); }).catch(() => {}); } catch { /* okuyucu kapandı */ } }, 300);
  }

  return {
    next: () => turn(1),
    prev: () => turn(-1),
    curlBegin, curlMove, curlEnd,
    goto: loc => rendition.display(loc),
    gotoToc: t => rendition.display(t.href),
    toc: async () => flat,
    rangeMax: () => 1000,
    rangeValue: () => (locationsReady && last ? Math.round(eb.locations.percentageFromCfi(last.start.cfi) * 1000) : 0),
    previewLabel: v => `%${Math.floor(v / 10)}`,
    gotoRange: async v => {
      if (!locationsReady) { toast('Konum haritası hazırlanıyor, birazdan tekrar dene'); return; }
      await rendition.display(eb.locations.cfiFromPercentage(v / 1000));
      // En sona çekildiyse (yazı boyutu değişmiş olabilir) gerçekten son sayfaya kadar git
      if (v >= 1000) for (let i = 0; i < 80 && !last?.atEnd; i++) await rendition.next();
    },
    // Seçili metnin konumu (vurgu için) ve seçimi temizleme
    selection: () => {
      for (const c of rendition.getContents()) {
        const sel = c.document?.getSelection?.();
        if (sel && String(sel).trim() && sel.rangeCount) {
          try { return { cfi: c.cfiFromRange(sel.getRangeAt(0)), text: String(sel), clear: () => sel.removeAllRanges() }; } catch { /* yok */ }
        }
      }
      return null;
    },
    highlight: drawHl,
    unhighlight: cfi => { try { rendition.annotations.remove(cfi, 'highlight'); } catch { /* yok */ } },
    isBookmarked: bms => {
      if (!last) return null;
      const CFI = new ePub.CFI();
      return bms.find(b => { try { return CFI.compare(b.loc, last.start.cfi) >= 0 && CFI.compare(b.loc, last.end.cfi) <= 0; } catch { return b.loc === last.start.cfi; } }) || null;
    },
    applyStyle,
    destroy: () => { window.removeEventListener('resize', onSpreadResize); try { rendition.destroy(); eb.destroy(); } catch { /* yok */ } },
  };
}

// =====================================================================
// PDF
// =====================================================================
// PDF'te sözlük: kelimenin üstüne basılı tut (fareyle çift tık) → altındaki kelime çevrilir.
// PDF'in metin katmanından kelime bulunur; taranmış (yalnız resim) sayfalarda metin olmadığından çalışmaz.
// PDF: ekranda en çok görünen sayfanın (iki sayfa açıksa ikisinin) metni
async function pdfPageText(stage) {
  const P = stage.__pdf; if (!P) throw new Error('PDF hazır değil');
  const sr = stage.getBoundingClientRect();
  const vis = [...stage.querySelectorAll('canvas[data-n]')].map(c => { const r = c.getBoundingClientRect(); return { n: Number(c.dataset.n), a: Math.max(0, Math.min(r.bottom, sr.bottom) - Math.max(r.top, sr.top)) * Math.max(0, Math.min(r.right, sr.right) - Math.max(r.left, sr.left)) }; })
    .filter(x => x.a > 0).sort((a, b) => b.a - a.a);
  const ns = [...new Set(vis.slice(0, 2).map(x => x.n))].sort((a, b) => a - b);
  if (!ns.length) throw new Error('Sayfa bulunamadı');
  const parts = [];
  for (const n of ns) {
    const tc = await (await P.doc.getPage(n)).getTextContent();
    let line = '', lastY = null, txt = '';
    for (const it of tc.items) {
      const y = it.transform?.[5];
      if (lastY != null && Math.abs(y - lastY) > 1) { txt += line.trim() + '\n'; line = ''; }
      line += it.str; lastY = y;
      if (it.hasEOL) { txt += line.trim() + '\n'; line = ''; lastY = null; }
    }
    txt += line.trim();
    // satır sonlarını birleştir; boş satır / kısa satır sonu paragraf sayılır
    const lines = txt.split('\n').map(s => s.trim()).filter(Boolean);
    let para = '', out = [];
    lines.forEach((l, i) => { para = /\p{L}-$/u.test(para) ? para.slice(0, -1) + l : (para ? para + ' ' : '') + l; if (/[.!?…"”]$/.test(l) && (i === lines.length - 1 || l.length < (lines[i - 1]?.length || 0) * 0.8)) { out.push(para); para = ''; } });
    if (para) out.push(para);
    parts.push(out.join('\n'));
  }
  return { text: parts.join('\n'), label: ns.length > 1 ? `Sayfa ${ns[0]}–${ns[1]}` : `Sayfa ${ns[0]}` };
}

function pdfWordLookup(stage, doc, pdfjs, lang, book) {
  const tcCache = new Map();
  const WORDC = /[\p{L}\p{N}'’\-]/u;
  async function wordAt(x, y) {
    const cv = document.elementsFromPoint(x, y).find(e => e.tagName === 'CANVAS' && e.dataset.n && stage.contains(e));
    if (!cv) return null;
    const n = Number(cv.dataset.n), page = await doc.getPage(n), vp = page.getViewport({ scale: 1 }), r = cv.getBoundingClientRect();
    const px = (x - r.left) / r.width * vp.width, py = (y - r.top) / r.height * vp.height;
    if (!tcCache.has(n)) tcCache.set(n, page.getTextContent());
    const tc = await tcCache.get(n);
    if (!tc.items.some(it => (it.str || '').trim())) return { none: true };
    let best = null, bd = 1e9;
    for (const it of tc.items) {
      const str = it.str || ''; if (!str.trim()) continue;
      const t = pdfjs.Util.transform(vp.transform, it.transform), h = Math.hypot(t[2], t[3]) || 10, w = (it.width || 0) * vp.scale;
      const x0 = t[4], yb = t[5], inY = py >= yb - h * 1.05 && py <= yb + h * 0.3;
      if (!inY) continue;
      const dx = px < x0 ? x0 - px : px > x0 + w ? px - x0 - w : 0;
      if (dx < bd) { bd = dx; best = { str, x0, w }; }
    }
    if (!best || bd > 12) return null;
    let i = Math.max(0, Math.min(best.str.length - 1, Math.floor((px - best.x0) / Math.max(1, best.w) * best.str.length)));
    if (!WORDC.test(best.str[i])) { const k = [1, -1, 2, -2].find(d => WORDC.test(best.str[i + d] || '')); if (k == null) return null; i += k; }
    let s0 = i, e0 = i; while (s0 > 0 && WORDC.test(best.str[s0 - 1])) s0--; while (e0 < best.str.length && WORDC.test(best.str[e0])) e0++;
    return { word: best.str.slice(s0, e0), ctx: best.str.trim() };
  }
  let timer = null, start = null, fired = false;
  const go = async (x, y) => {
    fired = true; navigator.vibrate?.(10);
    const res = await wordAt(x, y).catch(() => null);
    if (res?.none) toast('Bu sayfada metin yok (taranmış PDF); sözlük kullanılamıyor.');
    else if (res?.word) openTranslate(res.word, { lang: lang(), onSave: e => addWord(book, { ...e, ctx: res.ctx }), isSaved: w => !!findWord(book, w) });
  };
  stage.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { clearTimeout(timer); return; }
    const t = e.touches[0]; start = { x: t.clientX, y: t.clientY }; fired = false;
    clearTimeout(timer); timer = setTimeout(() => go(start.x, start.y), 550);
  }, { passive: true, capture: true });
  stage.addEventListener('touchmove', e => { const t = e.touches[0]; if (start && Math.hypot(t.clientX - start.x, t.clientY - start.y) > 10) clearTimeout(timer); }, { passive: true, capture: true });
  stage.addEventListener('touchend', e => { clearTimeout(timer); if (fired) { e.preventDefault(); e.stopPropagation(); } }, { capture: true });
  stage.addEventListener('click', e => { if (fired) { fired = false; e.stopPropagation(); e.preventDefault(); } }, true);
  stage.addEventListener('dblclick', e => { e.preventDefault(); go(e.clientX, e.clientY); });
  stage.addEventListener('contextmenu', e => { if (e.target.tagName === 'CANVAS') e.preventDefault(); });
}

async function openPdf(stage, blob, book, { onLocation, onTap, start, onActivity }) {
  const base = new URL('../../vendor/pdfjs/', import.meta.url).href;
  const pdfjs = await import('../../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
  const T = { start: performance.now() };
  const ab = await blob.arrayBuffer();
  T.read = performance.now() - T.start;
  // pdf.js veriyi kendi işçisine taşır; hızlı yol için ayrı bir kopya tutulur
  const docP = pdfjs.getDocument({ data: new Uint8Array(ab.slice(0)), isEvalSupported: false, standardFontDataUrl: base + 'standard_fonts/' }).promise;
  const t1 = performance.now();
  const fastP = import('../pdffast.js').then(m => m.openFast(blob, new Uint8Array(ab))).then(f => { T.index = performance.now() - t1; return f; }).catch(e => { T.indexErr = String(e?.message || e).slice(0, 40); return null; });
  docP.then(() => { T.doc = performance.now() - t1; }).catch(() => {});
  const [doc, fastDoc] = await Promise.all([docP, fastP]);
  const pages = doc.numPages;
  stage.__pdf = { doc, pdfjs };
  pdfWordLookup(stage, doc, pdfjs, () => book.file?.lang, book);
  // Taranmış sayfalar: JPEG doğrudan tarayıcının çözücüsüyle (pdf.js Safari'de JPEG'i çok yavaş çözer)
  const fast = fastDoc && fastDoc.pages.length === pages ? fastDoc : null;
  const { drawFast } = fast ? await import('../pdffast.js') : {};
  const slowMs = [];
  const paint = async (page, canvas, vp) => {
    const n = page.pageNumber;
    const tp = performance.now();
    const done = (kind) => { const ms = performance.now() - tp; if (T.first == null) T.first = ms + (tp - T.start); T.last = { kind, ms }; };
    if (fast) { try { if (await drawFast(fast, n, canvas, vp.transform)) { done('hızlı'); return null; } } catch (e) { T.fastErr = String(e?.message || e).slice(0, 40); } }
    // Yavaş sayfalar (JBIG2, JPEG 2000 vb.): bir kez çizilince cihazda saklanır, sonraki açılışta anında gelir
    const key = book.file?.key ? `pdfpg:${book.file.key}:${n}:${canvas.width}x${canvas.height}` : null;
    if (key) {
      try {
        const hit = await db.getMeta(key);
        if (hit instanceof Blob) {
          const bmp = await createImageBitmap(hit);
          canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height); bmp.close?.();
          done('saklanan'); return null;
        }
      } catch { /* yeniden çiz */ }
    }
    const t0 = performance.now();
    const task = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp });
    task.promise.then(() => {
      const ms = performance.now() - t0;
      done('pdf.js');
      slowMs.push(ms); if (slowMs.length > 20) slowMs.shift();
      if (key && ms > 150) pageCachePut(key, canvas);
    }).catch(() => {});
    return task;
  };
  const info = () => ({ ...(fast ? fast.stats : { fast: 0, slow: 0, why: {}, noIndex: true }), ms: slowMs.length ? Math.round(slowMs.reduce((a, b) => a + b, 0) / slowMs.length) : null, T: { ...T } });
  if ((rs().pdfFlow || 'paged') === 'paged') return { ...(await openPdfPaged(stage, doc, pages, { onLocation, onTap, start, onActivity, paint })), pdfInfo: info };
  const first = (await doc.getPage(1)).getViewport({ scale: 1 });

  stage.innerHTML = `<div class="pdf-inner" id="pdf-inner">${Array.from({ length: pages }, (_, i) => `<div class="pdf-page" data-n="${i + 1}" style="aspect-ratio:${first.width}/${first.height}"><span class="pdf-num">${i + 1}</span></div>`).join('')}</div>`;
  const inner = stage.firstElementChild;
  const pageEls = [...inner.children];
  const rendered = new Map(); // n → { canvas, task }

  function applyStyle() {
    inner.style.width = `${rs().pdfZoom * 100}%`;
    const cur = current;
    for (const n of [...rendered.keys()]) release(n);
    requestAnimationFrame(() => { goto(cur, true); pageEls.forEach(el => { io.unobserve(el); io.observe(el); }); });
  }

  async function render(n) {
    if (rendered.has(n)) return;
    const el = pageEls[n - 1];
    const entry = { canvas: null, task: null };
    rendered.set(n, entry);
    const page = await doc.getPage(n);
    if (rendered.get(n) !== entry) return;
    const vp1 = page.getViewport({ scale: 1 });
    el.style.aspectRatio = `${vp1.width}/${vp1.height}`;
    const cssW = el.clientWidth || stage.clientWidth;
    let scale = (cssW / vp1.width) * Math.min(window.devicePixelRatio || 1, 2);
    const maxPixels = 4.5e6; // iPhone'da bellek sınırı
    if (vp1.width * vp1.height * scale * scale > maxPixels) scale = Math.sqrt(maxPixels / (vp1.width * vp1.height));
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas'); canvas.dataset.n = n;
    canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
    entry.canvas = canvas;
    try {
      const task = await paint(page, canvas, vp);
      if (task) { entry.task = task; await task.promise; }
    } catch { return; }
    if (rendered.get(n) === entry) el.appendChild(canvas);
  }
  function release(n) {
    const e = rendered.get(n);
    if (!e) return;
    try { e.task?.cancel(); } catch { /* yok */ }
    if (e.canvas) { e.canvas.remove(); e.canvas.width = e.canvas.height = 0; }
    rendered.delete(n);
  }

  const io = new IntersectionObserver(entries => {
    for (const en of entries) {
      const n = Number(en.target.dataset.n);
      if (en.isIntersecting) render(n); else release(n);
    }
  }, { root: stage, rootMargin: '120% 0px' });
  pageEls.forEach(el => io.observe(el));

  let current = 1, raf = 0;
  function detect() {
    raf = 0;
    const mid = stage.getBoundingClientRect().top + stage.clientHeight * 0.4;
    let n = current;
    for (const el of pageEls) { const r = el.getBoundingClientRect(); if (r.top <= mid && r.bottom >= mid) { n = Number(el.dataset.n); break; } }
    const atBottom = stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 4;
    if (atBottom) n = pages;
    current = n;
    onLocation({ loc: n, page: n, pages, percent: (n / pages) * 100, label: `Sayfa ${n} / ${pages}`, chapter: '', atEnd: n === pages });
  }
  stage.addEventListener('scroll', () => { onActivity(); if (!raf) raf = requestAnimationFrame(detect); }, { passive: true });
  stage.addEventListener('click', () => onTap());

  function goto(n, silent) {
    n = Math.max(1, Math.min(pages, Number(n) || 1));
    pageEls[n - 1].scrollIntoView({ block: 'start' });
    current = n;
    if (!silent) detect();
  }

  applyStyleInit();
  function applyStyleInit() { inner.style.width = `${rs().pdfZoom * 100}%`; }
  await new Promise(r => requestAnimationFrame(r));
  goto(start || 1);

  let outline = null;
  return {
    next: () => stage.scrollBy({ top: stage.clientHeight * 0.9, behavior: 'smooth' }),
    prev: () => stage.scrollBy({ top: -stage.clientHeight * 0.9, behavior: 'smooth' }),
    goto: loc => goto(loc),
    gotoToc: t => goto(t.page),
    toc: async () => (outline ||= await pdfOutline(doc)),
    rangeMax: () => pages,
    rangeValue: () => current,
    previewLabel: v => `Sayfa ${v} / ${pages}`,
    gotoRange: async v => goto(v),
    isBookmarked: bms => bms.find(b => Number(b.loc) === current) || null,
    applyStyle,
    pdfInfo: info,
    destroy: () => { io.disconnect(); for (const n of [...rendered.keys()]) release(n); doc.destroy(); },
  };
}

// DRM'li (mağazadan alınmış, şifreli) EPUB'ları baştan tanı: kapak açılır ama metin şifreli olduğu için okunamaz.
export async function checkEpub(buf) {
  let zip;
  try { zip = await window.JSZip.loadAsync(buf); } catch { throw new Error('Dosya geçerli bir EPUB değil (zip açılamadı)'); }
  const enc = zip.file('META-INF/encryption.xml');
  if (enc) {
    const xml = await enc.async('string');
    const algs = [...xml.matchAll(/Algorithm="([^"]+)"/g)].map(m => m[1]);
    const fontOnly = algs.every(a => /idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/.test(a));
    if (!fontOnly || zip.file('META-INF/rights.xml')) throw new Error('Bu EPUB DRM ile korumalı (şifreli). Kapak açılır ama metin okunamaz. DRM\'siz bir EPUB kopyası gerekiyor.');
  }
  return (await fixMissing(zip)) || buf;
}

// Okuma sırasında olup dosyası EPUB'da bulunmayan sayfalar (ör. Calibre'nin düşürdüğü titlepage.xhtml)
// okuyucuyu takabiliyor. Eksik sayfaları yerine koy: başlık sayfasıysa kapak resmi, değilse boş sayfa.
async function fixMissing(zip) {
  try {
    const container = await zip.file('META-INF/container.xml')?.async('string');
    const opfPath = container?.match(/full-path="([^"]+)"/)?.[1];
    const opf = opfPath && await zip.file(opfPath)?.async('string');
    if (!opf) return null;
    const dir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
    const attr = (tag, n) => tag.match(new RegExp(`\\s${n}\\s*=\\s*["']([^"']*)["']`))?.[1];
    const items = [...opf.matchAll(/<item\b[^>]*>/g)].map(m => ({ id: attr(m[0], 'id'), href: attr(m[0], 'href'), type: attr(m[0], 'media-type'), props: attr(m[0], 'properties') || '' }));
    const spine = [...opf.matchAll(/<itemref\b[^>]*>/g)].map(m => attr(m[0], 'idref'));
    const norm = h => { const out = []; for (const seg of (dir + decodeURIComponent(h || '')).split('/')) { if (seg === '..') out.pop(); else if (seg && seg !== '.') out.push(seg); } return out.join('/'); };
    const has = path => zip.file(path) || zip.file(encodeURI(path));
    const coverId = opf.match(/<meta\b[^>]*name=["']cover["'][^>]*content=["']([^"']+)["']/)?.[1] || opf.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*name=["']cover["']/)?.[1];
    const cover = items.find(i => /cover-image/.test(i.props)) || items.find(i => i.id === coverId && /^image\//.test(i.type || ''))
      || items.find(i => /^image\//.test(i.type || '') && /cover/i.test(i.href || ''));
    let fixed = 0;
    for (const id of spine) {
      const it = items.find(i => i.id === id);
      if (!it?.href || has(norm(it.href))) continue;
      const path = norm(it.href);
      let body = '';
      if (cover && /title|cover/i.test(it.id + it.href) && has(norm(cover.href))) {
        const from = path.split('/').slice(0, -1), to = norm(cover.href).split('/');
        let k = 0; while (k < from.length && from[k] === to[k]) k++;
        const rel = [...from.slice(k).map(() => '..'), ...to.slice(k)].join('/');
        body = `<div style="text-align:center;height:100%"><img src="${rel}" alt="" style="max-width:100%;max-height:100%"/></div>`;
      }
      zip.file(path, `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title></title></head><body>${body}</body></html>`);
      fixed++;
    }
    return fixed ? await zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' }) : null;
  } catch (e) { console.warn('EPUB onarımı', e); return null; }
}

// =====================================================================
// Bölünmüş ekran: orijinal metin ve çeviri aynı anda (telefonda üst/alt, yatayda ve tablette yan yana).
// Her bölmenin sayfası ve ilerlemesi ayrı; "Bölümü eşle" öbür bölmeyi aynı bölüme getirir.
// =====================================================================
const chapterNo = label => {
  const l = String(label || '').toLowerCase();
  const m = l.match(/(?:chapter|bölüm|bolum|kapitel|chapitre|capítulo|part|kısım)\s*(\d+)/) || l.match(/^\s*(\d+)\s*[.:\-–)]?\s*(?:bölüm|bolum)?/) || l.match(/(\d+)\.\s*(?:bölüm|bolum)/);
  return m ? Number(m[1]) : null;
};

function pdfInfoBlock(ctrl) {
  const i = ctrl.pdfInfo?.();
  if (!i) return '';
  if (!i.noIndex && !i.fast && !i.slow) i.why = {};
  const ms = i.ms != null && i.ms >= 100 ? ` · yavaş sayfa ortalama ${(i.ms / 1000).toFixed(1).replace('.', ',')} sn (bir kez çizilen sayfa saklanır)` : '';
  let t;
  if (i.noIndex) t = `⚡ Hızlı görüntü kullanılamıyor: dosyanın yapısı okunamadı${ms}.`;
  else if (!i.fast && !i.slow) t = '⚡ Hızlı görüntü: henüz sayfa çizilmedi.';
  else if (!i.slow) t = '⚡ Hızlı görüntü açık: sayfalar telefonun kendi resim çözücüsüyle açılıyor.';
  else if (!i.fast && Object.keys(i.why).every(w => w === 'metin' || w === 'çizim')) t = `⚡ Bu PDF metin tabanlı; hızlı görüntüye gerek yok${ms}.`;
  else {
    const why = Object.entries(i.why).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    t = `⚡ Hızlı görüntü: ${i.fast + i.slow} sayfanın ${i.fast} tanesinde${why ? ` · diğerleri: ${why}` : ''}${ms}.`;
  }
  const sec = v => (v == null ? '–' : `${(v / 1000).toFixed(2).replace('.', ',')} sn`);
  const T = i.T || {};
  const diag = `Ölçüm: dosya okuma ${sec(T.read)} · PDF hazırlık ${sec(T.doc)} · dizin ${T.indexErr ? `hata (${T.indexErr})` : sec(T.index)} · ilk sayfa ${sec(T.first)}${T.last ? ` · son sayfa ${sec(T.last.ms)} (${T.last.kind})` : ''}${T.fastErr ? ` · hızlı yol hatası: ${T.fastErr}` : ''}`;
  return `<p class="small muted" style="margin:0 0 10px">${t}<br><span style="font-size:11px">${esc(diag)}</span></p>`;
}

// Çizilmiş PDF sayfası önbelleği (en fazla 80 sayfa; en eskisi silinir)
async function pageCachePut(key, canvas) {
  try {
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) return;
    await db.putMeta(key, blob);
    const list = ((await db.getMeta('pdfpg:list')) || []).filter(k => k !== key);
    list.push(key);
    while (list.length > 80) await db.putMeta(list.shift(), null);
    await db.putMeta('pdfpg:list', list);
  } catch { /* yer yoksa önemli değil */ }
}

async function renderSplit(view, id) {
  const real = getBook(id);
  if (!real?.file?.key || !real?.file2?.key) { location.replace(`#/read/${encodeURIComponent(id)}`); return () => {}; }
  // Orijinal üstte/solda
  const order = real.file2.lang === 'orig' && real.file.lang !== 'orig' ? [2, 1] : [1, 2];
  const s = rs();
  const dir = s.splitDir || 'auto';
  view.innerHTML = `
    <div class="reader split${s.flow === 'scroll' ? ' scroll' : ''}" id="reader" data-rtheme="${s.theme}" data-dir="${dir}">
      <div class="sp-top">
        <button class="icon-btn" id="sp-close" aria-label="Kapat">${ICON.back}</button>
        <div class="r-title">${esc(displayTitle(real))}</div>
        <button class="mini-btn" id="sp-sync" title="Öbür tarafı aynı bölüme getir">🔗 Bölümü eşle</button>
        <button class="icon-btn" id="sp-dir" aria-label="Bölme yönü" title="Üst-alt / yan yana">${dir === 'cols' ? '◫' : dir === 'rows' ? '⬒' : '⊞'}</button>
        <button class="icon-btn" id="sp-set" aria-label="Görünüm" style="font-weight:700;font-family:var(--serif)">Aa</button>
      </div>
      <div class="sp-panes">
        ${order.map((sl, i) => `<div class="sp-pane ${slotFile(real, sl).type}" data-i="${i}">
          <div class="sp-stage" id="sp-stage-${i}"></div>
          ${slotFile(real, sl).type === 'epub' && s.flow !== 'scroll' ? `<div class="sp-tap sp-tap-l" data-i="${i}" data-dir="-1"></div><div class="sp-tap sp-tap-r" data-i="${i}" data-dir="1"></div>` : ''}
          <div class="sp-status"><b>${esc(langLabel(slotFile(real, sl)))}</b><span class="sp-chap" id="sp-chap-${i}"></span><span id="sp-pct-${i}"></span></div>
          <div class="r-loading" id="sp-load-${i}">Açılıyor…</div>
        </div>`).join('')}
      </div>
    </div>`;
  const root = $('#reader', view);

  // Okuma süresi ve durum
  let lastActivity = Date.now();
  const activity = () => { lastActivity = Date.now(); };
  const tick = setInterval(() => {
    if (document.visibilityState === 'visible' && Date.now() - lastActivity < 5 * 60 * 1000) addReadingTime(real, 10);
  }, 10000);
  if (real.status !== 'Okunuyor' && real.status !== 'Okundu') { real.status = 'Okunuyor'; await saveBook(real); }

  let saveT = null;
  const persist = () => db.putBook(real);
  const stops = [];
  const panes = await Promise.all(order.map(async (sl, i) => {
    const book = slotBook(real, sl);
    const pane = { slot: sl, book, last: null, ctrl: null, i };
    const blob = await getFileBlob(book);
    if (!blob) { $(`#sp-load-${i}`, root).innerHTML = `📄 ${esc(langLabel(book.file))} dosyası bu cihazda yok.<br><span class="small">Kitap sayfasından yeniden ekleyebilirsin.</span>`; return pane; }
    const onLocation = p => {
      activity();
      pane.last = p;
      book.progress = { ...p, updatedAt: Date.now() };
      $(`#sp-chap-${i}`, root).textContent = p.chapter || p.label || '';
      $(`#sp-pct-${i}`, root).textContent = p.percent != null ? `%${Math.floor(p.percent)}` : '';
      clearTimeout(saveT); saveT = setTimeout(persist, 1500);
    };
    try {
      const stage = $(`#sp-stage-${i}`, root);
      pane.ctrl = book.file.type === 'epub'
        ? await openEpub(stage, blob, book, { onLocation, onTap: () => {}, start: book.progress?.loc, onStuck: () => toast('Sayfa çevrilemedi: Aa → "Kaydırarak oku"yu dene') })
        : await openPdf(stage, blob, book, { onLocation, onTap: () => {}, start: book.progress?.loc, onActivity: activity });
      $(`#sp-load-${i}`, root).remove();
      if (book.file.type === 'epub') stops.push(watchSelection(stage, root, { lang: () => book.file.lang, onSave: e => addWord(book, e), isSaved: w => !!findWord(book, w),
        onHighlight: async opts => { const h = await newHighlight(book, pane.ctrl, opts); if (h) toast(h.note ? '📝 Not eklendi' : '🖍 Vurgulandı'); return !!h; } }));
    } catch (e) {
      $(`#sp-load-${i}`, root).innerHTML = `⚠️ Açılamadı<br><span class="small">${esc(e.message || '')}</span>`;
    }
    return pane;
  }));

  // Bölme başına dokunma: sol kenar geri, sağ kenar ileri, kaydırma da çevirir
  $$('.sp-tap', root).forEach(layer => {
    const pane = panes[Number(layer.dataset.i)];
    let t0 = null, swiped = false;
    const go = d => { activity(); if (pane.ctrl) (d > 0 ? pane.ctrl.next() : pane.ctrl.prev()); };
    layer.addEventListener('touchstart', e => { const t = e.changedTouches[0]; t0 = { x: t.clientX, y: t.clientY }; swiped = false; }, { passive: true });
    layer.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    layer.addEventListener('touchend', e => {
      if (!t0) return;
      const t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y;
      t0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { swiped = true; go(dx < 0 ? 1 : -1); }
      else if (Math.abs(dy) > 50) { swiped = true; go(dy < 0 ? 1 : -1); }
    });
    layer.addEventListener('click', e => {
      if (swiped) { swiped = false; return; }
      go(Number(layer.dataset.dir));
    });
    let wheelAt = 0;
    layer.addEventListener('wheel', e => {
      e.preventDefault();
      if (Date.now() - wheelAt < 450 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 8) return;
      wheelAt = Date.now(); go((e.deltaY || e.deltaX) > 0 ? 1 : -1);
    }, { passive: false });
  });

  // Bölümü eşle: en son okunan bölmenin bölümünü öbürüne uygula
  let active = 0;
  $$('.sp-pane', root).forEach(el => el.addEventListener('pointerdown', () => { active = Number(el.dataset.i); }, true));
  async function syncChapter() {
    const from = panes[active], to = panes[1 - active];
    if (!from?.ctrl || !to?.ctrl || !from.last) { toast('Önce bir tarafta biraz oku'); return; }
    const [ta, tb] = await Promise.all([from.ctrl.toc(), to.ctrl.toc()]);
    const label = from.last.chapter || '';
    const n = chapterNo(label);
    let target = null;
    if (n != null) target = tb.find(t => chapterNo(t.label) === n);
    if (!target) {
      // Numara yoksa içindekilerdeki sırasına göre (ön sayfalar farklı olabilir: sondan hizala)
      const ia = ta.findIndex(t => t.label === label);
      if (ia >= 0 && ta.length && tb.length) target = tb[Math.max(0, Math.min(tb.length - 1, ia - (ta.length - tb.length)))];
    }
    if (target && to.last?.chapter === target.label) { toast('Öbür taraf zaten aynı bölümde'); return; }
    if (target) { await to.ctrl.gotoToc(target); toast(`🔗 ${target.label}`); return; }
    // İçindekiler yoksa: yüzdeye göre
    if (from.last.percent != null) {
      const v = to.book.file.type === 'pdf' ? Math.max(1, Math.round((from.last.percent / 100) * to.ctrl.rangeMax())) : Math.round(from.last.percent * 10);
      await to.ctrl.gotoRange(v);
      toast(`🔗 %${Math.floor(from.last.percent)} konumuna getirildi`);
    } else toast('Eşlenecek bölüm bulunamadı');
  }
  $('#sp-sync', root).addEventListener('click', syncChapter);

  $('#sp-dir', root).addEventListener('click', () => {
    const next = { auto: 'rows', rows: 'cols', cols: 'auto' }[rs().splitDir || 'auto'];
    rs().splitDir = next; saveSettings();
    toast(next === 'rows' ? '⬒ Üst-alt' : next === 'cols' ? '◫ Yan yana' : '⊞ Otomatik (dik: üst-alt, yatay: yan yana)');
    location.replace(`#/read/${encodeURIComponent(id)}?split=1&m=${Date.now()}`);
  });
  $('#sp-set', root).addEventListener('click', () => {
    const st = rs();
    sheet({
      title: 'Görünüm',
      body: `<div class="f-block"><h3>Arka plan</h3><div class="r-themes">${Object.entries(THEMES).map(([k, t]) => `<button data-th="${k}" class="${st.theme === k ? 'on' : ''}" style="background:${t.bg};color:${t.fg}">${t.label}</button>`).join('')}</div></div>
        <div class="f-block"><h3>Yazı boyutu</h3><div class="range-row"><button class="btn" data-fs="-10">A−</button><b id="fs-val" style="flex:1;text-align:center">%${st.fontSize}</b><button class="btn" data-fs="10">A+</button></div></div>
        <div class="f-block"><h3>Okuma düzeni</h3><div class="chip-wrap"><button class="chip ${st.flow !== 'scroll' ? 'on' : ''}" data-flow="paged">📖 Sayfa sayfa</button><button class="chip ${st.flow === 'scroll' ? 'on' : ''}" data-flow="scroll">📜 Kaydırarak oku</button></div></div>
        ${typoBlocks(st)}
        <div class="f-block"><button class="btn block" id="sp-exit">Tek ekrana dön</button></div>`,
      onMount: (el, close) => {
        $$('[data-th]', el).forEach(b => b.addEventListener('click', () => {
          st.theme = b.dataset.th; root.dataset.rtheme = st.theme; panes.forEach(p => p.ctrl?.applyStyle());
          $$('[data-th]', el).forEach(x => x.classList.toggle('on', x === b)); saveSettings();
        }));
        $$('[data-fs]', el).forEach(b => b.addEventListener('click', () => {
          st.fontSize = Math.max(70, Math.min(200, st.fontSize + Number(b.dataset.fs)));
          $('#fs-val', el).textContent = `%${st.fontSize}`; panes.forEach(p => p.book.file.type === 'epub' && p.ctrl?.applyStyle()); saveSettings();
        }));
        wireTypo(el, st, () => panes.forEach(p => p.book.file.type === 'epub' && p.ctrl?.applyStyle()));
        $$('[data-flow]', el).forEach(b => b.addEventListener('click', () => {
          close();
          if ((st.flow || 'paged') === b.dataset.flow) return;
          st.flow = b.dataset.flow; saveSettings();
          location.replace(`#/read/${encodeURIComponent(id)}?split=1&m=${Date.now()}`);
        }));
        $('#sp-exit', el).addEventListener('click', () => { close(); location.replace(`#/read/${encodeURIComponent(id)}${panes[active]?.slot === 2 ? '?f=2' : ''}`); });
      },
    });
  });
  $('#sp-close', root).addEventListener('click', () => closeReader(id));
  const onHide = () => { if (document.visibilityState === 'hidden') { saveBook(real); saveSettings(); } };
  document.addEventListener('visibilitychange', onHide);

  return async () => {
    stops.forEach(f => f());
    clearInterval(tick); clearTimeout(saveT);
    document.removeEventListener('visibilitychange', onHide);
    panes.forEach(p => { try { p.ctrl?.destroy(); } catch { /* yok */ } });
    await saveBook(real);
    await saveSettings();
  };
}

// Okuyucudan kitap sayfasına dönüş: kitap sayfasından gelindiyse geçmişte geri git
// (yoksa kitap sayfasındaki "geri" tekrar okuyucuya döner).
function closeReader(id) {
  const prev = window.__lastNonRead || '';
  if (prev === '#/hall' || prev === '#/shelf') {
    if ((window.__navCount || 0) > 1) history.back(); else location.replace(prev);
    return;
  }
  const target = `#/book/${encodeURIComponent(id)}`;
  if (window.__lastNonRead === target && (window.__navCount || 0) > 1) history.back();
  else location.replace(target);
}

// Kaydırma modunda menü: geri (yukarı) kaydırınca açılır, okumaya devam edince (aşağı) kapanır.
function watchScrollChrome(stage, toggleChrome, isOpen) {
  let box = null, lastTop = 0, acc = 0;
  const onScroll = () => {
    const top = box.scrollTop, d = top - lastTop;
    lastTop = top;
    acc = Math.sign(d) === Math.sign(acc) ? acc + d : d;
    if (acc < -60 && !isOpen()) { toggleChrome(true); acc = 0; }
    else if (acc > 120 && isOpen()) { toggleChrome(false); acc = 0; }
  };
  const attach = () => {
    box = stage.querySelector('.epub-container');
    if (!box) { setTimeout(attach, 300); return; }
    lastTop = box.scrollTop;
    box.addEventListener('scroll', onScroll, { passive: true });
  };
  attach();
}

// PDF içindekiler
async function pdfOutline(doc) {
  const outline = [];
  const items = await doc.getOutline().catch(() => null);
  async function walk(list, depth) {
    for (const it of list || []) {
      let page = null;
      try {
        const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest;
        if (dest?.[0]) page = (typeof dest[0] === 'number' ? dest[0] : await doc.getPageIndex(dest[0])) + 1;
      } catch { /* yok */ }
      if (page) outline.push({ label: it.title, page, depth });
      await walk(it.items, depth + 1);
    }
  }
  await walk(items, 0);
  return outline;
}

// PDF sayfa sayfa: ekrana sığan tek sayfa; kenara dokun ya da yana kaydır → sayfa çevir, ortaya dokun → menü.
// Sonraki/önceki sayfa önceden çizilir, çevirme anında olur.
async function openPdfPaged(stage, doc, pages, { onLocation, onTap, start, onActivity, paint }) {
  stage.classList.add('pdf-paged');
  stage.innerHTML = '<div class="pdf-sheet"></div><div class="pdf-pgnum"></div>';
  const sheet = stage.firstElementChild, pgnum = stage.lastElementChild;
  const cache = new Map(); // n → Promise<canvas>
  const ready = new Map(); // n → çizilmiş canvas (sayfa çevirme efekti için)
  let current = Math.max(1, Math.min(pages, Number(start) || 1)), sizeKey = '';
  const zoom = () => rs().pdfZoom || 1;

  const spread = () => spreadOn() && zoom() === 1;
  // İki sayfada: kapak (1) tek başına, sonra 2-3, 4-5 … (basılı kitap gibi)
  const leftOf = n => (n <= 1 ? 1 : n % 2 === 0 ? n : n - 1);
  function draw(n) {
    const key = `${stage.clientWidth}x${stage.clientHeight}@${zoom()}${spread() ? 's' : ''}`;
    if (key !== sizeKey) { cache.clear(); ready.clear(); sizeKey = key; }
    if (!cache.has(n)) {
      cache.set(n, (async () => {
        const page = await doc.getPage(n);
        const vp1 = page.getViewport({ scale: 1 });
        const W = (spread() ? (stage.clientWidth - 24) / 2 : stage.clientWidth - 12), H = stage.clientHeight - 30;
        const fit = Math.min(W / vp1.width, H / vp1.height) * zoom();
        let scale = fit * Math.min(window.devicePixelRatio || 1, 2);
        const maxPixels = 4.5e6;
        if (vp1.width * vp1.height * scale * scale > maxPixels) scale = Math.sqrt(maxPixels / (vp1.width * vp1.height));
        const vp = page.getViewport({ scale });
        const c = document.createElement('canvas'); c.dataset.n = n;
        c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        c.style.width = `${Math.floor(vp1.width * fit)}px`; c.style.height = `${Math.floor(vp1.height * fit)}px`;
        const task = await paint(page, c, vp);
        if (task) await task.promise;
        if (cache.get(n) === me) ready.set(n, c);
        return c;
      })());
      const me = cache.get(n);
      // Bellek: yakındaki sayfalar dışındakileri bırak
      for (const k of [...cache.keys()]) if (Math.abs(k - n) > 2 && Math.abs(k - current) > 2) { cache.delete(k); ready.delete(k); }
    }
    return cache.get(n);
  }

  async function show(n, dir = 0) {
    n = Math.max(1, Math.min(pages, Number(n) || 1));
    if (spread()) n = leftOf(n);
    const two = spread() && n > 1 && n + 1 <= pages;
    current = n;
    report();
    let c, c2;
    try { [c, c2] = await Promise.all([draw(n), two ? draw(n + 1) : null]); } catch { return; }
    if (current !== n) return;
    sheet.classList.toggle('two', !!c2);
    sheet.replaceChildren(...[c, c2].filter(Boolean));
    stage.scrollTop = 0; stage.scrollLeft = 0;
    if (dir) { sheet.classList.remove('turn-l', 'turn-r'); void sheet.offsetWidth; sheet.classList.add(dir > 0 ? 'turn-l' : 'turn-r'); }
    // Önden hazırlık: sırayla (aynı anda değil), böylece açık sayfayla yarışmaz
    const ahead = two ? [n + 2, n + 3, n - 1, n - 2] : [n + 1, n + 2, n - 1];
    (async () => { for (const k of ahead) { if (current !== n) return; if (k >= 1 && k <= pages) await draw(k).catch(() => {}); } })();
  }
  function report() {
    const r = spread() && current > 1 && current < pages ? current + 1 : current;
    pgnum.textContent = r !== current ? `${current}–${r} / ${pages}` : `${current} / ${pages}`;
    onLocation({ loc: current, page: current, pages, percent: (current / pages) * 100, label: `Sayfa ${current} / ${pages}`, chapter: '', atEnd: current === pages });
  }
  const step = () => (spread() && current > 1 ? 2 : 1);
  const next = () => { onActivity?.(); const to = current + step(); if (to <= pages) show(to, 1); };
  const prev = () => { onActivity?.(); if (current > 1) show(spread() ? leftOf(current - 1) : current - 1, -1); };

  // ---------- Sayfa çevirme efekti (köşeden kıvrılma) ----------
  const curlOn = () => wantCurl() && zoom() === 1;
  let curl = null, busy = false;
  async function beginCurl(dir, cornerY) {
    if (spread()) return beginSpreadCurl(dir, cornerY);
    const target = current + dir;
    if (busy || target < 1 || target > pages) return null;
    const cur = ready.get(current), other = ready.get(target);
    const shown = sheet.querySelector('canvas');
    if (!cur || !other || !shown) return null;
    const rect = shown.getBoundingClientRect();
    const { createCurl } = await import('../pagecurl.js');
    busy = true;
    const c = createCurl({ top: dir > 0 ? cur : other, bottom: dir > 0 ? other : cur, rect, mode: dir > 0 ? 'fwd' : 'back', cornerY: cornerY == null ? rect.height * 0.92 : Math.max(0, Math.min(rect.height, cornerY - rect.top)) > rect.height / 2 ? rect.height : 0, host: stage });
    c.dir = dir; c.target = target;
    shown.style.visibility = 'hidden';
    return c;
  }
  // İki sayfa: yalnızca her iki tarafta da iki sayfalık açılım varsa (kapak tek başına)
  async function beginSpreadCurl(dir, cornerY) {
    if (busy || current <= 1 || current + 1 > pages) return null;
    const target = current + 2 * dir;
    if (target < 2 || target + 1 > pages) return null;
    const L = ready.get(current), R = ready.get(current + 1), nL = ready.get(target), nR = ready.get(target + 1);
    const shown = [...sheet.querySelectorAll('canvas')];
    if (!L || !R || !nL || !nR || shown.length < 2) return null;
    const a = shown[0].getBoundingClientRect(), b = shown[1].getBoundingClientRect();
    const rect = { left: a.left, top: Math.min(a.top, b.top), width: b.right - a.left, height: Math.max(a.height, b.height) };
    const { createSpreadCurl } = await import('../pagecurl.js');
    busy = true;
    const cy = cornerY == null ? rect.height * 0.92 : (cornerY - rect.top > rect.height / 2 ? rect.height : 0);
    const c = createSpreadCurl({ L, R, nL, nR, rect, dir, cornerY: cy, host: stage });
    c.target = target;
    shown.forEach(x => { x.style.visibility = 'hidden'; });
    return c;
  }
  const unhide = () => sheet.querySelectorAll('canvas').forEach(x => { x.style.visibility = ''; });
  async function endCurl(c, complete) {
    await c.finish(complete);
    if (complete) { onActivity?.(); await show(c.target); }
    unhide();
    c.destroy(); busy = false;
  }
  async function autoTurn(dir) {
    if (!curlOn()) return dir > 0 ? next() : prev();
    const c = await beginCurl(dir, null);
    if (!c) return dir > 0 ? next() : prev();
    await c.auto();
    onActivity?.(); await show(c.target);
    unhide();
    c.destroy(); busy = false;
  }

  // Dokunma: yakınlaştırılmışsa kaydırma sayfanın içinde gezinir; değilse sürüklemek sayfayı çevirir
  let t0 = null, swiped = false, starting = false;
  stage.addEventListener('touchstart', e => { if (e.touches.length !== 1 || busy) { t0 = null; return; } const t = e.touches[0]; t0 = { x: t.clientX, y: t.clientY, at: performance.now() }; swiped = false; }, { passive: true });
  stage.addEventListener('touchmove', e => {
    if (!t0 || zoom() > 1) return;
    const t = e.touches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y;
    if (curl) { e.preventDefault(); curl.move(dx, dy); return; }
    if (!curlOn() || starting || Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
    e.preventDefault();
    starting = true;
    beginCurl(dx < 0 ? 1 : -1, t0.y).then(c => { starting = false; if (c && t0) { curl = c; curl.move(dx, dy); } else if (c) { c.destroy(); busy = false; } });
  }, { passive: false });
  stage.addEventListener('touchend', e => {
    if (!t0) return;
    const t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y, dt = performance.now() - t0.at;
    t0 = null;
    if (curl) {
      const c = curl; curl = null; swiped = true;
      const fast = dt < 300 && Math.abs(dx) > 30;
      import('../pagecurl.js').then(m => endCurl(c, m.shouldComplete(c, dx, fast)));
      return;
    }
    if (zoom() > 1 || starting) return;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { swiped = true; dx < 0 ? next() : prev(); }
  });
  stage.addEventListener('touchcancel', () => { t0 = null; if (curl) { const c = curl; curl = null; endCurl(c, false); } });
  stage.addEventListener('click', e => {
    if (swiped) { swiped = false; return; }
    if (busy) return;
    const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
    if (x < 0.3) autoTurn(-1); else if (x > 0.7) autoTurn(1); else onTap?.();
  });
  let wheelAt = 0;
  stage.addEventListener('wheel', e => {
    if (zoom() > 1) return;
    e.preventDefault();
    if (Date.now() - wheelAt < 350 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 8) return;
    wheelAt = Date.now(); (e.deltaY || e.deltaX) > 0 ? next() : prev();
  }, { passive: false });
  const onResize = () => { cache.clear(); sizeKey = ''; show(current); };
  window.addEventListener('resize', onResize);

  await show(current);
  let outline = null;
  return {
    next: () => autoTurn(1), prev: () => autoTurn(-1),
    goto: loc => show(loc),
    gotoToc: t => show(t.page),
    toc: async () => (outline ||= await pdfOutline(doc)),
    rangeMax: () => pages,
    rangeValue: () => current,
    previewLabel: v => `Sayfa ${v} / ${pages}`,
    gotoRange: async v => show(v),
    isBookmarked: bms => bms.find(b => Number(b.loc) === current) || null,
    applyStyle: () => { cache.clear(); ready.clear(); sizeKey = ''; show(current); },
    destroy: () => { window.removeEventListener('resize', onResize); cache.clear(); ready.clear(); doc.destroy(); },
  };
}
