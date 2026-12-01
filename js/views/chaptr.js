// 🌐 Bölümü çevir (ücretsiz): bölüm metni paragraf paragraf Google Çeviri'nin ücretsiz uç noktasına parça parça gönderilir.
// İngilizce metin Türkçeye, Türkçe metin İngilizceye çevrilir. Sonuç cihazda saklanır; aynı bölüm ikinci kez anında açılır.
import { db } from '../db.js';
import { esc, sheet, toast, $, $$ } from '../ui.js';
import { displayTitle } from '../store.js';

const TR_CH = /[ğışİĞŞ]/g;
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Paragrafları ~1400 karakterlik parçalara topla (çok uzun paragraf cümlelerden bölünür)
function chunks(paras, max = 1400) {
  const out = []; let cur = [];
  let len = 0;
  const push = () => { if (cur.length) out.push(cur); cur = []; len = 0; };
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i];
    if (p.length > max) {
      push();
      const sents = p.match(/[^.!?…]+[.!?…]+["”’)]*\s*|[^.!?…]+$/g) || [p];
      let part = '';
      for (const s of sents) { if ((part + s).length > max && part) { out.push([{ i, t: part, cont: true }]); part = ''; } part += s; }
      if (part) out.push([{ i, t: part, cont: true }]);
      continue;
    }
    if (len + p.length > max) push();
    cur.push({ i, t: p }); len += p.length + 2;
  }
  push();
  return out;
}

async function myMemory(text, to) {
  const from = to === 'tr' ? 'en' : 'tr', parts = text.match(/[\s\S]{1,450}(?=\s|$)/g) || [text];
  const out = [];
  for (const p of parts) { const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(p)}&langpair=${from}|${to}`); const j = await r.json(); out.push(j?.responseData?.translatedText || ''); }
  return out.join(' ');
}
async function translateChunk(text, to) {
  try { return await googleChunk(text, to); } catch (e) {
    if (text.length > 2000) throw e;
    const paras = text.split(/\n\s*\n/), res = [];
    for (const p of paras) res.push(await myMemory(p, to));
    return res.join('\n\n');
  }
}
async function googleChunk(text, to) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      // GET (Safari POST'u bu uç noktada CORS yüzünden engelliyor); parça boyu adres uzunluğuna göre sınırlı
      const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${to}&dt=t&q=${encodeURIComponent(text)}`);
      if (r.status === 429) { await sleep(2500 * (attempt + 1)); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      return (j?.[0] || []).map(s => s?.[0] || '').join('');
    } catch (e) { if (attempt === 2) throw e; await sleep(1200); }
  }
  throw new Error('Çeviri servisi yanıt vermedi');
}

// Paragraf dizisini çevir; onProg(0..1). Döner: çeviri paragrafları (aynı sayıda)
async function translateParas(paras, to, onProg, isAlive) {
  const out = new Array(paras.length).fill('');
  const groups = chunks(paras);
  for (let g = 0; g < groups.length; g++) {
    if (!isAlive()) throw new Error('iptal');
    const grp = groups[g], SEP = '\n\n';
    const tr = await translateChunk(grp.map(x => x.t).join(SEP), to);
    const parts = tr.split(/\n\s*\n/);
    if (parts.length === grp.length) grp.forEach((x, k) => { out[x.i] += (out[x.i] && x.cont ? ' ' : '') + parts[k].trim(); });
    else if (grp.length === 1) out[grp[0].i] += (out[grp[0].i] ? ' ' : '') + tr.trim();
    else {
      // Paragraf sayısı tutmadı: bu grubu paragraf paragraf yeniden çevir
      for (const x of grp) { if (!isAlive()) throw new Error('iptal'); out[x.i] += (out[x.i] && x.cont ? ' ' : '') + (await translateChunk(x.t, to)).trim(); await sleep(150); }
    }
    onProg((g + 1) / groups.length);
    await sleep(250);
  }
  return out;
}

