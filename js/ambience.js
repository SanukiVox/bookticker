// 🎵 Okuma sesleri: ortam sesleri (yağmur, şömine, rüzgâr…) ve sakin müzik, tamamı cihazda WebAudio ile üretilir (dosya/internet gerekmez).
// "Benim müziklerim": kullanıcının eklediği ses dosyaları bu cihazda (IndexedDB 'files' deposu, anahtar 'm-…') saklanır.
// Sayfalar arasında gezinirken çalmaya devam eder; okuyucu dışında köşede küçük bir düğme görünür.
import { db } from './db.js';
import { esc, sheet, toast, $, $$ } from './ui.js';

export const SOUNDS = [
  ['rain', '🌧', 'Yağmur'], ['fire', '🔥', 'Şömine'], ['wind', '🌬', 'Rüzgâr'], ['waves', '🌊', 'Dalgalar'],
  ['forest', '🐦', 'Orman'], ['night', '🦗', 'Yaz gecesi'], ['cafe', '☕', 'Kafe'], ['thunder', '⛈', 'Gök gürültüsü'], ['brown', '🟤', 'Odak gürültüsü'],
];
export const MUSIC = [['', '🔇', 'Yok'], ['piano', '🎹', 'Sakin piyano'], ['pad', '🌌', 'Ambient'], ['music', '🎻', 'Kutu müzik'], ['mine', '🎵', 'Benim müziklerim']];
const PRESETS = [
  ['🔥 Şömine başında', { fire: 0.7, rain: 0.25 }, 'piano'],
  ['☕ Yağmurlu kafe', { rain: 0.55, cafe: 0.45 }, 'piano'],
  ['⛈ Fırtınalı gece', { rain: 0.7, thunder: 0.6, fire: 0.35 }, ''],
  ['🌲 Orman', { forest: 0.6, wind: 0.25 }, 'pad'],
  ['🌙 Yaz gecesi', { night: 0.55, waves: 0.25 }, 'pad'],
  ['🎯 Odak', { brown: 0.6 }, ''],
];

// ---------- Durum (yalnızca bu cihaz) ----------
const LS = 'amb.v1';
const st = (() => { try { return { master: 0.8, vol: {}, on: [], music: '', musicVol: 0.5, ...JSON.parse(localStorage.getItem(LS) || '{}') }; } catch { return { master: 0.8, vol: {}, on: [], music: '', musicVol: 0.5 }; } })();
const save = () => { try { localStorage.setItem(LS, JSON.stringify({ master: st.master, vol: st.vol, on: st.on, music: st.music, musicVol: st.musicVol })); } catch { /* yok */ } };
let playing = false, sleepAt = 0, sleepTimer = null;
const listeners = new Set();
export const onAmb = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => { listeners.forEach(f => { try { f(); } catch { /* yok */ } }); updatePill(); };
export const isPlaying = () => playing;

// ---------- Ses altyapısı ----------
let ctx = null, master = null, reverb = null;
const live = {}; // ad → { gain, stop }
let musicLive = null;

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = st.master;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ctx.destination);
  }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* yok */ } // iPhone sessiz anahtarında da çalsın
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}
const bufs = {};
function noiseBuf(kind) {
  if (bufs[kind]) return bufs[kind];
  const n = ctx.sampleRate * 6, b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w;
      else if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    }
    // döngü dikişi duyulmasın: baş ve sonu yumuşat
    const f = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < f; i++) { const k = i / f; d[i] *= k; d[n - 1 - i] *= k; }
  }
  return (bufs[kind] = b);
}
function noise(kind, offset = Math.random() * 5) { const s = ctx.createBufferSource(); s.buffer = noiseBuf(kind); s.loop = true; s.start(ctx.currentTime, offset); return s; }
const filt = (type, f, q = 0.7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
const gainN = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
function getReverb() {
  if (reverb) return reverb;
  const len = ctx.sampleRate * 3.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  const cv = ctx.createConvolver(); cv.buffer = ir;
  const wet = gainN(0.55); cv.connect(wet); wet.connect(master);
  return (reverb = cv);
}
// Rastgele olayları zamanında kurmak için küçük zamanlayıcı
function every(fn, minS, maxS) {
  let alive = true, t = null;
  const tick = () => { if (!alive) return; try { fn(); } catch { /* yok */ } t = setTimeout(tick, (minS + Math.random() * (maxS - minS)) * 1000); };
  t = setTimeout(tick, Math.random() * minS * 1000);
  return () => { alive = false; clearTimeout(t); };
}
// Kısa gürültü patlaması (damla, çıtırtı, tıkırtı)
function burst(out, { dur = 0.01, freq = 3000, type = 'bandpass', q = 1, vol = 0.3, at = 0, pan = 0 }) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(); s.buffer = noiseBuf('white');
  const f = filt(type, freq, q), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (p) { p.pan.value = pan; chain(s, f, g, p, out); } else chain(s, f, g, out);
  s.start(t, Math.random() * 5, dur + 0.05); s.stop(t + dur + 0.06);
}
function tone(out, { f, type = 'sine', at = 0, a = 0.005, d = 1.5, vol = 0.2, pan = 0, glide = null }) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + Math.min(d, 0.12));
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (p) { p.pan.value = pan; chain(o, g, p, out); } else chain(o, g, out);
  o.start(t); o.stop(t + a + d + 0.05);
}
const wander = (param, lo, hi, every_) => every(() => param.setTargetAtTime(lo + Math.random() * (hi - lo), ctx.currentTime, every_ / 3), every_ * 0.7, every_ * 1.3);

