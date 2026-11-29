// 🏛 3D Okuma Salonu (three.js): yuvarlak salon, duvarlar boyunca dolaplar, raflarda gerçek 3D kitaplar.
// Kaydırarak etrafa bakılır; dolaba dokununca ona yürünür; kitaba dokununca raftan çıkar ve bilgi kartı açılır.
import { state, displayTitle, genreColor, colorFor } from '../store.js';
import { $, $$, coverUrlOf, coverKeyOf } from '../ui.js';
import { groups, buildLeads, seriesKey, colorKey, hash, lastName, colors, saveColors, dominantColor, lum, openBookPopup } from './shelf.js';

const MODES = { genre: 'Tür', author: 'Yazar', status: 'Durum' };
const LS_MODE = 'shelf.mode';
// Ölçüler (metre)
const CW = 2.0, CD = 0.34, ROWH = 0.33, ROWS = 7, BASE = 0.14, EYE = 1.5;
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
  const c = woodCanvas('#5a3820', 1024, 1024, false, 7);
  const x = c.getContext('2d');
  const tones = ['rgba(0,0,0,.10)', 'rgba(255,200,150,.06)', 'rgba(0,0,0,.18)', 'rgba(255,210,160,.10)', 'rgba(0,0,0,.04)'];
  const ph = 128;
  for (let r = 0; r < 1024 / ph; r++) {
    const off = (r % 2) * 300;
    for (let k = -1; k < 4; k++) {
      const len = 420, x0 = k * len + off;
      x.fillStyle = tones[(r * 3 + k + 5) % tones.length]; x.fillRect(x0, r * ph, len, ph);
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(x0, r * ph, 3, ph);
    }
    x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, r * ph, 1024, 3);
  }
  return c;
}
function rugCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const x = c.getContext('2d'), m = 512;
  const ring = (r, col) => { x.fillStyle = col; x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.fill(); };
  ring(512, '#4a1418'); ring(470, '#c9a45c'); ring(456, '#5c1a1f'); ring(330, '#2f3d5c'); ring(316, '#c9a45c'); ring(304, '#6b1f25');
  x.save(); x.translate(m, m);
  for (let i = 0; i < 24; i++) { x.rotate(Math.PI / 12); x.fillStyle = i % 2 ? '#c9a45c' : '#8c2a30'; x.beginPath(); x.ellipse(0, -390, 22, 50, 0, 0, Math.PI * 2); x.fill(); }
  for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); x.fillStyle = '#d8b878'; x.beginPath(); x.moveTo(0, -60); x.lineTo(30, -200); x.lineTo(0, -280); x.lineTo(-30, -200); x.closePath(); x.fill(); }
  x.restore(); ring(60, '#c9a45c'); ring(40, '#2f3d5c');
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
  const H = 1024, c = woodCanvas('#3a2314', 256, H, true, 21);
  const x = c.getContext('2d');
  const yOf = m => (1 - m / CH) * H;
  for (let r = 0; r < ROWS; r++) {
    const top = BASE + (r + 1) * ROWH, bot = BASE + r * ROWH;
    const g = x.createLinearGradient(0, yOf(top), 0, yOf(top - 0.16));
    g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, yOf(top), 256, yOf(top - 0.16) - yOf(top));
    const g2 = x.createLinearGradient(0, yOf(bot + 0.05), 0, yOf(bot));
    g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,.45)');
    x.fillStyle = g2; x.fillRect(0, yOf(bot + 0.05), 256, yOf(bot) - yOf(bot + 0.05));
  }
  const gs = x.createLinearGradient(0, 0, 256, 0); gs.addColorStop(0, 'rgba(0,0,0,.45)'); gs.addColorStop(0.12, 'rgba(0,0,0,0)'); gs.addColorStop(0.88, 'rgba(0,0,0,0)'); gs.addColorStop(1, 'rgba(0,0,0,.45)');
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

