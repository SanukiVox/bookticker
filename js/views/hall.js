// 🏛 3D ev (three.js): çatı köşkünde U kitaplık + şehre bakan çalışma masası; alt kat eğlence katı (bar, bilardo, sinema, kış bahçesi).
// Kaydırarak etrafa bakılır; rafa dokununca ona yürünür; kitaba dokununca raftan çıkar ve bilgi kartı açılır.
import { state, displayTitle, genreColor, colorFor } from '../store.js';
import { $, $$, coverUrlOf, coverKeyOf, toast, sheet } from '../ui.js';
import { db } from '../db.js';
import { buildHouse, zoneGraph, LOWER, makeWarp } from './house.js';
import { groups, buildLeads, seriesKey, colorKey, hash, lastName, colors, saveColors, dominantColor, lum, openBookPopup } from './shelf.js';

const MODES = { genre: 'Tür', author: 'Yazar', status: 'Durum' };
const LS_MODE = 'shelf.mode';
// Ölçüler (metre)
const CD = 0.34, ROWH = 0.33, ROWS = 9, BASE = 0.14;
const CH = BASE + ROWS * ROWH + 0.03;
// Atlas: her sırt 32×256 piksel, 2048×2048 dokuda 64×8 = 512 sırt
const CELLW = 32, CELLH = 256, AT = 2048, PER = (AT / CELLW) * (AT / CELLH);

let T = null; // three modülü

// ---------- yardımcılar ----------
const hexToRgb = h => { const n = parseInt(String(h).replace('#', '').slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = ([r, g, b]) => `#${[r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A.map((v, i) => v * (1 - t) + B[i] * t)); };
const shade = (h, k) => rgbToHex(hexToRgb(h).map(v => v * k));
const safeHex = c => (/^#[0-9a-f]{6}$/i.test(String(c || '').trim()) ? String(c).trim() : null);
function spineHex(b) {
  const k = colorKey(b);
  if (k && safeHex(colors[k])) return colors[k];
  const g = safeHex(genreColor(b.genre)) || '#7a5a44', o = safeHex(colorFor(seriesKey(b) || displayTitle(b))) || '#5a4a6a';
  return shade(mix(g, o, 0.5), 0.85);
}

function canvasTex(c, { repeat } = {}) {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function woodCanvas(base = '#6b4428', w = 512, h = 512, vertical = false, seed = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 260; i++) {
    const p = rnd() * (vertical ? w : h), a = 0.03 + rnd() * 0.08, lw = 0.5 + rnd() * 2.5;
    x.strokeStyle = rnd() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,220,170,${a * 0.6})`;
    x.lineWidth = lw; x.beginPath();
    for (let t = 0; t <= (vertical ? h : w); t += 16) {
      const wv = Math.sin(t * 0.01 + p) * 3 + Math.sin(t * 0.043 + p * 2) * 1.5;
      vertical ? x.lineTo(p + wv, t) : x.lineTo(t, p + wv);
    }
    x.stroke();
  }
  return c;
}
function planksCanvas() {
  // Tek bir damar dokusu + tahta tahta ton farkı ve derz çizgileri (hızlı)
  const c = woodCanvas('#c9a47a', 1024, 1024, false, 7);
  const x = c.getContext('2d');
  const tones = ['rgba(0,0,0,.05)', 'rgba(255,230,200,.10)', 'rgba(0,0,0,.09)', 'rgba(255,235,210,.14)', 'rgba(0,0,0,.02)'];
  const ph = 128;
  for (let r = 0; r < 1024 / ph; r++) {
    const off = (r % 2) * 300;
    for (let k = -1; k < 4; k++) {
      const len = 420, x0 = k * len + off;
      x.fillStyle = tones[(r * 3 + k + 5) % tones.length]; x.fillRect(x0, r * ph, len, ph);
      x.fillStyle = 'rgba(80,50,20,.25)'; x.fillRect(x0, r * ph, 3, ph);
    }
    x.fillStyle = 'rgba(80,50,20,.3)'; x.fillRect(0, r * ph, 1024, 3);
  }
  return c;
}
function rugCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const x = c.getContext('2d'), m = 512;
  const ring = (r, col) => { x.fillStyle = col; x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.fill(); };
  ring(512, '#d9cdb6'); ring(470, '#a99470'); ring(456, '#efe8da'); ring(330, '#9fb2b8'); ring(316, '#b9a27a'); ring(304, '#f4eee2');
  x.save(); x.translate(m, m);
  for (let i = 0; i < 24; i++) { x.rotate(Math.PI / 12); x.fillStyle = i % 2 ? '#b9a27a' : '#c98f6e'; x.beginPath(); x.ellipse(0, -390, 22, 50, 0, 0, Math.PI * 2); x.fill(); }
  for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); x.fillStyle = '#9fb2b8'; x.beginPath(); x.moveTo(0, -60); x.lineTo(30, -200); x.lineTo(0, -280); x.lineTo(-30, -200); x.closePath(); x.fill(); }
  x.restore(); ring(60, '#b9a27a'); ring(40, '#9fb2b8');
  for (let i = 0; i < 2500; i++) { x.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,240,220,.06)'; x.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2); }
  return c;
}
function plaqueCanvas(title, sub) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, '#f0dca4'); g.addColorStop(0.5, '#caa860'); g.addColorStop(1, '#a8873f');
  x.fillStyle = g; x.beginPath(); x.roundRect(4, 4, 1016, 152, 18); x.fill();
  x.strokeStyle = 'rgba(80,50,10,.6)'; x.lineWidth = 4; x.beginPath(); x.roundRect(16, 16, 992, 128, 12); x.stroke();
  x.fillStyle = '#3a2410'; x.textAlign = 'center'; x.textBaseline = 'middle';
  let fs = 62; x.font = `700 ${fs}px Georgia, 'Times New Roman', serif`;
  while (x.measureText(title).width > 940 && fs > 26) { fs -= 2; x.font = `700 ${fs}px Georgia, 'Times New Roman', serif`; }
  x.fillText(title, 512, sub ? 66 : 80);
  if (sub) { x.font = '400 30px Georgia, serif'; x.fillStyle = 'rgba(58,36,16,.75)'; x.fillText(sub, 512, 118); }
  return c;
}

// Yükseklik tuvalinden normal haritası (yüzey dokusu)
function normalCanvas(src, strength = 2) {
  const w = src.width, h = src.height;
  const d = src.getContext('2d').getImageData(0, 0, w, h).data;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), out = x.createImageData(w, h), o = out.data;
  const hgt = (i, j) => { i = (i + w) % w; j = (j + h) % h; const k = (j * w + i) * 4; return (d[k] + d[k + 1] + d[k + 2]) / 765; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (hgt(i + 1, j) - hgt(i - 1, j)) * strength, dy = (hgt(i, j + 1) - hgt(i, j - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), k = (j * w + i) * 4;
    o[k] = (-dx / l * 0.5 + 0.5) * 255; o[k + 1] = (dy / l * 0.5 + 0.5) * 255; o[k + 2] = (1 / l * 0.5 + 0.5) * 255; o[k + 3] = 255;
  }
  x.putImageData(out, 0, 0);
  return c;
}
// Kumaş örgüsü
function weaveCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 128, 128);
  for (let j = 0; j < 128; j += 4) for (let i = 0; i < 128; i += 4) {
    const on = ((i + j) / 4) % 2 === 0;
    const g = x.createLinearGradient(i, j, on ? i + 4 : i, on ? j : j + 4);
    g.addColorStop(0, '#5a5a5a'); g.addColorStop(0.5, '#c8c8c8'); g.addColorStop(1, '#5a5a5a');
    x.fillStyle = g; x.fillRect(i, j, 4, 4);
  }
  return c;
}
// Sıva / boya pürüzü
function noiseCanvas(n = 256, amp = 40) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'); const img = x.createImageData(n, n), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = 128 + (Math.random() - 0.5) * amp; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  x.filter = 'blur(1px)'; x.drawImage(c, 0, 0);
  return c;
}

// Günün saatine göre evre
function dayPhase(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 7.5 && h < 17) return 'day';
  if (h >= 5.5 && h < 7.5) return 'dawn';
  if (h >= 17 && h < 20.5) return 'dusk';
  return 'night';
}
const PHASE = {
  day: { sky: ['#6fa8dc', '#bcd9f0', '#eaf3f8'], sun: '#fff6d8', light: '#fff1d6', li: 1.6, hemi: 0.75, lamps: 0.55 },
  dawn: { sky: ['#4a5a8c', '#e7a07a', '#f6d2a2'], sun: '#ffd29a', light: '#ffc58f', li: 0.9, hemi: 0.6, lamps: 0.85 },
  dusk: { sky: ['#2c2f5c', '#c0607a', '#f2a65e'], sun: '#ff9d5c', light: '#ffaa70', li: 0.8, hemi: 0.55, lamps: 0.95 },
  night: { sky: ['#05070f', '#0d1530', '#1b2a4a'], moon: true, light: '#8fa8ff', li: 0.35, hemi: 0.45, lamps: 1.15 },
};
// Kemerli pencere: dışı duvar, içi gökyüzü, kayıt (mullion) çizgileri
function windowCanvas(phase) {
  const P = PHASE[phase];
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024;
  const x = c.getContext('2d');
  const arch = () => { x.beginPath(); x.moveTo(40, 1000); x.lineTo(40, 260); x.arc(256, 260, 216, Math.PI, 0); x.lineTo(472, 1000); x.closePath(); };
  x.clearRect(0, 0, 512, 1024);
  x.save(); arch(); x.clip();
  const g = x.createLinearGradient(0, 40, 0, 1000); g.addColorStop(0, P.sky[0]); g.addColorStop(0.6, P.sky[1]); g.addColorStop(1, P.sky[2]);
  x.fillStyle = g; x.fillRect(0, 0, 512, 1024);
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  if (P.moon) {
    for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(255,255,240,${0.3 + rnd() * 0.7})`; const r0 = rnd() * 1.6 + 0.4; x.beginPath(); x.arc(rnd() * 512, rnd() * 760, r0, 0, 7); x.fill(); }
    const mg = x.createRadialGradient(330, 250, 10, 330, 250, 120); mg.addColorStop(0, 'rgba(230,235,255,.5)'); mg.addColorStop(1, 'rgba(230,235,255,0)');
    x.fillStyle = mg; x.fillRect(0, 0, 512, 600);
    x.fillStyle = '#f4f1e2'; x.beginPath(); x.arc(330, 250, 46, 0, 7); x.fill();
    x.fillStyle = P.sky[0]; x.beginPath(); x.arc(350, 238, 40, 0, 7); x.fill();
  } else {
    const sy = phase === 'day' ? 230 : 690;
    const sg = x.createRadialGradient(300, sy, 10, 300, sy, 200); sg.addColorStop(0, P.sun); sg.addColorStop(0.25, `${P.sun}99`); sg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = sg; x.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 7; i++) {
      const cx = rnd() * 512, cy = 120 + rnd() * 520, w = 80 + rnd() * 120;
      x.fillStyle = phase === 'day' ? 'rgba(255,255,255,.75)' : 'rgba(255,200,180,.45)';
      for (let k = 0; k < 5; k++) { x.beginPath(); x.ellipse(cx + (k - 2) * w * 0.22, cy + Math.sin(k) * 8, w * 0.28, w * 0.14, 0, 0, 7); x.fill(); }
    }
  }
  // uzak ağaç siluetleri
  x.fillStyle = phase === 'night' ? '#03050a' : phase === 'day' ? '#4c6b4a' : '#2a2230';
  for (let i = 0; i < 14; i++) { const tx = i * 40 - 10 + rnd() * 20, th = 70 + rnd() * 90; x.beginPath(); x.ellipse(tx, 1000 - th * 0.6, 34, th * 0.6, 0, 0, 7); x.fill(); }
  x.restore();
  // kayıtlar ve çerçeve
  x.strokeStyle = '#2a1a0e'; x.lineWidth = 22; arch(); x.stroke();
  x.lineWidth = 9;
  x.beginPath(); x.moveTo(256, 44); x.lineTo(256, 1000); x.stroke();
  for (const y of [420, 620, 820]) { x.beginPath(); x.moveTo(40, y); x.lineTo(472, y); x.stroke(); }
  x.beginPath(); x.arc(256, 260, 120, Math.PI, 0); x.stroke();
  return c;
}
// Kitap üst/alt/arka yüzü: sayfa kenarı çizgileri
function pagesCanvas() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 16;
  const x = c.getContext('2d');
  x.fillStyle = '#efe5cf'; x.fillRect(0, 0, 64, 16);
  for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(120,95,60,${0.08 + (i % 6 === 0 ? 0.1 : 0)})`; x.fillRect(i, 0, 1, 16); }
  x.fillStyle = 'rgba(80,60,40,.35)'; x.fillRect(0, 0, 3, 16); x.fillRect(61, 0, 3, 16);
  return c;
}
// Dolap arka paneli: her rafın altında gölge, raf üstünde karanlık köşe
function backPanelCanvas() {
  const H = 1024, c = document.createElement('canvas'); c.width = 256; c.height = H;
  const x = c.getContext('2d'); x.fillStyle = '#efeeea'; x.fillRect(0, 0, 256, H);
  const yOf = m => (1 - m / CH) * H;
  for (let r = 0; r < ROWS; r++) {
    const top = BASE + (r + 1) * ROWH, bot = BASE + r * ROWH;
    const g = x.createLinearGradient(0, yOf(top), 0, yOf(top - 0.16));
    g.addColorStop(0, 'rgba(20,20,24,.34)'); g.addColorStop(1, 'rgba(20,20,24,0)');
    x.fillStyle = g; x.fillRect(0, yOf(top), 256, yOf(top - 0.16) - yOf(top));
    const g2 = x.createLinearGradient(0, yOf(bot + 0.05), 0, yOf(bot));
    g2.addColorStop(0, 'rgba(20,20,24,0)'); g2.addColorStop(1, 'rgba(20,20,24,.2)');
    x.fillStyle = g2; x.fillRect(0, yOf(bot + 0.05), 256, yOf(bot) - yOf(bot + 0.05));
  }
  const gs = x.createLinearGradient(0, 0, 256, 0); gs.addColorStop(0, 'rgba(20,20,24,.2)'); gs.addColorStop(0.12, 'rgba(0,0,0,0)'); gs.addColorStop(0.88, 'rgba(0,0,0,0)'); gs.addColorStop(1, 'rgba(20,20,24,.2)');
  x.fillStyle = gs; x.fillRect(0, 0, 256, H);
  return c;
}
// Açık kitap sayfası: satırlar
function openPageCanvas(left) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 360;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(left ? 256 : 0, 0, left ? 0 : 256, 0); g.addColorStop(0, '#d9ccb0'); g.addColorStop(0.12, '#f3ead6'); g.addColorStop(1, '#f6eedc');
  x.fillStyle = g; x.fillRect(0, 0, 256, 360);
  x.fillStyle = 'rgba(50,40,30,.55)';
  let seed = left ? 5 : 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let y = 40; y < 330; y += 11) { const w = y > 300 && left ? 80 : 180 + rnd() * 10; if (rnd() > 0.93) continue; x.fillRect(left ? 46 : 30, y, w, 3); }
  return c;
}

// Bir sırt hücresini atlasa çiz
function drawSpine(x, cx, cy, b) {
  const col = spineHex(b), light = lum(col) > 0.6;
  const h = hash(b.id), sk = seriesKey(b), hs = sk ? hash(sk) : h;
  x.save(); x.translate(cx, cy);
  x.fillStyle = col; x.fillRect(0, 0, CELLW, CELLH);
  const g = x.createLinearGradient(0, 0, CELLW, 0);
  g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(0.25, 'rgba(255,255,255,.14)'); g.addColorStop(0.55, 'rgba(255,255,255,.03)'); g.addColorStop(1, 'rgba(0,0,0,.4)');
  x.fillStyle = g; x.fillRect(0, 0, CELLW, CELLH);
  const band = sk ? 1 + (hs >> 9) % 2 : (h >> 9) % 3;
  x.fillStyle = 'rgba(232,200,120,.85)';
  if (band) { const y1 = band === 1 ? 22 : CELLH - 30; x.fillRect(0, y1, CELLW, 2); x.fillRect(0, y1 + 5, CELLW, 2); }
  const fg = light ? '#2a1c13' : '#f8efe2';
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (sk && b.seriesOrder != null && b.seriesOrder !== '') { x.font = '700 13px Georgia, serif'; x.fillText(String(b.seriesOrder).replace('.', ','), CELLW / 2, 11); }
  x.font = '500 8px Helvetica, Arial, sans-serif'; x.globalAlpha = 0.85;
  x.fillText(lastName(b.author).slice(0, 7), CELLW / 2, CELLH - 9); x.globalAlpha = 1;
  // başlık: dikey
  x.translate(CELLW / 2, CELLH / 2 + 2); x.rotate(Math.PI / 2);
  let t = displayTitle(b), fs = 15;
  x.font = `600 ${fs}px Georgia, 'Times New Roman', serif`;
  const maxL = CELLH - 64;
  if (x.measureText(t).width > maxL) { fs = 13; x.font = `600 ${fs}px Georgia, serif`; }
  while (x.measureText(t).width > maxL && t.length > 3) t = `${t.slice(0, -2).trimEnd()}…`;
  x.fillText(t, 0, 0);
  if (b.favorite) { x.fillStyle = '#ff9fbf'; x.font = '10px sans-serif'; x.fillText('♥', -maxL / 2 - 10, 0); }
  x.restore();
  if (b.status === 'Okunuyor') { x.strokeStyle = 'rgba(255,214,120,.95)'; x.lineWidth = 3; x.strokeRect(cx + 1.5, cy + 1.5, CELLW - 3, CELLH - 3); }
}

// ---------- Ekran: sıcak bir çalışma odası ----------
// Oda dikdörtgen: z<0 yarısı U biçiminde tavana kadar kitaplık + ortada çalışma masası,
// z>0 yarısı oturma köşesi (L koltuk, sehpa, halı, TV sağ duvarda, uzak duvarda pencere).
const BAYW = 0.88, SLOTW = BAYW - 0.05, NS = 5, NA = 5; // kısa duvar ve her kolda bölme sayısı
const ROOMW = 2 * CD + NS * BAYW, HALF = 5.0, CEIL = 3.5;
const DOOR = { z: 0.66, w: 0.96, h: 2.2 };
const V = { garden: { p: [-3.3, 1.6, 2.5], yaw: -0.78, pitch: -0.14 }, bar: { p: [0.3, 1.55, 0.3], yaw: 0, pitch: -0.12 }, lounge: { p: [1.7, 1.6, -3.1], yaw: -2.2, pitch: -0.22 }, sofa: { p: [-1.9, 1.12, 3.0], yaw: 1.38, pitch: 0.02 }, window: { p: [0.2, 1.6, 2.2], yaw: Math.PI, pitch: 0.04 }, hall: { p: [3.75, 1.6, 1.55], yaw: 0.18, pitch: 0.24 }, bath: { p: [3.35, 1.6, 2.3], yaw: 2.35, pitch: -0.08 }, lift: { p: [4.85, 1.62, 1.35], yaw: -0.96, pitch: 0 },
  // 1. kat (zemin + 3,8 m)
  f1entry: { p: [4.0, 5.4, 0.1], yaw: -Math.PI / 2, pitch: 0 }, living: { p: [2.05, 5.4, -0.7], yaw: -1.1, pitch: -0.14 }, dining: { p: [2.0, 5.4, 1.4], yaw: -1.25, pitch: -0.1 },
  kitchen: { p: [0.4, 5.4, 0.9], yaw: Math.PI - 0.2, pitch: -0.12 }, terrace: { p: [2.2, 5.4, 5.9], yaw: -2.36, pitch: -0.05 }, wc1: { p: [3.15, 5.4, 2.2], yaw: 2.5, pitch: -0.1 },
  // 2. kat (zemin + 7,6 m)
  f2hall: { p: [4.15, 9.2, 1.0], yaw: -1.13, pitch: -0.02 }, master: { p: [1.5, 9.2, -1.4], yaw: -1.25, pitch: -0.12 }, dressing: { p: [-0.35, 9.2, -0.2], yaw: -2.3, pitch: -0.1 },
  ensuite: { p: [-1.2, 9.2, 3.1], yaw: Math.PI, pitch: -0.15 }, guest: { p: [1.2, 9.2, 2.35], yaw: 2.4, pitch: -0.12 }, bath2: { p: [3.75, 9.2, 2.35], yaw: 2.3, pitch: -0.12 }, mBalcony: { p: [1.913, 9.2, -5.333], yaw: -1.28, pitch: -0.2 }, gBalcony: { p: [2.8, 9.2, 5.567], yaw: -1.57, pitch: -0.22 },
  // çatı terası (zemin + 11,4 m)
  roofLounge: { p: [1.8, 13.0, -0.7], yaw: -0.67, pitch: -0.12 }, roofBar: { p: [0.6, 13.0, -0.4], yaw: -2.6, pitch: -0.08 },
  roofView: { p: [0.5, 13.0, 4.55], yaw: Math.PI, pitch: -0.12 }, roofDeck: { p: [1.0, 13.0, 3.7], yaw: -1.95, pitch: -0.15 } };

// Üst katlar genişletildi: bakış noktaları da aynı oranda açılır
{ const WP = makeWarp(ROOMW); for (const v of Object.values(V)) if (v.p[1] > 3.8 + 0.4) { v.p[0] = WP.wx(v.p[0]); v.p[2] = WP.wz(v.p[2]); } }

// ---- Çatı köşkü = çalışma katı: eski odanın U kitaplığı ve masası çatıya taşındı ----
// U'nun yerel koordinatları (eski oda: kısa duvar z=-HALF, kollar ±x) çatıda -90° döndürülür: açık ucu batıdaki cama (şehre) bakar.
const UP3 = 3 * 3.8, UO = { x: -2.55, z: -1.9 }, UR = -Math.PI / 2, DZ = 3.6;
const uX = (x, z) => UO.x - z, uZ = (x, z) => UO.z + x;
const uV = (p, yaw, pitch) => ({ p: [uX(p[0], p[2]), UP3 + p[1], uZ(p[0], p[2])], yaw: yaw - UR, pitch });
Object.assign(V, { lib: uV([0, 1.6, 1.5], 0, 0.12), desk: uV([0, 1.42, DZ - 0.75], Math.PI, 0.02), roofLounge: { p: [-2.4, UP3 + 1.6, 2.2], yaw: -1.75, pitch: -0.16 } });