// ---------- Ortam sesleri ----------
const BUILD = {
  rain(out) {
    const a = noise('pink'); chain(a, filt('highpass', 500), filt('lowpass', 6500), gainN(0.55), out);
    const b = noise('brown'); chain(b, filt('lowpass', 450), gainN(0.35), out);
    const stops = [every(() => { for (let i = 0; i < 6; i++) burst(out, { dur: 0.008 + Math.random() * 0.02, freq: 1800 + Math.random() * 5000, q: 2, vol: 0.05 + Math.random() * 0.12, at: Math.random() * 0.15, pan: Math.random() * 1.6 - 0.8 }); }, 0.12, 0.2)];
    return () => { a.stop(); b.stop(); stops.forEach(s => s()); };
  },
  fire(out) {
    const a = noise('brown'), g = gainN(0.55); chain(a, filt('lowpass', 320), g, out);
    const stops = [
      wander(g.gain, 0.35, 0.7, 1.2),
      every(() => { const n = 1 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) burst(out, { dur: 0.003 + Math.random() * 0.01, freq: 1500 + Math.random() * 4000, type: 'highpass', vol: 0.1 + Math.random() * 0.35, at: Math.random() * 0.08, pan: Math.random() - 0.5 }); }, 0.06, 0.5),
      every(() => burst(out, { dur: 0.04, freq: 600 + Math.random() * 500, q: 3, vol: 0.4, pan: Math.random() - 0.5 }), 1.5, 5),
    ];
    return () => { a.stop(); stops.forEach(s => s()); };
  },
  wind(out) {
    const a = noise('pink'), f = filt('bandpass', 500, 0.9), g = gainN(0.5); chain(a, f, g, out);
    const stops = [wander(f.frequency, 250, 1100, 3), wander(g.gain, 0.2, 0.8, 4)];
    return () => { a.stop(); stops.forEach(s => s()); };
  },
  waves(out) {
    const a = noise('pink'), f = filt('lowpass', 500), g = gainN(0.1); chain(a, f, g, out);
    const b = noise('brown'); chain(b, filt('lowpass', 300), gainN(0.25), out);
    const wave = () => {
      const t = ctx.currentTime, up = 2.5 + Math.random() * 1.5, down = 3.5 + Math.random() * 2;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.55 + Math.random() * 0.35, t + up); g.gain.linearRampToValueAtTime(0.08, t + up + down);
      f.frequency.cancelScheduledValues(t); f.frequency.setValueAtTime(f.frequency.value, t); f.frequency.linearRampToValueAtTime(1600 + Math.random() * 900, t + up); f.frequency.linearRampToValueAtTime(400, t + up + down);
    };
    const stop = every(wave, 6.5, 9);
    return () => { a.stop(); b.stop(); stop(); };
  },
  forest(out) {
    const a = noise('pink'); chain(a, filt('bandpass', 700, 0.6), gainN(0.12), out);
    const bird = () => {
      const base = 2200 + Math.random() * 2400, n = 2 + Math.floor(Math.random() * 5), pan = Math.random() * 1.6 - 0.8, kind = Math.random();
      for (let i = 0; i < n; i++) tone(out, { f: base * (kind > 0.5 ? 1 : 1.25), glide: base * (kind > 0.5 ? 1.4 : 0.8), at: i * (0.09 + Math.random() * 0.05), a: 0.01, d: 0.07 + Math.random() * 0.05, vol: 0.05 + Math.random() * 0.05, pan });
    };
    const stop = every(bird, 0.8, 3.5);
    return () => { a.stop(); stop(); };
  },
  night(out) {
    const a = noise('brown'); chain(a, filt('lowpass', 250), gainN(0.15), out);
    const cricket = (f, pan) => every(() => { for (let i = 0; i < 3; i++) tone(out, { f, at: i * 0.045, a: 0.004, d: 0.025, vol: 0.035, pan }); }, 0.45, 0.8);
    const stops = [cricket(4300, -0.5), cricket(4650, 0.4), cricket(3950, 0.05), every(() => tone(out, { f: 380, glide: 300, a: 0.05, d: 0.35, vol: 0.02, pan: -0.7 }), 6, 14)];
    return () => { a.stop(); stops.forEach(s => s()); };
  },
  cafe(out) {
    const srcs = [], stops = [];
    for (const [fq, v] of [[320, 0.35], [650, 0.28], [1150, 0.14]]) {
      const s = noise('pink'), g = gainN(v); chain(s, filt('bandpass', fq, 1.4), g, out); srcs.push(s);
      stops.push(every(() => g.gain.setTargetAtTime(v * (0.4 + Math.random() * 0.9), ctx.currentTime, 0.06), 0.12, 0.3));
    }
    stops.push(every(() => { const f = 2600 + Math.random() * 1800, pan = Math.random() * 1.4 - 0.7; tone(out, { f, a: 0.002, d: 0.35, vol: 0.05, pan }); tone(out, { f: f * 2.71, a: 0.002, d: 0.2, vol: 0.02, pan }); }, 2.5, 7));
    return () => { srcs.forEach(s => s.stop()); stops.forEach(s => s()); };
  },
  thunder(out) {
    const stop = every(() => {
      const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf('brown');
      const f = filt('lowpass', 900), g = ctx.createGain(), dur = 4 + Math.random() * 4;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.08 + Math.random() * 0.3);
      for (let k = 1; k < 6; k++) g.gain.linearRampToValueAtTime(0.3 + Math.random() * 0.6, t + k * dur / 7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(140, t + dur);
      chain(s, f, g, out); s.start(t, Math.random() * 5); s.stop(t + dur + 0.1);
    }, 9, 22);
    return stop;
  },
  brown(out) { const a = noise('brown'); chain(a, filt('lowpass', 900), gainN(0.6), out); return () => a.stop(); },
};

