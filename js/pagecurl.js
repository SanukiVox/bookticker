// Gerçekçi sayfa çevirme (köşeden kıvrılma) — tek bir canvas üzerinde çizilir.
// top: dönen sayfa, bottom: altında görünen sayfa (ikisi de hazır canvas).
// Geometri: köşe C parmağa (F) doğru katlanır; katlanma çizgisi C–F doğru parçasının orta dikmesidir.
// Katlanan kısım (flap) bu çizgiye göre yansıtılarak, arka yüzü kâğıt rengiyle çizilir.

const PAPER = '#f6f2ea';

function clipPoly(poly, M, n, keepSign) {
  // Sutherland–Hodgman: (P−M)·n işareti keepSign olan tarafı tut
  const out = [];
  const side = p => ((p[0] - M[0]) * n[0] + (p[1] - M[1]) * n[1]) * keepSign;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const sa = side(a), sb = side(b);
    if (sa >= 0) out.push(a);
    if ((sa >= 0) !== (sb >= 0)) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
const pathOf = (ctx, poly) => { ctx.beginPath(); poly.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };

export function createCurl({ top, bottom, rect, mode, cornerY, host }) {
  const W = rect.width, H = rect.height;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cv = document.createElement('canvas');
  cv.className = 'curl-canvas';
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  Object.assign(cv.style, { position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${W}px`, height: `${H}px`, zIndex: 5, pointerEvents: 'none', background: 'transparent', boxShadow: 'none' });
  host.appendChild(cv);
  const ctx = cv.getContext('2d');
  const C = [W, cornerY];
  const page = [[0, 0], [W, 0], [W, H], [0, H]];
  const flat = [W, cornerY], turned = [-W, cornerY];
  let F = mode === 'fwd' ? flat.slice() : turned.slice();

  // Sayfa sırtından (sol kenar) uzaklık sınırı: kâğıt yırtılmasın
  function constrain(p) {
    const A = [0, cornerY];
    const dx = p[0] - A[0], dy = p[1] - A[1], d = Math.hypot(dx, dy);
    if (d > W) return [A[0] + dx * W / d, A[1] + dy * W / d];
    return p;
  }

  function render(P) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const dx = P[0] - C[0], dy = P[1] - C[1], len = Math.hypot(dx, dy);
    if (len < 0.5) { ctx.drawImage(top, 0, 0, W, H); return; }
    const n = [dx / len, dy / len];
    const M = [(P[0] + C[0]) / 2, (P[1] + C[1]) / 2];
    const kept = clipPoly(page, M, n, 1); // dönmeyen kısım (sırta yakın)
    const flap = clipPoly(page, M, n, -1); // katlanan kısım (köşe tarafı)
    const prog = Math.min(1, Math.max(0, (W - P[0]) / (2 * W)));

    // 1) Alttaki sayfa
    ctx.drawImage(bottom, 0, 0, W, H);
    // 2) Alttaki sayfaya düşen gölge (katlanma çizgisinin köşe tarafı)
    if (flap.length > 2) {
      ctx.save(); pathOf(ctx, flap); ctx.clip();
      const sw = 10 + 40 * Math.sin(prog * Math.PI);
      const g = ctx.createLinearGradient(M[0], M[1], M[0] - n[0] * sw, M[1] - n[1] * sw);
      g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // 3) Dönmeyen kısım
    if (kept.length > 2) {
      ctx.save(); pathOf(ctx, kept); ctx.clip();
      ctx.drawImage(top, 0, 0, W, H);
      // katlanan parçanın bu tarafa düşen gölgesi
      const sw = 6 + 22 * Math.sin(prog * Math.PI);
      const g = ctx.createLinearGradient(M[0], M[1], M[0] + n[0] * sw, M[1] + n[1] * sw);
      g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // 4) Katlanan kısmın arka yüzü: çizgiye göre yansıt
    if (flap.length > 2) {
      const k = 2 * (M[0] * n[0] + M[1] * n[1]);
      ctx.save();
      ctx.transform(1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[1], 1 - 2 * n[1] * n[1], k * n[0], k * n[1]);
      pathOf(ctx, flap); ctx.clip();
      ctx.fillStyle = PAPER; ctx.fillRect(-W, -H, 3 * W, 3 * H);
      ctx.globalAlpha = 0.13; ctx.drawImage(top, 0, 0, W, H); ctx.globalAlpha = 1; // arkadan sızan yazı
      // kıvrım: çizgiye yakın aydınlık, köşeye doğru hafif gölge
      const depth = Math.max(20, len / 2);
      const g = ctx.createLinearGradient(M[0], M[1], M[0] - n[0] * depth, M[1] - n[1] * depth);
      g.addColorStop(0, 'rgba(0,0,0,0.18)'); g.addColorStop(0.18, 'rgba(255,255,255,0.25)'); g.addColorStop(0.6, 'rgba(0,0,0,0.04)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = g; ctx.fillRect(-W, -H, 3 * W, 3 * H);
      ctx.restore();
      // kenar çizgisi
      ctx.save();
      ctx.transform(1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[1], 1 - 2 * n[1] * n[1], k * n[0], k * n[1]);
      pathOf(ctx, flap); ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.restore();
    }
  }

  let anim = 0;
  function animateTo(target, ms = 260) {
    cancelAnimationFrame(anim);
    const from = F.slice(), t0 = performance.now();
    return new Promise(res => {
      const step = now => {
        const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
        // hafif kavisli yol: ortada köşe biraz kalkar
        const lift = Math.sin(t * Math.PI) * (target[0] < from[0] ? 1 : -1) * 0;
        F = constrain([from[0] + (target[0] - from[0]) * e, from[1] + (target[1] - from[1]) * e + lift]);
        render(F);
        if (t < 1) anim = requestAnimationFrame(step); else res();
      };
      anim = requestAnimationFrame(step);
    });
  }

  render(F);
  return {
    // parmak ötelemesi (dx, dy) → köşe konumu
    move(dx, dy) {
      const base = mode === 'fwd' ? flat : turned;
      F = constrain([base[0] + dx * 2, base[1] + dy * 0.6]);
      render(F);
    },
    progress: () => Math.min(1, Math.max(0, (W - F[0]) / (2 * W))),
    // tamamla (sayfa döner) ya da geri bırak
    finish: complete => animateTo((mode === 'fwd') === complete ? turned : flat, complete ? 300 : 220),
    // dokunmayla otomatik çevirme
    auto: () => {
      if (mode === 'fwd') { F = [W, cornerY]; return animateTo([W * 0.35, cornerY - H * 0.08], 170).then(() => animateTo(turned, 230)); }
      F = turned.slice(); return animateTo([W * 0.35, cornerY - H * 0.08], 170).then(() => animateTo(flat, 230));
    },
    destroy() { cancelAnimationFrame(anim); cv.remove(); },
  };
}

// İki sayfa yan yana (tablet yatay): sayfa ortadaki ciltten kıvrılır.
// İleri: sağ sayfa (R) sağ köşeden kalkıp sola katlanır; arka yüzünde yeni sol sayfa (nL), altında yeni sağ sayfa (nR).
// Geri: aynısının aynası — sol sayfa (L) sol köşeden kalkıp sağa katlanır; arka yüzünde nR, altında nL.
// Çizim "ön uzay"da hep ileri yönde yapılır; geri yönde tüm sahne yatay aynalanır (görseller ters görünmesin diye ayrıca çevrilir).
export function createSpreadCurl({ L, R, nL, nR, rect, dir, cornerY, host }) {
  const W2 = rect.width, w = W2 / 2, H = rect.height;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cv = document.createElement('canvas');
  cv.className = 'curl-canvas';
  cv.width = Math.round(W2 * dpr); cv.height = Math.round(H * dpr);
  Object.assign(cv.style, { position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${W2}px`, height: `${H}px`, zIndex: 5, pointerEvents: 'none', background: 'transparent', boxShadow: 'none' });
  host.appendChild(cv);
  const ctx = cv.getContext('2d');
  const mir = dir < 0;
  const S = dir > 0 ? { stay: L, front: R, under: nR, back: nL } : { stay: R, front: L, under: nL, back: nR };
  const C = [W2, cornerY], A = [w, cornerY];
  const page = [[w, 0], [W2, 0], [W2, H], [w, H]];
  const flat = [W2, cornerY], turned = [0, cornerY];
  let F = flat.slice();
  // Görseli bir dikdörtgene çiz; sahne aynalıysa görseli de çevir ki doğru okunsun
  const img = (im, x, y, ww, hh) => {
    if (!im) return;
    if (!mir) { ctx.drawImage(im, x, y, ww, hh); return; }
    ctx.save(); ctx.translate(x + ww, y); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, ww, hh); ctx.restore();
  };
  const constrain = p => { const dx = p[0] - A[0], dy = p[1] - A[1], d = Math.hypot(dx, dy); return d > w ? [A[0] + dx * w / d, A[1] + dy * w / d] : p; };
  function render(P) {
    ctx.setTransform(mir ? -dpr : dpr, 0, 0, dpr, mir ? W2 * dpr : 0, 0);
    ctx.clearRect(0, 0, W2, H);
    img(S.stay, 0, 0, w, H);
    img(S.under, w, 0, w, H);
    const dx = P[0] - C[0], dy = P[1] - C[1], len = Math.hypot(dx, dy);
    if (len < 0.5) { img(S.front, w, 0, w, H); return; }
    const n = [dx / len, dy / len], M = [(P[0] + C[0]) / 2, (P[1] + C[1]) / 2];
    const kept = clipPoly(page, M, n, 1), flap = clipPoly(page, M, n, -1);
    const prog = Math.min(1, Math.max(0, (W2 - P[0]) / W2));
    if (flap.length > 2) {
      ctx.save(); pathOf(ctx, flap); ctx.clip();
      const sw = 10 + 40 * Math.sin(prog * Math.PI);
      const g = ctx.createLinearGradient(M[0], M[1], M[0] - n[0] * sw, M[1] - n[1] * sw);
      g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W2, H); ctx.restore();
    }
    if (kept.length > 2) {
      ctx.save(); pathOf(ctx, kept); ctx.clip();
      img(S.front, w, 0, w, H);
      const sw = 6 + 22 * Math.sin(prog * Math.PI);
      const g = ctx.createLinearGradient(M[0], M[1], M[0] + n[0] * sw, M[1] + n[1] * sw);
      g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W2, H); ctx.restore();
    }
    if (flap.length > 2) {
      const k = 2 * (M[0] * n[0] + M[1] * n[1]);
      ctx.save();
      ctx.transform(1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[1], 1 - 2 * n[1] * n[1], k * n[0], k * n[1]);
      pathOf(ctx, flap); ctx.clip();
      ctx.fillStyle = PAPER; ctx.fillRect(w, 0, w, H);
      // arka yüz: yeni sayfa; tam döndüğünde sol yarıya doğru yerleşecek biçimde (ciltte aynalanmış) çizilir
      ctx.save(); ctx.translate(2 * w, 0); ctx.scale(-1, 1); img(S.back, 0, 0, w, H); ctx.restore();
      const depth = Math.max(20, len / 2);
      const g = ctx.createLinearGradient(M[0], M[1], M[0] - n[0] * depth, M[1] - n[1] * depth);
      g.addColorStop(0, 'rgba(0,0,0,0.16)'); g.addColorStop(0.18, 'rgba(255,255,255,0.18)'); g.addColorStop(0.6, 'rgba(0,0,0,0.03)'); g.addColorStop(1, 'rgba(0,0,0,0.1)');
      ctx.fillStyle = g; ctx.fillRect(-W2, -H, 3 * W2, 3 * H);
      ctx.restore();
    }
    // cilt çizgisi
    const sg = ctx.createLinearGradient(w - 14, 0, w + 14, 0);
    sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(0.5, 'rgba(0,0,0,0.12)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.fillRect(w - 14, 0, 28, H);
  }
  let anim = 0;
  function animateTo(target, ms = 260) {
    cancelAnimationFrame(anim);
    const from = F.slice(), t0 = performance.now();
    return new Promise(res => {
      const step = now => {
        const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
        F = constrain([from[0] + (target[0] - from[0]) * e, from[1] + (target[1] - from[1]) * e]);
        render(F);
        if (t < 1) anim = requestAnimationFrame(step); else res();
      };
      anim = requestAnimationFrame(step);
    });
  }
  render(F);
  return {
    spread: true, dir,
    move(dx, dy) { F = constrain([flat[0] + (mir ? -dx : dx) * 2, flat[1] + dy * 0.6]); render(F); },
    progress: () => Math.min(1, Math.max(0, (W2 - F[0]) / W2)),
    finish: complete => animateTo(complete ? turned : flat, complete ? 340 : 220),
    auto: () => animateTo([w * 1.2, cornerY - H * 0.08], 200).then(() => animateTo(turned, 280)),
    destroy() { cancelAnimationFrame(anim); cv.remove(); },
  };
}
// Bırakınca sayfa dönsün mü?
export function shouldComplete(c, dx, fast) {
  if (c.spread) return c.progress() > 0.3 || (fast && (c.dir > 0 ? dx < 0 : dx > 0));
  return c.dir > 0 ? (c.progress() > 0.3 || (fast && dx < 0)) : (c.progress() < 0.7 || (fast && dx > 0));
}