export async function renderHall(view) {
  let mode = localStorage.getItem(LS_MODE) || 'genre';
  if (!MODES[mode]) mode = 'genre';
  document.body.classList.add('shelf-mode');
  view.innerHTML = `<div class="hall">
    <canvas id="hall-cv"></canvas>
    <div class="hall-top">
      <a class="icon-btn" href="#/" aria-label="Geri"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></a>
      <b id="hall-title">Çalışma Odası</b>
      <button class="icon-btn" id="hall-gm" aria-label="Görüntü kipi" title="Gerçekçi / Akıcı" style="font-size:17px">${(localStorage.getItem('hall.gmode') || 'real') === 'fast' ? '⚡' : '✨'}</button>
      <button class="icon-btn" id="hall-walk" aria-label="Puhu ile gez" title="Puhu ile gez" style="font-size:18px">🦉</button>
      <button class="icon-btn" id="hall-amb" aria-label="Okuma sesleri ve müzik" style="font-size:18px">🎵</button>
      <button class="icon-btn" id="hall-snd" aria-label="Ses" style="font-size:18px">${localStorage.getItem('hall.sound') === '0' ? '🔇' : '🔊'}</button>
      <div class="seg mini">${Object.entries(MODES).map(([k, l]) => `<button class="${k === mode ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>
    </div>
    <div class="hall-hint" id="hall-hint">👆 Kaydırarak etrafına bak · rafa dokunup yaklaş · kitaba dokun</div>
    <div class="hall-bar">
      <button class="hall-btn ghost hall-nav" id="hall-prev" hidden aria-label="Önceki bölme">‹</button>
      <button class="hall-btn" id="hall-climb" hidden>🪜 Çık</button>
      <span id="hall-views" class="hall-views"></span>
      <button class="hall-btn ghost hall-nav" id="hall-next" hidden aria-label="Sonraki bölme">›</button>
    </div>
    <a class="hall-flat" href="#/shelf" aria-label="Düz raflar">▤</a>
    <div class="hall-fade" id="hall-fade"></div>
    <div class="hall-pad" id="hall-pad" hidden>
      <button data-k="up" aria-label="İleri">▲</button><button data-k="left" aria-label="Sola dön">◀</button><button data-k="right" aria-label="Sağa dön">▶</button><button data-k="down" aria-label="Geri">▼</button>
    </div>
    <div class="hall-load" id="hall-load">Oda hazırlanıyor…</div>
  </div>`;
  try { T = await import('../../vendor/three.module.min.js'); }
  catch { $('#hall-load', view).textContent = '3D motoru yüklenemedi (internet bağlantısını kontrol et).'; return () => document.body.classList.remove('shelf-mode'); }

  const cv = $('#hall-cv', view);
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); }
  catch { $('#hall-load', view).textContent = 'Bu cihaz 3D görüntüyü desteklemiyor. "▤" ile düz raflara geçebilirsin.'; return () => document.body.classList.remove('shelf-mode'); }
  let quality = Number(localStorage.getItem('hall.q') || 2);
  const dprFor = q => Math.min(window.devicePixelRatio || 1, q >= 2 ? 2 : 1.25);   // dururken
  const dprMove = () => Math.min(window.devicePixelRatio || 1, quality >= 2 ? 1 : 0.8); // hareket ederken
  let lowRes = false;
  const setRes = low => {
    if (low === lowRes) return;
    lowRes = low;
    const sz = renderer.getSize(new T.Vector2());
    renderer.setPixelRatio(low ? dprMove() : dprFor(quality));
    renderer.setSize(sz.x, sz.y, false);
    if (!low && composer) composer.setSize(sz.x, sz.y);
  };
  renderer.setPixelRatio(dprFor(quality));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // oda sabit: gölgeler bir kez hesaplanır, gerekince yenilenir
  const refreshShadows = () => { renderer.shadowMap.needsUpdate = true; };
  const scene = new T.Scene();
  scene.background = new T.Color('#ece5d8');
  const camera = new T.PerspectiveCamera(72, 1, 0.03, 40);
  const disposables = [];
  const keep = o => { disposables.push(o); return o; };
  const phase = dayPhase(), PH = PHASE[phase];
  const hemi = new T.HemisphereLight('#fff6e8', '#9a8468', PH.hemi * 0.22); scene.add(hemi);
  // Görüntü kipi: 'real' = durunca gerçekçi (gölge, ışık haritası, köşe gölgesi), hareket ederken sade; 'fast' = hep sade
  let gmode = localStorage.getItem('hall.gmode') || 'real';
  let envTex = null, motion = null; // motion: sade çizim açık mı
  const envK = phase === 'night' ? 0.22 : 0.45;
  const applyEnvK = () => scene.traverse(o => { for (const m of [].concat(o.material || [])) if ('envMapIntensity' in m) m.envMapIntensity = envK; });
  // Gerçek bir dairenin ışık haritası (Poly Haven, CC0): yumuşak ortam ışığı ve yansımalar
  (async () => {
    try {
      const { EXRLoader } = await import('../../vendor/three-addons/loaders/EXRLoader.js');
      const tex = await new EXRLoader().loadAsync('vendor/hdri/apartment.exr');
      tex.mapping = T.EquirectangularReflectionMapping;
      const pm = new T.PMREMGenerator(renderer);
      const env = pm.fromEquirectangular(tex).texture; tex.dispose(); pm.dispose();
      envTex = env; keep(env); if (gmode === 'real' && !motion) scene.environment = env; applyEnvK();
      setTimeout(warmUp, 50);
      requestRender();
    } catch (e) { console.warn('ortam haritası', e); }
  })();

  // Ahşap: renk dokusu + aynı damarlardan yüzey dokusu
  function woodMat(base, w, h, vert, seed, rough) {
    const cnv = woodCanvas(base, w, h, vert, seed);
    const n = keep(new T.CanvasTexture(normalCanvas(cnv, 3))); n.wrapS = n.wrapT = T.RepeatWrapping;
    return keep(new T.MeshStandardMaterial({ map: keep(canvasTex(cnv)), roughness: rough, normalMap: n, normalScale: new T.Vector2(0.5, 0.5) }));
  }
  const repTex = (c, rep) => { const t = keep(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); return t; };
  const weaveN = repTex(normalCanvas(weaveCanvas(), 4), 6);
  const plasterN = repTex(normalCanvas(noiseCanvas(256, 50), 2), 4);
  const M = {
    wood: woodMat('#d6b88f', 512, 512, true, 3, 0.55),
    dark: woodMat('#b38d64', 512, 512, true, 9, 0.5),
    shelf: woodMat('#dcc29c', 512, 128, false, 5, 0.5),
    back: keep(new T.MeshStandardMaterial({ map: keep(canvasTex(backPanelCanvas())) })),
    pages: keep(new T.MeshStandardMaterial({ map: keep(canvasTex(pagesCanvas())) })),
    brass: keep(new T.MeshStandardMaterial({ color: '#c9a25a', metalness: 1, roughness: 0.32 })),
    metal: keep(new T.MeshStandardMaterial({ color: '#b8b3a8', metalness: 0.9, roughness: 0.35 })),
    bulb: keep(new T.MeshBasicMaterial({ color: '#ffe4ad' })),
    plaster: keep(new T.MeshStandardMaterial({ color: '#f3eee5', roughness: 0.95, normalMap: plasterN, normalScale: new T.Vector2(0.35, 0.35) })),
    panel: keep(new T.MeshStandardMaterial({ color: '#e9e2d4', roughness: 0.55 })),
    ceiling: keep(new T.MeshStandardMaterial({ color: '#fbf8f2', roughness: 0.95 })),
    white: keep(new T.MeshStandardMaterial({ color: '#f2ede4', roughness: 0.3 })),
    fabric: keep(new T.MeshStandardMaterial({ color: '#ddd2bd', roughness: 0.98, normalMap: weaveN, normalScale: new T.Vector2(0.6, 0.6) })),
    fabric2: keep(new T.MeshStandardMaterial({ color: '#c9a48a', roughness: 0.98, normalMap: weaveN, normalScale: new T.Vector2(0.6, 0.6) })),
    pillow1: keep(new T.MeshStandardMaterial({ color: '#c98f6e', roughness: 0.98, normalMap: weaveN })),
    pillow2: keep(new T.MeshStandardMaterial({ color: '#9fb5a0', roughness: 0.98, normalMap: weaveN })),
    green: keep(new T.MeshStandardMaterial({ color: '#4d7a45', roughness: 0.7 })),
    pot: keep(new T.MeshStandardMaterial({ color: '#d08f6a', roughness: 0.75 })),
    black: keep(new T.MeshPhongMaterial({ color: '#0c0e12', shininess: 90, specular: '#444' })),
    caseB: keep(new T.MeshStandardMaterial({ color: '#17181b', roughness: 0.42, metalness: 0.35 })),
    caseW: keep(new T.MeshStandardMaterial({ color: '#f4f3ef', roughness: 0.28 })),
    led: keep(new T.MeshBasicMaterial({ color: '#fff1d6' })),
  };
  M.pages.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', ''); };
  M.pages.customProgramCacheKey = () => 'pages-nocolor';
  async function loadCoverTexture(k) {
    try {
      const u = await coverUrlOf(k); if (!u) return null;
      const img = new Image(); img.crossOrigin = 'anonymous';
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = u; });
      const t = keep(new T.Texture(img)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
      return t;
    } catch { return null; }
  }
  const box = (w, h, d, mat, x, y, z, parent) => { const m = new T.Mesh(keep(new T.BoxGeometry(w, h, d)), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const cyl = (rt, rb, h, mat, x, y, z, parent, seg = 20) => { const m = new T.Mesh(keep(new T.CylinderGeometry(rt, rb, h, seg)), mat); m.position.set(x, y, z); parent.add(m); return m; };

  // ---------- Bölmeler (U sırasıyla: sol kol ortadan köşeye, kısa duvar soldan sağa, sağ kol köşeden ortaya) ----------
  function bayFrames() {
    const out = [], L = HALF, W = ROOMW;
    for (let m = NA - 1; m >= 0; m--) out.push({ wall: 'L', x: -W / 2 + CD / 2, z: -L + CD + (m + 0.5) * BAYW, rotY: Math.PI / 2 });
    for (let k = 0; k < NS; k++) out.push({ wall: 'S', x: -W / 2 + CD + (k + 0.5) * BAYW, z: -L + CD / 2, rotY: 0 });
    for (let m = 0; m < NA; m++) out.push({ wall: 'R', x: W / 2 - CD / 2, z: -L + CD + (m + 0.5) * BAYW, rotY: -Math.PI / 2 });
    return out.map(f => ({ ...f, x: uX(f.x, f.z), y: UP3, z: uZ(f.x, f.z), rotY: f.rotY + UR }));
  }

  let studyG = null, roomG = null;
  let HS = null, world = null, bays = [], pick = [], frontMeshes = [], bodyMesh = null, bookIndex = [], ladder = null;

  const CAB = 2; // alttaki iki raf yüksekliği kapaklı dolap
  function buildBay(f, i) {
    const g = new T.Group();
    g.position.set(f.x, f.y || 0, f.z); g.rotation.y = f.rotY;
    const CHH = BASE + ROWS * ROWH + 0.03;
    box(BAYW - 0.02, CHH, 0.02, M.back, 0, CHH / 2, -CD / 2 + 0.012, g);
    for (const sx of [-1, 1]) box(0.03, CHH, CD, M.caseB, sx * (BAYW / 2 - 0.015), CHH / 2, 0, g);
    for (let r = CAB; r <= ROWS; r++) { box(BAYW - 0.06, 0.025, CD, M.caseW, 0, BASE + r * ROWH, 0, g); box(BAYW - 0.06, 0.012, 0.012, M.caseB, 0, BASE + r * ROWH, CD / 2 - 0.004, g);
      if (r < ROWS) box(BAYW - 0.1, 0.004, 0.01, M.led, 0, BASE + (r + 1) * ROWH - 0.016, CD / 2 - 0.03, g); }
    box(BAYW, BASE, CD + 0.02, M.caseB, 0, BASE / 2, 0.01, g);
    // alt kısım: kapaklı dolap (çerçeveli iki kapak, pirinç kulp) ve üstünde tezgâh
    {
      const ch = CAB * ROWH, cy = BASE + ch / 2, dw = (BAYW - 0.07) / 2, dh = ch - 0.03, fz = CD / 2 + 0.005;
      for (const sx of [-1, 1]) {
        const x = sx * (dw / 2 + 0.006);
        box(dw, dh, 0.02, M.caseW, x, cy, fz, g);
        box(0.012, dh * 0.42, 0.016, M.caseB, -sx * (dw / 2 - 0.04) + x, cy + dh * 0.12, fz + 0.016, g); // ince siyah kulp
      }
      box(BAYW + 0.004, 0.025, CD + 0.08, M.caseB, 0, BASE + ch, 0.03, g);
    }
    box(BAYW + 0.004, CEIL - CHH, CD + 0.04, M.caseB, 0, CHH + (CEIL - CHH) / 2, 0.01, g); // tavana kadar korniş
    box(BAYW - 0.06, 0.006, 0.02, M.led, 0, CHH + 0.004, CD / 2 - 0.02, g);
    g.updateMatrixWorld(true);
    g.traverse(o => { o.userData.bay = i; if (o.isMesh) pick.push(o); });
    return g;
  }

  // ---------- Kış bahçesi: cam oda, hasır takım, bitkiler ----------
  // Kabarık minder: kutuyu elipsoide doğru şişir
  function pillowGeo(w, h, d, puff = 0.55) {
    const geo = new T.BoxGeometry(w, h, d, 10, 5, 10);
    const pa = geo.attributes.position, v = new T.Vector3();
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i);
      const nx = v.x / (w / 2), ny = v.y / (h / 2), nz = v.z / (d / 2), len = Math.hypot(nx, ny, nz) || 1;
      const ex = (nx / len) * (w / 2), ey = (ny / len) * (h / 2), ez = (nz / len) * (d / 2);
      pa.setXYZ(i, v.x + (ex - v.x) * puff, v.y + (ey - v.y) * puff, v.z + (ez - v.z) * puff);
    }
    geo.computeVertexNormals();
    return keep(geo);
  }
  function rattanCanvas() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); x.fillStyle = '#b98a52'; x.fillRect(0, 0, 128, 128);
    for (let j = 0; j < 128; j += 8) for (let i = 0; i < 128; i += 8) {
      const on = ((i + j) / 8) % 2 === 0;
      const g2 = x.createLinearGradient(i, j, on ? i + 8 : i, on ? j : j + 8);
      g2.addColorStop(0, '#7a5530'); g2.addColorStop(0.5, '#d9aa6a'); g2.addColorStop(1, '#7a5530');
      x.fillStyle = g2; x.fillRect(i + 0.5, j + 0.5, 7, 7);
    }
    return c;
  }
  // Açık renk büyük taşlar (döşeme taşı): döşenebilir Voronoi, aralarda derz
  let stonesCache = null;
  function tilesCanvas() {
    if (stonesCache) return stonesCache;
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'), img = x.createImageData(N, N), d = img.data;
    let sd = 5; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const seeds = [];
    for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) seeds.push([(gx + 0.2 + rnd() * 0.6) * N / 4, (gy + 0.2 + rnd() * 0.6) * N / 4]);
    const tones = seeds.map(() => { const t = 0.82 + rnd() * 0.14, w = rnd(); return [236 * t + w * 8, 228 * t + w * 4, 214 * t - w * 4]; });
    for (let y = 0; y < N; y++) for (let xx = 0; xx < N; xx++) {
      let b1 = 1e9, b2 = 1e9, bi = 0;
      for (let i = 0; i < seeds.length; i++) {
        let dx = Math.abs(xx - seeds[i][0]), dy = Math.abs(y - seeds[i][1]);
        if (dx > N / 2) dx = N - dx; if (dy > N / 2) dy = N - dy;
        const dd = dx * dx + dy * dy;
        if (dd < b1) { b2 = b1; b1 = dd; bi = i; } else if (dd < b2) b2 = dd;
      }
      const edge = Math.sqrt(b2) - Math.sqrt(b1), k = (y * N + xx) * 4, tn = tones[bi];
      const n = (rnd() - 0.5) * 14;
      if (edge < 5) { const g2 = 150 + edge * 8; d[k] = g2; d[k + 1] = g2 - 4; d[k + 2] = g2 - 12; }
      else { const sh = edge < 12 ? 0.92 + edge / 150 : 1; d[k] = tn[0] * sh + n; d[k + 1] = tn[1] * sh + n; d[k + 2] = tn[2] * sh + n; }
      d[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    stonesCache = c;
    return c;
  }
  // Camın ardındaki bahçe manzarası
  function gardenViewCanvas() {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 512;
    const x = c.getContext('2d');
    const P = PHASE[phase];
    const g2 = x.createLinearGradient(0, 0, 0, 512); g2.addColorStop(0, P.sky[0]); g2.addColorStop(0.55, P.sky[1]); g2.addColorStop(1, P.sky[2]);
    x.fillStyle = g2; x.fillRect(0, 0, 2048, 512);
    let sd = 9; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    if (P.moon) for (let i = 0; i < 220; i++) { x.fillStyle = `rgba(255,255,240,${0.3 + rnd() * 0.6})`; x.fillRect(rnd() * 2048, rnd() * 260, 1.5, 1.5); }
    const night = phase === 'night';
    for (const [baseY, col, sz] of [[330, night ? '#0b1410' : '#6f8f6a', 70], [380, night ? '#08100c' : '#4f7348', 60], [430, night ? '#050b08' : '#3d5f39', 50]]) {
      x.fillStyle = col;
      for (let i = 0; i < 70; i++) { const tx = rnd() * 2048, th = sz + rnd() * sz * 1.4; x.beginPath(); x.ellipse(tx, baseY - th * 0.4, sz * (0.5 + rnd() * 0.6), th * 0.6, 0, 0, 7); x.fill(); }
      x.fillRect(0, baseY, 2048, 512 - baseY);
    }
    x.fillStyle = night ? '#0a120c' : '#7fa35f'; x.fillRect(0, 440, 2048, 72);
    if (!night) for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(255,255,255,${rnd() * 0.12})`; x.fillRect(rnd() * 2048, 440 + rnd() * 72, 2, 2); }
    return c;
  }
  function buildGarden(g, W, L) {
    const GX0 = -W / 2, GX1 = -W / 2 - 4.4, GZ0 = DOOR.z - 2.3, GZ1 = DOOR.z + 2.3, GH = 2.7, cxg = (GX0 + GX1) / 2, czg = (GZ0 + GZ1) / 2, gw = GX0 - GX1, gd = GZ1 - GZ0;
    const frameM = keep(new T.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.35 }));
    const glassM = keep(new T.MeshStandardMaterial({ color: '#dfeef0', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.12, depthWrite: false, side: T.DoubleSide }));
    // kapı kasası ve açık iki kanat
    const dz1 = DOOR.z - DOOR.w / 2, dz2 = DOOR.z + DOOR.w / 2;
    box(0.14, DOOR.h + 0.08, 0.06, frameM, GX0, (DOOR.h + 0.08) / 2, dz1 - 0.03, g); box(0.14, DOOR.h + 0.08, 0.06, frameM, GX0, (DOOR.h + 0.08) / 2, dz2 + 0.03, g);
    box(0.14, 0.08, DOOR.w + 0.12, frameM, GX0, DOOR.h + 0.04, DOOR.z, g);
    for (const [hz, sgn] of [[dz1, 1], [dz2, -1]]) {
      const leaf = new T.Group(); leaf.position.set(GX0 + 0.03, 0, hz); leaf.rotation.y = sgn * 1.25;
      const lw = DOOR.w / 2 - 0.01;
      box(0.04, DOOR.h - 0.02, 0.04, frameM, 0, (DOOR.h - 0.02) / 2, sgn * 0.02, leaf); box(0.04, DOOR.h - 0.02, 0.04, frameM, 0, (DOOR.h - 0.02) / 2, sgn * (lw - 0.02), leaf);
      for (const y of [0.04, 0.9, DOOR.h - 0.04]) box(0.04, 0.05, lw, frameM, 0, y, sgn * lw / 2, leaf);
      const gl = new T.Mesh(keep(new T.PlaneGeometry(lw - 0.06, DOOR.h - 0.12)), glassM); gl.rotation.y = Math.PI / 2; gl.position.set(0, DOOR.h / 2, sgn * lw / 2); leaf.add(gl);
      const knob = new T.Mesh(keep(new T.SphereGeometry(0.025, 10, 8)), M.brass); knob.position.set(0.04, 1.0, sgn * (lw - 0.1)); leaf.add(knob);
      g.add(leaf);
    }
    // dış görünüm (cam ardındaki bahçe) — üç yanı saran büyük bir kuşak
    const vt = keep(canvasTex(gardenViewCanvas()));
    vt.wrapS = T.RepeatWrapping; vt.repeat.set(1.3, 1);
    // yalnız bahçenin dış yanını saran yay (evin içine taşıp öbür odaları örtmesin)
    const view = new T.Mesh(keep(new T.CylinderGeometry(9, 9, 7, 40, 1, true, Math.PI * 0.85, Math.PI * 1.3)), keep(new T.MeshBasicMaterial({ map: vt, side: T.BackSide })));
    view.position.set(cxg, 2.6, czg); g.add(view);
    const lawn = new T.Mesh(keep(new T.CircleGeometry(9, 40)), keep(new T.MeshStandardMaterial({ color: phase === 'night' ? '#16241a' : '#6f9a55', roughness: 1 })));
    lawn.rotation.x = -Math.PI / 2; lawn.position.set(cxg, -0.02, czg); g.add(lawn);
    // zemin: pişmiş toprak karo
    const tt = keep(canvasTex(tilesCanvas(), { repeat: [gw / 2.6, gd / 2.6] }));
    const tn = keep(new T.CanvasTexture(normalCanvas(tilesCanvas(), 4))); tn.wrapS = tn.wrapT = T.RepeatWrapping; tn.repeat.copy(tt.repeat);
    const gf = new T.Mesh(keep(new T.PlaneGeometry(gw, gd)), keep(new T.MeshStandardMaterial({ map: tt, normalMap: tn, normalScale: new T.Vector2(0.7, 0.7), roughness: 0.75 })));
    gf.rotation.x = -Math.PI / 2; gf.position.set(cxg, 0.002, czg); g.add(gf);
    // alçak beyaz duvar + cam duvarlar + çerçeveler
    const knee = 0.55;
    box(0.12, knee, gd, frameM, GX1, knee / 2, czg, g);
    box(gw, knee, 0.12, frameM, cxg, knee / 2, GZ0, g); box(gw, knee, 0.12, frameM, cxg, knee / 2, GZ1, g);
    const glass = (w, h, x, y, z, ry) => { const m = new T.Mesh(keep(new T.PlaneGeometry(w, h)), glassM); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); };
    glass(gd, GH - knee, GX1, knee + (GH - knee) / 2, czg, Math.PI / 2);
    glass(gw, GH - knee, cxg, knee + (GH - knee) / 2, GZ0, 0); glass(gw, GH - knee, cxg, knee + (GH - knee) / 2, GZ1, 0);
    for (let zz = GZ0; zz <= GZ1 + 0.01; zz += gd / 6) box(0.06, GH - knee, 0.06, frameM, GX1, knee + (GH - knee) / 2, zz, g);
    for (let xx = GX1; xx <= GX0 + 0.01; xx += gw / 6) { box(0.06, GH - knee, 0.06, frameM, xx, knee + (GH - knee) / 2, GZ0, g); box(0.06, GH - knee, 0.06, frameM, xx, knee + (GH - knee) / 2, GZ1, g); }
    box(0.08, 0.08, gd, frameM, GX1, GH, czg, g); box(gw, 0.08, 0.08, frameM, cxg, GH, GZ0, g); box(gw, 0.08, 0.08, frameM, cxg, GH, GZ1, g);
    // cam çatı: duvardan dışa doğru eğimli
    const rise = 0.9, slope = Math.hypot(gw, rise), ang = Math.atan2(rise, gw);
    const roof = new T.Mesh(keep(new T.PlaneGeometry(slope, gd)), glassM); roof.rotation.x = -Math.PI / 2; roof.rotateOnWorldAxis(new T.Vector3(0, 0, 1), ang);
    roof.position.set(cxg, GH + rise / 2, czg); g.add(roof);
    for (let zz = GZ0; zz <= GZ1 + 0.01; zz += gd / 6) { const rb = box(slope, 0.06, 0.06, frameM, cxg, GH + rise / 2, zz, g); rb.rotation.z = ang; }
    // evin dış cephesi (bahçeden görünen yüz), kapı boşluklu
    const facade = keep(new T.MeshStandardMaterial({ color: '#f3ece0', emissive: '#4a4236', roughness: 0.9, normalMap: plasterN, normalScale: new T.Vector2(0.4, 0.4) }));
    const fz1 = DOOR.z - DOOR.w / 2, fz2 = DOOR.z + DOOR.w / 2;
    const fw = (w, h, y, z) => { const m = new T.Mesh(keep(new T.PlaneGeometry(w, h)), facade); m.position.set(GX0 - 0.01, y, z); m.rotation.y = -Math.PI / 2; g.add(m); };
    fw(fz1 - GZ0, GH + rise, (GH + rise) / 2, (GZ0 + fz1) / 2); fw(GZ1 - fz2, GH + rise, (GH + rise) / 2, (fz2 + GZ1) / 2);
    fw(DOOR.w, GH + rise - DOOR.h, DOOR.h + (GH + rise - DOOR.h) / 2, DOOR.z);
    // bitişik duvar: odanın dış cephesi (kapı dışında) kış bahçesinden bakınca
    // ışık zinciri
    const bulbs = new T.InstancedMesh(keep(new T.SphereGeometry(0.025, 8, 6)), keep(new T.MeshBasicMaterial({ color: '#ffd98a' })), 60);
    const m4 = new T.Matrix4();
    for (let i = 0; i < 60; i++) { const t = i / 59, zz = GZ0 + 0.3 + t * (gd - 0.6), sag = Math.sin(t * Math.PI * 3) ** 2 * 0.18; m4.makeTranslation(GX1 + 0.6 + t * 0.1, GH - 0.1 - sag, zz); bulbs.setMatrixAt(i, m4); }
    g.add(bulbs);
    const gl1 = new T.PointLight('#ffd49a', (phase === 'night' ? 7 : 3) * PH.lamps, 0, 1.8); gl1.position.set(cxg, 2.2, czg); g.add(gl1);

    // ---- hasır takım: kanepe, iki koltuk, yuvarlak cam masa; kabarık minderler ----
    const rt = keep(canvasTex(rattanCanvas(), { repeat: [3, 3] }));
    const rn = keep(new T.CanvasTexture(normalCanvas(rattanCanvas(), 5))); rn.wrapS = rn.wrapT = T.RepeatWrapping; rn.repeat.set(3, 3);
    const rattan = keep(new T.MeshStandardMaterial({ map: rt, normalMap: rn, roughness: 0.75 }));
    const cush = keep(new T.MeshStandardMaterial({ color: '#f3ede2', roughness: 1, normalMap: weaveN, normalScale: new T.Vector2(0.5, 0.5) }));
    const cushes = ['#e8b9a0', '#a9c3b0', '#e9d9a8', '#c7b2d6'].map(c => keep(new T.MeshStandardMaterial({ color: c, roughness: 1, normalMap: weaveN })));
    const set = new T.Group(); set.position.set(cxg - 0.2, 0, czg - 0.2); g.add(set);
    function chair(x, z, ry, wide = 1) {
      const c = new T.Group(); c.position.set(x, 0, z); c.rotation.y = ry;
      const w = 0.78 * wide;
      const base = new T.Mesh(pillowGeo(w, 0.36, 0.78, 0.25), rattan); base.position.y = 0.2; c.add(base);
      const back = new T.Mesh(pillowGeo(w, 0.55, 0.16, 0.3), rattan); back.position.set(0, 0.62, -0.33); c.add(back);
      for (const sx of [-1, 1]) { const arm = new T.Mesh(pillowGeo(0.14, 0.34, 0.74, 0.35), rattan); arm.position.set(sx * (w / 2 - 0.05), 0.52, 0); c.add(arm); }
      const seat = new T.Mesh(pillowGeo(w - 0.22, 0.16, 0.62, 0.75), cush); seat.position.set(0, 0.45, 0.04); c.add(seat);
      const backC = new T.Mesh(pillowGeo(w - 0.24, 0.46, 0.18, 0.8), cush); backC.position.set(0, 0.74, -0.22); backC.rotation.x = -0.18; c.add(backC);
      const n = wide > 1 ? 2 : 1;
      for (let k = 0; k < n; k++) { const pl = new T.Mesh(pillowGeo(0.34, 0.3, 0.12, 0.9), cushes[(Math.round(x * 7 + k) % 4 + 4) % 4]); pl.position.set(n > 1 ? (k ? 0.32 : -0.32) : 0.1, 0.68, -0.08); pl.rotation.set(-0.25, k ? -0.2 : 0.25, k ? 0.15 : -0.12); c.add(pl); }
      set.add(c);
    }
    chair(0, -0.95, 0, 1.9);                 // kanepe
    chair(-0.95, 0.15, Math.PI / 2 - 0.25);  // koltuk
    chair(0.95, 0.15, -Math.PI / 2 + 0.25);  // koltuk
    // yuvarlak hasır masa, cam üst
    const tb = new T.Mesh(keep(new T.CylinderGeometry(0.22, 0.3, 0.42, 24)), rattan); tb.position.set(0, 0.21, 0.05); set.add(tb);
    const top = new T.Mesh(keep(new T.CylinderGeometry(0.42, 0.42, 0.02, 40)), keep(new T.MeshStandardMaterial({ color: '#cfe3e6', roughness: 0.05, transparent: true, opacity: 0.55 }))); top.position.set(0, 0.43, 0.05); set.add(top);
    // masada: çaydanlık, iki fincan, kitap
    cyl(0.07, 0.08, 0.12, M.white, 0.1, 0.5, 0.05, set, 18);
    for (const [fx, fz] of [[-0.18, 0.15], [0.22, -0.12]]) { cyl(0.035, 0.03, 0.06, M.white, fx, 0.47, fz, set, 14); cyl(0.06, 0.05, 0.008, M.white, fx, 0.442, fz, set, 18); }
    box(0.15, 0.025, 0.21, keep(new T.MeshStandardMaterial({ color: '#5b7f9a', roughness: 0.6 })), -0.15, 0.452, -0.12, set).rotation.y = 0.4;
    // yuvarlak halı
    const rugG = new T.Mesh(keep(new T.CircleGeometry(1.55, 48)), keep(new T.MeshStandardMaterial({ map: keep(canvasTex(rugCanvas())), transparent: true, roughness: 1, normalMap: weaveN }))); rugG.rotation.x = -Math.PI / 2; rugG.position.set(0, 0.006, -0.2); set.add(rugG);
    // puf
    const puf = new T.Mesh(pillowGeo(0.48, 0.34, 0.48, 0.9), cushes[1]); puf.position.set(0.15, 0.17, 1.05); set.add(puf);

    // ---- bitkiler ----
    const leafTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'); const lg = x.createLinearGradient(0, 0, 64, 0); lg.addColorStop(0, '#2f5a2a'); lg.addColorStop(0.5, '#5f9a4a'); lg.addColorStop(1, '#2f5a2a'); x.fillStyle = lg; x.beginPath(); x.moveTo(32, 0); x.quadraticCurveTo(64, 128, 32, 256); x.quadraticCurveTo(0, 128, 32, 0); x.fill(); x.strokeStyle = 'rgba(200,230,170,.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(32, 4); x.lineTo(32, 252); x.stroke(); return x.canvas; })();
    const bladeM = keep(new T.MeshStandardMaterial({ map: keep(canvasTex(leafTex)), transparent: true, alphaTest: 0.4, side: T.DoubleSide, roughness: 0.55 }));
    const potM = keep(new T.MeshStandardMaterial({ color: '#c47a52', roughness: 0.8 })), potW = keep(new T.MeshStandardMaterial({ color: '#efe9de', roughness: 0.5 }));
    function palm(x, z, h, pm = potM) {
      const pg = new T.Group(); pg.position.set(x, 0, z);
      const pot = new T.Mesh(keep(new T.CylinderGeometry(0.22, 0.17, 0.42, 20)), pm); pot.position.y = 0.21; pg.add(pot);
      const tr = new T.Mesh(keep(new T.CylinderGeometry(0.03, 0.05, h, 8)), keep(new T.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.9 }))); tr.position.y = 0.42 + h / 2; pg.add(tr);
      for (let i = 0; i < 9; i++) {
        const geo = keep(new T.PlaneGeometry(0.22, 1.0, 1, 6)); const pa = geo.attributes.position;
        for (let k = 0; k < pa.count; k++) { const y = pa.getY(k) + 0.5; pa.setZ(k, -y * y * 0.35); }
        geo.computeVertexNormals(); geo.translate(0, 0.5, 0);
        const bl = new T.Mesh(geo, bladeM); bl.position.y = 0.42 + h; bl.rotation.set(-0.9 + (i % 3) * 0.15, (i / 9) * Math.PI * 2, 0, 'YXZ'); pg.add(bl);
      }
      g.add(pg);
    }
    function fern(x, z, s = 1, pm = potW) {
      const pg = new T.Group(); pg.position.set(x, 0, z); pg.scale.setScalar(s);
      const pot = new T.Mesh(keep(new T.CylinderGeometry(0.17, 0.13, 0.3, 18)), pm); pot.position.y = 0.15; pg.add(pot);
      for (let i = 0; i < 14; i++) { const geo = keep(new T.PlaneGeometry(0.14, 0.6)); geo.translate(0, 0.3, 0); const bl = new T.Mesh(geo, bladeM); bl.position.y = 0.3; bl.rotation.set(-0.5 - (i % 4) * 0.2, (i / 14) * Math.PI * 2, 0, 'YXZ'); pg.add(bl); }
      g.add(pg);
    }
    palm(GX1 + 0.45, GZ0 + 0.45, 1.4); palm(GX1 + 0.45, GZ1 - 0.45, 1.1, potW); palm(GX0 - 0.45, GZ0 + 0.45, 0.9);
    fern(GX1 + 0.4, czg + 0.2, 1.1, potM); fern(cxg + 1.2, GZ1 - 0.35, 0.9); fern(GX0 - 0.4, GZ1 - 0.4, 1.0, potM); fern(cxg - 0.3, GZ0 + 0.35, 0.8);
    // asılı sepetler ve sarkan yapraklar
    const leafGeo = keep(new T.CircleGeometry(0.03, 6)); leafGeo.scale(1, 1.4, 1);
    const hangLeaves = []; let sd = 21; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (const [hx, hz] of [[GX1 + 1.2, GZ0 + 0.9], [GX1 + 1.2, GZ1 - 0.9], [cxg + 0.9, czg]]) {
      const bk = new T.Mesh(keep(new T.SphereGeometry(0.16, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), rattan); bk.position.set(hx, 2.05, hz); g.add(bk);
      cyl(0.004, 0.004, 0.6, M.metal, hx, 2.35, hz, g, 4);
      for (let s2 = 0; s2 < 7; s2++) { const a = (s2 / 7) * Math.PI * 2, n = 8 + Math.floor(rnd() * 10); for (let i = 0; i < n; i++) hangLeaves.push([hx + Math.cos(a) * (0.14 + i * 0.006), 2.05 - i * 0.05, hz + Math.sin(a) * (0.14 + i * 0.006), rnd()]); }
    }
    const hl = new T.InstancedMesh(leafGeo, keep(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, side: T.DoubleSide })), hangLeaves.length);
    const q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3();
    const greens = ['#4f7d45', '#5f8f4f', '#3f6b3a', '#6f9a58'];
    hangLeaves.forEach(([x, y, z, r2], i) => { e.set((r2 - 0.5) * 1.2, r2 * 6.28, (r2 - 0.5) * 2); q.setFromEuler(e); sc.setScalar(0.8 + r2 * 0.6); v.set(x, y, z); m4.compose(v, q, sc); hl.setMatrixAt(i, m4); hl.setColorAt(i, new T.Color(greens[Math.floor(r2 * 4) % 4])); });
    g.add(hl);
    // tıklayınca bahçe görünümüne
    for (const o of [set, gf]) o.traverse(m => { m.userData.spot = 'garden'; });
  }

  // ---------- Oda kabuğu ve eşyalar ----------
  function buildRoom() {
    const g = new T.Group(), W = ROOMW, L = HALF;
    // çatıdaki çalışma bölümü (U kitaplık çevresi + masa): yerel koordinatlar eski odanınki gibi
    const sg = new T.Group(); sg.position.set(UO.x, UP3, UO.z); sg.rotation.y = UR; studyG = sg;
    // zemin
    const fl = keep(canvasTex(planksCanvas(), { repeat: [W / 1.6, (2 * L) / 1.6] }));
    const flN = keep(new T.CanvasTexture(normalCanvas(planksCanvas(), 4))); flN.wrapS = flN.wrapT = T.RepeatWrapping; flN.repeat.copy(fl.repeat);
    const floor = new T.Mesh(keep(new T.PlaneGeometry(W, 2 * L)), keep(new T.MeshStandardMaterial({ map: fl, roughness: 0.38, normalMap: flN, normalScale: new T.Vector2(0.4, 0.4) })));
    floor.rotation.x = -Math.PI / 2; g.add(floor);
    // duvarlar ve tavan
    const wall = (w, x, z, ry) => { const m = new T.Mesh(keep(new T.PlaneGeometry(w, CEIL)), M.plaster); m.position.set(x, CEIL / 2, z); m.rotation.y = ry; g.add(m); return m; };
    // sol duvar: kapı boşluğu bırakılarak parçalı
    {
      const z1 = DOOR.z - DOOR.w / 2, z2 = DOOR.z + DOOR.w / 2;
      const segA = z1 + L, segB = L - z2;
      wall(segB, -W / 2, z2 + segB / 2, Math.PI / 2);
      // batı duvarı (bar ve oturma yarısı): boydan boya cam, siyah çelik kayıtlar; bir kısmı dışarıya, bir kısmı kış bahçesine bakar
      { const steelW = keep(new T.MeshStandardMaterial({ color: '#1b1c1f', metalness: 0.6, roughness: 0.35 }));
        const glzW = keep(new T.MeshStandardMaterial({ color: '#e4f0f2', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.1, depthWrite: false, side: T.DoubleSide }));
        const gp = new T.Mesh(keep(new T.PlaneGeometry(segA, CEIL)), glzW); gp.position.set(-W / 2, CEIL / 2, -L + segA / 2); gp.rotation.y = Math.PI / 2; g.add(gp);
        for (let i = 0; i <= 5; i++) box(0.08, CEIL, 0.05, steelW, -W / 2, CEIL / 2, -L + i * segA / 5, g);
        for (const yy of [0.03, 2.4, CEIL - 0.03]) box(0.1, 0.05, segA, steelW, -W / 2, yy, -L + segA / 2, g);
        const GX1 = -W / 2 - 4.4, z0 = -L - 2.0, z1 = DOOR.z - 2.3, cxo = (-W / 2 + GX1) / 2;
        const tt2 = keep(canvasTex(tilesCanvas(), { repeat: [2, 1.6] }));
        const pf = new T.Mesh(keep(new T.PlaneGeometry(4.4, z1 - z0)), keep(new T.MeshStandardMaterial({ map: tt2, roughness: 0.8, color: phase === 'night' ? '#8a8f9a' : '#ffffff' }))); pf.rotation.x = -Math.PI / 2; pf.position.set(cxo, -0.01, (z0 + z1) / 2); g.add(pf);
        const vw = keep(canvasTex(gardenViewCanvas()));
        const bdw = new T.Mesh(keep(new T.PlaneGeometry(z1 - z0 + 0.4, 6.5)), keep(new T.MeshBasicMaterial({ map: vw }))); bdw.position.set(GX1, 2.3, (z0 + z1) / 2); bdw.rotation.y = Math.PI / 2; g.add(bdw);
        const sw2 = new T.Mesh(keep(new T.PlaneGeometry(4.4, 3.2)), keep(new T.MeshStandardMaterial({ color: '#d9d2c4', roughness: 0.9, normalMap: plasterN }))); sw2.position.set(cxo, 1.6, z0); g.add(sw2);
        const conc = keep(new T.MeshStandardMaterial({ color: '#b9b4aa', roughness: 0.9 }));
        for (const [px, pz] of [[GX1 + 0.6, z0 + 0.6], [GX1 + 0.6, z1 - 0.7], [-W / 2 - 1.6, z0 + 0.5]]) { box(0.7, 0.55, 0.7, conc, px, 0.275, pz, g);
          for (let i = 0; i < 6; i++) { const lf = new T.Mesh(keep(new T.IcosahedronGeometry(0.22 + (i % 2) * 0.06, 1)), M.green); lf.position.set(px + Math.sin(i * 2.1) * 0.15, 0.7 + i * 0.2, pz + Math.cos(i * 2.1) * 0.15); lf.scale.y = 1.3; g.add(lf); } }
        { const ol = new T.Group(); ol.position.set(cxo - 0.3, 0, (z0 + z1) / 2); g.add(ol); cyl(0.07, 0.11, 1.4, keep(new T.MeshStandardMaterial({ color: '#6b5a48', roughness: 0.9 })), 0, 0.7, 0, ol, 8);
          for (let i = 0; i < 9; i++) { const cr = new T.Mesh(keep(new T.IcosahedronGeometry(0.4, 1)), keep(new T.MeshStandardMaterial({ color: '#7d8f6a', roughness: 0.85 }))); cr.position.set(Math.sin(i * 2.3) * 0.45, 1.7 + (i % 3) * 0.3, Math.cos(i * 2.3) * 0.45); ol.add(cr); } }
        if (phase === 'night') for (const pz of [z0 + 1.2, (z0 + z1) / 2 + 0.6]) { const bl = new T.Mesh(keep(new T.SphereGeometry(0.06, 12, 8)), M.bulb); bl.position.set(-W / 2 - 0.5, 0.15, pz); g.add(bl); const pl = new T.PointLight('#ffd49a', 1.5 * PH.lamps, 2.5, 2); pl.position.set(-W / 2 - 0.6, 0.4, pz); g.add(pl); } }
      const top = new T.Mesh(keep(new T.PlaneGeometry(DOOR.w, CEIL - DOOR.h)), M.plaster); top.position.set(-W / 2, DOOR.h + (CEIL - DOOR.h) / 2, DOOR.z); top.rotation.y = Math.PI / 2; g.add(top);
    }
    {
      const D2 = LOWER(W).door, z1 = D2.z - D2.w / 2, z2 = D2.z + D2.w / 2, segA = z1 + L, segB = L - z2;
      wall(segA, W / 2, -L + segA / 2, -Math.PI / 2); wall(segB, W / 2, z2 + segB / 2, -Math.PI / 2);
      const top = new T.Mesh(keep(new T.PlaneGeometry(D2.w, CEIL - D2.h)), M.plaster); top.position.set(W / 2, D2.h + (CEIL - D2.h) / 2, D2.z); top.rotation.y = -Math.PI / 2; g.add(top);
    }
    wall(W, 0, -L, 0);
    const ceil = new T.Mesh(keep(new T.PlaneGeometry(W, 2 * L)), M.ceiling); ceil.rotation.x = Math.PI / 2; ceil.position.y = CEIL; g.add(ceil);
    for (const bz of [-3.5, -1.2, 1.2, 3.5]) box(W, 0.16, 0.14, M.wood, 0, CEIL - 0.08, bz, g); // tavan kirişleri
    // oturma yarısında lambri ve süpürgelik
    { const z2 = LOWER(W).door.z + LOWER(W).door.w / 2 + 0.08, len2 = L - z2; box(0.02, 0.95, len2, M.panel, W / 2 - 0.01, 0.475, z2 + len2 / 2, g); box(0.03, 0.04, len2, M.white, W / 2 - 0.02, 0.97, z2 + len2 / 2, g); }
    { const z2 = DOOR.z + DOOR.w / 2 + 0.08, len2 = L - z2; box(0.02, 0.95, len2, M.panel, -W / 2 + 0.01, 0.475, z2 + len2 / 2, g); box(0.03, 0.04, len2, M.white, -W / 2 + 0.02, 0.97, z2 + len2 / 2, g); }
    // ---- çatı kitaplığı: ahşap zemin, köşe dolgular, taç kornişi, dış kaplama, levha ----
    const UH = BASE + ROWS * ROWH + 0.13, UD = NA * BAYW + CD;
    { const ft = keep(canvasTex(planksCanvas(), { repeat: [W / 1.6, (L + DZ + 0.62) / 1.6] }));
      const fn = keep(new T.CanvasTexture(normalCanvas(planksCanvas(), 4))); fn.wrapS = fn.wrapT = T.RepeatWrapping; fn.repeat.copy(ft.repeat);
      const sf = new T.Mesh(keep(new T.PlaneGeometry(W, L + DZ + 0.62)), keep(new T.MeshStandardMaterial({ map: ft, roughness: 0.4, normalMap: fn, normalScale: new T.Vector2(0.4, 0.4) })));
      sf.rotation.x = -Math.PI / 2; sf.position.set(0, 0.006, (-L + DZ + 0.62) / 2); sg.add(sf); }
    for (const sx of [-1, 1]) {
      box(CD, UH, CD, M.caseB, sx * (W / 2 - CD / 2), UH / 2, -L + CD / 2, sg);
      box(CD + 0.02, UH, 0.06, M.caseB, sx * (W / 2 - CD / 2), UH / 2, -L + UD + 0.03, sg);
      box(CD + 0.06, 0.1, UD + 0.04, M.caseB, sx * (W / 2 - CD / 2), UH - 0.05, -L + UD / 2, sg);
    }
    box(W, 0.1, CD + 0.06, M.caseB, 0, UH - 0.05, -L + CD / 2 + 0.01, sg);
    { const clad = M.caseB;
      box(W + 0.08, UH, 0.04, clad, 0, UH / 2, -L - 0.02, sg);
      for (const sx of [-1, 1]) box(0.04, UH, UD + 0.04, clad, sx * (W / 2 + 0.02), UH / 2, -L + UD / 2, sg);
      // merdivenden çıkınca karşılayan levha ve iki aplik
      const pc2 = document.createElement('canvas'); pc2.width = 512; pc2.height = 128;
      { const x = pc2.getContext('2d'); x.fillStyle = '#f4f3ef'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#17181b'; x.font = '500 50px Helvetica, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('KÜTÜPHANE', 256, 66); }
      const pl = new T.Mesh(keep(new T.PlaneGeometry(1.0, 0.25)), keep(new T.MeshStandardMaterial({ map: keep(canvasTex(pc2)), metalness: 0.6, roughness: 0.35 })));
      pl.position.set(0, 2.0, -L - 0.045); pl.rotation.y = Math.PI; sg.add(pl);
      for (const sx of [-1.1, 1.1]) { cyl(0.03, 0.03, 0.08, M.brass, sx, 2.0, -L - 0.08, sg, 12).rotation.x = Math.PI / 2;
        const sh = new T.Mesh(keep(new T.CylinderGeometry(0.06, 0.09, 0.16, 20, 1, true)), keep(new T.MeshStandardMaterial({ color: '#f2ead8', emissive: '#7a5a2a', emissiveIntensity: 0.9, side: T.DoubleSide }))); sh.position.set(sx, 2.12, -L - 0.15); sg.add(sh); } }
    // kayan merdiven rayı (U boyunca)
    const railY = BASE + ROWS * ROWH - 0.08, off = CD / 2 + 0.12;
    const railL = new T.Mesh(keep(new T.CylinderGeometry(0.012, 0.012, NA * BAYW + CD, 10)), M.caseB);
    for (const sx of [-1, 1]) { const r = railL.clone(); r.rotation.x = Math.PI / 2; r.position.set(sx * (W / 2 - CD / 2 - off), railY, -L + CD + (NA * BAYW) / 2); sg.add(r); }
    const railS = new T.Mesh(keep(new T.CylinderGeometry(0.012, 0.012, W - 2 * CD, 10)), M.caseB); railS.rotation.z = Math.PI / 2; railS.position.set(0, railY, -L + CD / 2 + off); sg.add(railS);

    // halılar
    const rugM = keep(new T.MeshStandardMaterial({ map: keep(canvasTex(rugCanvas())), transparent: true, roughness: 1, normalMap: weaveN, normalScale: new T.Vector2(0.8, 0.8) }));
    const mrc = document.createElement('canvas'); mrc.width = mrc.height = 512;
    { const x = mrc.getContext('2d'); x.fillStyle = '#e9e7e2'; x.fillRect(0, 0, 512, 512); x.strokeStyle = '#1b1c1f'; x.lineWidth = 10; x.strokeRect(28, 28, 456, 456);
      x.lineWidth = 3; x.strokeRect(52, 52, 408, 408); x.fillStyle = '#c9c6bf'; for (let i = 0; i < 5; i++) x.fillRect(96 + i * 68, 96, 16, 320); }
    const rug1 = new T.Mesh(keep(new T.PlaneGeometry(2.8, 2.8)), keep(new T.MeshStandardMaterial({ map: keep(canvasTex(mrc)), roughness: 1, normalMap: weaveN, normalScale: new T.Vector2(0.8, 0.8) }))); rug1.rotation.x = -Math.PI / 2; rug1.position.set(0, 0.012, -2.55); sg.add(rug1);
    const rug3 = new T.Mesh(keep(new T.PlaneGeometry(2.6, 1.9)), rugM); rug3.rotation.x = -Math.PI / 2; rug3.position.set(0, 0.012, DZ - 0.45); sg.add(rug3);
    // U'nun ortasında yuvarlak deri puf (üstüne kitap yığını)
    { const pf = new T.Mesh(pillowGeo(0.86, 0.4, 0.86, 0.85), keep(new T.MeshStandardMaterial({ color: '#1d1e21', roughness: 0.5 }))); pf.position.set(0, 0.21, -2.45); sg.add(pf);
      for (let i = 0; i < 3; i++) box(0.2 - i * 0.02, 0.035, 0.27 - i * 0.02, keep(new T.MeshStandardMaterial({ color: ['#2f4d6b', '#7a2a35', '#d9c39a'][i] })), 0.05, 0.43 + i * 0.036, -2.45, sg).rotation.y = i * 0.3; }
    const rug2 = new T.Mesh(keep(new T.PlaneGeometry(3.3, 3.3)), rugM); rug2.rotation.x = -Math.PI / 2; rug2.position.set(-0.6, 0.004, 2.7); g.add(rug2);

    // ---- çalışma masası (U'nun ortası; oturan kişinin sırtı kısa duvara) ----
    const desk = new T.Group(); desk.position.set(0, 0, DZ); desk.userData.spot = 'desk';
    box(2.1, 0.05, 0.9, M.wood, 0, 0.76, 0, desk);
    box(2.0, 0.14, 0.05, M.dark, 0, 0.67, 0.4, desk);
    for (const [lx, lz] of [[-0.99, -0.39], [0.99, -0.39], [-0.99, 0.39], [0.99, 0.39]]) box(0.06, 0.74, 0.06, M.dark, lx, 0.37, lz, desk);
    cyl(0.08, 0.1, 0.03, M.brass, -0.9, 0.8, -0.24, desk, 16); cyl(0.012, 0.012, 0.36, M.brass, -0.9, 0.98, -0.24, desk, 8);
    const shade = new T.Mesh(keep(new T.CylinderGeometry(0.07, 0.17, 0.14, 24, 1, true)), keep(new T.MeshStandardMaterial({ color: '#1f5a3a', emissive: '#0d2a1a', side: T.DoubleSide })));
    shade.position.set(-0.9, 1.18, -0.24); desk.add(shade);
    const bl = new T.Mesh(keep(new T.SphereGeometry(0.04, 12, 8)), M.bulb); bl.position.set(-0.9, 1.13, -0.24); desk.add(bl);
    const dl = new T.PointLight('#ffd28a', 3.2 * PH.lamps, 0, 2); dl.position.set(-0.9, 1.08, -0.24); desk.add(dl);
    const reading = state.books.filter(b => b.status === 'Okunuyor').slice(0, 6);
    reading.forEach((b, i) => {
      const side = keep(new T.MeshStandardMaterial({ color: spineHex(b) })), coverM = keep(new T.MeshStandardMaterial({ color: spineHex(b) }));
      const bk = new T.Mesh(keep(new T.BoxGeometry(0.16, 0.03, 0.23)), [side, M.pages, coverM, side, M.pages, M.pages]);
      bk.position.set(0.72 + (i % 2) * 0.02, 0.8 + i * 0.031, -0.22 + (i % 3) * 0.01); bk.rotation.y = (hash(b.id) % 30 - 15) * Math.PI / 180;
      bk.userData.deskBook = b.id; desk.add(bk); pick.push(bk);
      const k = coverKeyOf(b);
      if (k) loadCoverTexture(k).then(t => { if (!t) return; coverM.map = t; coverM.color.set('#ffffff'); coverM.needsUpdate = true; requestRender(); });
    });
    const open = new T.Group(); open.position.set(0, 0.787, -0.2);
    for (const lf of [true, false]) {
      const geo = keep(new T.PlaneGeometry(0.15, 0.21, 12, 1)), pa = geo.attributes.position;
      for (let i = 0; i < pa.count; i++) { const t = (pa.getX(i) + 0.075) / 0.15, u = lf ? 1 - t : t; pa.setZ(i, Math.sin(u * Math.PI) * 0.012 + (1 - u) * 0.004); }
      geo.computeVertexNormals();
      const pg = new T.Mesh(geo, keep(new T.MeshStandardMaterial({ map: keep(canvasTex(openPageCanvas(lf))), side: T.DoubleSide })));
      pg.rotation.x = -Math.PI / 2; pg.position.x = lf ? -0.076 : 0.076; open.add(pg);
    }
    box(0.31, 0.006, 0.22, keep(new T.MeshStandardMaterial({ color: '#5b1f24' })), 0, -0.004, 0, open);
    desk.add(open);
    const cup = new T.Group(); cup.position.set(-0.5, 0.79, -0.2);
    const cb = new T.Mesh(keep(new T.CylinderGeometry(0.04, 0.034, 0.085, 20, 1, true)), keep(new T.MeshStandardMaterial({ color: '#f2ede4', side: T.DoubleSide }))); cb.position.y = 0.0425; cup.add(cb);
    const tea = new T.Mesh(keep(new T.CircleGeometry(0.038, 20)), keep(new T.MeshStandardMaterial({ color: '#6b3410' }))); tea.rotation.x = -Math.PI / 2; tea.position.y = 0.075; cup.add(tea);
    const hd = new T.Mesh(keep(new T.TorusGeometry(0.022, 0.006, 6, 16)), M.white); hd.position.set(0.045, 0.045, 0); cup.add(hd);
    cyl(0.07, 0.06, 0.008, M.white, 0, 0.002, 0, cup, 24);
    desk.add(cup);
    sg.add(desk);
    // ---- beyaz PC: üç ekran, kablosuz klavye ve fare, kasa ----
    {
      const wM = keep(new T.MeshStandardMaterial({ color: '#f5f4f1', roughness: 0.35 }));
      const scrTex = kind => {
        const c = document.createElement('canvas'); c.width = 512; c.height = 288; const x = c.getContext('2d');
        let sd = kind.length * 7 + 3; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
        if (kind === 'code') {
          x.fillStyle = '#1e1f29'; x.fillRect(0, 0, 512, 288); x.fillStyle = '#2a2c3a'; x.fillRect(0, 0, 90, 288);
          const cols = ['#ff79c6', '#8be9fd', '#50fa7b', '#f1fa8c', '#bd93f9', '#f8f8f2'];
          for (let i = 0; i < 22; i++) { let px = 104 + (i % 5 ? 18 : 0) + Math.floor(rnd() * 3) * 18; const y = 12 + i * 12; for (let k = 0; k < 1 + rnd() * 5; k++) { const w = 14 + rnd() * 60; x.fillStyle = cols[Math.floor(rnd() * 6)]; x.fillRect(px, y, w, 6); px += w + 8; } }
          for (let i = 0; i < 14; i++) { x.fillStyle = '#6272a4'; x.fillRect(12, 14 + i * 18, 40 + rnd() * 30, 6); }
        } else if (kind === 'game') {
          const g = x.createLinearGradient(0, 0, 0, 288); g.addColorStop(0, '#ff9a5a'); g.addColorStop(0.55, '#ffd29a'); g.addColorStop(1, '#3a5a7a'); x.fillStyle = g; x.fillRect(0, 0, 512, 288);
          x.fillStyle = '#fff1c9'; x.beginPath(); x.arc(330, 150, 34, 0, 7); x.fill();
          x.fillStyle = '#5a4a6e'; x.beginPath(); x.moveTo(0, 200); x.lineTo(120, 110); x.lineTo(230, 180); x.lineTo(360, 90); x.lineTo(512, 190); x.lineTo(512, 288); x.lineTo(0, 288); x.fill();
          x.fillStyle = '#2c3348'; x.beginPath(); x.moveTo(0, 250); x.lineTo(180, 205); x.lineTo(512, 245); x.lineTo(512, 288); x.lineTo(0, 288); x.fill();
          x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(16, 16, 120, 10); x.fillStyle = '#e94b5a'; x.fillRect(16, 16, 84, 10);
        } else {
          x.fillStyle = '#f3f5f8'; x.fillRect(0, 0, 512, 288); x.fillStyle = '#ffffff'; x.fillRect(16, 16, 230, 256); x.fillRect(262, 16, 234, 120); x.fillRect(262, 150, 234, 122);
          x.strokeStyle = '#5b8def'; x.lineWidth = 4; x.beginPath(); for (let i = 0; i <= 10; i++) x.lineTo(275 + i * 21, 115 - rnd() * 70); x.stroke();
          for (let i = 0; i < 8; i++) { x.fillStyle = ['#7bc47f', '#5b8def', '#f2a65a'][i % 3]; x.fillRect(278 + i * 26, 255 - (20 + rnd() * 80), 16, 20 + rnd() * 80); }
          for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#dde6f5' : '#e9f3e6'; x.fillRect(i % 2 ? 60 : 28, 28 + i * 27, 150, 20); }
        }
        return keep(canvasTex(c));
      };
      const monitor = (mx, mz, ry, kind) => {
        const m = new T.Group(); m.position.set(mx, 0.785, mz); m.rotation.y = ry;
        box(0.24, 0.012, 0.17, wM, 0, 0.006, -0.03, m);
        box(0.05, 0.18, 0.025, wM, 0, 0.1, -0.06, m);
        box(0.64, 0.38, 0.03, wM, 0, 0.35, 0, m);
        const sc = new T.Mesh(keep(new T.PlaneGeometry(0.61, 0.343)), keep(new T.MeshBasicMaterial({ map: scrTex(kind), color: '#e6e6e6' })));
        sc.position.set(0, 0.357, 0.0155); m.add(sc);
        desk.add(m);
      };
      monitor(0, 0.28, Math.PI, 'game');
      monitor(-0.59, 0.13, Math.PI - 0.5, 'code');
      monitor(0.59, 0.13, Math.PI + 0.5, 'dash');
      // kablosuz klavye
      const kc = document.createElement('canvas'); kc.width = 256; kc.height = 80;
      { const x = kc.getContext('2d'); x.fillStyle = '#f5f4f1'; x.fillRect(0, 0, 256, 80); x.fillStyle = '#e3e1dc';
        for (let rr = 0; rr < 5; rr++) for (let k = 0; k < 15; k++) x.fillRect(5 + k * 16.6, 5 + rr * 14.6, 14, 12.5);
        x.fillStyle = '#f5f4f1'; x.fillRect(60, 63, 130, 14); x.fillStyle = '#e3e1dc'; x.fillRect(62, 64, 126, 12); }
      const kbM = keep(new T.MeshStandardMaterial({ map: keep(canvasTex(kc)), roughness: 0.4 }));
      const kb = box(0.44, 0.016, 0.14, [wM, wM, kbM, wM, wM, wM], 0, 0.793, 0.04, desk); kb.rotation.x = -0.05;
      box(0.34, 0.003, 0.26, keep(new T.MeshStandardMaterial({ color: '#d9d6d0', roughness: 0.9 })), 0.38, 0.787, 0.04, desk);
      const mouse = new T.Mesh(keep(new T.SphereGeometry(0.032, 16, 10)), wM); mouse.scale.set(0.95, 0.5, 1.6); mouse.position.set(0.38, 0.795, 0.05); desk.add(mouse);
      // kasa (masanın sağında, yerde): beyaz, cam yan panel, ışıklı şerit
      const pcT = new T.Group(); pcT.position.set(1.32, 0, 0.05); desk.add(pcT);
      box(0.24, 0.5, 0.48, wM, 0, 0.27, 0, pcT);
      box(0.005, 0.4, 0.38, keep(new T.MeshStandardMaterial({ color: '#2a3140', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.7 })), -0.121, 0.29, 0, pcT);
      box(0.004, 0.012, 0.36, keep(new T.MeshBasicMaterial({ color: '#9fd8ff' })), -0.123, 0.47, 0, pcT);
      for (const fy of [0.2, 0.36]) { const f = new T.Mesh(keep(new T.TorusGeometry(0.055, 0.008, 6, 24)), keep(new T.MeshBasicMaterial({ color: '#c9b4ff' }))); f.position.set(-0.1, fy, -0.12); f.rotation.y = Math.PI / 2; pcT.add(f); }
      for (const [fx, fz] of [[-0.1, -0.2], [0.1, -0.2], [-0.1, 0.2], [0.1, 0.2]]) box(0.04, 0.02, 0.04, M.black, fx, 0.01, fz, pcT);
    }
    // ---- kabarık oyuncu koltuğu ----
    {
      const gch = new T.Group(); gch.position.set(0, 0, DZ - 0.7); gch.userData.spot = 'desk';
      const cw = keep(new T.MeshStandardMaterial({ color: '#f4f1ec', roughness: 0.5 })), ca = keep(new T.MeshStandardMaterial({ color: '#2b2d33', roughness: 0.55 }));
      const pm = (w, h, d, puff, mat, x, y, z, rx = 0, ry = 0) => { const m = new T.Mesh(pillowGeo(w, h, d, puff), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); gch.add(m); return m; };
      for (let i = 0; i < 5; i++) {
        const a2 = i * Math.PI * 2 / 5, lg = box(0.34, 0.04, 0.05, ca, Math.cos(a2) * 0.16, 0.07, Math.sin(a2) * 0.16, gch); lg.rotation.y = -a2;
        const cs = new T.Mesh(keep(new T.SphereGeometry(0.03, 10, 8)), ca); cs.position.set(Math.cos(a2) * 0.32, 0.03, Math.sin(a2) * 0.32); gch.add(cs);
      }
      cyl(0.03, 0.03, 0.32, M.metal, 0, 0.25, 0, gch, 12);
      pm(0.62, 0.16, 0.58, 0.6, cw, 0, 0.5, 0.02);
      for (const sx of [-1, 1]) pm(0.13, 0.13, 0.54, 0.6, cw, sx * 0.27, 0.57, 0.02);
      pm(0.62, 0.95, 0.17, 0.6, cw, 0, 1.0, -0.29, -0.12);
      for (const sx of [-1, 1]) pm(0.13, 0.75, 0.15, 0.6, cw, sx * 0.28, 0.95, -0.24, -0.12, -sx * 0.3);
      pm(0.34, 0.15, 0.1, 0.7, ca, 0, 1.33, -0.25, -0.12);
      pm(0.38, 0.17, 0.09, 0.7, ca, 0, 0.73, -0.2);
      for (const sx of [-1, 1]) { box(0.04, 0.2, 0.04, ca, sx * 0.35, 0.63, 0, gch); pm(0.09, 0.05, 0.3, 0.5, ca, sx * 0.35, 0.75, 0.02); }
      sg.add(gch);
    }
    // ======== ALT KAT = EĞLENCE KATI: kısa duvar boyunca bar, ortada bilardo, sol duvarda şarap duvarı, sağda afişler ========
    {
      const walnut = woodMat('#5a3a24', 512, 512, true, 11, 0.45);
      const marble = keep(new T.MeshStandardMaterial({ color: '#efe9e0', roughness: 0.18, metalness: 0.05 }));
      const ink = keep(new T.MeshStandardMaterial({ color: '#16181d', roughness: 0.5 }));
      const mirror = keep(new T.MeshStandardMaterial({ color: '#d8d8d8', metalness: 1, roughness: 0.06 }));
      const led = keep(new T.MeshBasicMaterial({ color: '#ffcf8a' }));
      const glowW = keep(new T.MeshBasicMaterial({ color: '#ffd9a0' }));
      const glassB = keep(new T.MeshStandardMaterial({ color: '#dfeef0', roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false }));
      const btlM = keep(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0.1 }));
      const bcol = ['#3b1018', '#1c2e1c', '#c8a05a', '#e6e2d6', '#5a2d0c', '#203040', '#7a1f2b', '#d9b26a'];
      const m4b = new T.Matrix4(), qb = new T.Quaternion(), vb = new T.Vector3(), sb = new T.Vector3();
      const bar = new T.Group(); bar.userData.spot = 'bar'; g.add(bar);
      // arka bar: alt dolap + mermer, aynalı fon, ışıklı cam raflarda şişeler, koyu çerçeve
      const bw = 3.6, bz = -L + 0.22;
      box(bw, 0.9, 0.44, walnut, 0, 0.45, bz, bar);
      box(bw + 0.04, 0.04, 0.48, marble, 0, 0.92, bz + 0.01, bar);
      box(bw, 1.95, 0.03, mirror, 0, 1.95, -L + 0.03, bar);
      for (const sx of [-1, 1]) box(0.07, 2.05, 0.32, ink, sx * bw / 2, 1.95, -L + 0.16, bar);
      box(bw + 0.14, 0.12, 0.34, ink, 0, 3.0, -L + 0.17, bar);
      const nb = 54, btl = new T.InstancedMesh(keep(new T.CylinderGeometry(0.035, 0.038, 0.3, 10)), btlM, nb), neck = new T.InstancedMesh(keep(new T.CylinderGeometry(0.012, 0.03, 0.1, 8)), btlM, nb);
      [1.35, 1.85, 2.35].forEach((y, row) => {
        box(bw - 0.14, 0.02, 0.26, glassB, 0, y, -L + 0.16, bar);
        box(bw - 0.14, 0.01, 0.015, led, 0, y - 0.016, -L + 0.28, bar);
        for (let k = 0; k < 18; k++) {
          const i = row * 18 + k, x = -bw / 2 + 0.2 + k * (bw - 0.4) / 17, hh = 1 + ((k * 7 + row * 3) % 5) * 0.06, zz = -L + 0.15 + (k % 2 ? 0.04 : -0.03);
          m4b.compose(vb.set(x, y + 0.01 + 0.15 * hh, zz), qb, sb.set(1, hh, 1)); btl.setMatrixAt(i, m4b);
          m4b.compose(vb.set(x, y + 0.01 + 0.3 * hh + 0.05, zz), qb, sb.set(1, 1, 1)); neck.setMatrixAt(i, m4b);
          const c = new T.Color(bcol[(k * 5 + row) % bcol.length]); btl.setColorAt(i, c); neck.setColorAt(i, c);
        }
      });
      bar.add(btl, neck);
      // tezgâh: oluklu ceviz ön, mermer üst, pirinç ayaklık, ışıklı alt kenar
      const cz = -L + 1.35, cl = 2.8;
      box(cl, 1.0, 0.56, walnut, 0, 0.5, cz, bar);
      const flu = new T.InstancedMesh(keep(new T.CylinderGeometry(0.024, 0.024, 0.9, 8)), walnut, 30);
      for (let i = 0; i < 30; i++) { m4b.makeTranslation(-cl / 2 + 0.06 + i * (cl - 0.12) / 29, 0.5, cz + 0.29); flu.setMatrixAt(i, m4b); }
      bar.add(flu);
      box(cl + 0.12, 0.05, 0.72, marble, 0, 1.03, cz + 0.04, bar);
      cyl(0.02, 0.02, cl, M.brass, 0, 0.22, cz + 0.42, bar, 12).rotation.z = Math.PI / 2;
      box(cl, 0.012, 0.012, led, 0, 0.985, cz + 0.33, bar);
      const velvetB = keep(new T.MeshStandardMaterial({ color: '#7a2a35', roughness: 0.9, normalMap: weaveN }));
      for (let i = 0; i < 4; i++) {
        const st = new T.Group(); st.position.set(-1.05 + i * 0.7, 0, cz + 0.85); bar.add(st);
        const se = new T.Mesh(pillowGeo(0.42, 0.09, 0.42, 0.6), velvetB); se.position.y = 0.78; st.add(se);
        const bk = new T.Mesh(pillowGeo(0.4, 0.24, 0.07, 0.5), velvetB); bk.position.set(0, 0.97, 0.19); st.add(bk);
        cyl(0.03, 0.04, 0.72, M.brass, 0, 0.36, 0, st, 12); cyl(0.2, 0.2, 0.02, M.brass, 0, 0.01, 0, st, 24);
        const rr = new T.Mesh(keep(new T.TorusGeometry(0.17, 0.008, 6, 24)), M.brass); rr.rotation.x = Math.PI / 2; rr.position.y = 0.3; st.add(rr);
      }
      for (let i = 0; i < 5; i++) { const gl = new T.Mesh(keep(new T.CylinderGeometry(0.04, 0.03, 0.1, 12)), glassB); gl.position.set(-0.95 + i * 0.14, 1.105, cz - 0.12); bar.add(gl); }
      cyl(0.045, 0.035, 0.2, M.metal, 0.95, 1.155, cz - 0.05, bar, 14);
      for (const sx of [-0.9, 0, 0.9]) { cyl(0.004, 0.004, CEIL - 2.2, M.brass, sx, (CEIL + 2.2) / 2, cz, bar, 4); const gb = new T.Mesh(keep(new T.SphereGeometry(0.11, 20, 14)), glowW); gb.position.set(sx, 2.1, cz); bar.add(gb); }
      { const bl2 = new T.PointLight('#ffd8a8', 10 * PH.lamps, 0, 1.6); bl2.position.set(0, 2.0, cz); bar.add(bl2); }
      // neon yazı (barın üstünde, duvarda)
      { const nc = document.createElement('canvas'); nc.width = 512; nc.height = 128; const x = nc.getContext('2d');
        x.font = 'italic 600 70px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.shadowColor = '#ff4fa3'; x.shadowBlur = 22; x.fillStyle = '#ffd1ea'; for (let k = 0; k < 3; k++) x.fillText('Puhu Bar', 256, 66);
        const nm = new T.Mesh(keep(new T.PlaneGeometry(1.5, 0.375)), keep(new T.MeshBasicMaterial({ map: keep(canvasTex(nc)), transparent: true, blending: T.AdditiveBlending, depthWrite: false })));
        nm.position.set(0, 3.27, -L + 0.02); bar.add(nm);
        const nl = new T.PointLight('#ff6fb5', 2.5 * PH.lamps, 2.5, 2); nl.position.set(0, 3.2, -L + 0.4); bar.add(nl); }
      // patlamış mısır arabası (barın sağ ucunda)
      { const pc = new T.Group(); pc.position.set(W / 2 - 0.42, 0, -L + 1.25); bar.add(pc);
        const red = keep(new T.MeshStandardMaterial({ color: '#c0262d', roughness: 0.4 }));
        box(0.5, 0.75, 0.42, red, 0, 0.45, 0, pc);
        for (const [wx, wz] of [[-0.2, -0.17], [0.2, -0.17], [-0.2, 0.17], [0.2, 0.17]]) cyl(0.05, 0.05, 0.03, M.black, wx, 0.05, wz, pc, 14).rotation.z = Math.PI / 2;
        box(0.5, 0.45, 0.42, glassB, 0, 1.05, 0, pc);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.025, 0.45, 0.025, red, sx * 0.24, 1.05, sz * 0.2, pc);
        box(0.56, 0.08, 0.48, red, 0, 1.31, 0, pc); cyl(0.0, 0.2, 0.14, red, 0, 1.42, 0, pc, 4).rotation.y = Math.PI / 4;
        const pop = new T.InstancedMesh(keep(new T.IcosahedronGeometry(0.022, 0)), keep(new T.MeshStandardMaterial({ color: '#fff1c2', roughness: 0.9 })), 160);
        for (let i = 0; i < 160; i++) { m4b.makeTranslation(((i * 37) % 44) / 100 - 0.22, 0.86 + ((i * 13) % 17) / 100 * (1 - Math.abs(((i * 37) % 44) / 100 - 0.22) * 1.2), ((i * 53) % 36) / 100 - 0.18); pop.setMatrixAt(i, m4b); }
        pc.add(pop);
        const pl = new T.PointLight('#ffcf70', 1.5 * PH.lamps, 1.5, 2); pl.position.set(0, 1.2, 0); pc.add(pl); }

      // ---- oturma grubu (barın önünde, cama dönük): kadife kanepe, iki berjer, yuvarlak mermer sehpa, halı, ayaklı lamba ----
      { const lg = new T.Group(); lg.userData.spot = 'lounge'; g.add(lg);
        const lcz = -1.3, sage = keep(new T.MeshStandardMaterial({ color: '#5f7a6a', roughness: 0.92, normalMap: weaveN, normalScale: new T.Vector2(0.5, 0.5) }));
        const camel = keep(new T.MeshStandardMaterial({ color: '#b0763f', roughness: 0.55 }));
        { const rc = document.createElement('canvas'); rc.width = rc.height = 512; const x = rc.getContext('2d');
          x.fillStyle = '#d9cbb3'; x.fillRect(0, 0, 512, 512); x.strokeStyle = '#8a6a4c'; x.lineWidth = 10; x.strokeRect(20, 20, 472, 472);
          x.strokeStyle = 'rgba(120,95,70,.3)'; x.lineWidth = 3; for (let i = 60; i < 460; i += 36) { x.beginPath(); x.moveTo(60, i); x.lineTo(452, i); x.stroke(); }
          const rg = new T.Mesh(keep(new T.PlaneGeometry(3.0, 2.6)), keep(new T.MeshStandardMaterial({ map: keep(canvasTex(rc)), roughness: 1, normalMap: weaveN }))); rg.rotation.x = -Math.PI / 2; rg.position.set(0.15, 0.005, lcz); lg.add(rg); }
        // kanepe (sırtı şarap duvarına, yüzü cama)
        { const sf = new T.Group(); sf.position.set(1.32, 0, lcz); sf.rotation.y = -Math.PI / 2; lg.add(sf);
          const len = 2.1;
          box(len, 0.08, 0.9, ink, 0, 0.04, 0, sf);
          const bs = new T.Mesh(pillowGeo(len, 0.32, 0.95, 0.3), sage); bs.position.y = 0.24; sf.add(bs);
          for (let i = 0; i < 2; i++) { const zx = -len / 2 + (i + 0.5) * len / 2;
            const sc = new T.Mesh(pillowGeo(len / 2 - 0.03, 0.16, 0.7, 0.65), sage); sc.position.set(zx, 0.47, 0.08); sf.add(sc);
            const bc = new T.Mesh(pillowGeo(len / 2 - 0.03, 0.48, 0.22, 0.7), sage); bc.position.set(zx, 0.7, -0.34); bc.rotation.x = -0.12; sf.add(bc); }
          for (const sx of [-1, 1]) { const ar = new T.Mesh(pillowGeo(0.2, 0.48, 0.92, 0.55), sage); ar.position.set(sx * (len / 2 + 0.06), 0.4, 0); sf.add(ar); }
          for (const [x2, m] of [[-0.7, M.pillow1], [0.7, velvetB]]) { const tp = new T.Mesh(pillowGeo(0.4, 0.38, 0.12, 0.85), m); tp.position.set(x2, 0.72, -0.18); tp.rotation.z = x2 < 0 ? 0.15 : -0.15; sf.add(tp); } }
        // iki deri berjer (cam önünde, kanepeye dönük)
        for (const dz of [-0.62, 0.62]) { const c = new T.Group(); c.position.set(-1.15, 0, lcz + dz); c.rotation.y = Math.PI / 2 - dz * 0.35; lg.add(c);
          const s1 = new T.Mesh(pillowGeo(0.78, 0.22, 0.74, 0.5), camel); s1.position.y = 0.38; c.add(s1);
          const b1 = new T.Mesh(pillowGeo(0.78, 0.58, 0.2, 0.55), camel); b1.position.set(0, 0.72, -0.3); b1.rotation.x = -0.12; c.add(b1);
          for (const sx of [-0.4, 0.4]) { const a1 = new T.Mesh(pillowGeo(0.14, 0.34, 0.7, 0.5), camel); a1.position.set(sx, 0.55, 0); c.add(a1); }
          for (const [lx, lz] of [[-0.32, -0.28], [0.32, -0.28], [-0.32, 0.28], [0.32, 0.28]]) cyl(0.018, 0.012, 0.27, M.brass, lx, 0.135, lz, c, 8); }
        // yuvarlak mermer sehpa + kokteyl tepsisi
        cyl(0.5, 0.5, 0.04, marble, 0.1, 0.4, lcz, lg, 40); cyl(0.12, 0.3, 0.38, ink, 0.1, 0.19, lcz, lg, 24);
        box(0.36, 0.015, 0.24, M.brass, 0.15, 0.428, lcz - 0.1, lg);
        for (const [gx, gz] of [[0.07, -0.14], [0.22, -0.07]]) { const gl = new T.Mesh(keep(new T.CylinderGeometry(0.035, 0.025, 0.09, 12)), glassB); gl.position.set(gx, 0.48, lcz + gz); lg.add(gl); }
        for (let i = 0; i < 3; i++) box(0.17, 0.03, 0.23, keep(new T.MeshStandardMaterial({ color: ['#2f4d6b', '#7a2a35', '#d9c39a'][i] })), -0.12, 0.435 + i * 0.031, lcz + 0.18, lg).rotation.y = 0.3 + i * 0.25;
        // ayaklı lamba (kanepe ucu) + büyük saksı
        { const fl3 = new T.Group(); fl3.position.set(-2.1, 0, lcz - 1.4); lg.add(fl3);
          cyl(0.14, 0.16, 0.03, M.brass, 0, 0.015, 0, fl3, 16); cyl(0.012, 0.012, 1.55, M.brass, 0, 0.8, 0, fl3, 8);
          const sh = new T.Mesh(keep(new T.CylinderGeometry(0.15, 0.21, 0.26, 24, 1, true)), keep(new T.MeshStandardMaterial({ color: '#efe2c6', emissive: '#6a5028', side: T.DoubleSide }))); sh.position.y = 1.62; fl3.add(sh);
          const ll = new T.PointLight('#ffd6a0', 5 * PH.lamps, 3, 2); ll.position.y = 1.5; fl3.add(ll); }
        { const pt2 = new T.Group(); pt2.position.set(-2.1, 0, -0.35); lg.add(pt2); cyl(0.2, 0.16, 0.42, M.pot, 0, 0.21, 0, pt2, 16);
          for (let i = 0; i < 8; i++) { const lf = new T.Mesh(keep(new T.IcosahedronGeometry(0.18 + (i % 3) * 0.05, 1)), M.green); lf.position.set(Math.sin(i * 1.7) * 0.2, 0.62 + i * 0.15, Math.cos(i * 1.7) * 0.2); lf.scale.y = 1.3; pt2.add(lf); } }
        const sl2 = new T.PointLight('#ffe2bf', 8 * PH.lamps, 0, 1.6); sl2.position.set(0.1, 2.8, lcz); lg.add(sl2); }

      // ---- şarap duvarı (sağ duvar): ızgara raflar, yatık şişeler, ışıklı ----
      { const wr = new T.Group(); wr.position.set(W / 2 - 0.17, 0, -2.0); wr.rotation.y = Math.PI; g.add(wr);
        const cols = 9, rows = 8, ww = 2.6, wh = 2.4, y0 = 0.35;
        box(0.32, wh + 0.08, ww + 0.08, ink, 0, y0 + wh / 2, 0, wr).scale.x = 0.15; wr.children[0].position.x = -0.13;
        for (let c = 0; c <= cols; c++) box(0.3, wh, 0.02, walnut, 0, y0 + wh / 2, -ww / 2 + c * ww / cols, wr);
        for (let rr = 0; rr <= rows; rr++) box(0.3, 0.02, ww, walnut, 0, y0 + rr * wh / rows, 0, wr);
        const n = cols * rows, wb = new T.InstancedMesh(keep(new T.CylinderGeometry(0.036, 0.036, 0.28, 10)), btlM, n), wn = new T.InstancedMesh(keep(new T.CylinderGeometry(0.014, 0.014, 0.06, 8)), keep(new T.MeshStandardMaterial({ color: '#c9a25a', metalness: 0.8, roughness: 0.3 })), n);
        const qz = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2);
        for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) { const i = c * rows + rr, zz = -ww / 2 + (c + 0.5) * ww / cols, yy = y0 + (rr + 0.5) * wh / rows;
          if ((c * 3 + rr * 5) % 11 === 0) { m4b.makeScale(0, 0, 0); wb.setMatrixAt(i, m4b); wn.setMatrixAt(i, m4b); continue; }
          m4b.compose(vb.set(-0.02, yy, zz), qz, sb.set(1, 1, 1)); wb.setMatrixAt(i, m4b);
          m4b.compose(vb.set(0.15, yy, zz), qz, sb.set(1, 1, 1)); wn.setMatrixAt(i, m4b);
          wb.setColorAt(i, new T.Color(['#3b1018', '#24301c', '#4a1520', '#e6dcc0'][(c + rr * 3) % 4])); }
        wr.add(wb, wn);
        box(0.02, 0.012, ww, led, 0.16, y0 + wh + 0.02, 0, wr);
        const wl = new T.PointLight('#ffd6a0', 3 * PH.lamps, 2.4, 2); wl.position.set(0.6, 2.2, 0); wr.add(wl); }

    }

    // ---- oturma köşesi ----
    const sofa = new T.Group(); sofa.userData.spot = 'sofa';
    const sx0 = -W / 2;
    const cineV = keep(new T.MeshStandardMaterial({ color: '#3a4152', roughness: 0.9, normalMap: weaveN, normalScale: new T.Vector2(0.5, 0.5) }));
    box(0.9, 0.42, 2.9, cineV, sx0 + 0.47, 0.21, 2.75, sofa);           // oturak (duvar boyunca)
    box(0.22, 0.5, 2.9, cineV, sx0 + 0.13, 0.62, 2.75, sofa);           // sırt
    box(1.15, 0.42, 0.9, cineV, sx0 + 1.47, 0.21, 1.75, sofa);          // L'nin kolu (şezlong)
    box(0.9, 0.62, 0.2, cineV, sx0 + 0.47, 0.31, 4.25, sofa);           // kol dayama
    for (let i = 0; i < 3; i++) box(0.62, 0.14, 0.88, cineV, sx0 + 0.55, 0.49, 1.75 + i * 0.92, sofa);
    box(0.14, 0.34, 0.36, M.pillow1, sx0 + 0.32, 0.7, 3.25, sofa).rotation.z = 0.2;
    box(0.14, 0.34, 0.36, M.pillow2, sx0 + 0.32, 0.7, 2.0, sofa).rotation.z = 0.25;
    g.add(sofa);
    // ---- koltukta kahvesini içip TV izleyen, dergi karıştıran adam (≈185 cm, kumral, dövmeli, eşofmanlı) ----
    {
      const man = new T.Group(); man.position.set(sx0 + 0.49, 0, 3.9); man.rotation.y = Math.PI / 2; man.userData.spot = 'sofa';
      const skin = keep(new T.MeshStandardMaterial({ color: '#c98f6a', roughness: 0.6 }));
      const tc = document.createElement('canvas'); tc.width = 256; tc.height = 256;
      { const x = tc.getContext('2d'); x.fillStyle = '#c98f6a'; x.fillRect(0, 0, 256, 256);
        x.strokeStyle = 'rgba(38,46,62,.85)'; x.fillStyle = 'rgba(38,46,62,.8)'; x.lineWidth = 3;
        let sd = 9; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
        for (let i = 0; i < 7; i++) { const cx = rnd() * 256, cy = rnd() * 256, rr = 10 + rnd() * 18; x.beginPath(); for (let k = 0; k < 5; k++) x.arc(cx, cy, rr * (1 - k * 0.18), k, k + 4.2); x.stroke(); }
        for (let i = 0; i < 10; i++) { x.beginPath(); const y0 = rnd() * 256; x.moveTo(0, y0); for (let k = 0; k <= 8; k++) x.lineTo(k * 32, y0 + Math.sin(k * 1.3 + i) * 12); x.stroke(); }
        for (let i = 0; i < 12; i++) { x.beginPath(); x.arc(rnd() * 256, rnd() * 256, 2 + rnd() * 3, 0, 7); x.fill(); } }
      const tattoo = keep(new T.MeshStandardMaterial({ map: keep(canvasTex(tc)), roughness: 0.6 }));
      const suit = keep(new T.MeshStandardMaterial({ color: '#3a3f48', roughness: 0.85, normalMap: weaveN, normalScale: new T.Vector2(0.3, 0.3) }));
      const stripe = keep(new T.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.6 }));
      const hairM = keep(new T.MeshStandardMaterial({ color: '#7a5634', roughness: 0.8 }));
      const beardM = keep(new T.MeshStandardMaterial({ color: '#5e4128', roughness: 0.9 }));
      const shoeM = keep(new T.MeshStandardMaterial({ color: '#f7f7f5', roughness: 0.5 }));
      const V3 = (x, y, z) => new T.Vector3(x, y, z), up = V3(0, 1, 0);
      const limb = (a, b, rad, mat, par = man) => {
        const d = b.clone().sub(a), len = d.length();
        const m = new T.Mesh(keep(new T.CapsuleGeometry(rad, Math.max(0.001, len), 4, 12)), mat);
        m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(up, d.normalize()); par.add(m); return m;
      };
      const ball = (rad, mat, x, y, z, sx = 1, sy = 1, sz = 1, par = man) => { const m = new T.Mesh(keep(new T.SphereGeometry(rad, 18, 12)), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); par.add(m); return m; };
      // bacaklar (eşofman altı, yan şerit) ve beyaz spor ayakkabı
      for (const sx of [-1, 1]) {
        const hip = V3(sx * 0.1, 0.65, -0.1), knee = V3(sx * 0.12, 0.63, 0.36), ank = V3(sx * 0.14, 0.11, 0.45);
        limb(hip, knee, 0.085, suit); limb(knee, ank, 0.065, suit);
        const o = V3(sx * 0.082, 0, 0); limb(hip.clone().add(o), knee.clone().add(o), 0.012, stripe); limb(knee.clone().add(V3(sx * 0.062, 0, 0)), ank.clone().add(V3(sx * 0.062, 0, 0)), 0.011, stripe);
        const sh = new T.Mesh(pillowGeo(0.11, 0.08, 0.27, 0.4), shoeM); sh.position.set(sx * 0.145, 0.045, 0.52); man.add(sh);
        box(0.115, 0.02, 0.28, M.black, sx * 0.145, 0.01, 0.52, man);
      }
      // gövde (eşofman üstü, fermuar)
      ball(1, suit, 0, 0.67, -0.12, 0.19, 0.11, 0.15);
      const tor = limb(V3(0, 0.74, -0.13), V3(0, 1.12, -0.19), 0.15, suit); tor.scale.set(1.3, 1, 0.8);
      limb(V3(-0.2, 1.16, -0.18), V3(0.2, 1.16, -0.18), 0.075, suit);
      box(0.012, 0.42, 0.006, stripe, 0, 0.94, -0.065, man).rotation.x = -0.16;
      // kollar: üst kol eşofman (kollar sıvalı), ön kol dövmeli
      const arm = (sx, el, hand) => {
        const shd = V3(sx * 0.22, 1.15, -0.18);
        limb(shd, el, 0.062, suit); limb(shd.clone().add(V3(sx * 0.058, 0, 0)), el.clone().add(V3(sx * 0.058, 0, 0)), 0.011, stripe);
        ball(0.068, suit, el.x, el.y, el.z);
        limb(el, hand, 0.044, tattoo);
        ball(0.045, skin, hand.x, hand.y, hand.z, 0.8, 1.1, 0.6);
      };
      arm(-1, V3(-0.29, 0.9, -0.08), V3(-0.17, 1.08, 0.08));   // sağ el: kahve
      arm(1, V3(0.29, 0.88, -0.02), V3(0.2, 0.8, 0.2));         // sol el: dergi
      // kahve fincanı
      const mug = new T.Group(); mug.position.set(-0.15, 1.12, 0.12); man.add(mug);
      cyl(0.04, 0.036, 0.095, M.white, 0, 0, 0, mug, 18);
      const cof = new T.Mesh(keep(new T.CircleGeometry(0.037, 18)), keep(new T.MeshStandardMaterial({ color: '#4a2a12', roughness: 0.2 }))); cof.rotation.x = -Math.PI / 2; cof.position.y = 0.046; mug.add(cof);
      const mh = new T.Mesh(keep(new T.TorusGeometry(0.022, 0.006, 6, 14)), M.white); mh.position.set(-0.045, 0, 0); mug.add(mh);
      // boyun (dövmeli) ve baş: TV'ye dönük
      limb(V3(0, 1.22, -0.19), V3(0, 1.33, -0.16), 0.05, tattoo);
      const head = new T.Group(); head.position.set(0, 1.33, -0.16); head.rotation.set(-0.04, 0.22, 0); man.add(head);
      ball(0.1, skin, 0, 0.11, 0.02, 0.92, 1.15, 1.0, head);
      for (const sx of [-1, 1]) {
        ball(0.022, skin, sx * 0.092, 0.11, 0.01, 0.5, 1, 0.8, head);
        ball(0.011, M.black, sx * 0.034, 0.13, 0.105, 1, 1, 0.5, head);
        box(0.035, 0.008, 0.01, beardM, sx * 0.035, 0.152, 0.104, head).rotation.z = sx * 0.12;
      }
      ball(0.016, skin, 0, 0.105, 0.115, 0.9, 1.3, 1, head);
      const hair = new T.Mesh(keep(new T.SphereGeometry(0.106, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)), hairM);
      hair.position.set(0, 0.14, 0.005); hair.scale.set(0.97, 1.05, 1.06); hair.rotation.x = -0.35; head.add(hair);
      ball(0.06, hairM, 0, 0.2, 0.06, 1.2, 0.55, 0.9, head);
      const beard = new T.Mesh(keep(new T.SphereGeometry(0.103, 20, 10, Math.PI / 2 - 1.25, 2.5, Math.PI * 0.55, Math.PI * 0.3)), beardM);
      beard.position.set(0, 0.11, 0.02); beard.scale.set(0.93, 1.15, 1.02); head.add(beard);
      // açık dergi (kucakta), bir sayfası çevriliyor
      const mc = (seed, photo) => {
        const c = document.createElement('canvas'); c.width = 210; c.height = 280; const x = c.getContext('2d');
        x.fillStyle = '#fbfaf7'; x.fillRect(0, 0, 210, 280);
        if (photo) { const g2 = x.createLinearGradient(0, 0, 210, 150); g2.addColorStop(0, seed ? '#d98b5f' : '#5d8fb8'); g2.addColorStop(1, seed ? '#5a3d6e' : '#9fd0b0'); x.fillStyle = g2; x.fillRect(12, 12, 186, 140); }
        x.fillStyle = '#222'; x.fillRect(12, photo ? 162 : 14, 140, 9);
        x.fillStyle = '#9a9a9a'; for (let i = 0; i < (photo ? 9 : 24); i++) x.fillRect(12 + (i % 2) * 96, (photo ? 180 : 32) + Math.floor(i / 2) * 10 * (photo ? 1 : 1), 88, 4);
        return keep(new T.MeshStandardMaterial({ map: keep(canvasTex(c)), roughness: 0.8, side: T.DoubleSide }));
      };
      const mag = new T.Group(); mag.position.set(0.02, 0.8, 0.2); mag.rotation.order = 'YXZ'; mag.rotation.y = Math.PI; mag.rotation.x = -0.75; man.add(mag);
      const pgGeo = keep(new T.PlaneGeometry(0.21, 0.28)); pgGeo.translate(0.105, 0, 0);
      const pL = new T.Mesh(pgGeo, mc(0, true)); pL.rotation.y = Math.PI + 0.22; mag.add(pL);
      const pR = new T.Mesh(pgGeo, mc(1, false)); pR.rotation.y = -0.22; mag.add(pR);
      const pF = new T.Mesh(pgGeo, mc(1, true)); pF.rotation.y = -1.25; pF.rotation.z = 0.06; mag.add(pF);
      g.add(man);
    }
    // ---- kapı ve kış bahçesi ----
    buildGarden(g, W, L);
    // sehpa
    const table = new T.Group(); table.position.set(-0.6, 0, 2.75);
    box(0.62, 0.05, 1.05, M.wood, 0, 0.42, 0, table);
    for (const [lx, lz] of [[-0.26, -0.46], [0.26, -0.46], [-0.26, 0.46], [0.26, 0.46]]) box(0.05, 0.4, 0.05, M.dark, lx, 0.2, lz, table);
    box(0.17, 0.03, 0.24, keep(new T.MeshStandardMaterial({ color: '#2f4d6b' })), 0.05, 0.46, -0.2, table);
    box(0.16, 0.03, 0.22, keep(new T.MeshStandardMaterial({ color: '#8b2e2e' })), 0.06, 0.49, -0.18, table).rotation.y = 0.2;
    cyl(0.04, 0.04, 0.09, M.white, -0.1, 0.49, 0.25, table, 16);
    g.add(table);
    // ---- sinema: sağ duvarda büyük perde, alçak konsol + soundbar, kolon hoparlörler, tavanda projektör ve ışık huzmesi, mavi LED koveler ----
    const tv = new T.Group(); tv.position.set(W / 2, 0, 2.95); tv.userData.spot = 'sofa';
    { const inkC = keep(new T.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.45 }));
      box(0.4, 0.42, 2.9, inkC, -0.2, 0.21, 0, tv);
      box(0.1, 0.08, 1.4, inkC, -0.45, 0.48, 0, tv);
      box(0.06, 1.8, 3.12, M.black, -0.03, 1.72, 0, tv);
      const mc = document.createElement('canvas'); mc.width = 1024; mc.height = 576;
      { const x = mc.getContext('2d');
        const g1 = x.createLinearGradient(0, 0, 0, 576); g1.addColorStop(0, '#0a1230'); g1.addColorStop(0.6, '#3a2a5a'); g1.addColorStop(1, '#e08a5a'); x.fillStyle = g1; x.fillRect(0, 0, 1024, 576);
        x.fillStyle = '#fff4dc'; x.beginPath(); x.arc(760, 150, 46, 0, 7); x.fill();
        for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(255,255,255,${(i % 7) / 10})`; x.fillRect((i * 97) % 1024, (i * 53) % 260, 2, 2); }
        let px = 0; let sd = 3; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
        while (px < 1024) { const bw = 30 + rnd() * 70, bh = 120 + rnd() * 220; x.fillStyle = '#0c0f1c'; x.fillRect(px, 576 - bh, bw - 3, bh);
          for (let yy = 576 - bh + 8; yy < 570; yy += 12) for (let xx = px + 5; xx < px + bw - 10; xx += 10) if (rnd() < 0.35) { x.fillStyle = rnd() < 0.8 ? '#ffd58a' : '#9fd0ff'; x.fillRect(xx, yy, 5, 6); }
          px += bw; }
        x.fillStyle = 'rgba(0,0,0,.95)'; x.fillRect(0, 0, 1024, 58); x.fillRect(0, 518, 1024, 58);
        x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '24px sans-serif'; x.textAlign = 'center'; x.fillText('— Bu gece kimse uyumayacak —', 512, 500); }
      const scr = new T.Mesh(keep(new T.PlaneGeometry(3.0, 1.69)), keep(new T.MeshBasicMaterial({ map: keep(canvasTex(mc)), color: '#e8e8e8' })));
      scr.position.set(-0.062, 1.72, 0); scr.rotation.y = -Math.PI / 2; tv.add(scr);
      for (const sz of [1.82]) { box(0.3, 1.15, 0.3, inkC, -0.25, 0.575, sz, tv); for (const yy of [0.35, 0.65, 0.95]) cyl(0.07, 0.07, 0.01, M.metal, -0.405, yy, sz, tv, 18).rotation.z = Math.PI / 2; }
      cyl(0.05, 0.05, 0.12, M.pot, -0.2, 0.48, -1.2, tv, 12);
      const tvPlant = new T.Mesh(keep(new T.IcosahedronGeometry(0.11, 1)), M.green); tvPlant.position.set(-0.2, 0.64, -1.2); tv.add(tvPlant); }
    g.add(tv);
    { // projektör + huzme
      const pj = new T.Group(); pj.position.set(-0.5, CEIL, 2.95); g.add(pj);
      cyl(0.015, 0.015, 0.25, M.metal, 0, -0.125, 0, pj, 8);
      box(0.32, 0.13, 0.34, M.white, 0, -0.3, 0, pj);
      cyl(0.045, 0.05, 0.05, M.black, 0.17, -0.3, 0.06, pj, 16).rotation.z = Math.PI / 2;
      const from = new T.Vector3(-0.32, CEIL - 0.3, 3.01), to = new T.Vector3(W / 2 - 0.07, 1.72, 2.95), dir = to.clone().sub(from), len = dir.length();
      const cg = keep(new T.CylinderGeometry(0.95, 0.03, len, 28, 1, true)); cg.translate(0, len / 2, 0);
      const cone = new T.Mesh(cg, keep(new T.MeshBasicMaterial({ color: '#bcd0ff', transparent: true, opacity: 0.05, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })));
      cone.position.copy(from); cone.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()); cone.scale.set(1, 1, 0.56); g.add(cone);
      // tavan kenarında mavi LED kove (oturma yarısı)
      const ledB = keep(new T.MeshBasicMaterial({ color: '#7f8cff' }));
      for (const sx of [-1, 1]) box(0.03, 0.03, 4.4, ledB, sx * (W / 2 - 0.05), CEIL - 0.06, 2.75, g);
      const cl = new T.PointLight('#7f8cff', 3 * PH.lamps, 4, 2); cl.position.set(0, CEIL - 0.3, 3.2); g.add(cl); }
    // sehpada patlamış mısır kâsesi
    { const pb = cyl(0.11, 0.07, 0.08, keep(new T.MeshStandardMaterial({ color: '#c0262d', roughness: 0.5 })), 0.05, 0.49, 0.2, table, 18); void pb;
      const pp = new T.InstancedMesh(keep(new T.IcosahedronGeometry(0.02, 0)), keep(new T.MeshStandardMaterial({ color: '#fff1c2', roughness: 0.9 })), 30), mm = new T.Matrix4();
      for (let i = 0; i < 30; i++) { const a = i * 2.4, rr = 0.02 + (i % 5) * 0.017; mm.makeTranslation(0.05 + Math.cos(a) * rr, 0.54 + (i % 3) * 0.012, 0.2 + Math.sin(a) * rr); pp.setMatrixAt(i, mm); }
      table.add(pp); }
    // berjer (pencere yanında, sağda)
    const arm = new T.Group(); arm.position.set(1.6, 0, 4.2); arm.rotation.y = -2.55; arm.userData.spot = 'sofa';
    box(0.75, 0.4, 0.75, M.fabric2, 0, 0.2, 0, arm); box(0.75, 0.6, 0.16, M.fabric2, 0, 0.7, -0.3, arm);
    for (const s of [-1, 1]) box(0.14, 0.25, 0.75, M.fabric2, s * 0.37, 0.52, 0, arm);
    g.add(arm);
    // ayaklı lamba (koltuk ucu)
    const fl2 = new T.Group(); fl2.position.set(-W / 2 + 0.35, 0, 4.65);
    cyl(0.14, 0.16, 0.03, M.brass, 0, 0.015, 0, fl2, 16); cyl(0.012, 0.012, 1.55, M.brass, 0, 0.8, 0, fl2, 8);
    const fsh = new T.Mesh(keep(new T.CylinderGeometry(0.14, 0.22, 0.26, 24, 1, true)), keep(new T.MeshStandardMaterial({ color: '#efe2c6', emissive: '#4a3a1e', side: T.DoubleSide }))); fsh.position.y = 1.62; fl2.add(fsh);

    g.add(fl2);
    // büyük bitki (pencere köşesi, solda)
    const plant = new T.Group(); plant.position.set(-1.25, 0, HALF - 0.4);
    cyl(0.18, 0.14, 0.42, M.pot, 0, 0.21, 0, plant, 16);
    for (let i = 0; i < 7; i++) { const lf = new T.Mesh(keep(new T.IcosahedronGeometry(0.18 + (i % 3) * 0.04, 1)), M.green); lf.position.set(Math.sin(i * 1.7) * 0.18, 0.62 + i * 0.13, Math.cos(i * 1.7) * 0.18); lf.scale.y = 1.3; plant.add(lf); }
    g.add(plant);
    // koltuğun üstünde tablo
    const pc = document.createElement('canvas'); pc.width = 512; pc.height = 340;
    { const x = pc.getContext('2d'); const sg = x.createLinearGradient(0, 0, 0, 340); sg.addColorStop(0, '#e9c98d'); sg.addColorStop(1, '#c97a4a'); x.fillStyle = sg; x.fillRect(0, 0, 512, 340);
      x.fillStyle = '#6b4a5c'; x.beginPath(); x.moveTo(0, 260); x.lineTo(140, 150); x.lineTo(260, 230); x.lineTo(380, 120); x.lineTo(512, 220); x.lineTo(512, 340); x.lineTo(0, 340); x.fill();
      x.fillStyle = '#3f2c3a'; x.beginPath(); x.moveTo(0, 300); x.lineTo(200, 240); x.lineTo(512, 300); x.lineTo(512, 340); x.lineTo(0, 340); x.fill();
      x.fillStyle = '#fff3d6'; x.beginPath(); x.arc(380, 90, 30, 0, 7); x.fill(); }
    const art = new T.Mesh(keep(new T.PlaneGeometry(1.2, 0.8)), keep(new T.MeshStandardMaterial({ map: keep(canvasTex(pc)) })));
    art.position.set(-W / 2 + 0.03, 1.75, 2.75); art.rotation.y = Math.PI / 2; g.add(art);
    box(0.03, 0.88, 1.28, M.wood, -W / 2 + 0.015, 1.75, 2.75, g);
    // ---- uzak duvar: boydan boya cam (siyah çelik kayıtlar); dışında taş avlu, saksılar, bahçe ----
    {
      const gw = W - 1.0, steelM = keep(new T.MeshStandardMaterial({ color: '#1b1c1f', metalness: 0.6, roughness: 0.35 }));
      const glzM = keep(new T.MeshStandardMaterial({ color: '#e4f0f2', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.1, depthWrite: false, side: T.DoubleSide }));
      for (const sx of [-1, 1]) wall(0.5, sx * (W / 2 - 0.25), L, Math.PI);
      const gp = new T.Mesh(keep(new T.PlaneGeometry(gw, CEIL)), glzM); gp.position.set(0, CEIL / 2, L); gp.rotation.y = Math.PI; g.add(gp);
      for (let i = 0; i <= 4; i++) box(0.05, CEIL, 0.08, steelM, -gw / 2 + i * gw / 4, CEIL / 2, L, g);
      box(gw, 0.06, 0.1, steelM, 0, 0.03, L, g); box(gw, 0.06, 0.1, steelM, 0, CEIL - 0.03, L, g); box(gw, 0.04, 0.08, steelM, 0, 2.4, L, g);
      const night = phase === 'night';
      const pt = keep(canvasTex(tilesCanvas(), { repeat: [3, 1.5] }));
      const patio = new T.Mesh(keep(new T.PlaneGeometry(9, 4.6)), keep(new T.MeshStandardMaterial({ map: pt, roughness: 0.8, color: night ? '#8a8f9a' : '#ffffff' }))); patio.rotation.x = -Math.PI / 2; patio.position.set(0, -0.01, L + 2.3); g.add(patio);
      const vt2 = keep(canvasTex(gardenViewCanvas()));
      const bd = new T.Mesh(keep(new T.PlaneGeometry(16, 7)), keep(new T.MeshBasicMaterial({ map: vt2 }))); bd.position.set(0, 2.4, L + 4.6); bd.rotation.y = Math.PI; g.add(bd);
      const sideM = keep(new T.MeshStandardMaterial({ color: '#d9d2c4', roughness: 0.9, normalMap: plasterN }));
      for (const sx of [-1, 1]) { const sw = new T.Mesh(keep(new T.PlaneGeometry(4.6, 3.0)), sideM); sw.position.set(sx * 4.5, 1.5, L + 2.3); sw.rotation.y = -sx * Math.PI / 2; g.add(sw); }
      const conc = keep(new T.MeshStandardMaterial({ color: '#b9b4aa', roughness: 0.9 }));
      for (const [px, pz, ph] of [[-3.2, L + 1.2, 1.2], [3.2, L + 1.6, 1.0], [-1.6, L + 3.6, 0.9], [2.0, L + 3.8, 1.3]]) {
        box(0.7, 0.5, 0.7, conc, px, 0.25, pz, g);
        for (let i = 0; i < 5; i++) { const lf = new T.Mesh(keep(new T.IcosahedronGeometry(0.22 + (i % 2) * 0.06, 1)), M.green); lf.position.set(px + Math.sin(i * 2.1) * 0.15, 0.6 + i * ph * 0.16, pz + Math.cos(i * 2.1) * 0.15); lf.scale.y = 1.3; g.add(lf); } }
      if (night) for (const px of [-2.4, 0, 2.4]) { const bl = new T.Mesh(keep(new T.SphereGeometry(0.06, 12, 8)), M.bulb); bl.position.set(px, 0.15, L + 0.5); g.add(bl); const pl = new T.PointLight('#ffd49a', 1.5 * PH.lamps, 2.5, 2); pl.position.set(px, 0.4, L + 0.6); g.add(pl); }
    }
    const sun = new T.DirectionalLight(PH.light, PH.li * 1.6); sun.position.set(0.6, 6, HALF + 2.2);
    sun.castShadow = gmode === 'real'; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 3; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 6, bottom: -6, near: 0.5, far: 20 }); sun.target.position.set(0, 0, -1); g.add(sun); g.add(sun.target);
    // tavan lambaları (masa ve oturma köşesi üstünde)
    for (const pz of [2.75]) {
      const pend = new T.Group(); pend.position.set(pz < 0 ? 0 : -0.6, CEIL, pz);
      cyl(0.006, 0.006, 0.7, M.metal, 0, -0.35, 0, pend, 6);
      const sh2 = new T.Mesh(keep(new T.CylinderGeometry(0.08, 0.26, 0.2, 28, 1, true)), keep(new T.MeshStandardMaterial({ color: '#f2ede4', emissive: '#4a3a20', side: T.DoubleSide }))); sh2.position.y = -0.8; pend.add(sh2);
      const b2 = new T.Mesh(keep(new T.SphereGeometry(0.05, 12, 8)), M.bulb); b2.position.y = -0.85; pend.add(b2);
      const pl = new T.SpotLight('#ffe2b8', 16 * PH.lamps, 0, 1.25, 0.85, 1.5); pl.position.y = -0.9; pend.add(pl);
      pl.target.position.set(0, -3.5, 0); pend.add(pl.target);
      pl.castShadow = false; pl.shadow.bias = -0.0006; pl.shadow.normalBias = 0.02; pl.shadow.radius = 4;

      g.add(pend);
    }
    for (const gg of [g, sg]) gg.traverse(o => { if (o.isMesh && (o.userData.spot || o.parent?.userData?.spot)) { if (!o.userData.spot) o.userData.spot = o.parent.userData.spot; if (!pick.includes(o)) pick.push(o); } });
    return g;
  }

  // Kayan merdiven
  function buildLadder() {
    const g = new T.Group();
    const H = BASE + ROWS * ROWH - 0.08, lean = 0.62;
    const ang = Math.atan2(lean, H), len = Math.hypot(lean, H);
    const inner = new T.Group(); inner.rotation.x = -ang; g.add(inner);
    for (const s of [-1, 1]) box(0.035, len, 0.05, M.caseB, s * 0.22, len / 2, 0, inner);
    for (let y = 0.3; y < len - 0.1; y += 0.3) cyl(0.014, 0.014, 0.44, M.caseB, 0, y, 0, inner, 8).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) { const hk = new T.Mesh(keep(new T.TorusGeometry(0.03, 0.008, 6, 12, Math.PI)), M.caseB); hk.position.set(s * 0.22, len, 0.02); inner.add(hk); }
    // tekerlekler
    for (const s of [-1, 1]) cyl(0.03, 0.03, 0.02, M.metal, s * 0.22, 0.03, 0, g, 12).rotation.z = Math.PI / 2;
    g.userData.local = new T.Vector3(BAYW / 2, 0, CD / 2 + 0.12 + lean);
    return g;
  }
  function ladderPose(bi) {
    const b = bays[bi]; if (!b) return null;
    const p = ladder.userData.local.clone().applyMatrix4(b.group.matrixWorld);
    return { p, q: b.group.quaternion.clone() };
  }

  // ---------- Kurulum: rafları doldur ----------
  function build() {
    if (world) scene.remove(world);
    world = new T.Group(); scene.add(world);
    bays = []; pick = []; bookIndex = []; frontMeshes = [];
    buildLeads();
    roomG = buildRoom(); world.add(roomG, studyG);
    HS = buildHouse({ T, M, box, cyl, keep, canvasTex, pillowGeo, woodMat, weaveN, planksCanvas, phase, PH, W: ROOMW, CEIL });
    world.add(HS.lower, HS.core, HS.f1, HS.f2, HS.fac, HS.out, HS.roof);
    for (const hg of [HS.lower, HS.core, HS.f1, HS.f2, HS.roof]) hg.traverse(o => { if (o.isMesh && o.userData.spot && !pick.includes(o)) pick.push(o); });
    bayFrames().forEach((f, i) => { const g = buildBay(f, i); world.add(g); bays.push({ group: g, f }); });
    // Kitaplık ışıkları: her rafın altında LED şerit, bölme tepelerinde pirinç spotlar, üç duvara yumuşak dolgu ışığı
    {
      const rowsLit = ROWS - CAB, n = bays.length * rowsLit, m4 = new T.Matrix4(), tmp = new T.Matrix4();
      const strip = new T.InstancedMesh(keep(new T.BoxGeometry(BAYW - 0.1, 0.008, 0.014)), keep(new T.MeshBasicMaterial({ color: '#ffe2b0' })), n);
      const spotB = new T.InstancedMesh(keep(new T.BoxGeometry(0.34, 0.035, 0.07)), M.brass, bays.length);
      const spotL = new T.InstancedMesh(keep(new T.BoxGeometry(0.3, 0.006, 0.05)), keep(new T.MeshBasicMaterial({ color: '#fff0d0' })), bays.length);
      let k = 0;
      bays.forEach((b, bi) => {
        for (let r = CAB + 1; r <= ROWS; r++) { tmp.makeTranslation(0, BASE + r * ROWH - 0.019, CD / 2 - 0.035); m4.multiplyMatrices(b.group.matrixWorld, tmp); strip.setMatrixAt(k++, m4); }
        tmp.makeTranslation(0, CH + 0.06, CD / 2 + 0.07); m4.multiplyMatrices(b.group.matrixWorld, tmp); spotB.setMatrixAt(bi, m4);
        tmp.makeTranslation(0, CH + 0.04, CD / 2 + 0.07); m4.multiplyMatrices(b.group.matrixWorld, tmp); spotL.setMatrixAt(bi, m4);
      });
      for (const im of [strip, spotB, spotL]) { im.frustumCulled = false; world.add(im); }
      const armZ = -HALF + CD + (NA * BAYW) / 2;
      for (const [x, z] of [[-ROOMW / 2 + 0.95, armZ], [0, -HALF + 1.0], [ROOMW / 2 - 0.95, armZ]]) { const L = new T.PointLight('#ffd9a8', 7 * PH.lamps, 3.2, 2); L.position.set(uX(x, z), UP3 + 2.5, uZ(x, z)); world.add(L); }
    }
    ladder = buildLadder(); world.add(ladder);
    const lp = ladderPose(NA + Math.floor(NS / 2)); if (lp) { ladder.position.copy(lp.p); ladder.quaternion.copy(lp.q); }

    // Kitaplar → yuvalar (bölme × raf), her türe kitap sayısıyla orantılı yuva
    const gs = groups(mode);
    const slots = [];
    bays.forEach((b, bi) => { for (let r = ROWS - 1; r >= CAB; r--) slots.push({ bi, r }); });
    const S = slots.length, total = gs.reduce((a, g) => a + g.books.length, 0) || 1;
    const dims = b => { const sk = seriesKey(b), h = hash(b.id), hs = sk ? hash(sk) : h; return { w: 0.02 + (h % 15) * 0.0013, ht: 0.2 + ((hs >> 5) % 13) * 0.0042, d: 0.15 + ((h >> 11) % 4) * 0.012 }; };
    const need = gs.map(g => Math.max(1, Math.ceil(g.books.reduce((a, b) => a + dims(b).w + 0.004, 0.05) / (SLOTW - 0.06))));
    let alloc = gs.map((g, i) => Math.max(need[i], Math.round((g.books.length / total) * S)));
    let sum = alloc.reduce((a, b) => a + b, 0);
    while (sum > S) { let k = -1; alloc.forEach((a, i) => { if (a > need[i] && (k < 0 || a - need[i] > alloc[k] - need[k])) k = i; }); if (k < 0) break; alloc[k]--; sum--; }
    while (sum < S) { let k = 0; alloc.forEach((a, i) => { if (gs[i].books.length / a > gs[k].books.length / alloc[k]) k = i; }); alloc[k]++; sum++; }
    const items = [], decor = [], plates = [];
    let si = 0;
    gs.forEach((g, gi) => {
      const n = alloc[gi], per = g.books.length / n;
      let bi0 = 0, lastBay = -1;
      for (let k = 0; k < n && si < S; k++, si++) {
        const slot = slots[si];
        const take = Math.round(per * (k + 1)) - Math.round(per * k);
        const chunk = g.books.slice(bi0, bi0 + take); bi0 += take;
        if (slot.bi !== lastBay) { plates.push({ slot, title: g.title, sub: `${g.books.length} kitap` }); lastBay = slot.bi; }
        let x = 0.015, prevA = null, prevS = null, run = 0;
        for (const b of chunk) {
          const sk = seriesKey(b), dm = dims(b);
          let sep = null;
          if (prevA !== null && b.author !== prevA) { if (run >= 2) sep = 'end'; run = 0; } else if (prevA !== null && sk !== prevS) sep = 'div';
          if (sep) { items.push({ sep, slot, x }); x += sep === 'end' ? 0.03 : 0.012; }
          if (x + dm.w > SLOTW) break;
          items.push({ b, slot, x, ...dm }); x += dm.w + 0.0015;
          prevA = b.author; prevS = sk; run++;
        }
        if (chunk.length) { items.push({ sep: 'end', slot, x: x + 0.004 }); x += 0.03; }
        // boş kalan yere süs
        const free = SLOTW - x - 0.01, hh = hash(`${si}:${slot.bi}`);
        if (free > 0.14) {
          const kinds = ['plant', 'vase', 'stack', 'globe', 'frame', 'stack', 'none'];
          const kind = kinds[hh % kinds.length];
          if (kind !== 'none') decor.push({ kind, slot, x: x + Math.min(free - 0.12, 0.04 + ((hh >> 4) % 100) / 100 * Math.max(0, free - 0.3)), h: hh });
        }
      }
      // kalan kitaplar (güvenlik): son yuvaya sığmazsa atlanır
    });
    // boş kalan yuvalara da süs
    for (; si < S; si++) decor.push({ kind: ['plant', 'vase', 'stack', 'globe'][si % 4], slot: slots[si], x: 0.25, h: hash(`e${si}`) });

    // Dünya koordinatı yardımcıları
    const m4 = new T.Matrix4(), tmp = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3();
    const place = (slot, lx, ly, lz, sx, sy, sz, rotY = 0) => {
      const bm = bays[slot.bi].group.matrixWorld;
      v.set(-SLOTW / 2 + lx, BASE + slot.r * ROWH + 0.0125 + ly, lz); s.set(sx, sy, sz);
      q.setFromAxisAngle(new T.Vector3(0, 1, 0), rotY);
      tmp.compose(v, q, s); return m4.multiplyMatrices(bm, tmp).clone();
    };

    // Kitap gövdeleri ve sırt atlasları
    for (const it of items) if (it.b) bookIndex.push(it);
    const N = bookIndex.length;
    const boardM = keep(new T.MeshStandardMaterial({ color: '#ffffff' }));
    bodyMesh = new T.InstancedMesh(keep(new T.BoxGeometry(1, 1, 1)), [boardM, boardM, M.pages, M.pages, boardM, M.pages], Math.max(1, N));
    const atlases = [];
    for (let a = 0; a < Math.ceil(N / PER); a++) {
      const c = document.createElement('canvas'); c.width = c.height = AT;
      const tex = keep(canvasTex(c)); tex.anisotropy = 8;
      const mat = keep(new T.MeshStandardMaterial({ map: tex }));
      mat.onBeforeCompile = sh => {
        sh.uniforms.uCell = { value: new T.Vector2(CELLW / AT, CELLH / AT) };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;\nuniform vec2 uCell;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = (aCell + uv) * uCell;\n#endif');
      };
      const cnt = Math.min(PER, N - a * PER), geo = keep(new T.PlaneGeometry(1, 1)), cells = new Float32Array(cnt * 2);
      geo.setAttribute('aCell', new T.InstancedBufferAttribute(cells, 2));
      const mesh = new T.InstancedMesh(geo, mat, cnt);
      atlases.push({ c, x: c.getContext('2d'), tex, mesh, cells }); frontMeshes.push(mesh);
    }
    const zf = CD / 2 - 0.012;
    bookIndex.forEach((it, i) => {
      bodyMesh.setMatrixAt(i, place(it.slot, it.x + it.w / 2, it.ht / 2, zf - it.d / 2, it.w, it.ht, it.d));
      bodyMesh.setColorAt(i, new T.Color(shade(spineHex(it.b), 0.75)));
      const a = Math.floor(i / PER), j = i % PER, A = atlases[a];
      const fm = place(it.slot, it.x + it.w / 2, it.ht / 2, zf + 0.0009, it.w, it.ht, 1);
      A.mesh.setMatrixAt(j, fm);
      const col = j % (AT / CELLW), row = Math.floor(j / (AT / CELLW));
      A.cells[j * 2] = col; A.cells[j * 2 + 1] = (AT / CELLH) - 1 - row;
      drawSpine(A.x, col * CELLW, row * CELLH, it.b);
      it.atlas = a; it.slotIdx = j; it.i = i; it.base = fm;
      it.bay = bays[it.slot.bi];
    });
    bodyMesh.frustumCulled = false; bodyMesh.instanceMatrix.needsUpdate = true; if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
    world.add(bodyMesh);
    for (const A of atlases) { A.tex.needsUpdate = true; A.mesh.instanceMatrix.needsUpdate = true; A.mesh.frustumCulled = false; world.add(A.mesh); }
    world.userData.atlases = atlases;

    // Kitap destekleri / ayraçlar
    const seps = items.filter(it => it.sep);
    if (seps.length) {
      const mm = new T.InstancedMesh(keep(new T.BoxGeometry(1, 1, 1)), M.metal, seps.length);
      seps.forEach((it, i) => {
        const end = it.sep === 'end', w = end ? 0.006 : 0.003, h = end ? 0.15 : 0.19, d = end ? 0.13 : 0.15;
        mm.setMatrixAt(i, place(it.slot, it.x + (end ? 0.012 : 0.004), h / 2, zf - 0.01 - d / 2, w, h, d));
        mm.setColorAt(i, new T.Color(end ? '#a8a396' : '#c9a960'));
      });
      mm.frustumCulled = false; world.add(mm);
    }
    // Süsler (tür başına tek InstancedMesh)
    const parts = {
      pot: { geo: new T.CylinderGeometry(0.05, 0.04, 0.09, 14), mat: M.pot, list: [] },
      leaf: { geo: new T.IcosahedronGeometry(0.075, 1), mat: M.green, list: [] },
      vase: { geo: new T.CylinderGeometry(0.03, 0.05, 0.2, 16), mat: keep(new T.MeshStandardMaterial({ color: '#ffffff' })), list: [] },
      book: { geo: new T.BoxGeometry(1, 1, 1), mat: keep(new T.MeshStandardMaterial({ color: '#ffffff' })), list: [] },
      globe: { geo: new T.SphereGeometry(0.07, 20, 14), mat: keep(new T.MeshStandardMaterial({ color: '#ffffff' })), list: [] },
      stand: { geo: new T.CylinderGeometry(0.035, 0.045, 0.05, 12), mat: M.brass, list: [] },
      frame: { geo: new T.BoxGeometry(0.13, 0.17, 0.015), mat: keep(new T.MeshStandardMaterial({ color: '#ffffff' })), list: [] },
    };
    const VASE = ['#2f5d7c', '#b5643c', '#e8e0d0', '#5b7a4a', '#7a3a4a'], STACK = ['#8b2e2e', '#2f4d6b', '#4a5a3a', '#7a5a2a', '#3a2a4a', '#9a7a4a'];
    const zc = zf - 0.09;
    for (const d of decor) {
      const h = d.h;
      if (d.kind === 'plant') { parts.pot.list.push({ m: place(d.slot, d.x + 0.05, 0.045, zc, 1, 1, 1) }); parts.leaf.list.push({ m: place(d.slot, d.x + 0.05, 0.14, zc, 1, 1.25, 1) }); }
      else if (d.kind === 'vase') parts.vase.list.push({ m: place(d.slot, d.x + 0.05, 0.1, zc, 1, 1, 1), c: VASE[h % VASE.length] });
      else if (d.kind === 'globe') { parts.stand.list.push({ m: place(d.slot, d.x + 0.07, 0.025, zc, 1, 1, 1) }); parts.globe.list.push({ m: place(d.slot, d.x + 0.07, 0.12, zc, 1, 1, 1), c: '#3d6a8c' }); }
      else if (d.kind === 'frame') parts.frame.list.push({ m: place(d.slot, d.x + 0.07, 0.085, zc - 0.02, 1, 1, 1, 0.15), c: '#c9a45c' });
      else if (d.kind === 'stack') { const n = 2 + (h % 3); for (let k = 0; k < n; k++) parts.book.list.push({ m: place(d.slot, d.x + 0.1 + ((h >> k) % 3) * 0.004, 0.017 + k * 0.034, zc, 0.19 - k * 0.01, 0.032, 0.14, (((h >> (k + 3)) % 9) - 4) * 0.02), c: STACK[(h + k) % STACK.length] }); }
    }
    for (const p of Object.values(parts)) {
      if (!p.list.length) continue;
      const im = new T.InstancedMesh(keep(p.geo), p.mat, p.list.length);
      p.list.forEach((e, i) => { im.setMatrixAt(i, e.m); if (e.c) im.setColorAt(i, new T.Color(e.c)); });
      im.frustumCulled = false; world.add(im);
    }
    // Tür tabelaları (rafın ön kenarında)
    for (const pl of plates) {
      const t = keep(canvasTex(plaqueCanvas(pl.title, pl.sub)));
      const m = new T.Mesh(keep(new T.PlaneGeometry(0.42, 0.066)), keep(new T.MeshStandardMaterial({ map: t, emissive: '#3a2a10', emissiveMap: t })));
      const bm = bays[pl.slot.bi].group.matrixWorld;
      m.position.set(0, BASE + pl.slot.r * ROWH - 0.022, CD / 2 + 0.004).applyMatrix4(bm);
      m.quaternion.copy(bays[pl.slot.bi].group.quaternion);
      m.userData.bay = pl.slot.bi; world.add(m); pick.push(m);
    }
    pick.push(bodyMesh, ...frontMeshes);
    world.traverse(o => {
      if (!(o.isMesh || o.isInstancedMesh)) return;
      const basic = o.material?.isMeshBasicMaterial || o.material?.transparent;
      o.receiveShadow = true;
      o.castShadow = !basic && !o.userData.noSunShadow && o.geometry?.type !== 'PlaneGeometry' && o.geometry?.type !== 'CircleGeometry';
    });
    applyEnvK();
    refreshShadows();
    colorQueue(atlases);
    applyFloorVis(curFloor);
    requestRender();
  }

  // Kapak renklerini arka planda al, sırtları güncelle
  let colorAbort = false;
  function colorQueue(atlases) {
    colorAbort = false;
    const byKey = new Map();
    for (const it of bookIndex) { const k = colorKey(it.b); if (k && !(k in colors)) (byKey.get(k) || byKey.set(k, []).get(k)).push(it); }
    const keys = [...byKey.keys()];
    let active = 0, dirtyA = new Set(), flushT = 0;
    const flush = () => { flushT = 0; for (const a of dirtyA) atlases[a].tex.needsUpdate = true; dirtyA = new Set(); if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true; requestRender(); };
    const pump = () => {
      while (!colorAbort && active < 3 && keys.length) {
        const k = keys.shift(); active++;
        coverUrlOf(k).then(u => (u ? dominantColor(u) : null)).then(col => {
          if (!col || colorAbort) return;
          colors[k] = col; saveColors();
          for (const it of byKey.get(k)) {
            const A = atlases[it.atlas], cols = AT / CELLW;
            drawSpine(A.x, (it.slotIdx % cols) * CELLW, Math.floor(it.slotIdx / cols) * CELLH, it.b);
            dirtyA.add(it.atlas); bodyMesh.setColorAt(it.i, new T.Color(shade(col, 0.75)));
          }
          if (!flushT) flushT = setTimeout(flush, 600);
        }).catch(() => {}).finally(() => { active--; pump(); });
      }
    };
    pump();
  }

  // ---------- Kamera ----------
  let yaw = V.lib.yaw, pitch = V.lib.pitch, fov = 72;
  const pos = new T.Vector3(...V.lib.p);
  let anim = null, dirty = true, raf = 0, atBay = -1, ladderAnim = null, pulled = null;
  const requestRender = () => { dirty = true; if (!raf) raf = requestAnimationFrame(loop); };
  function applyCam() { camera.position.copy(pos); camera.rotation.order = 'YXZ'; camera.rotation.y = -yaw; camera.rotation.x = pitch; camera.fov = fov; camera.updateProjectionMatrix(); }
  // Sade çizim: gölge ve ışık haritası kapalı, ortam ışığı biraz artar; durunca gerçekçi hale döner
  function setMotion(on) {
    on = on || gmode === 'fast';
    if (on === motion) return;
    motion = on;
    renderer.shadowMap.enabled = !on;
    scene.environment = on ? null : envTex;
    hemi.intensity = PH.hemi * (on ? 0.62 : 0.22);
    scene.traverse(o => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; });
    if (!on) refreshShadows();
  }
  // İki çizim halinin gölgelendiricilerini önceden hazırla: hareket başlayıp durunca takılma olmasın
  function warmUp() {
    if (gmode === 'fast') return;
    try {
      const keep0 = motion;
      setMotion(true); applyCam(); renderer.compile(scene, camera);
      motion = null; setMotion(false); renderer.compile(scene, camera);
      if (keep0) setMotion(true);
    } catch { /* yok */ }
  }
  // Hareket bitince bir kez kaliteli kare: ekran kartıyla köşe gölgeleri (ambient occlusion)
  let composer = null, gtao = null, finalT = 0;
  (async () => {
    if (quality < 2 || gmode === 'fast') return;
    try {
      const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { OutputPass }] = await Promise.all([
        import('../../vendor/three-addons/postprocessing/EffectComposer.js'), import('../../vendor/three-addons/postprocessing/RenderPass.js'),
        import('../../vendor/three-addons/postprocessing/GTAOPass.js'), import('../../vendor/three-addons/postprocessing/OutputPass.js')]);
      const sz = renderer.getSize(new T.Vector2());
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      gtao = new GTAOPass(scene, camera, sz.x, sz.y);
      gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.5, scale: 1.4, samples: 8 });
      gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 8 });
      gtao.blendIntensity = 1;
      composer.addPass(gtao);
      composer.addPass(new OutputPass());
      composer.setSize(sz.x, sz.y);
      scheduleFinal();
    } catch (e) { console.warn('köşe gölgeleri', e); composer = null; }
    window.__hallAO = !!composer;
  })();
  function scheduleFinal() {
    clearTimeout(finalT);
    finalT = setTimeout(() => {
      if (anim || dragging || pulled || ladderAnim || inertia) return;
      setRes(gmode === 'fast'); setMotion(false);
      try { applyCam(); if (composer) composer.render(); else renderer.render(scene, camera); } catch { composer = null; renderer.render(scene, camera); }
    }, 220);
  }
  // Akıcılık denetimi: hareket sırasında kare aralığı uzunsa (yaklaşık 30 kare/sn altı) hafif kipe geç
  let lastFrame = 0, slowN = 0, fastN = 0;
  function watchSpeed(now) {
    const gap = lastFrame ? now - lastFrame : 0; lastFrame = now;
    if (!gap || gap > 200) return;
    if (gap > 34) { slowN++; fastN = 0; } else { fastN++; slowN = Math.max(0, slowN - 1); }
    if (quality >= 2 && slowN > 24) {
      quality = 1; slowN = 0;
      try { localStorage.setItem('hall.q', '1'); } catch { /* yok */ }
      renderer.setPixelRatio(dprFor(1)); resize();
      composer = null; // köşe gölgeleri kapalı
    }
  }
  function loop(now) {
    raf = 0;
    if (anim) {
      const t = Math.min(1, (now - anim.t0) / anim.ms), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      pos.lerpVectors(anim.from, anim.to, e); yaw = anim.yaw0 + (anim.yaw1 - anim.yaw0) * e; pitch = anim.p0 + (anim.p1 - anim.p0) * e;
      if (t >= 1) { const cb = anim.done; anim = null; cb?.(); }
      dirty = true;
    }
    if (ladderAnim) {
      const t = Math.min(1, (now - ladderAnim.t0) / ladderAnim.ms), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      ladder.position.lerpVectors(ladderAnim.p0, ladderAnim.p1, e); ladder.quaternion.slerpQuaternions(ladderAnim.q0, ladderAnim.q1, e);
      if (t >= 1) { ladderAnim = null; refreshShadows(); }
      dirty = true;
    }
    if (inertia && !dragging) { yaw += inertia; inertia *= 0.92; if (Math.abs(inertia) < 0.0002) inertia = 0; dirty = true; }
    if (pulled) dirty = true;
    if (walk && !anim) stepWalk(now);
    if (dirty) {
      dirty = false; if (walk && !anim) walkCam(); applyCam();
      if (dragging || anim || inertia || ladderAnim || pinch || walkMoving) { setRes(true); setMotion(true); }
      const t0 = performance.now(); renderer.render(scene, camera); const dt = performance.now() - t0;
      if (dragging || anim) watchSpeed(now);
      void dt;
      scheduleFinal();
    }
    if (anim || inertia || ladderAnim || pulled?.anim || walkMoving) raf = requestAnimationFrame(loop);
  }
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d; };
  function goTo(to, yaw1, p1, ms = 900, done) { if (walk) setWalk(false); anim = { from: pos.clone(), to, yaw0: yaw, yaw1: angDiff(yaw, yaw1), p0: pitch, p1, t0: performance.now(), ms, done }; requestRender(); }
  const setNav = on => { $('.hall-bar', view).classList.toggle('compact', on); $$('.hall-nav', view).forEach(x => { x.hidden = !on; }); $('#hall-climb', view).hidden = !on; if (!on) { const cb = $('#hall-climb', view); cb.textContent = '🪜 Çık'; } };
  let curView = 'lib', curFloor = 'roof';
  const ZG = zoneGraph(ROOMW, DOOR);
  // ---- katlar: yalnız bulunulan kat çizilir (çekirdek: merdiven boşluğu + asansör her zaman) ----
  const HP = LOWER(ROOMW), FLOOR_Y = { lower: 0, f1: HP.UP, f2: 2 * HP.UP, roof: 3 * HP.UP }, ORDER = ['lower', 'f1', 'f2', 'roof'];
  const TITLE = { lower: 'Eğlence Katı', f1: '1. Kat', f2: '2. Kat', roof: 'Çalışma Odası' }, HOME = { lower: 'hall', f1: 'f1entry', f2: 'f2hall', roof: 'lib' };
  const floorOf = p => { const y = p.y ?? 1.6; return y > 3 * HP.UP + 0.4 ? 'roof' : y > 2 * HP.UP + 0.4 ? 'f2' : y > HP.UP + 0.4 ? 'f1' : 'lower'; };
  function applyFloorVis(f) {
    if (!world || !HS) return;
    for (const c of world.children) c.visible = c === HS.f1 ? f === 'f1' : c === HS.f2 ? f === 'f2' : c === HS.roof ? f === 'roof' : (c === HS.out || c === HS.fac) ? f !== 'lower' : (c === HS.lower || c === HS.core) ? true : c === roomG ? f === 'lower' : f === 'roof';
    HS.lower.traverse(o => { if (o.isLight) o.visible = f === 'lower'; });
  }
  function setFloor(f) {
    if (f === curFloor) return;
    curFloor = f; applyFloorVis(f); colliders = null;
    const tt = $('#hall-title', view); if (tt) tt.textContent = TITLE[f];
    renderBar(); refreshShadows(); requestRender(); setTimeout(warmUp, 80);
  }
  function walkTo(vv, done, ms = 1100) {
    const dest = new T.Vector3(...vv.p), eye = vv.p[1];
    const path = ZG.route(ZG.zoneOf(pos), ZG.zoneOf(dest)), pts = [];
    for (const [a, b] of path) { const dir = Math.atan2(b[0] - a[0], -(b[1] - a[1])); pts.push([new T.Vector3(a[0], eye, a[1]), dir], [new T.Vector3(b[0], eye, b[1]), dir]); }
    const next = i => { if (i >= pts.length) return goTo(dest, vv.yaw, vv.pitch, pts.length ? 800 : ms, done); goTo(pts[i][0], pts[i][1], 0, i % 2 ? 550 : 650, () => next(i + 1)); };
    next(0);
  }
  function goView(k) {
    const vv = V[k]; if (!vv) return;
    curView = k; atBay = -1; onLadder = false; setNav(false);
    const fl = floorOf({ y: vv.p[1] });
    if (fl !== curFloor) viaLift(fl, () => walkTo(vv)); else walkTo(vv);
    $$('[data-view]', view).forEach(b => b.classList.toggle('on', b.dataset.view === k));
    sound('step');
  }
  const liftV = f => ({ p: [HP.lift.x, FLOOR_Y[f] + 1.62, HP.lift.z], yaw: -0.96, pitch: 0 });
  function fade(mid, after) {
    const ov = $('#hall-fade', view); ov.classList.add('on');
    setTimeout(() => { mid(); setTimeout(() => { ov.classList.remove('on'); setTimeout(() => after?.(), 260); }, 160); }, 380);
  }
  function viaLift(f, then) {
    walkTo(liftV(curFloor), () => fade(() => { setFloor(f); const L = liftV(f); pos.set(...L.p); yaw = L.yaw; pitch = 0; applyCam(); requestRender(); sound('ding'); }, then), 900);
  }
  // Merdivenden çık / in (iki kollu merdiven boyunca yürür)
  function climbStairs(dir) {
    const i0 = ORDER.indexOf(curFloor);
    if (dir === 'auto') {
      const can = [i0 < ORDER.length - 1 && 'up', i0 > 0 && 'down'].filter(Boolean);
      if (can.length === 1) dir = can[0];
      else {
        sheet({ title: '🪜 Merdiven', body: `<div class="btn-row"><button class="btn" data-sdir="down">⬇️ ${TITLE[ORDER[i0 - 1]]}</button><button class="btn primary" data-sdir="up">⬆️ ${TITLE[ORDER[i0 + 1]]}</button></div>`,
          onMount: (el, close) => $$('[data-sdir]', el).forEach(b => b.addEventListener('click', () => { close(); climbStairs(b.dataset.sdir); })) });
        return;
      }
    }
    const from = curFloor, to = ORDER[i0 + (dir === 'up' ? 1 : -1)];
    if (!to) return;
    const y0 = FLOOR_Y[dir === 'up' ? from : to], E = 1.62, xs1 = HP.XB - 0.54, xs2 = HP.XA + 0.53, zT = HP.ZF - 0.1, zL = zT - 2.7, zLL = HP.ZS + 0.6;
    const V3 = (x, y, z) => new T.Vector3(x, y, z);
    const pts = [V3(xs1, y0 + E, zT + 0.45), V3(xs1, y0 + 1.9 + E, zL - 0.1), V3(xs1, y0 + 1.9 + E, zLL), V3(xs2, y0 + 1.9 + E, zLL), V3(xs2, y0 + 3.8 + E, zT - 0.1), V3(xs2 + 0.5, y0 + 3.8 + E, 0.55)];
    if (dir === 'down') pts.reverse();
    curView = null; atBay = -1; onLadder = false; setNav(false); $$('[data-view]', view).forEach(x => x.classList.remove('on'));
    const yawTo = (a, b) => Math.atan2(b.x - a.x, -(b.z - a.z));
    const step = i => {
      if (i >= pts.length) { goTo(pts[pts.length - 1], dir === 'up' ? -Math.PI / 2 : Math.PI, 0, 600); return; }
      const a = pts[i - 1], b = pts[i], dy = b.y - a.y;
      if (i === 3) setFloor(to);
      sound('step');
      goTo(b, yawTo(a, b), dy > 0.1 ? 0.18 : dy < -0.1 ? -0.3 : 0, Math.max(550, a.distanceTo(b) * 430), () => step(i + 1));
    };
    walkTo({ p: pts[0].toArray(), yaw: yawTo(pts[0], pts[1]), pitch: 0 }, () => step(1), 900);
  }
  const BAR = {
    lower: [['bar', '🍸', 'Bar'], ['lounge', '🛋', 'Oturma'], ['sofa', '🎬', 'Sinema'], ['garden', '🌿', 'Bahçe'], ['hall', '🚪', 'Hol'], ['bath', '🛁', 'Banyo']],
    f1: [['f1entry', '🚪', 'Giriş'], ['living', '🛋', 'Oturma'], ['dining', '🍽', 'Yemek'], ['kitchen', '🍳', 'Mutfak'], ['terrace', '🌿', 'Teras'], ['wc1', '🚻', 'WC']],
    roof: [['lib', '📚', 'Kitaplık'], ['desk', '🖥', 'Masa'], ['roofLounge', '🔥', 'Şömine'], ['roofDeck', '♨️', 'Jakuzi']],
    f2: [['f2hall', '🚪', 'Hol'], ['master', '🛏', 'Ebeveyn'], ['dressing', '👗', 'Giyinme'], ['ensuite', '🛁', 'Banyo'], ['guest', '🛌', 'Misafir'], ['bath2', '🚿', 'Ortak banyo'], ['mBalcony', '🌤', 'Balkon'], ['gBalcony', '🌿', 'Misafir balkonu']],
  };
  function renderBar() {
    const el = $('#hall-views', view); if (!el) return;
    el.innerHTML = BAR[curFloor].map(([k, e, l]) => `<button class="hall-btn ghost ${curView === k ? 'on' : ''}" data-view="${k}">${e}<span> ${l}</span></button>`).join('')
      + '<button class="hall-btn ghost" data-act="stairs">🪜<span> Merdiven</span></button>'
      + '<button class="hall-btn ghost" data-act="lift">🛗<span> Asansör</span></button>';
  }
  // Merdiven: bölmenin yanındaki merdivene çık, üst raflara bak; ‹ › ile merdiven kayar
  let onLadder = false;
  const climbBtn = $('#hall-climb', view);
  const syncClimb = () => { climbBtn.hidden = atBay < 0; climbBtn.textContent = onLadder ? '⬇ İn' : '🪜 Çık'; };
  function climbPose(i) {
    const b = bays[i];
    const local = new T.Vector3(BAYW / 2, 2.38, CD / 2 + 0.78);
    const p = local.applyMatrix4(b.group.matrixWorld);
    const nrm = new T.Vector3(0, 0, 1).applyQuaternion(b.group.quaternion);
    return { p, yaw: Math.atan2(-nrm.x, nrm.z) + 0.18, pitch: 0.06 };
  }
  function moveLadder(i, delay = 0) {
    const lp = ladderPose(i);
    if (lp) ladderAnim = { p0: ladder.position.clone(), p1: lp.p, q0: ladder.quaternion.clone(), q1: lp.q, t0: performance.now() + delay, ms: 1100 };
  }
  function climb(i) {
    const cp = climbPose(i);
    // önce merdivenin dibine, sonra yukarı
    const base = cp.p.clone(); base.y = UP3 + 1.6;
    goTo(base, cp.yaw, 0.1, 450, () => goTo(cp.p, cp.yaw, cp.pitch, 900));
    onLadder = true; syncClimb(); sound('step');
  }
  function descend() {
    const i = atBay; onLadder = false; syncClimb();
    const b = bays[i]; if (!b) return;
    const cp = climbPose(i), low = cp.p.clone(); low.y = UP3 + 1.62;
    goTo(low, cp.yaw, 0.12, 800, () => walkToBay(i));
    sound('step');
  }
  climbBtn.addEventListener('click', () => { if (atBay < 0) return; onLadder ? descend() : climb(atBay); });
  function rideTo(i) {
    // merdivenle birlikte yan bölmeye kay
    atBay = i; moveLadder(i);
    const cp = climbPose(i);
    goTo(cp.p, cp.yaw, pitch, 1100);
    sound('step');
  }

  function walkToBay(i) {
    const b = bays[i]; if (!b) return;
    if (ZG.zoneOf(pos) !== 'roofLib') { goView('lib'); return; }
    const nrm = new T.Vector3(0, 0, 1).applyQuaternion(b.group.quaternion);
    const to = b.group.position.clone().addScaledVector(nrm, 1.85); to.y = UP3 + 1.62;
    goTo(to, Math.atan2(-nrm.x, nrm.z), 0.16, 1000);
    atBay = i; curView = null; onLadder = false; setNav(true); $$('[data-view]', view).forEach(x => x.classList.remove('on'));
    const lp = ladderPose(i);
    if (lp) ladderAnim = { p0: ladder.position.clone(), p1: lp.p, q0: ladder.quaternion.clone(), q1: lp.q, t0: performance.now() + 150, ms: 1100 };
    sound('step');
  }
  const stepBay = d => { if (atBay < 0) return; const i = (atBay + d + bays.length) % bays.length; if (onLadder) rideTo(i); else walkToBay(i); };
  $('#hall-prev', view).addEventListener('click', () => stepBay(-1));
  $('#hall-next', view).addEventListener('click', () => stepBay(1));
  $('.hall-bar', view).addEventListener('click', e => {
    const b = e.target.closest('[data-view],[data-act]'); if (!b) return;
    if (b.dataset.view) goView(b.dataset.view);
    else if (b.dataset.act === 'lift') openLift();
    else if (b.dataset.act === 'stairs') climbStairs('auto');
    else if (b.dataset.act === 'up' || b.dataset.act === 'down') climbStairs(b.dataset.act);
  });
  renderBar();

  let dragging = false, inertia = 0, last = null, start = null, pinch = null;
  const pointers = new Map();
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov }; start = null; return; }
    dragging = true; inertia = 0; last = { x: e.clientX, y: e.clientY, t: performance.now() }; start = { x: e.clientX, y: e.clientY, t: performance.now() };
    $('#hall-hint', view)?.classList.add('gone');
  });
  cv.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()]; fov = Math.max(28, Math.min(82, pinch.fov * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)))); requestRender(); return; }
    if (!dragging || anim) return;
    const k = (fov / 72) * 0.0055;
    const dx = e.clientX - last.x, dy = e.clientY - last.y, dt = Math.max(1, performance.now() - last.t);
    yaw -= dx * k; pitch = Math.max(-0.9, Math.min(0.9, pitch + dy * k));
    inertia = (-dx * k) / dt * 16;
    last = { x: e.clientX, y: e.clientY, t: performance.now() };
    requestRender();
  });
  const end = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!dragging) return;
    dragging = false;
    const ddx = start ? e.clientX - start.x : 0, ddt = start ? performance.now() - start.t : 1e9;
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8 && ddt < 450) { inertia = 0; tap(e); }
    else if (atBay >= 0 && start && Math.abs(ddx) > 70 && ddt < 380 && Math.abs(ddx) > Math.abs(e.clientY - start.y) * 1.5) { inertia = 0; stepBay(ddx < 0 ? 1 : -1); }
    else requestRender();
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => { e.preventDefault(); fov = Math.max(28, Math.min(82, fov + e.deltaY * 0.03)); requestRender(); }, { passive: false });

  // ---------- Ses ----------
  let actx = null;
  function sound(kind) {
    if (localStorage.getItem('hall.sound') === '0') return;
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      if (kind === 'ding') { for (const [f, t] of [[1318, 0], [988, 0.2]]) { const o = actx.createOscillator(), og = actx.createGain(), t1 = actx.currentTime + t; o.frequency.value = f; og.gain.setValueAtTime(0.0001, t1); og.gain.exponentialRampToValueAtTime(0.07, t1 + 0.02); og.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.9); o.connect(og).connect(actx.destination); o.start(t1); o.stop(t1 + 1); } return; }
      const t0 = actx.currentTime, dur = kind === 'step' ? 0.35 : 0.28;
      const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * dur), actx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = actx.createBufferSource(); src.buffer = buf;
      const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = kind === 'in' ? 900 : kind === 'step' ? 400 : 1800; f.Q.value = 0.8;
      const gn = actx.createGain(); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(kind === 'step' ? 0.05 : 0.12, t0 + 0.03); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f).connect(gn).connect(actx.destination); src.start(t0); src.stop(t0 + dur);
      if (kind === 'in') { const o = actx.createOscillator(), og = actx.createGain(); o.frequency.value = 110; og.gain.setValueAtTime(0.08, t0 + 0.2); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32); o.connect(og).connect(actx.destination); o.start(t0 + 0.2); o.stop(t0 + 0.34); }
    } catch { /* ses yok */ }
  }
  $('#hall-gm', view).addEventListener('click', e => {
    gmode = gmode === 'fast' ? 'real' : 'fast';
    try { localStorage.setItem('hall.gmode', gmode); } catch { /* yok */ }
    e.currentTarget.textContent = gmode === 'fast' ? '⚡' : '✨';
    toast(gmode === 'fast' ? '⚡ Akıcı: sade ışık, en hızlı' : '✨ Gerçekçi: durunca gölgeli ve ışıklı');
    if (gmode === 'real' && !composer) location.reload(); else { motion = null; setMotion(false); setRes(gmode === 'fast'); requestRender(); }
  });
  // ---------- Avatar: oklarla (ya da klavyeyle) evin içinde yürü ----------
  let walk = false, walkMoving = false, colliders = null, lastT = 0, legPhase = 0;
  const A = new T.Vector3(), keys = { up: 0, down: 0, left: 0, right: 0 };
  // Maskot: Puhu — kitap okuyan tombul baykuş (yuvarlak gözlük, atkı, koltuğunun altında kitap)
  const avatar = (() => {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const std = o => keep(new T.MeshStandardMaterial(o));
    const feather = std({ color: '#b98557', roughness: 0.85 }), belly = std({ color: '#f1dcb8', roughness: 0.9 }), dark = std({ color: '#7a5233', roughness: 0.8 }),
      white = std({ color: '#ffffff', roughness: 0.3 }), pupil = std({ color: '#1d1b1a', roughness: 0.2 }), beak = std({ color: '#f0a83c', roughness: 0.5 }),
      scarf = std({ color: '#7b3f61', roughness: 0.9 }), cheek = std({ color: '#f2a3a0', roughness: 0.9, transparent: true, opacity: 0.7 });
    const sph = (r2, m, x, y, z, sx = 1, sy = 1, sz = 1, par = body) => { const o = new T.Mesh(keep(new T.SphereGeometry(r2, 28, 20)), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); par.add(o); return o; };
    sph(0.3, feather, 0, 0.42, 0, 1, 1.12, 0.95);                       // gövde (yuvarlak)
    sph(0.22, belly, 0, 0.38, -0.12, 1, 1.15, 0.6);                     // göğüs
    for (let i = 0; i < 3; i++) for (let k = -1; k <= 1; k++) { const v = new T.Mesh(keep(new T.ConeGeometry(0.025, 0.04, 4)), dark); v.position.set(k * 0.07 + (i % 2) * 0.035, 0.46 - i * 0.08, -0.255 + Math.abs(k) * 0.02); v.rotation.x = Math.PI; body.add(v); }
    const head = new T.Group(); head.position.set(0, 0.84, 0); body.add(head);
    sph(0.25, feather, 0, 0, 0, 1.12, 0.92, 1, head);
    for (const sx of [-1, 1]) {                                          // kulak tüyleri
      const t = new T.Mesh(keep(new T.ConeGeometry(0.06, 0.16, 12)), feather); t.position.set(sx * 0.17, 0.22, 0.02); t.rotation.z = -sx * 0.4; head.add(t);
      sph(0.1, belly, sx * 0.1, 0.01, -0.17, 1, 1, 0.45, head);         // göz çevresi
      const eye = sph(0.07, white, sx * 0.1, 0.02, -0.215, 1, 1, 0.6, head); void eye;
      sph(0.038, pupil, sx * 0.095, 0.015, -0.252, 1, 1, 0.5, head);
      sph(0.012, white, sx * 0.083, 0.035, -0.268, 1, 1, 0.5, head);     // göz parıltısı
      const rim = new T.Mesh(keep(new T.TorusGeometry(0.085, 0.009, 8, 32)), M.brass); rim.position.set(sx * 0.1, 0.02, -0.27); head.add(rim);
      sph(0.035, cheek, sx * 0.19, -0.08, -0.17, 1, 0.6, 0.4, head);
    }
    const bridge = new T.Mesh(keep(new T.CylinderGeometry(0.006, 0.006, 0.04, 6)), M.brass); bridge.rotation.z = Math.PI / 2; bridge.position.set(0, 0.03, -0.272); head.add(bridge);
    const bk = new T.Mesh(keep(new T.ConeGeometry(0.035, 0.09, 12)), beak); bk.position.set(0, -0.06, -0.255); bk.rotation.x = -Math.PI / 2 - 0.5; head.add(bk);
    const sc = new T.Mesh(keep(new T.TorusGeometry(0.2, 0.05, 12, 32)), scarf); sc.rotation.x = Math.PI / 2; sc.position.y = 0.66; sc.scale.set(1.15, 1, 1); body.add(sc);
    const tail = new T.Mesh(keep(new T.BoxGeometry(0.1, 0.22, 0.03)), scarf); tail.position.set(0.12, 0.52, -0.22); tail.rotation.z = 0.2; body.add(tail);
    const wings = [-1, 1].map(sx => { const j = new T.Group(); j.position.set(sx * 0.27, 0.58, 0.02); body.add(j); const w = sph(0.11, dark, 0, -0.15, 0, 0.45, 1.3, 0.85, j); w.rotation.z = sx * 0.15; return j; });
    // sol kanadın altında kitap
    const book = new T.Group(); book.position.set(-0.3, 0.36, 0); book.rotation.set(0, 0, 0.12); body.add(book);
    const cv = std({ color: '#2f6aa1', roughness: 0.6 });
    const bb = new T.Mesh(keep(new T.BoxGeometry(0.05, 0.2, 0.15)), [cv, cv, cv, cv, M.pages, M.pages]); book.add(bb);
    const feet = [-1, 1].map(sx => { const f = new T.Group(); f.position.set(sx * 0.1, 0.05, -0.04); g.add(f); for (const dx of [-0.03, 0, 0.03]) sph(0.028, beak, dx, 0, -0.04, 0.8, 0.5, 1.6, f); return f; });
    g.userData = { body, head, wings, feet }; g.visible = false; scene.add(g); return g;
  })();
  const fwd = () => new T.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
  const visDeepW = x => { for (; x; x = x.parent) if (!x.visible) return false; return true; };
  function buildColliders() {
    const fy = FLOOR_Y[curFloor], out = [], bb = new T.Box3();
    scene.traverse(o => {
      if (!(o.isMesh) || o === avatar || !visDeepW(o)) return;
      for (let q = o; q; q = q.parent) if (q === avatar) return;
      if (o.isInstancedMesh && o.count > 120) return;
      const m = o.material; if (m?.side === T.BackSide || m?.isMeshBasicMaterial && !m.map) return;
      bb.setFromObject(o);
      if (bb.max.y - bb.min.y < 0.06 || bb.max.y < fy + 0.22 || bb.min.y > fy + 1.9) return;
      out.push(o);
    });
    return out;
  }
  const wray = new T.Raycaster();
  function blocked(from, dir, dist) {
    colliders ||= buildColliders();
    for (const h of [0.3, 0.75]) for (const a of [0, 0.45, -0.45]) {
      const d = dir.clone().applyAxisAngle(new T.Vector3(0, 1, 0), a);
      wray.set(new T.Vector3(from.x, from.y + h, from.z), d); wray.far = dist + 0.28;
      if (wray.intersectObjects(colliders, false).length) return true;
    }
    return false;
  }
  function stepWalk(now) {
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016); lastT = now;
    const turn = keys.right - keys.left, mv = keys.up - keys.down;
    walkMoving = !!(turn || mv);
    if (turn) { yaw += turn * 2.1 * dt; dirty = true; }
    if (mv) {
      const step = fwd().multiplyScalar(mv * 1.6 * dt), len = step.length(), dir = step.clone().normalize();
      if (!blocked(A, dir, len)) A.add(step);
      else for (const ax of ['x', 'z']) { const s1 = new T.Vector3(); s1[ax] = step[ax]; if (Math.abs(s1[ax]) > 1e-4 && !blocked(A, s1.clone().normalize(), Math.abs(s1[ax]))) { A.add(s1); break; } }
      legPhase += dt * 9 * mv; dirty = true;
    }
    // paytak paytak yürüyüş: sağa sola yalpalar, zıplar, kanat çırpar, ayaklar sırayla
    const U = avatar.userData, on = walkMoving && mv, ph = legPhase;
    U.body.rotation.z = on ? Math.sin(ph) * 0.12 : 0; U.body.position.y = on ? Math.abs(Math.sin(ph)) * 0.05 : 0;
    U.wings.forEach((w, i) => { w.rotation.z = on ? (i ? -1 : 1) * (0.1 + Math.abs(Math.sin(ph * 2)) * 0.35) : 0; });
    U.feet.forEach((f, i) => { f.position.y = 0.05 + (on ? Math.max(0, Math.sin(ph + i * Math.PI)) * 0.06 : 0); });
    if (walkMoving) { clearTimeout(owlLook); U.head.rotation.y = turn ? -turn * 0.25 : 0; wasMoving = true; }
    else if (wasMoving) { wasMoving = false; clearTimeout(owlLook); owlLook = setTimeout(() => lookBack(0), 1200); }
    if (!walkMoving) lastT = 0;
  }
  // durunca baykuş gibi başını arkaya, sana çevirir
  let owlLook = 0, wasMoving = false;
  function lookBack(i) { if (!walk || walkMoving) return; const h = avatar.userData.head; h.rotation.y = Math.PI * 0.85 * Math.min(1, (i + 1) / 8); dirty = true; requestRender(); if (i < 7) owlLook = setTimeout(() => lookBack(i + 1), 30); }
  function walkCam() {
    avatar.position.copy(A); avatar.rotation.y = -yaw;
    const head = A.clone().setY(A.y + 1.0), back = fwd().multiplyScalar(-1);
    back.y = 0.55; back.normalize();
    colliders ||= buildColliders();
    wray.set(head, back); wray.far = 2.3;
    const hit = wray.intersectObjects(colliders, false)[0], d = hit ? Math.max(0.3, hit.distance - 0.2) : 2.3;
    pos.copy(head).addScaledVector(back, d);
    avatar.visible = d > 0.55;
  }
  function setWalk(on) {
    walk = on; walkMoving = false; Object.keys(keys).forEach(k => { keys[k] = 0; });
    $('#hall-pad', view).hidden = !on; $('#hall-walk', view).classList.toggle('on', on);
    view.querySelector('.hall').classList.toggle('walking', on);
    if (on) {
      const fy = FLOOR_Y[curFloor]; A.set(pos.x, fy, pos.z);
      colliders = null; atBay = -1; onLadder = false; setNav(false); curView = null;
      $$('[data-view]', view).forEach(b => b.classList.remove('on'));
      pitch = -0.3; avatar.visible = true; avatar.userData.head.rotation.y = 0; owlLook = setTimeout(() => lookBack(0), 900);
      $('#hall-hint', view)?.classList.add('gone');
    } else { avatar.visible = false; }
    requestRender();
  }
  $('#hall-walk', view).addEventListener('click', () => { if (anim) return; setWalk(!walk); if (walk) toast('🦉 Puhu seninle! Oklarla gezdir · kaydırarak bak · katlar için 🪜 / 🛗'); });
  const padDown = k => { keys[k] = 1; walkMoving = true; lastT = 0; requestRender(); };
  $$('#hall-pad [data-k]', view).forEach(b => {
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); padDown(b.dataset.k); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { keys[b.dataset.k] = 0; });
  });
  const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const onKey = e => {
    const k = KEYMAP[e.code]; if (!k || !view.isConnected || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
    if (e.type === 'keydown' && !walk) setWalk(true);
    if (!walk) return;
    e.preventDefault(); if (e.type === 'keydown') padDown(k); else keys[k] = 0;
  };
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
  $('#hall-amb', view).addEventListener('click', () => import('../ambience.js').then(AM => AM.openAmbience()));
  $('#hall-snd', view).addEventListener('click', e => {
    const off = localStorage.getItem('hall.sound') !== '0';
    try { localStorage.setItem('hall.sound', off ? '0' : '1'); } catch { /* yok */ }
    e.currentTarget.textContent = off ? '🔇' : '🔊';
  });

  // ---------- Dokunma ----------
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  function tap(e) {
    if (anim || pulled) return;
    const r = cv.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    applyCam(); ray.setFromCamera(ndc, camera);
    const visDeep = x => { for (; x; x = x.parent) if (!x.visible) return false; return true; };
    const hit = ray.intersectObjects(pick, false).find(h => visDeep(h.object));
    window.__hallLastHit = hit ? { name: hit.object === bodyMesh ? 'body' : frontMeshes.includes(hit.object) ? 'front' : hit.object.userData.bay != null ? 'bay' : hit.object.userData.spot || 'other', id: hit.instanceId, geo: hit.object.geometry?.parameters, d: hit.distance, p: hit.point && [hit.point.x, hit.point.y, hit.point.z].map(v => +v.toFixed(2)) } : null;
    if (!hit) return;
    const o = hit.object;
    if (o.userData.deskBook) { const b = state.books.find(x => x.id === o.userData.deskBook); if (b) { sound('out'); openBookPopup(b, { color: spineHex(b), onRead: snapRoom }); } return; }
    let it = null;
    if (o === bodyMesh && hit.instanceId != null) it = bookIndex[hit.instanceId];
    else if (frontMeshes.includes(o) && hit.instanceId != null) it = bookIndex[frontMeshes.indexOf(o) * PER + hit.instanceId];
    if (it) {
      const bi = it.slot.bi, bp = bays[bi].group.position;
      if (Math.hypot(pos.x - bp.x, pos.z - bp.z) > 2.6) { walkToBay(bi); return; }
      pullOut(it); return;
    }
    if (o.userData.bay != null) { walkToBay(o.userData.bay); return; }
    if (o.userData.spot === 'lift') { openLift(); return; }
    if (o.userData.spot === 'stairs') { climbStairs('auto'); return; }
    if (o.userData.spot) goView(o.userData.spot);
  }
  // Asansör: kabine gir, kat seç (henüz yapılmamış katlar "yakında")
  const FLOORS = [['lower', 'Alt kat', 'Eğlence katı: bar · oturma alanı · sinema · kış bahçesi', true], ['f1', '1. kat', 'Giriş · mutfak · oturma odası · bahçe terası', true], ['f2', '2. kat', 'Ebeveyn odası · giyinme · banyo · misafir odası', true], ['roof', 'Çatı', 'Çalışma odası: kitaplık · şehre bakan masa · şömine · jakuzi', true]];
  function openLift() {
    curView = null; atBay = -1; setNav(false);
    walkTo(liftV(curFloor), null, 900);
    setTimeout(() => sheet({
      title: '🛗 Asansör',
      body: `<div class="list">${FLOORS.map(([k, t, d, ok]) => `<button class="row" data-floor="${k}" style="width:100%;border:0;background:none;text-align:left" ${ok ? '' : 'disabled'}><div class="body"><div class="t">${t}${k === curFloor ? ' · buradasın' : ''}</div><div class="s">${d}${ok ? '' : ' · yakında'}</div></div></button>`).join('')}</div>`,
      onMount: (el, close) => $$('[data-floor]', el).forEach(b => b.addEventListener('click', () => {
        close(); const f = b.dataset.floor, home = HOME[f];
        if (f === curFloor) { goView(home); return; }
        fade(() => { setFloor(f); const L = liftV(f); pos.set(...L.p); yaw = L.yaw; pitch = 0; applyCam(); requestRender(); sound('ding'); }, () => goView(home));
      })),
    }), 900);
  }
  function pullOut(it) {
    const atl = world.userData.atlases[it.atlas];
    const qn = it.bay.group.quaternion;
    const set = k => {
      const dir = new T.Vector3(0, 0.035 * k, 0.16 * k).applyQuaternion(qn);
      const mb = new T.Matrix4(); bodyMesh.getMatrixAt(it.i, mb);
      const mBody = it.bodyBase || (it.bodyBase = mb.clone());
      bodyMesh.setMatrixAt(it.i, new T.Matrix4().makeTranslation(dir.x, dir.y, dir.z).multiply(mBody));
      atl.mesh.setMatrixAt(it.slotIdx, new T.Matrix4().makeTranslation(dir.x, dir.y, dir.z).multiply(it.base));
      bodyMesh.instanceMatrix.needsUpdate = true; atl.mesh.instanceMatrix.needsUpdate = true;
    };
    const run = (from, to, ms) => new Promise(res => {
      const t0 = performance.now();
      pulled = { it, anim: true };
      const step = now => { const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3); set(from + (to - from) * e); applyCam(); renderer.render(scene, camera); if (t < 1) requestAnimationFrame(step); else { pulled.anim = false; res(); } };
      requestAnimationFrame(step);
    });
    sound('out');
    run(0, 1, 280).then(() => {
      openBookPopup(it.b, { color: spineHex(it.b), onRead: snapRoom, onClose: () => { sound('in'); run(1, 0, 260).then(() => { pulled = null; requestRender(); }); } });
    });
  }

  // ---------- Okuma için oda görüntüsü: masadaki sandalyeden bakış ----------
  function snapRoom() {
    try {
      const keepP = pos.clone(), ky = yaw, kp = pitch, kf = fov, kFl = curFloor;
      if (kFl !== 'roof') applyFloorVis('roof');
      pos.set(...V.desk.p); yaw = V.desk.yaw; pitch = -0.02; fov = 70;
      applyCam(); renderer.render(scene, camera);
      if (kFl !== 'roof') applyFloorVis(kFl);
      const url = renderer.domElement.toDataURL('image/jpeg', 0.82);
      pos.copy(keepP); yaw = ky; pitch = kp; fov = kf; applyCam(); renderer.render(scene, camera);
      window.__roomBg = url;
      db.putMeta('roomBg', { url, at: Date.now(), phase }).catch(() => {});
      return url;
    } catch { return null; }
  }

  // ---------- Boyut, mod ----------
  const resize = () => {
    const w = view.clientWidth || window.innerWidth, h = cv.parentElement.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); cv.style.width = `${w}px`; cv.style.height = `${h}px`;
    if (composer) composer.setSize(w, h);
    camera.aspect = w / h; fov = w < h ? 72 : 58; requestRender();
  };
  window.addEventListener('resize', resize);
  $$('[data-mode]', view).forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.mode; try { localStorage.setItem(LS_MODE, mode); } catch { /* yok */ }
    $$('[data-mode]', view).forEach(x => x.classList.toggle('on', x === b));
    colorAbort = true; atBay = -1; onLadder = false; setNav(false);
    build();
  }));

  build();
  resize();
  setMotion(false); setRes(gmode === 'fast');
  $('#hall-load', view)?.remove();
  setTimeout(() => { if (view.isConnected) snapRoom(); }, 2500); // normal okuyucuda da "Oda" arka planı için
  // Okuyucudan (ya da başka ekrandan) dönünce kalınan yerden devam: masa, koltuk ya da raf önü
  let saved = null;
  try { saved = window.__hallCam || JSON.parse(sessionStorage.getItem('hall.cam') || 'null'); } catch { saved = null; }
  if (saved && saved.v === 2 && Date.now() - (saved.at || 0) < 6 * 3600e3) {
    pos.set(...saved.p); yaw = saved.yaw; pitch = saved.pitch; curView = saved.view ?? null;
    if (floorOf({ y: saved.p[1] }) !== curFloor) setFloor(floorOf({ y: saved.p[1] }));
    if (saved.atBay >= 0 && bays[saved.atBay]) {
      atBay = saved.atBay; setNav(true); onLadder = !!saved.onLadder; syncClimb();
      const lp = ladderPose(atBay); if (lp) { ladder.position.copy(lp.p); ladder.quaternion.copy(lp.q); }
    }
    $('#hall-hint', view)?.classList.add('gone');
  }
  $$('[data-view]', view).forEach(b => b.classList.toggle('on', b.dataset.view === curView));
  requestRender();

  return () => {
    try {
      const st = { v: 2, p: [pos.x, pos.y, pos.z], yaw, pitch, atBay, onLadder, view: curView, at: Date.now() };
      window.__hallCam = st; sessionStorage.setItem('hall.cam', JSON.stringify(st));
    } catch { /* yok */ }
    document.querySelectorAll('.shelf-pop').forEach(x => x.remove());
    colorAbort = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey);
    document.body.classList.remove('shelf-mode');
    scene.traverse(o => { if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose?.(); });
    for (const d of disposables) d.dispose?.();
    for (const A of world?.userData?.atlases || []) A.tex.dispose();
    renderer.dispose();
    renderer.forceContextLoss?.();
  };
}