// ---------- Müzik (üretken, tekrar etmeyen) ----------
const midi = m => 440 * Math.pow(2, (m - 69) / 12);
const PROG = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
const PENTA = [69, 72, 74, 76, 79, 81, 84];
function piano(out, f, at, vol, d = 2.6) {
  tone(out, { f, type: 'triangle', at, a: 0.006, d, vol: vol * 0.6 });
  tone(out, { f: f * 2, at, a: 0.004, d: d * 0.6, vol: vol * 0.25 });
  tone(out, { f: f * 3, at, a: 0.003, d: d * 0.3, vol: vol * 0.08 });
}
const MUSIC_BUILD = {
  piano(out) {
    const rv = getReverb(), send = gainN(0.8); send.connect(rv); const dry = gainN(0.7); dry.connect(out); send.connect(out);
    const both = ctx.createGain(); both.connect(dry); both.connect(send);
    let bar = 0;
    const stop = every(() => {
      const ch = PROG[bar++ % PROG.length], beat = 1.1;
      piano(both, midi(ch[0] - 12), 0, 0.22, 4);
      ch.forEach((m, i) => piano(both, midi(m), 0.25 + i * beat * 0.5, 0.12, 3));
      for (let i = 0; i < 4; i++) if (Math.random() < 0.6) piano(both, midi(PENTA[Math.floor(Math.random() * PENTA.length)]), i * beat + Math.random() * 0.2, 0.1 + Math.random() * 0.06);
    }, 4.4, 4.4);
    return () => { stop(); setTimeout(() => { try { both.disconnect(); } catch { /* yok */ } }, 6000); };
  },
  pad(out) {
    const rv = getReverb(), bus = gainN(0.5); bus.connect(out); bus.connect(rv);
    const chords = [[48, 55, 59, 64], [45, 52, 60, 64], [41, 48, 57, 64], [43, 50, 59, 62]];
    let k = 0;
    const play = () => {
      const t = ctx.currentTime, ch = chords[k++ % chords.length], lp = filt('lowpass', 700 + Math.random() * 300), g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.08, t + 3); g.gain.setValueAtTime(0.08, t + 7); g.gain.linearRampToValueAtTime(0, t + 11);
      chain(lp, g, bus);
      ch.forEach(m => [-6, 6].forEach(det => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(m); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + 11.2); }));
    };
    const stop = every(play, 8, 8);
    return () => { stop(); setTimeout(() => { try { bus.disconnect(); } catch { /* yok */ } }, 12000); };
  },
  music(out) { // kutu müzik: tekrarlayan yumuşak arpej
    const rv = getReverb(), bus = gainN(0.6); bus.connect(out); bus.connect(rv);
    const pat = [0, 7, 12, 16, 19, 16, 12, 7]; let bar = 0;
    const stop = every(() => {
      const root = PROG[bar++ % PROG.length][0] + 12;
      pat.forEach((s, i) => { const f = midi(root + s); tone(bus, { f, at: i * 0.32, a: 0.002, d: 1.4, vol: 0.07 }); tone(bus, { f: f * 4.1, at: i * 0.32, a: 0.001, d: 0.3, vol: 0.012 }); });
    }, 2.56, 2.56);
    return () => { stop(); setTimeout(() => { try { bus.disconnect(); } catch { /* yok */ } }, 4000); };
  },
  mine(out) { // kendi dosyaları: karışık sırayla, bitince sonraki
    const el = new Audio(); el.preload = 'auto';
    let src = null; try { src = ctx.createMediaElementSource(el); src.connect(out); } catch { /* eski tarayıcı: doğrudan çalar */ }
    let list = [], idx = -1, url = null, alive = true;
    const next = async () => {
      if (!alive) return;
      list = await myTracks();
      if (!list.length) return;
      idx = (idx + 1 + Math.floor(Math.random() * Math.max(1, list.length - 1))) % list.length;
      const blob = await db.getFile(list[idx].key); if (!blob || !alive) return;
      if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob);
      el.src = url; nowPlaying = list[idx].name; emit(); el.play().catch(() => {});
    };
    el.addEventListener('ended', next);
    next();
    musicSkip = next;
    return () => { alive = false; el.pause(); el.removeAttribute('src'); if (url) URL.revokeObjectURL(url); try { src?.disconnect(); } catch { /* yok */ } nowPlaying = ''; musicSkip = null; };
  },
};
let nowPlaying = '', musicSkip = null;

