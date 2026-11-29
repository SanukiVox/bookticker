// Okuma arka planı atmosferleri (tuvalde üretilir, internet gerekmez): sıcak ışıklar, şömine, yağmurlu pencere.
const cache = new Map();
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function glow(x, cx, cy, r, col, a) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0));
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
}
function bokeh(x, W, H, n, cols, rmin, rmax, ymin = 0, ymax = 1) {
  for (let i = 0; i < n; i++) {
    const r = rmin + rnd() * (rmax - rmin), cx = rnd() * W, cy = (ymin + rnd() * (ymax - ymin)) * H;
    const col = cols[Math.floor(rnd() * cols.length)];
    const g = x.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    g.addColorStop(0, col.replace('A', 0.55)); g.addColorStop(0.7, col.replace('A', 0.35)); g.addColorStop(0.95, col.replace('A', 0.5)); g.addColorStop(1, col.replace('A', 0));
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  }
}
function vignette(x, W, H, a = 0.6) {
  const g = x.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.25, W / 2, H * 0.5, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(10,5,2,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
}
function grain(x, W, H, amt = 10) {
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  x.putImageData(img, 0, 0);
}

const MAKERS = {
  // 🕯 Sıcak ışıklar: kehribar bokeh, loş oda
  warm(x, W, H) {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2b1a10'); g.addColorStop(0.55, '#3d2414'); g.addColorStop(1, '#1c110a');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    glow(x, W * 0.2, H * 0.25, W * 0.9, 'rgba(255,170,80,A)', 0.35);
    glow(x, W * 0.85, H * 0.7, W * 0.8, 'rgba(255,140,60,A)', 0.25);
    x.filter = 'blur(6px)';
    bokeh(x, W, H, 26, ['rgba(255,196,110,A)', 'rgba(255,170,90,A)', 'rgba(255,220,150,A)', 'rgba(240,140,80,A)'], W * 0.04, W * 0.13, 0, 0.6);
    x.filter = 'blur(2px)';
    bokeh(x, W, H, 40, ['rgba(255,210,140,A)', 'rgba(255,180,100,A)'], W * 0.012, W * 0.035, 0, 0.75);
    x.filter = 'none';
    vignette(x, W, H, 0.55); grain(x, W, H, 8);
  },
  // 🔥 Şömine: alttan turuncu ateş ışığı, kıvılcımlar, tuğla izi
  fire(x, W, H) {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#140b07'); g.addColorStop(0.6, '#2a130a'); g.addColorStop(1, '#3a1a0a');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // tuğlalar
    x.globalAlpha = 0.08; x.strokeStyle = '#000'; x.lineWidth = 2;
    for (let y = 0, k = 0; y < H; y += 26, k++) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); for (let xx = (k % 2) * 40; xx < W; xx += 80) { x.beginPath(); x.moveTo(xx, y); x.lineTo(xx, y + 26); x.stroke(); } }
    x.globalAlpha = 1;
    glow(x, W * 0.5, H * 1.02, W * 1.1, 'rgba(255,120,30,A)', 0.75);
    glow(x, W * 0.5, H * 0.95, W * 0.6, 'rgba(255,190,80,A)', 0.6);
    x.filter = 'blur(10px)';
    for (let i = 0; i < 9; i++) {
      const cx = W * (0.25 + rnd() * 0.5), w = W * (0.06 + rnd() * 0.08), h = H * (0.15 + rnd() * 0.22);
      const fg = x.createLinearGradient(0, H, 0, H - h); fg.addColorStop(0, 'rgba(255,200,90,0.9)'); fg.addColorStop(0.5, 'rgba(255,120,30,0.6)'); fg.addColorStop(1, 'rgba(200,40,10,0)');
      x.fillStyle = fg; x.beginPath(); x.moveTo(cx - w, H); x.quadraticCurveTo(cx - w * 0.6, H - h * 0.5, cx, H - h); x.quadraticCurveTo(cx + w * 0.6, H - h * 0.5, cx + w, H); x.fill();
    }
    x.filter = 'blur(1px)';
    for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(255,${150 + rnd() * 80},60,${0.4 + rnd() * 0.5})`; x.beginPath(); x.arc(W * (0.2 + rnd() * 0.6), H * (0.45 + rnd() * 0.5), 1 + rnd() * 2, 0, 7); x.fill(); }
    x.filter = 'none';
    vignette(x, W, H, 0.5); grain(x, W, H, 8);
  },
  // 🌧 Yağmurlu pencere: gece, buğulu cam, uzakta sıcak şehir ışıkları, damlalar
  rain(x, W, H) {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1b2433'); g.addColorStop(0.6, '#26303f'); g.addColorStop(1, '#151a22');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.filter = 'blur(14px)';
    bokeh(x, W, H, 30, ['rgba(255,190,110,A)', 'rgba(255,160,90,A)', 'rgba(180,200,255,A)', 'rgba(255,220,160,A)'], W * 0.03, W * 0.09, 0.35, 0.95);
    x.filter = 'none';
    glow(x, W * 0.5, H * 0.1, W, 'rgba(120,140,170,A)', 0.18);
    // damlalar: üstte parlak, altta gölgeli küçük daireler ve süzülen izler
    for (let i = 0; i < 260; i++) {
      const cx = rnd() * W, cy = rnd() * H, r = 1 + rnd() * rnd() * 7;
      const dg = x.createRadialGradient(cx - r * 0.3, cy - r * 0.4, 0, cx, cy, r);
      dg.addColorStop(0, 'rgba(255,255,255,0.55)'); dg.addColorStop(0.6, 'rgba(200,215,235,0.12)'); dg.addColorStop(1, 'rgba(0,0,0,0.25)');
      x.fillStyle = dg; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
      if (r > 4 && rnd() > 0.5) { x.strokeStyle = 'rgba(210,225,245,0.12)'; x.lineWidth = r * 0.5; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + (rnd() - 0.5) * 6, cy - r * (6 + rnd() * 10)); x.stroke(); }
    }
    // odanın sıcak ışığı camdan yansır
    glow(x, W * 0.15, H * 0.85, W * 0.7, 'rgba(255,170,90,A)', 0.18);
    vignette(x, W, H, 0.45); grain(x, W, H, 6);
  },
};
export const ATMOS = { warm: '🕯 Sıcak ışık', fire: '🔥 Şömine', rain: '🌧 Yağmurlu pencere' };

export function makeAtmos(kind, w = window.innerWidth, h = window.innerHeight) {
  const W = Math.min(900, Math.round(w)), H = Math.round(W * h / w);
  const key = `${kind}:${W}x${H}`;
  if (cache.has(key)) return cache.get(key);
  if (!MAKERS[kind]) return null;
  seed = 7;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  MAKERS[kind](c.getContext('2d', { willReadFrequently: true }), W, H);
  const url = c.toDataURL('image/jpeg', 0.86);
  cache.set(key, url);
  return url;
}
