// "🗜 PDF'i küçült" penceresi
import { saveBook, displayTitle } from '../store.js';
import { esc, toast, sheet, $, $$ } from '../ui.js';
import { getFileBlob, attachFile, slotBook, slotFile, formatSize } from '../files.js';

export function openShrinkPdf(b, slot) {
  const book = slotBook(b, slot), f = slotFile(b, slot);
  let level = localStorage.getItem('shrink.level') || 'm', result = null, alive = true, doc = null, blob = null, textual = false;
  sheet({
    title: "🗜 PDF'i küçült",
    body: `<div id="sp-body"><p class="muted">PDF inceleniyor…</p></div>`,
    foot: '<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="sp-go" disabled>Küçült</button>',
    onClose: () => { alive = false; doc?.destroy?.(); },
    onMount: async (el, close) => {
      const M = await import('../pdfshrink.js');
      const body = $('#sp-body', el), go = $('#sp-go', el);
      try {
        blob = await getFileBlob(book);
        if (!blob) throw new Error('PDF dosyası bu cihazda yok');
        doc = await M.openPdfDoc(blob);
        textual = await M.hasText(doc);
      } catch (e) { body.innerHTML = `<p class="warn">⚠️ ${esc(e.message || 'PDF açılamadı')}</p>`; return; }
      const draw = () => {
        body.innerHTML = `<p class="small muted" style="margin-top:0">${doc.numPages} sayfa · şu an ${formatSize(f.size || blob.size)}. Her sayfa yeniden sıkıştırılır; taranmış PDF'lerde dosya çok küçülür.</p>
          ${textual ? `<p class="small warn">⚠️ Bu PDF'te seçilebilir metin var. Küçültünce sayfalar resme dönüşür: kelimeye basılı tutunca sözlük, bölüm çevirisi ve metinden değerlendirme bu dosyada çalışmaz. Metinli PDF'ler genelde zaten küçüktür.</p>` : ''}
          <div class="f-block"><h3>Kalite</h3><div class="chip-wrap">${Object.entries(M.LEVELS).map(([k, v]) => `<button class="chip ${k === level ? 'on' : ''}" data-lv="${k}">${v.label}</button>`).join('')}</div></div>`;
        $$('[data-lv]', body).forEach(x => x.addEventListener('click', () => { level = x.dataset.lv; draw(); }));
      };
      draw(); go.disabled = false;
      go.addEventListener('click', async () => {
        if (result) return;
        try { localStorage.setItem('shrink.level', level); } catch { /* yok */ }
        go.disabled = true;
        body.innerHTML = '<p><b id="sp-msg">Hazırlanıyor…</b></p><div class="progress" style="height:8px"><span id="sp-bar" style="width:2%"></span></div><p class="small muted">Uzun kitaplarda birkaç dakika sürebilir; bu pencereyi açık tut.</p>';
        const t0 = Date.now();
        try {
          result = await M.shrinkPdf(doc, { level, isAlive: () => alive, onProgress: (p, msg) => { const bar = $('#sp-bar', el), m = $('#sp-msg', el); if (bar) bar.style.width = `${Math.round(p * 100)}%`; if (m) m.textContent = msg; } });
          const before = f.size || blob.size, after = result.blob.size, gain = Math.round((1 - after / before) * 100);
          const name = `${(displayTitle(b) || 'kitap').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.pdf`;
          result.file = new File([result.blob], name, { type: 'application/pdf' });
          const smaller = after < before * 0.95;
          body.innerHTML = `<p>${smaller ? '✅' : 'ℹ️'} <b>${formatSize(before)} → ${formatSize(after)}</b> ${smaller ? `<span class="muted">(%${gain} daha küçük)</span>` : '<span class="muted">(küçülmedi)</span>'}<br><span class="small muted">${result.pages} sayfa · ${Math.max(1, Math.round((Date.now() - t0) / 1000))} sn</span></p>
            ${smaller ? '' : '<p class="small muted">Bu PDF zaten verimli sıkıştırılmış; kalitesini "🪶 En küçük" yaparak tekrar deneyebilirsin ya da olduğu gibi bırak.</p>'}
            <div class="btn-row" style="flex-direction:column;align-items:stretch">
              <button class="btn" id="sp-preview">👁 Önizle</button>
              ${smaller ? '<button class="btn primary" id="sp-use">📎 Bu küçük PDF\'i kullan</button>' : ''}
              <button class="btn" id="sp-save">📥 Dosyalara kaydet / paylaş</button>
            </div>
            ${smaller ? '<p class="small muted">"Kullan" dersen kitabın dosyası bu küçük PDF olur; sayfalar aynı olduğu için kaldığın yer korunur.</p>' : ''}`;
          go.remove();
          $('#sp-preview', el).addEventListener('click', () => { const u = URL.createObjectURL(result.blob); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 60000); });
          $('#sp-save', el).addEventListener('click', async () => {
            try { if (navigator.canShare?.({ files: [result.file] })) { await navigator.share({ files: [result.file], title: name }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
            const a = document.createElement('a'); a.href = URL.createObjectURL(result.blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          });
          $('#sp-use', el)?.addEventListener('click', async e => {
            e.currentTarget.disabled = true;
            const keep = slotBook(b, slot).progress ? { ...slotBook(b, slot).progress } : null;
            const marks = (slotBook(b, slot).bookmarks || []).slice();
            try {
              await attachFile(book, result.file, f.lang || undefined);
              const target = slotBook(b, slot);
              if (keep) target.progress = { ...keep, updatedAt: Date.now() };
              if (marks.length) target.bookmarks = marks;
              await saveBook(b);
              toast(`🗜 PDF küçültüldü (${formatSize(after)})`);
              close();
            } catch (err) { toast(err.message); e.currentTarget.disabled = false; }
          });
        } catch (err) {
          if (!alive) return;
          body.innerHTML = `<p class="warn">⚠️ ${esc(err.message || 'Küçültülemedi')}</p>`; result = null;
        }
      });
    },
  });
}