// ---------- Benim müziklerim (bu cihazda) ----------
async function myTracks() { return (await db.getMeta('myMusic')) || []; }
async function addTracks(files) {
  const list = await myTracks();
  for (const f of files) {
    if (!/^audio\//.test(f.type || '') && !/\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(f.name)) continue;
    const key = 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    await db.putFile(key, f); list.push({ key, name: f.name.replace(/\.[^.]+$/, ''), size: f.size });
  }
  await db.putMeta('myMusic', list); return list;
}
async function removeTrack(key) {
  const list = (await myTracks()).filter(x => x.key !== key);
  await db.deleteFile(key).catch(() => {}); await db.putMeta('myMusic', list); return list;
}

// ---------- Oynatma ----------
function startSound(id) {
  if (live[id] || !BUILD[id]) return;
  const g = gainN(0); g.connect(master);
  g.gain.setTargetAtTime(st.vol[id] ?? 0.6, ctx.currentTime, 0.6);
  live[id] = { gain: g, stop: BUILD[id](g) };
}
function stopSound(id) {
  const x = live[id]; if (!x) return; delete live[id];
  x.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
  setTimeout(() => { try { x.stop(); } catch { /* yok */ } try { x.gain.disconnect(); } catch { /* yok */ } }, 1800);
}
function startMusic() {
  stopMusic();
  if (!st.music || !MUSIC_BUILD[st.music]) return;
  const g = gainN(0); g.connect(master); g.gain.setTargetAtTime(st.musicVol, ctx.currentTime, 0.8);
  musicLive = { gain: g, stop: MUSIC_BUILD[st.music](g) };
}
function stopMusic() {
  const x = musicLive; if (!x) return; musicLive = null;
  x.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
  setTimeout(() => { try { x.stop(); } catch { /* yok */ } try { x.gain.disconnect(); } catch { /* yok */ } }, 2200);
}
export function play() {
  ac();
  if (!st.on.length && !st.music) { st.on = ['rain']; st.music = 'piano'; save(); }
  master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(st.master, ctx.currentTime, 0.3);
  st.on.forEach(startSound); if (!musicLive) startMusic();
  playing = true; emit();
}
export function stop() {
  if (!ctx) return;
  Object.keys(live).forEach(stopSound); stopMusic();
  playing = false; clearSleep(); emit();
}
export const toggle = () => (playing ? stop() : play());
function clearSleep() { clearTimeout(sleepTimer); sleepTimer = null; sleepAt = 0; }
function setSleep(min) {
  clearSleep();
  if (!min) return emit();
  sleepAt = Date.now() + min * 60000;
  sleepTimer = setTimeout(() => { master.gain.setTargetAtTime(0, ctx.currentTime, 3); setTimeout(() => { stop(); toast('🌙 Okuma sesleri kapandı.'); }, 9000); }, min * 60000 - 9000);
  emit();
}

// ---------- Arayüz ----------
export function openAmbience() {
  const slider = (attr, v) => `<input type="range" min="0" max="1" step="0.01" value="${v}" ${attr} class="amb-vol">`;
  const body = () => `
    <div class="amb-top">
      <button class="btn primary amb-play" id="amb-play">${playing ? '⏸ Durdur' : '▶ Çal'}</button>
      <label class="amb-master">🔊 ${slider('id="amb-master"', st.master)}</label>
    </div>
    <div class="f-block"><h3>Hazır karışımlar</h3><div class="chip-wrap">${PRESETS.map(([l], i) => `<button class="chip" data-preset="${i}">${l}</button>`).join('')}</div></div>
    <div class="f-block"><h3>Ortam sesleri</h3><div class="amb-grid">${SOUNDS.map(([id, e, l]) => `<div class="amb-tile ${st.on.includes(id) ? 'on' : ''}" data-snd="${id}"><button data-tog="${id}"><span>${e}</span>${l}</button>${slider(`data-v="${id}"`, st.vol[id] ?? 0.6)}</div>`).join('')}</div></div>
    <div class="f-block"><h3>Müzik</h3><div class="chip-wrap">${MUSIC.map(([id, e, l]) => `<button class="chip ${st.music === id ? 'on' : ''}" data-mus="${id}">${e} ${l}</button>`).join('')}</div>
      <label class="amb-master" style="margin-top:10px">🎼 ${slider('id="amb-mvol"', st.musicVol)}</label>
      <div id="amb-mine" class="${st.music === 'mine' ? '' : 'hidden'}"></div></div>
    <div class="f-block"><h3>Uyku zamanlayıcısı</h3><div class="chip-wrap">${[0, 15, 30, 60, 90].map(m => `<button class="chip ${(m === 0 && !sleepAt) || (sleepAt && m === Math.round((sleepAt - Date.now()) / 60000 / 15) * 15) ? 'on' : ''}" data-sleep="${m}">${m ? `${m} dk` : 'Kapalı'}</button>`).join('')}</div>
      <p class="small muted" style="margin-top:6px">Sesler cihazında üretilir, internet gerekmez. Okuyucudan çıkınca da çalmaya devam eder; köşedeki 🎵 düğmesinden durdurabilirsin.</p></div>`;
  sheet({
    title: '🎵 Okuma sesleri',
    body: body(),
    onMount: el => {
      const refreshPlay = () => { const b = $('#amb-play', el); if (b) b.textContent = playing ? '⏸ Durdur' : '▶ Çal'; };
      const off = onAmb(() => { refreshPlay(); renderMine(); });
      const obs = new MutationObserver(() => { if (!el.isConnected) { off(); obs.disconnect(); } }); obs.observe(document.body, { childList: true, subtree: true });
      $('#amb-play', el).addEventListener('click', () => toggle());
      $('#amb-master', el).addEventListener('input', e => { st.master = +e.target.value; save(); if (ctx) master.gain.setTargetAtTime(st.master, ctx.currentTime, 0.05); });
      $('#amb-mvol', el).addEventListener('input', e => { st.musicVol = +e.target.value; save(); if (musicLive) musicLive.gain.gain.setTargetAtTime(st.musicVol, ctx.currentTime, 0.05); });
      $$('[data-v]', el).forEach(r => r.addEventListener('input', () => { const id = r.dataset.v; st.vol[id] = +r.value; save(); live[id]?.gain.gain.setTargetAtTime(st.vol[id], ctx.currentTime, 0.05); }));
      $$('[data-tog]', el).forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.tog, on = !st.on.includes(id);
        st.on = on ? [...st.on, id] : st.on.filter(x => x !== id); save();
        b.parentElement.classList.toggle('on', on);
        if (on) { if (!playing) play(); else startSound(id); } else stopSound(id);
        if (playing && !st.on.length && !st.music) stop();
      }));
      $$('[data-preset]', el).forEach(b => b.addEventListener('click', () => {
        const [, mix, mus] = PRESETS[+b.dataset.preset];
        st.on = Object.keys(mix); Object.assign(st.vol, mix); st.music = mus; save();
        $$('[data-snd]', el).forEach(t => { t.classList.toggle('on', st.on.includes(t.dataset.snd)); $('input', t).value = st.vol[t.dataset.snd] ?? 0.6; });
        $$('[data-mus]', el).forEach(x => x.classList.toggle('on', x.dataset.mus === st.music)); $('#amb-mine', el).classList.toggle('hidden', st.music !== 'mine');
        ac(); Object.keys(live).filter(id => !st.on.includes(id)).forEach(stopSound);
        if (playing) { st.on.forEach(id => { startSound(id); live[id].gain.gain.setTargetAtTime(st.vol[id], ctx.currentTime, 0.3); }); startMusic(); } else play();
      }));
      $$('[data-mus]', el).forEach(b => b.addEventListener('click', () => {
        st.music = b.dataset.mus; save();
        $$('[data-mus]', el).forEach(x => x.classList.toggle('on', x === b)); $('#amb-mine', el).classList.toggle('hidden', st.music !== 'mine');
        ac(); if (playing) { startMusic(); if (!st.on.length && !st.music) stop(); } else if (st.music) play();
        renderMine();
      }));
      $$('[data-sleep]', el).forEach(b => b.addEventListener('click', () => { if (!playing && +b.dataset.sleep) play(); setSleep(+b.dataset.sleep); $$('[data-sleep]', el).forEach(x => x.classList.toggle('on', x === b)); }));
      async function renderMine() {
        const box = $('#amb-mine', el); if (!box || st.music !== 'mine') return;
        const list = await myTracks();
        box.innerHTML = `<div class="amb-mine">${nowPlaying ? `<div class="amb-now">▶ ${esc(nowPlaying)} <button class="mini-btn" id="amb-next">⏭ Sonraki</button></div>` : ''}
          ${list.map(x => `<div class="amb-row"><span>🎵 ${esc(x.name)}</span><button class="icon-btn" data-mdel="${x.key}" aria-label="Sil">✕</button></div>`).join('') || '<p class="small muted">Henüz müzik yok.</p>'}
          <label class="btn" style="margin-top:8px">➕ Müzik ekle<input type="file" accept="audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac" multiple hidden id="amb-add"></label>
          <p class="small muted">Dosyalar yalnızca bu cihazda saklanır.</p></div>`;
        $('#amb-next', box)?.addEventListener('click', () => musicSkip?.());
        $('#amb-add', box).addEventListener('change', async e => { const fs = [...e.target.files]; if (!fs.length) return; await addTracks(fs); toast(`${fs.length} parça eklendi.`); renderMine(); if (playing && st.music === 'mine' && !nowPlaying) startMusic(); });
        $$('[data-mdel]', box).forEach(b => b.addEventListener('click', async () => { await removeTrack(b.dataset.mdel); renderMine(); }));
      }
      renderMine();
    },
  });
}

// Okuyucu dışında çalarken köşede küçük düğme
let pill = null;
function updatePill() {
  if (!pill) {
    pill = document.createElement('button'); pill.className = 'amb-pill'; pill.setAttribute('aria-label', 'Okuma sesleri');
    pill.textContent = '🎵'; pill.addEventListener('click', openAmbience); document.body.appendChild(pill);
    window.addEventListener('hashchange', updatePill);
  }
  const inReader = /^#\/read\//.test(location.hash) || !!document.querySelector('.reader');
  pill.classList.toggle('show', playing && !inReader);
}