// getText: async () => ({ text, label }) ; lang: kitabın dosya dili ('tr' | 'orig' | undefined)
export function openChapterTranslate(book, { getText, lang, title = 'Bu bölüm' }) {
  let alive = true, mode = 'side';
  sheet({
    title: '🌐 Bölüm çevirisi',
    body: `<div id="ct-body"><div class="muted">Bölüm metni hazırlanıyor…</div></div>`,
    onClose: () => { alive = false; },
    onMount: async el => {
      el.querySelector('.sheet')?.classList.add('tall');
      const body = $('#ct-body', el);
      let src;
      try { src = await getText(); } catch (e) { body.innerHTML = `<div class="empty">${esc(e.message || 'Metin alınamadı')}</div>`; return; }
      const text = String(src?.text || '').trim();
      if (text.length < 20) { body.innerHTML = '<div class="empty">Bu bölümde çevrilecek metin bulunamadı (taranmış PDF olabilir).</div>'; return; }
      const trCount = (text.slice(0, 4000).match(TR_CH) || []).length;
      const to = lang === 'tr' || trCount > 8 ? 'en' : 'tr';
      const paras = text.split(/\n+/).map(s => s.trim()).filter(Boolean);
      const key = `chtr:${book.id}:${to}:${hashStr(text)}`;
      const head = `<div class="ct-head"><b>${esc(src.label || title)}</b><span class="small muted">${to === 'tr' ? 'İngilizce → Türkçe' : 'Türkçe → İngilizce'} · ${paras.length} paragraf · makine çevirisi</span></div>`;
      let out = null;
      try { const hit = await db.getMeta(key); if (hit?.out?.length === paras.length) out = hit.out; } catch { /* yok */ }
      if (!out) {
        body.innerHTML = `${head}<div class="ct-prog"><div class="bar"><span id="ct-bar" style="width:2%"></span></div><div class="small muted" id="ct-pct">Çevriliyor… %0</div></div>`;
        try {
          out = await translateParas(paras, to, p => { const b = $('#ct-bar', el), t = $('#ct-pct', el); if (b) b.style.width = `${Math.max(2, p * 100)}%`; if (t) t.textContent = `Çevriliyor… %${Math.round(p * 100)}`; }, () => alive);
        } catch (e) {
          if (!alive) return;
          body.innerHTML = `${head}<div class="empty">Çeviri yapılamadı: ${esc(e.message || '')}<br><span class="small">İnternet bağlantısını kontrol et ya da biraz sonra tekrar dene.</span><br><button class="btn primary" id="ct-retry" style="margin-top:12px">↻ Tekrar dene</button></div>`;
          $('#ct-retry', body)?.addEventListener('click', () => { el.querySelector('[data-close]')?.click(); setTimeout(() => openChapterTranslate(book, { getText, lang, title }), 250); });
          return;
        }
        db.putMeta(key, { out, at: Date.now() }).catch(() => {});
      }
      if (!alive) return;
      const render = () => {
        const rows = paras.map((p, i) => mode === 'side'
          ? `<div class="ct-pair"><p class="ct-src">${esc(p)}</p><p class="ct-tr">${esc(out[i] || '')}</p></div>`
          : `<p class="ct-only">${esc(out[i] || '')}</p>`).join('');
        body.innerHTML = `${head}<div class="seg ct-seg"><button data-m="side" class="${mode === 'side' ? 'on' : ''}">Orijinal + çeviri</button><button data-m="only" class="${mode === 'only' ? 'on' : ''}">Yalnız çeviri</button></div>
          <div class="ct-text ${mode}">${rows}</div>
          <div class="btn-row" style="margin-top:14px"><button class="btn" id="ct-copy">📋 Çeviriyi kopyala</button></div>
          <p class="small muted" style="margin-top:8px">Google Çeviri ile otomatik çevrildi; isimler ve deyimler yer yer hatalı olabilir. ${esc(displayTitle(book))}</p>`;
        $$('[data-m]', body).forEach(b => b.addEventListener('click', () => { mode = b.dataset.m; render(); }));
        $('#ct-copy', body).addEventListener('click', async () => { try { await navigator.clipboard.writeText(out.join('\n\n')); toast('📋 Kopyalandı'); } catch { toast('Kopyalanamadı'); } });
      };
      render();
    },
  });
}