// ---------- Ekran ----------
export async function renderHall(view) {
  let mode = localStorage.getItem(LS_MODE) || 'genre';
  if (!MODES[mode]) mode = 'genre';
  document.body.classList.add('shelf-mode');
  view.innerHTML = `<div class="hall">
    <canvas id="hall-cv"></canvas>
    <div class="hall-top">
      <a class="icon-btn" href="#/" aria-label="Geri"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></a>
      <b>Salon</b>
      <button class="icon-btn" id="hall-snd" aria-label="Ses" style="font-size:18px">${localStorage.getItem('hall.sound') === '0' ? '🔇' : '🔊'}</button>
      <div class="seg mini">${Object.entries(MODES).map(([k, l]) => `<button class="${k === mode ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>
    </div>
    <div class="hall-hint" id="hall-hint">👆 Kaydırarak etrafına bak · dolaba dokunup yaklaş · kitaba dokun</div>
    <div class="hall-bar"><button class="hall-btn ghost hall-nav" id="hall-prev" hidden aria-label="Önceki dolap">‹</button><button class="hall-btn" id="hall-home" hidden>⟲ Salonun ortası</button><a class="hall-btn ghost" href="#/shelf">▤ Düz raflar</a><button class="hall-btn ghost hall-nav" id="hall-next" hidden aria-label="Sonraki dolap">›</button></div>
    <div class="hall-load" id="hall-load">Salon hazırlanıyor…</div>
  </div>`;
  try { T = await import('../../vendor/three.module.min.js'); }
  catch { $('#hall-load', view).textContent = '3D motoru yüklenemedi (internet bağlantısını kontrol et).'; return () => document.body.classList.remove('shelf-mode'); }

  const cv = $('#hall-cv', view);
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); }
  catch { $('#hall-load', view).textContent = 'Bu cihaz 3D görüntüyü desteklemiyor. "Düz raflar"ı kullanabilirsin.'; return () => document.body.classList.remove('shelf-mode'); }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new T.Scene();
  scene.background = new T.Color('#120b07');
  scene.fog = new T.Fog('#120b07', 9, 26);
  const camera = new T.PerspectiveCamera(70, 1, 0.05, 60);
  const disposables = [];
  const keep = o => { disposables.push(o); return o; };

  // Işıklar
  const phase = dayPhase(), PH = PHASE[phase];
  scene.add(new T.HemisphereLight('#ffe2b8', '#2a1a10', PH.hemi));
  scene.add(new T.AmbientLight('#ffdcb0', 0.18));

  let world = null; // mod değişince yeniden kurulan kısım
  let cases = [], pick = [], frontMeshes = [], bodyMesh = null, bookIndex = [], R = 4;
  const sharedWood = keep(canvasTex(woodCanvas('#6e4529', 512, 512, true, 3)));
  const darkWood = keep(canvasTex(woodCanvas('#3e2616', 512, 512, true, 9)));
  const shelfWood = keep(canvasTex(woodCanvas('#7d5232', 512, 128, false, 5)));
  const M = {
    wood: keep(new T.MeshLambertMaterial({ map: sharedWood })),
    dark: keep(new T.MeshLambertMaterial({ map: darkWood })),
    shelf: keep(new T.MeshLambertMaterial({ map: shelfWood })),
    brass: keep(new T.MeshLambertMaterial({ color: '#b8924a', emissive: '#2a1a05' })),
    metal: keep(new T.MeshLambertMaterial({ color: '#9a958c' })),
    gold: keep(new T.MeshLambertMaterial({ color: '#c9a960', emissive: '#3a2a08' })),
    back: keep(new T.MeshLambertMaterial({ map: keep(canvasTex(backPanelCanvas())) })),
    pages: keep(new T.MeshLambertMaterial({ map: keep(canvasTex(pagesCanvas())) })),
  };
  // Sayfa kenarlarına örnek rengi (instance color) uygulanmasın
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

  function buildRoom(radius) {
    const g = new T.Group();
    // Zemin
    const fl = keep(canvasTex(planksCanvas(), { repeat: [radius / 1.6, radius / 1.6] }));
    const floor = new T.Mesh(keep(new T.CircleGeometry(radius + 1.2, 64)), keep(new T.MeshLambertMaterial({ map: fl })));
    floor.rotation.x = -Math.PI / 2; g.add(floor);
    // Halı
    const rug = new T.Mesh(keep(new T.CircleGeometry(Math.min(2.2, radius * 0.5), 64)), keep(new T.MeshLambertMaterial({ map: keep(canvasTex(rugCanvas())) })));
    rug.rotation.x = -Math.PI / 2; rug.position.y = 0.005; g.add(rug);
    // Duvar (dolapların arkası) ve kubbe
    const wallTex = keep(canvasTex(woodCanvas('#2c1b10', 512, 512, true, 11), { repeat: [radius * 2, 1.5] }));
    const wall = new T.Mesh(keep(new T.CylinderGeometry(radius + 0.5, radius + 0.5, 5.2, 72, 1, true)), keep(new T.MeshLambertMaterial({ map: wallTex, side: T.BackSide })));
    wall.position.y = 2.6; g.add(wall);
    const dome = new T.Mesh(keep(new T.SphereGeometry(radius + 0.5, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2)), keep(new T.MeshLambertMaterial({ color: '#3b2a1f', side: T.BackSide })));
    dome.position.y = 5.2; dome.scale.y = 0.45; g.add(dome);
    // Kubbe kirişleri
    for (let i = 0; i < 12; i++) {
      const rib = new T.Mesh(keep(new T.TorusGeometry(radius + 0.45, 0.05, 6, 48, Math.PI / 2)), M.dark);
      rib.position.y = 5.2; rib.scale.y = 0.45; rib.rotation.y = (i / 12) * Math.PI * 2; rib.rotation.z = Math.PI / 2; rib.rotation.order = 'YZX';
      g.add(rib);
    }
    // Avize
    const chand = new T.Group(); chand.position.y = 4.6;
    const ring = new T.Mesh(keep(new T.TorusGeometry(0.7, 0.03, 8, 48)), M.brass); ring.rotation.x = Math.PI / 2; chand.add(ring);
    const bulbM = keep(new T.MeshBasicMaterial({ color: '#ffe4ad' }));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const bl = new T.Mesh(keep(new T.SphereGeometry(0.06, 12, 8)), bulbM); bl.position.set(Math.cos(a) * 0.7, 0.08, Math.sin(a) * 0.7); chand.add(bl); }
    const chain = new T.Mesh(keep(new T.CylinderGeometry(0.012, 0.012, 1.2, 6)), M.brass); chain.position.y = 0.6; chand.add(chain);
    g.add(chand);
    const cl = new T.PointLight('#ffd49a', 26 * PH.lamps, 0, 1.6); cl.position.set(0, 4.3, 0); g.add(cl);
    // Duvar aplikleri (ışıklar) — 4 tanesi gerçek ışık
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pl = new T.PointLight('#ffc983', 9 * PH.lamps, 0, 1.8); pl.position.set(Math.sin(a) * (radius - 0.6), 3.1, -Math.cos(a) * (radius - 0.6)); g.add(pl);
    }
    // Okuma masası (arka tarafta)
    const desk = new T.Group(); desk.position.set(0, 0, radius * 0.42);
    const top = new T.Mesh(keep(new T.BoxGeometry(1.3, 0.05, 0.75)), M.wood); top.position.y = 0.76; desk.add(top);
    for (const [lx, lz] of [[-0.6, -0.32], [0.6, -0.32], [-0.6, 0.32], [0.6, 0.32]]) { const leg = new T.Mesh(keep(new T.BoxGeometry(0.06, 0.74, 0.06)), M.dark); leg.position.set(lx, 0.37, lz); desk.add(leg); }
    const lampBase = new T.Mesh(keep(new T.CylinderGeometry(0.08, 0.1, 0.03, 16)), M.brass); lampBase.position.set(0.42, 0.8, -0.15); desk.add(lampBase);
    const stem = new T.Mesh(keep(new T.CylinderGeometry(0.012, 0.012, 0.36, 8)), M.brass); stem.position.set(0.42, 0.98, -0.15); desk.add(stem);
    const shadeM = keep(new T.MeshLambertMaterial({ color: '#1f5a3a', emissive: '#0d2a1a', side: T.DoubleSide }));
    const shadeMesh = new T.Mesh(keep(new T.CylinderGeometry(0.07, 0.17, 0.14, 24, 1, true)), shadeM); shadeMesh.position.set(0.42, 1.18, -0.15); desk.add(shadeMesh);
    const bulb = new T.Mesh(keep(new T.SphereGeometry(0.04, 12, 8)), bulbM); bulb.position.set(0.42, 1.13, -0.15); desk.add(bulb);
    const dl = new T.PointLight('#ffd28a', 3.5, 0, 2); dl.position.set(0.42, 1.08, -0.15); desk.add(dl);
    // Masadaki kitaplar: şu an okunanlar üst üste
    const reading = state.books.filter(b => b.status === 'Okunuyor').slice(0, 6);
    reading.forEach((b, i) => {
      const side = keep(new T.MeshLambertMaterial({ color: spineHex(b) }));
      const coverM = keep(new T.MeshLambertMaterial({ color: spineHex(b) }));
      // yüzler: +x sırt, -x sayfalar, +y kapak, -y arka kapak, ±z sayfalar
      const bk = new T.Mesh(keep(new T.BoxGeometry(0.16, 0.03, 0.23)), [side, M.pages, coverM, side, M.pages, M.pages]);
      bk.position.set(-0.3 + (i % 2) * 0.02, 0.8 + i * 0.031, (i % 3) * 0.01 - 0.02); bk.rotation.y = Math.PI + (hash(b.id) % 30 - 15) * Math.PI / 180;
      bk.userData.deskBook = b.id; desk.add(bk); pick.push(bk);
      const k = coverKeyOf(b);
      if (k) loadCoverTexture(k).then(t => { if (!t) return; coverM.map = t; coverM.color.set('#ffffff'); coverM.needsUpdate = true; requestRender(); });
    });
    // Açık kitap ve fincan
    const open = new T.Group(); open.position.set(0.02, 0.787, 0.12); open.rotation.y = Math.PI + 0.12;
    for (const lf of [true, false]) {
      const geo = keep(new T.PlaneGeometry(0.15, 0.21, 12, 1));
      const pa = geo.attributes.position;
      for (let i = 0; i < pa.count; i++) { const px = pa.getX(i), t = (px + 0.075) / 0.15, u = lf ? 1 - t : t; pa.setZ(i, Math.sin(u * Math.PI) * 0.012 + (1 - u) * 0.004); }
      geo.computeVertexNormals();
      const pg = new T.Mesh(geo, keep(new T.MeshLambertMaterial({ map: keep(canvasTex(openPageCanvas(lf))), side: T.DoubleSide })));
      pg.rotation.x = -Math.PI / 2; pg.position.x = lf ? -0.076 : 0.076; open.add(pg);
    }
    const coverBoard = new T.Mesh(keep(new T.BoxGeometry(0.31, 0.006, 0.22)), keep(new T.MeshLambertMaterial({ color: '#5b1f24' }))); coverBoard.position.y = -0.004; open.add(coverBoard);
    desk.add(open);
    const cup = new T.Group(); cup.position.set(0.3, 0.79, 0.15);
    const porcelain = keep(new T.MeshLambertMaterial({ color: '#f2ede4' }));
    const body = new T.Mesh(keep(new T.CylinderGeometry(0.04, 0.034, 0.085, 20, 1, true)), keep(new T.MeshLambertMaterial({ color: '#f2ede4', side: T.DoubleSide }))); body.position.y = 0.0425; cup.add(body);
    const tea = new T.Mesh(keep(new T.CircleGeometry(0.038, 20)), keep(new T.MeshLambertMaterial({ color: '#6b3410' }))); tea.rotation.x = -Math.PI / 2; tea.position.y = 0.075; cup.add(tea);
    const handle = new T.Mesh(keep(new T.TorusGeometry(0.022, 0.006, 6, 16)), porcelain); handle.position.set(0.045, 0.045, 0); cup.add(handle);
    const saucer = new T.Mesh(keep(new T.CylinderGeometry(0.07, 0.06, 0.008, 24)), porcelain); saucer.position.y = 0.002; cup.add(saucer);
    desk.add(cup);
    // Koltuk
    const chair = new T.Group(); chair.position.set(-0.9, 0, radius * 0.42 + 0.55); chair.rotation.y = 0.5;
    const leather = keep(new T.MeshLambertMaterial({ color: '#5a1d1d' }));
    const seat = new T.Mesh(keep(new T.BoxGeometry(0.75, 0.22, 0.7)), leather); seat.position.y = 0.32; chair.add(seat);
    const back = new T.Mesh(keep(new T.BoxGeometry(0.75, 0.6, 0.16)), leather); back.position.set(0, 0.68, 0.28); chair.add(back);
    for (const sx of [-0.42, 0.42]) { const arm = new T.Mesh(keep(new T.BoxGeometry(0.12, 0.3, 0.7)), leather); arm.position.set(sx, 0.5, 0); chair.add(arm); }
    g.add(desk); g.add(chair);
    return g;
  }

  // Kemerli pencere ve içeri giren ışık
  function buildWindow(angle, radius) {
    const g = new T.Group();
    g.position.set(Math.sin(angle) * (radius + 0.42), 0, -Math.cos(angle) * (radius + 0.42));
    g.rotation.y = -angle;
    const tex = keep(canvasTex(windowCanvas(phase)));
    const win = new T.Mesh(keep(new T.PlaneGeometry(1.7, 3.4)), keep(new T.MeshBasicMaterial({ map: tex, transparent: true, fog: false })));
    win.position.set(0, 2.25, 0); g.add(win);
    // pervaz ve denizlik
    const sill = new T.Mesh(keep(new T.BoxGeometry(1.9, 0.08, 0.4)), M.wood); sill.position.set(0, 0.56, 0.16); g.add(sill);
    for (const sx of [-1, 1]) { const jamb = new T.Mesh(keep(new T.BoxGeometry(0.12, 3.0, 0.3)), M.dark); jamb.position.set(sx * 0.93, 2.05, 0.1); g.add(jamb); }
    // pencere önü minder (oturma köşesi)
    const cushion = new T.Mesh(keep(new T.BoxGeometry(1.7, 0.12, 0.36)), keep(new T.MeshLambertMaterial({ color: '#3c5a74' }))); cushion.position.set(0, 0.66, 0.16); g.add(cushion);
    const seatBase = new T.Mesh(keep(new T.BoxGeometry(1.8, 0.52, 0.4)), M.dark); seatBase.position.set(0, 0.26, 0.16); g.add(seatBase);
    // ışık huzmesi (gündüz belirgin)
    if (phase !== 'night') {
      const bc = document.createElement('canvas'); bc.width = 64; bc.height = 256;
      const bx = bc.getContext('2d'); const bg = bx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, 'rgba(255,240,210,.55)'); bg.addColorStop(1, 'rgba(255,240,210,0)'); bx.fillStyle = bg; bx.fillRect(0, 0, 64, 256);
      const beam = new T.Mesh(keep(new T.PlaneGeometry(1.5, 4.2)), keep(new T.MeshBasicMaterial({ map: keep(canvasTex(bc)), transparent: true, opacity: phase === 'day' ? 0.35 : 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })));
      beam.position.set(0, 1.5, 1.6); beam.rotation.x = -1.05; g.add(beam);
    }
    const dlg = new T.DirectionalLight(PH.light, PH.li);
    dlg.position.copy(g.position).setY(4.5); dlg.target.position.set(0, 0, 0);
    return { g, light: dlg };
  }

  // Dolap iskeleti
  function buildCase(title, sub, angle, radius) {
    const g = new T.Group();
    g.position.set(Math.sin(angle) * radius, 0, -Math.cos(angle) * radius);
    g.rotation.y = -angle;
    const add = (geo, mat, x, y, z) => { const m = new T.Mesh(keep(geo), mat); m.position.set(x, y, z); g.add(m); return m; };
    add(new T.BoxGeometry(CW + 0.1, CH, 0.03), M.back, 0, CH / 2, -CD / 2 - 0.015);
    for (const sx of [-1, 1]) add(new T.BoxGeometry(0.05, CH + 0.05, CD + 0.04), M.wood, sx * (CW / 2 + 0.025), CH / 2, 0);
    for (let r = 0; r <= ROWS; r++) add(new T.BoxGeometry(CW, 0.025, CD), M.shelf, 0, BASE + r * ROWH, 0);
    add(new T.BoxGeometry(CW + 0.12, BASE, CD + 0.06), M.dark, 0, BASE / 2, 0.01);
    add(new T.BoxGeometry(CW + 0.24, 0.1, CD + 0.12), M.wood, 0, CH + 0.05, 0.02);
    add(new T.BoxGeometry(CW + 0.3, 0.05, CD + 0.18), M.dark, 0, CH + 0.125, 0.03);
    const pt = keep(canvasTex(plaqueCanvas(title, sub)));
    const pl = add(new T.PlaneGeometry(1.4, 0.22), keep(new T.MeshLambertMaterial({ map: pt, emissive: '#3a2a10', emissiveMap: pt })), 0, CH + 0.32, CD / 2 + 0.02);
    pl.userData.plaque = true;
    g.updateMatrixWorld(true);
    g.traverse(o => { if (o.isMesh) pick.push(o); });
    return g;
  }

  function build() {
    if (world) { scene.remove(world); }
    world = new T.Group(); scene.add(world);
    cases = []; pick = []; bookIndex = []; frontMeshes = [];
    buildLeads();
    // Grupları dolaplara böl (taşan grup yeni dolaba)
    const gs = groups(mode);
    const items = []; // { case, x, row, b | sep }
    const caseDefs = [];
    for (const g of gs) {
      let part = 0, row = ROWS - 1, x = 0.02, prevA = null, prevS = null, run = 0;
      const newCase = () => { part++; caseDefs.push({ title: g.title, sub: `${g.books.length} kitap${part > 1 ? ` · ${part}. dolap` : ''}`, items: [] }); row = ROWS - 1; x = 0.02; };
      newCase();
      for (const b of g.books) {
        const sk = seriesKey(b);
        let sep = null;
        if (prevA !== null && b.author !== prevA) { if (run >= 2) sep = 'end'; run = 0; } else if (prevA !== null && sk !== prevS) sep = 'div';
        const h = hash(b.id), hs = sk ? hash(sk) : h;
        const w = 0.02 + (h % 15) * 0.0013, ht = 0.2 + ((hs >> 5) % 13) * 0.0042, d = 0.15 + ((h >> 11) % 4) * 0.012;
        const sw = sep === 'end' ? 0.03 : sep === 'div' ? 0.012 : 0;
        if (x + sw + w > CW - 0.02) { row--; x = 0.02; if (row < 0) newCase(); }
        const cd = caseDefs[caseDefs.length - 1];
        if (sep && x > 0.03) { cd.items.push({ sep, row, x }); x += sw; }
        cd.items.push({ b, row, x, w, ht, d }); x += w + 0.0015;
        prevA = b.author; prevS = sk; run++;
      }
    }
    const n = caseDefs.length, S = n + 1, wSlot = Math.round(S / 2);
    R = Math.max(3.4, (S * (CW + 0.55)) / (2 * Math.PI));
    world.add(buildRoom(R));
    const W = buildWindow((wSlot / S) * Math.PI * 2, R);
    world.add(W.g); world.add(W.light); world.add(W.light.target);
    caseDefs.forEach((cd, i) => {
      const ang = ((i < wSlot ? i : i + 1) / S) * Math.PI * 2;
      const g = buildCase(cd.title, cd.sub, ang, R);
      g.userData.caseIndex = i; world.add(g);
      cases.push({ group: g, angle: ang, def: cd });
      g.traverse(o => { o.userData.caseIndex = i; });
    });
    for (const c of cases) for (const it of c.def.items) if (it.b) bookIndex.push({ ...it, c });
    // Kitap gövdeleri (tek InstancedMesh) ve sırt yüzleri (atlas başına bir InstancedMesh)
    const N = bookIndex.length;
    const boardM = keep(new T.MeshLambertMaterial({ color: '#ffffff' }));
    // yüzler: +x, -x kapak kartonu (renkli); +y, -y, -z sayfa kenarı; +z sırt (üstüne atlas biner)
    bodyMesh = new T.InstancedMesh(keep(new T.BoxGeometry(1, 1, 1)), [boardM, boardM, M.pages, M.pages, boardM, M.pages], Math.max(1, N));
    const m4 = new T.Matrix4(), tmp = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3();
    const atlasCount = Math.ceil(N / PER);
    const atlases = [];
    for (let a = 0; a < atlasCount; a++) {
      const c = document.createElement('canvas'); c.width = c.height = AT;
      const tex = keep(canvasTex(c)); tex.anisotropy = 8;
      const mat = keep(new T.MeshLambertMaterial({ map: tex }));
      mat.onBeforeCompile = sh => {
        sh.uniforms.uCell = { value: new T.Vector2(CELLW / AT, CELLH / AT) };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;\nuniform vec2 uCell;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = (aCell + uv) * uCell;\n#endif');
      };
      const cnt = Math.min(PER, N - a * PER);
      const geo = keep(new T.PlaneGeometry(1, 1));
      const cells = new Float32Array(cnt * 2);
      geo.setAttribute('aCell', new T.InstancedBufferAttribute(cells, 2));
      const mesh = new T.InstancedMesh(geo, mat, cnt);
      atlases.push({ c, x: c.getContext('2d'), tex, mesh, cells });
      frontMeshes.push(mesh);
    }
    const metalItems = [];
    bookIndex.forEach((it, i) => {
      const cm = it.c.group.matrixWorld;
      const y = BASE + it.row * ROWH + 0.0125;
      const lx = -CW / 2 + it.x + it.w / 2, zFront = CD / 2 - 0.012;
      // gövde
      v.set(lx, y + it.ht / 2, zFront - it.d / 2); s.set(it.w, it.ht, it.d);
      tmp.compose(v, q.identity(), s); m4.multiplyMatrices(cm, tmp);
      bodyMesh.setMatrixAt(i, m4);
      bodyMesh.setColorAt(i, new T.Color(shade(spineHex(it.b), 0.75)));
      // sırt yüzü
      const a = Math.floor(i / PER), j = i % PER, A = atlases[a];
      v.set(lx, y + it.ht / 2, zFront + 0.0009); s.set(it.w, it.ht, 1);
      tmp.compose(v, q.identity(), s); m4.multiplyMatrices(cm, tmp);
      A.mesh.setMatrixAt(j, m4);
      const col = j % (AT / CELLW), row = Math.floor(j / (AT / CELLW));
      A.cells[j * 2] = col; A.cells[j * 2 + 1] = (AT / CELLH) - 1 - row;
      drawSpine(A.x, col * CELLW, row * CELLH, it.b);
      it.atlas = a; it.slot = j; it.i = i; it.base = m4.clone();
    });
    for (const c of cases) for (const it of c.def.items) if (it.sep) metalItems.push({ ...it, c });
    if (metalItems.length) {
      const mm = new T.InstancedMesh(keep(new T.BoxGeometry(1, 1, 1)), M.metal, metalItems.length);
      metalItems.forEach((it, i) => {
        const y = BASE + it.row * ROWH + 0.0125, end = it.sep === 'end';
        const w = end ? 0.006 : 0.003, h = end ? 0.15 : 0.19, d = end ? 0.13 : 0.15;
        v.set(-CW / 2 + it.x + (end ? 0.012 : 0.004), y + h / 2, CD / 2 - 0.02 - d / 2); s.set(w, h, d);
        tmp.compose(v, q.identity(), s); m4.multiplyMatrices(it.c.group.matrixWorld, tmp); mm.setMatrixAt(i, m4);
        mm.setColorAt(i, new T.Color(end ? '#a8a396' : '#c9a960'));
      });
      mm.frustumCulled = false; world.add(mm);
    }
    bodyMesh.instanceMatrix.needsUpdate = true; if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
    bodyMesh.frustumCulled = false; world.add(bodyMesh);
    for (const A of atlases) { A.tex.needsUpdate = true; A.mesh.instanceMatrix.needsUpdate = true; A.mesh.frustumCulled = false; world.add(A.mesh); }
    world.userData.atlases = atlases;
    pick.push(bodyMesh, ...frontMeshes);
    colorQueue(atlases);
    requestRender();
  }

  // Kapak renklerini arka planda al, sırtları güncelle
  let colorAbort = false;
  function colorQueue(atlases) {
    colorAbort = false;
    const byKey = new Map();
    for (const it of bookIndex) { const k = colorKey(it.b); if (k && !(k in colors)) (byKey.get(k) || byKey.set(k, []).get(k)).push(it); }
    const keys = [...byKey.keys()];
    let active = 0, dirty = new Set(), flushT = 0;
    const flush = () => {
      flushT = 0;
      for (const a of dirty) atlases[a].tex.needsUpdate = true;
      dirty = new Set();
      if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
      requestRender();
    };
    const pump = () => {
      while (!colorAbort && active < 3 && keys.length) {
        const k = keys.shift(); active++;
        coverUrlOf(k).then(u => (u ? dominantColor(u) : null)).then(col => {
          if (!col || colorAbort) return;
          colors[k] = col; saveColors();
          for (const it of byKey.get(k)) {
            const A = atlases[it.atlas], cols = AT / CELLW;
            drawSpine(A.x, (it.slot % cols) * CELLW, Math.floor(it.slot / cols) * CELLH, it.b);
            dirty.add(it.atlas);
            bodyMesh.setColorAt(it.i, new T.Color(shade(col, 0.75)));
          }
          if (!flushT) flushT = setTimeout(flush, 600);
        }).catch(() => {}).finally(() => { active--; pump(); });
      }
    };
    pump();
  }

  // ---------- Kamera ve dokunma ----------
  let yaw = 0, pitch = -0.04, fov = 70;
  const pos = new T.Vector3(0, EYE, 0);
  let anim = null, dirty = true, raf = 0, atCase = -1;
  const requestRender = () => { dirty = true; if (!raf) raf = requestAnimationFrame(loop); };
  function applyCam() {
    camera.position.copy(pos);
    camera.rotation.order = 'YXZ'; camera.rotation.y = -yaw; camera.rotation.x = pitch;
    camera.fov = fov; camera.updateProjectionMatrix();
  }
  function loop(now) {
    raf = 0;
    if (anim) {
      const t = Math.min(1, (now - anim.t0) / anim.ms), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      pos.lerpVectors(anim.from, anim.to, e);
      yaw = anim.yaw0 + (anim.yaw1 - anim.yaw0) * e; pitch = anim.p0 + (anim.p1 - anim.p0) * e;
      if (t >= 1) { const cb = anim.done; anim = null; cb?.(); }
      dirty = true;
    }
    if (inertia && !dragging) { yaw += inertia; inertia *= 0.92; if (Math.abs(inertia) < 0.0002) inertia = 0; dirty = true; }
    if (pulled) dirty = true;
    if (dirty) { dirty = false; applyCam(); renderer.render(scene, camera); }
    if (anim || inertia || pulled?.anim) raf = requestAnimationFrame(loop);
  }
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d; };
  function goTo(to, yaw1, p1, ms = 900, done) {
    anim = { from: pos.clone(), to, yaw0: yaw, yaw1: angDiff(yaw, yaw1), p0: pitch, p1, t0: performance.now(), ms, done };
    requestRender();
  }
  function walkToCase(i) {
    const c = cases[i]; if (!c) return;
    const dist = R - 2.35;
    goTo(new T.Vector3(Math.sin(c.angle) * dist, EYE, -Math.cos(c.angle) * dist), c.angle, 0.06, 1000);
    atCase = i; $('#hall-home', view).hidden = false; $$('.hall-nav', view).forEach(x => { x.hidden = false; });
  }
  function goHome() { goTo(new T.Vector3(0, EYE, 0), yaw, -0.04, 900); atCase = -1; $('#hall-home', view).hidden = true; $$('.hall-nav', view).forEach(x => { x.hidden = true; }); }
  const stepCase = d => { if (atCase < 0 || !cases.length) return; walkToCase((atCase + d + cases.length) % cases.length); sound('step'); };
  $('#hall-home', view).addEventListener('click', goHome);
  $('#hall-prev', view).addEventListener('click', () => stepCase(-1));
  $('#hall-next', view).addEventListener('click', () => stepCase(1));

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
    if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()]; fov = Math.max(30, Math.min(80, pinch.fov * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)))); requestRender(); return; }
    if (!dragging || anim) return;
    const k = (fov / 70) * 0.0055;
    const dx = e.clientX - last.x, dy = e.clientY - last.y, dt = Math.max(1, performance.now() - last.t);
    yaw -= dx * k; pitch = Math.max(-0.75, Math.min(0.75, pitch + dy * k));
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
    else if (atCase >= 0 && start && Math.abs(ddx) > 70 && ddt < 380 && Math.abs(ddx) > Math.abs(e.clientY - start.y) * 1.5) { inertia = 0; stepCase(ddx < 0 ? 1 : -1); }
    else requestRender();
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => { e.preventDefault(); fov = Math.max(30, Math.min(80, fov + e.deltaY * 0.03)); requestRender(); }, { passive: false });

  let actx = null;
  function sound(kind) {
    if (localStorage.getItem('hall.sound') === '0') return;
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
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
  $('#hall-snd', view).addEventListener('click', e => {
    const off = localStorage.getItem('hall.sound') !== '0';
    try { localStorage.setItem('hall.sound', off ? '0' : '1'); } catch { /* yok */ }
    e.currentTarget.textContent = off ? '🔇' : '🔊';
  });

  const ray = new T.Raycaster(), ndc = new T.Vector2();
  let pulled = null;
  function tap(e) {
    if (anim || pulled) return;
    const r = cv.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    applyCam(); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pick, false)[0];
    window.__hallLastHit = hit ? { name: hit.object === bodyMesh ? 'body' : frontMeshes.includes(hit.object) ? 'front' : hit.object.userData.caseIndex != null ? 'case' : 'other', id: hit.instanceId, d: hit.distance } : null;
    if (!hit) return;
    const o = hit.object;
    if (o.userData.deskBook) { const b = state.books.find(x => x.id === o.userData.deskBook); if (b) { sound('out'); openBookPopup(b, { color: spineHex(b) }); } return; }
    let it = null;
    if (o === bodyMesh && hit.instanceId != null) it = bookIndex[hit.instanceId];
    else if (frontMeshes.includes(o) && hit.instanceId != null) it = bookIndex[frontMeshes.indexOf(o) * PER + hit.instanceId];
    const ci = it ? cases.indexOf(it.c) : o.userData.caseIndex;
    if (ci == null || ci < 0) return;
    const c = cases[ci];
    const camDist = Math.hypot(pos.x - c.group.position.x, pos.z - c.group.position.z);
    if (!it || camDist > 3.0) { walkToCase(ci); sound('step'); return; }
    pullOut(it);
  }
  // Kitabı raftan çek, sonra bilgi kartını aç
  function pullOut(it) {
    const atl = world.userData.atlases[it.atlas];
    const out = new T.Matrix4().makeTranslation(0, 0.035, 0.16);
    const set = k => {
      const local = new T.Matrix4().makeTranslation(0, 0.035 * k, 0.16 * k);
      const mb = new T.Matrix4(); bodyMesh.getMatrixAt(it.i, mb);
      // gövde ve sırtı aynı ötelemeyle kaydır (dolabın yönünde)
      const dir = new T.Vector3(0, 0.035 * k, 0.16 * k).applyQuaternion(it.c.group.quaternion);
      const mBody = it.bodyBase || (it.bodyBase = mb.clone());
      bodyMesh.setMatrixAt(it.i, new T.Matrix4().makeTranslation(dir.x, dir.y, dir.z).multiply(mBody));
      atl.mesh.setMatrixAt(it.slot, new T.Matrix4().makeTranslation(dir.x, dir.y, dir.z).multiply(it.base));
      bodyMesh.instanceMatrix.needsUpdate = true; atl.mesh.instanceMatrix.needsUpdate = true;
      void local; void out;
    };
    const run = (from, to, ms) => new Promise(res => {
      const t0 = performance.now();
      pulled = { it, anim: true };
      const step = now => { const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3); set(from + (to - from) * e); dirty = true; applyCam(); renderer.render(scene, camera); if (t < 1) requestAnimationFrame(step); else { pulled.anim = false; res(); } };
      requestAnimationFrame(step);
    });
    sound('out');
    run(0, 1, 280).then(() => {
      openBookPopup(it.b, { color: spineHex(it.b), onClose: () => { sound('in'); run(1, 0, 260).then(() => { pulled = null; requestRender(); }); } });
    });
  }

  // Boyut
  const resize = () => {
    const w = view.clientWidth || window.innerWidth, h = cv.parentElement.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); cv.style.width = `${w}px`; cv.style.height = `${h}px`;
    camera.aspect = w / h; fov = w < h ? 72 : 60; requestRender();
  };
  window.addEventListener('resize', resize);
  $$('[data-mode]', view).forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.mode; try { localStorage.setItem(LS_MODE, mode); } catch { /* yok */ }
    $$('[data-mode]', view).forEach(x => x.classList.toggle('on', x === b));
    colorAbort = true; atCase = -1; $('#hall-home', view).hidden = true; pos.set(0, EYE, 0);
    build();
  }));

  build();
  resize();
  $('#hall-load', view)?.remove();
  requestRender();

  return () => {
    document.querySelectorAll('.shelf-pop').forEach(x => x.remove());
    colorAbort = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    document.body.classList.remove('shelf-mode');
    scene.traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.geometry?.dispose?.(); } });
    for (const d of disposables) d.dispose?.();
    for (const A of world?.userData?.atlases || []) A.tex.dispose();
    renderer.dispose();
    renderer.forceContextLoss?.();
  };
}
