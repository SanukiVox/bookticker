// PDF küçültme: her sayfa pdf.js ile seçilen çözünürlükte çizilir, JPEG olarak sıkıştırılır ve yeni bir PDF'e dizilir.
// Taranmış (resim) PDF'lerde dosyayı çok küçültür. Metinli PDF'lerde metin resme dönüşür (seçme/sözlük/çeviri çalışmaz).
export const LEVELS = {
  s: { label: '🪶 En küçük', w: 900, q: 0.55 },
  m: { label: '⚖️ Dengeli', w: 1200, q: 0.65 },
  l: { label: '🔍 Net', w: 1600, q: 0.75 },
};

const enc = new TextEncoder();
const tick = () => new Promise(r => setTimeout(r, 0));

// Sayfanın metni var mı (ilk birkaç sayfaya bakılır)
export async function hasText(doc) {
  for (let n = 1; n <= Math.min(doc.numPages, 4); n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    if (tc.items.some(it => (it.str || '').trim().length > 2)) return true;
  }
  return false;
}

export async function openPdfDoc(blob) {
  const base = new URL('../vendor/pdfjs/', import.meta.url).href;
  const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
  return pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false, standardFontDataUrl: base + 'standard_fonts/' }).promise;
}

export async function shrinkPdf(doc, { level = 'm', onProgress = () => {}, isAlive = () => true } = {}) {
  const L = LEVELS[level] || LEVELS.m, pages = [];
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  for (let n = 1; n <= doc.numPages; n++) {
    if (!isAlive()) throw new Error('İptal edildi');
    const page = await doc.getPage(n), vp1 = page.getViewport({ scale: 1 });
    const scale = Math.min(L.w / vp1.width, 3), vp = page.getViewport({ scale });
    canvas.width = Math.max(1, Math.floor(vp.width)); canvas.height = Math.max(1, Math.floor(vp.height));
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const jpg = await new Promise(res => canvas.toBlob(res, 'image/jpeg', L.q));
    pages.push({ w: vp1.width, h: vp1.height, iw: canvas.width, ih: canvas.height, data: new Uint8Array(await jpg.arrayBuffer()) });
    page.cleanup?.();
    onProgress(n / doc.numPages, `Sayfa ${n} / ${doc.numPages}`);
    if (n % 4 === 0) await tick();
  }
  canvas.width = canvas.height = 1;
  return { blob: buildPdf(pages), pages: pages.length };
}

// En basit geçerli PDF: her sayfada tek bir JPEG resim
function buildPdf(pages) {
  const parts = [], offsets = [];
  let pos = 0;
  const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); pos += b.length; };
  const N = pages.length, kids = [];
  // nesne numaraları: 1 katalog, 2 sayfalar, sonra her sayfa için 3 nesne (sayfa, içerik, resim)
  for (let i = 0; i < N; i++) kids.push(`${3 + i * 3} 0 R`);
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const obj = (num, body) => { offsets[num] = pos; push(`${num} 0 obj\n`); for (const b of [].concat(body)) push(b); push('\nendobj\n'); };
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${N} >>`);
  pages.forEach((p, i) => {
    const pn = 3 + i * 3, cn = pn + 1, im = pn + 2, W = p.w.toFixed(2), H = p.h.toFixed(2);
    obj(pn, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${cn} 0 R >>`);
    const cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(cn, [`<< /Length ${cs.length} >>\nstream\n`, cs, '\nendstream']);
    obj(im, [`<< /Type /XObject /Subtype /Image /Width ${p.iw} /Height ${p.ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.data.length} >>\nstream\n`, p.data, '\nendstream']);
  });
  const xref = pos, total = 3 + N * 3;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let k = 1; k < total; k++) x += `${String(offsets[k]).padStart(10, '0')} 00000 n \n`;
  push(x + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
