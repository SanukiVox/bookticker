// 🏠 Evin diğer bölümleri (3D). Çalışma odasının (hall.js) sahnesine eklenir.
// Aşama 1 — alt kat: TV yanındaki kapıdan hol; solda iki kollu (U) merdiven ve çift yükseklikli merdiven boşluğu,
// sağda banyo-WC. Koordinatlar çalışma odasıyla aynı (oda merkezi 0,0; sağ duvar x = W/2).

// Mermer / taş dokusu (damarlı), isteğe bağlı derzli karo
export function marbleCanvas({ base = '#ece6dc', vein = 'rgba(120,110,100,.35)', seed = 3, tiles = 0, grout = 'rgba(150,140,125,.55)', n = 1024 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d');
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  x.fillStyle = base; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '120,110,100'},${0.02 + rnd() * 0.03})`; const r = 10 + rnd() * 60; x.beginPath(); x.arc(rnd() * n, rnd() * n, r, 0, 7); x.fill(); }
  const veins = (count, w, a) => {
    for (let k = 0; k < count; k++) {
      x.strokeStyle = vein; x.globalAlpha = a * (0.4 + rnd() * 0.6); x.lineWidth = w * (0.4 + rnd());
      let px = rnd() * n, py = rnd() * n, ang = rnd() * 6.28;
      x.beginPath(); x.moveTo(px, py);
      for (let j = 0; j < 40; j++) { ang += (rnd() - 0.5) * 0.7; px += Math.cos(ang) * 22; py += Math.sin(ang) * 22; x.lineTo(px, py); }
      x.stroke();
    }
    x.globalAlpha = 1;
  };
  veins(14, 3, 0.9); veins(40, 1, 0.6);
  if (tiles) {
    x.strokeStyle = grout; x.lineWidth = Math.max(2, n / 400);
    for (let i = 0; i <= tiles; i++) { const p = (i * n) / tiles; x.beginPath(); x.moveTo(p, 0); x.lineTo(p, n); x.moveTo(0, p); x.lineTo(n, p); x.stroke(); }
  }
  return c;
}

export const LOWER = (W) => {
  const XA = W / 2 + 0.13, XB = XA + 2.7, ZS = -4.6, ZF = -0.6, ZB = 1.9, ZN = 5.0, UP = 3.8, TOP = 3 * UP + 3.8;
  return { XA, XB, ZS, ZF, ZB, ZN, UP, TOP, door: { z: 0.66, w: 0.96, h: 2.2 }, bathDoor: { x: 3.5, w: 0.84, h: 2.15 }, lift: { x: XB - 0.52, z: ZB - 0.55, r: 0.48 } };
};

// Ev: alt kat (hol + banyo), ortak çekirdek (merdiven boşluğu, asansör, avize), 1. kat (giriş, WC, mutfak, yemek, oturma, teras)
// Dönüş: { lower, core, f1 } — hall.js yalnızca bulunulan katı gösterir; çekirdek her zaman görünür.
export function buildHouse(H) {
  const { T, M, box, cyl, keep, canvasTex, pillowGeo, phase, PH, W, CEIL } = H;
  const P = LOWER(W), { XA, XB, ZS, ZF, ZB, ZN, UP, TOP } = P, WT = 0.12;
  const lower = new T.Group(), core = new T.Group();
  const hall = new T.Group(), bath = new T.Group(); lower.add(hall, bath);
  const std = (o) => keep(new T.MeshStandardMaterial(o));
  const tex = (c, rx, ry) => { const t = keep(canvasTex(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); return t; };
  const plane = (w, h, mat, x, y, z, rx, ry, par) => { const m = new T.Mesh(keep(new T.PlaneGeometry(w, h)), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); par.add(m); return m; };
  // duvar kutusu: iki uç arasında (x ya da z boyunca), y0..y1
  const arch = m => { m.userData.arch = true; return m; };
  const wallX = (x, z0, z1, y0, y1, mat, par) => arch(box(WT, y1 - y0, z1 - z0, mat, x, (y0 + y1) / 2, (z0 + z1) / 2, par));
  const wallZ = (z, x0, x1, y0, y1, mat, par) => arch(box(x1 - x0, y1 - y0, WT, mat, (x0 + x1) / 2, (y0 + y1) / 2, z, par));

  // ---- malzemeler ----
  const travM = std({ map: tex(marbleCanvas({ base: '#e9e1d3', vein: 'rgba(160,140,115,.45)', seed: 7, tiles: 2 }), (XB - XA) / 1.6, (ZB - ZS) / 1.6), roughness: 0.25 });
  const bathFloorM = std({ map: tex(marbleCanvas({ base: '#d9d7d4', vein: 'rgba(70,70,75,.5)', seed: 11, tiles: 2, grout: 'rgba(90,90,95,.5)' }), (XB - XA) / 1.2, (ZN - ZB) / 1.2), roughness: 0.18 });
  const marbleWallM = std({ map: tex(marbleCanvas({ base: '#f2efea', vein: 'rgba(110,105,100,.45)', seed: 23 }), 1, 1), roughness: 0.15 });
  const marbleTopM = std({ map: tex(marbleCanvas({ base: '#f4f1ec', vein: 'rgba(90,85,80,.55)', seed: 31, n: 512 }), 1, 1), roughness: 0.12 });
  const walnutM = H.woodMat('#6b4a33', 512, 512, false, 41, 0.45);
  const oakM = H.woodMat('#c9a77a', 512, 128, false, 43, 0.4);
  const glassM = std({ color: '#d9eeea', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16 });
  const porcelain = std({ color: '#fbfbfa', roughness: 0.12 });
  const chrome = std({ color: '#e8e8e8', metalness: 1, roughness: 0.12 });
  const mirrorM = std({ color: '#ffffff', metalness: 1, roughness: 0.03 });
  const ledM = keep(new T.MeshBasicMaterial({ color: '#fff1d6' }));
  const glowM = std({ color: '#fff6e3', emissive: '#ffe0a8', emissiveIntensity: 1.2, roughness: 0.3 });

  // ---- zeminler, tavanlar, döşeme ----
  plane(XB - XA, ZB - ZS, travM, (XA + XB) / 2, 0.001, (ZS + ZB) / 2, -Math.PI / 2, 0, hall);
  plane(XB - XA, ZN - ZB, bathFloorM, (XA + XB) / 2, 0.001, (ZB + ZN) / 2, -Math.PI / 2, 0, bath);
  plane(XB - XA, ZB - ZF, M.ceiling, (XA + XB) / 2, CEIL, (ZF + ZB) / 2, Math.PI / 2, 0, hall);       // hol tavanı
  plane(XB - XA, ZN - ZB, M.ceiling, (XA + XB) / 2, CEIL - 0.6, (ZB + ZN) / 2, Math.PI / 2, 0, bath); // banyo asma tavan (2,9 m)
  box(XB - XA, UP - CEIL, ZN - ZF, M.plaster, (XA + XB) / 2, (CEIL + UP) / 2, (ZF + ZN) / 2, hall);   // kat döşemesi

  // ---- duvarlar ----
  const d = P.door, dz0 = d.z - d.w / 2, dz1 = d.z + d.w / 2;
  const xw = W / 2 + 0.01 + WT / 2;
  wallX(xw, ZS - WT, ZF, 0, 3 * UP, M.plaster, core);
  wallX(xw, ZF, dz0, 0, UP, M.plaster, hall); wallX(xw, dz1, ZB + WT, 0, UP, M.plaster, hall); wallX(xw, dz0, dz1, d.h, UP, M.plaster, hall);
  wallX(xw, ZB + WT, ZN + WT, 0, UP, M.plaster, bath);
  wallX(XB + WT / 2, ZS - WT, ZF, 0, 3 * UP, M.plaster, core); wallX(XB + WT / 2, ZF, ZN + WT, 0, UP, M.plaster, hall);
  // güney duvarı: yüksek pencere boşluğu
  // güney duvarı: üç kat boyu dar, yüksek pencere
  const wx0 = 3.35, wx1 = 4.75, wy0 = 2.3, wy1 = 3 * UP - 0.7, zs = ZS - WT / 2;
  wallZ(zs, XA - WT, wx0, 0, 3 * UP, M.plaster, core); wallZ(zs, wx1, XB + WT, 0, 3 * UP, M.plaster, core);
  wallZ(zs, wx0, wx1, 0, wy0, M.plaster, core); wallZ(zs, wx0, wx1, wy1, 3 * UP, M.plaster, core);
  { const wt = keep(canvasTex(skyCanvas(PH, 256, 1024, 4))); plane(wx1 - wx0, wy1 - wy0, keep(new T.MeshBasicMaterial({ map: wt, color: '#e6e6e6' })), (wx0 + wx1) / 2, (wy0 + wy1) / 2, ZS - 0.02, 0, 0, core);
    for (const xx of [wx0, (wx0 + wx1) / 2, wx1]) box(0.05, wy1 - wy0, 0.08, M.dark, xx, (wy0 + wy1) / 2, ZS + 0.01, core);
    for (let yy = wy0; yy <= wy1 + 0.01; yy += (wy1 - wy0) / 4) box(wx1 - wx0, 0.05, 0.08, M.dark, (wx0 + wx1) / 2, yy, ZS + 0.01, core);
    box(wx1 - wx0 + 0.12, 0.05, 0.22, marbleTopM, (wx0 + wx1) / 2, wy0 - 0.02, ZS + 0.08, core); }
  // hol / banyo arası (kapılı)
  const bd = P.bathDoor, bx0 = bd.x - bd.w / 2, bx1 = bd.x + bd.w / 2, zb = ZB + WT / 2;
  wallZ(zb, XA, bx0, 0, CEIL, M.plaster, hall); wallZ(zb, bx1, XB, 0, CEIL, M.plaster, hall); wallZ(zb, bx0, bx1, bd.h, CEIL, M.plaster, hall);
  wallZ(ZN + WT / 2, XA, XB, 0, UP, M.plaster, bath);
  // süpürgelikler
  const skirt = (x0, z0, x1, z1, par) => { const len = Math.hypot(x1 - x0, z1 - z0); const s = box(len, 0.1, 0.015, M.white, (x0 + x1) / 2, 0.05, (z0 + z1) / 2, par); s.rotation.y = -Math.atan2(z1 - z0, x1 - x0); };
  skirt(XA + 0.0, ZF + 0.3, XA + 0.0, dz0, hall); skirt(XA, dz1, XA, ZB, hall); skirt(XB - 0.0, ZS, XB, ZB, hall);

  // ---- kapılar ----
  // çalışma odası kapısı: kasa + hol tarafına açık kanat
  const casing = (par, pts) => pts.forEach(([w, h, dd, x, y, z]) => box(w, h, dd, M.white, x, y, z, par));
  casing(hall, [[0.2, d.h + 0.08, 0.07, W / 2 + 0.07, (d.h + 0.08) / 2, dz0 - 0.035], [0.2, d.h + 0.08, 0.07, W / 2 + 0.07, (d.h + 0.08) / 2, dz1 + 0.035], [0.2, 0.08, d.w + 0.14, W / 2 + 0.07, d.h + 0.04, d.z]]);
  box(0.16, 0.012, d.w, marbleTopM, W / 2 + 0.07, 0.006, d.z, hall);
  const leaf = (w, h, mat) => {
    const g = new T.Group();
    box(w, h, 0.045, mat, w / 2, h / 2, 0, g);
    for (const [yy, hh] of [[h * 0.27, h * 0.38], [h * 0.73, h * 0.38]]) { box(w - 0.18, hh, 0.012, mat, w / 2, yy, 0.028, g); box(w - 0.18, hh, 0.012, mat, w / 2, yy, -0.028, g); }
    for (const zz of [0.04, -0.04]) { const hnd = box(0.14, 0.018, 0.018, M.brass, w - 0.12, 1.02, zz, g); void hnd; }
    g.traverse(o => { o.userData.noSat = true; });
    return g;
  };
  { const lf = leaf(d.w - 0.02, d.h - 0.01, walnutM); lf.position.set(W / 2 + 0.17, 0, dz0 + 0.02); lf.rotation.y = Math.PI / 2; hall.add(lf); }
  casing(bath, [[0.06, bd.h + 0.06, 0.2, bx0 - 0.03, (bd.h + 0.06) / 2, ZB + WT / 2], [0.06, bd.h + 0.06, 0.2, bx1 + 0.03, (bd.h + 0.06) / 2, ZB + WT / 2], [bd.w + 0.12, 0.06, 0.2, bd.x, bd.h + 0.03, ZB + WT / 2]]);
  { const lf = leaf(bd.w - 0.02, bd.h - 0.01, walnutM); lf.position.set(bx1 - 0.01, 0, ZB + WT + 0.03); lf.rotation.y = 0; bath.add(lf); }

  // ---- U merdiven: yüzer meşe basamaklar, cam korkuluk, pirinç küpeşte ----
  const R = (UP / 20), TR = 0.27, f1x = [XB - 1.05, XB - 0.03], f2x = [XA + 0.03, XA + 1.03], zTop = ZF - 0.1, zLand = zTop - 10 * TR;
  const steps = new T.Group(); core.add(steps);
  const slope = Math.atan2(UP / 2, 10 * TR), runL = Math.hypot(UP / 2, 10 * TR);
  for (const y0 of [0, UP, 2 * UP]) {
    for (let i = 0; i < 10; i++) {
      box(f1x[1] - f1x[0], 0.06, TR + 0.02, oakM, (f1x[0] + f1x[1]) / 2, y0 + (i + 1) * R - 0.03, zTop - (i + 0.5) * TR, steps);
      box(f2x[1] - f2x[0], 0.06, TR + 0.02, oakM, (f2x[0] + f2x[1]) / 2, y0 + UP / 2 + (i + 1) * R - 0.03, zLand + (i + 0.5) * TR, steps);
      // ince LED basamak ışığı (duvar tarafı)
      box(0.02, 0.012, TR * 0.7, ledM, f1x[1] - 0.01, y0 + (i + 1) * R + 0.12, zTop - (i + 0.5) * TR, steps);
    }
    box(XB - XA - 0.06, 0.2, zLand - ZS + 0.02, oakM, (XA + XB) / 2, y0 + UP / 2 - 0.1, (ZS + zLand) / 2, steps); // sahanlık
    // basamak altı taşıyıcı (kesintisiz kiriş)
    const s1 = box(0.06, 0.28, runL, M.white, f1x[0] + 0.03, y0 + UP / 4 - 0.12, (zTop + zLand) / 2, steps); s1.rotation.x = slope;
    const s2 = box(0.06, 0.28, runL, M.white, f2x[1] - 0.03, y0 + UP * 0.75 - 0.12, (zTop + zLand) / 2, steps); s2.rotation.x = -slope;
  }
  // 2. kat merdiven başı döşemesi
  box(XB - XA, 0.3, ZB - ZF, M.plaster, (XA + XB) / 2, 2 * UP - 0.15, (ZF + ZB) / 2, core);
  // cam korkuluk + küpeşte (iki kolun iç kenarında ve üst katta boşluk kenarında)
  const rail = (x, y0, zA, zB, rise) => {
    const len = Math.hypot(zB - zA, rise), ang = Math.atan2(rise, zB - zA);
    const gp = box(0.015, 0.95, len, glassM, x, y0 + rise / 2 + 0.5, (zA + zB) / 2, steps); gp.rotation.x = -ang;
    const hr = new T.Mesh(keep(new T.CylinderGeometry(0.022, 0.022, len + 0.1, 12)), M.brass); hr.rotation.x = Math.PI / 2 - ang; hr.position.set(x, y0 + rise / 2 + 1.0, (zA + zB) / 2); steps.add(hr);
  };
  for (const y0 of [0, UP, 2 * UP]) {
    rail(f1x[0] - 0.01, y0, zTop, zLand, UP / 2);
    rail(f2x[1] + 0.01, y0 + UP / 2, zLand, zTop, UP / 2);
    const x0 = f2x[1] + 0.02, len = XB - x0, yb = y0 + UP;
    box(len, 1.0, 0.015, glassM, x0 + len / 2, yb + 0.5, ZF - 0.02, steps);
    const hr = new T.Mesh(keep(new T.CylinderGeometry(0.022, 0.022, len, 12)), M.brass); hr.rotation.z = Math.PI / 2; hr.position.set(x0 + len / 2, yb + 1.0, ZF - 0.02); steps.add(hr);
    box(XB - XA, 0.3, 0.04, M.white, (XA + XB) / 2, yb - 0.15, ZF - 0.02, core);
    // duvar küpeştesi
    const wr = new T.Mesh(keep(new T.CylinderGeometry(0.018, 0.018, runL, 10)), M.brass); wr.rotation.x = Math.PI / 2 + slope; wr.position.set(XB - 0.06, y0 + UP / 4 + 0.9, (zTop + zLand) / 2); steps.add(wr);
  }

  // ---- merdiven boşluğu avizesi: farklı boylarda cam küreler ----
  { const ch = new T.Group(); ch.position.set((f1x[0] + f2x[1]) / 2, TOP - 0.25, (zTop + zLand) / 2); core.add(ch);
    const box2 = box(0.5, 0.04, 2.2, M.brass, 0, -0.02, 0, ch); void box2;
    let s = 5; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const globe = keep(new T.SphereGeometry(0.075, 18, 12));
    for (let i = 0; i < 34; i++) {
      const x = (rnd() - 0.5) * 0.32, z = (rnd() - 0.5) * 2.0, drop = 0.6 + rnd() * (TOP - 4.5);
      cyl(0.0025, 0.0025, drop, M.metal, x, -drop / 2, z, ch, 4);
      const gl = new T.Mesh(globe, glowM); gl.position.set(x, -drop - 0.07, z); ch.add(gl);
    }
    const L1 = new T.PointLight('#ffdcae', 120 * PH.lamps, 0, 1.6); L1.position.set(0, -(TOP - 0.25 - UP - 1.6), 0); ch.add(L1); }

  // ---- giriş holü: konsol, lambalar, yuvarlak ayna, halı, zeytin ağacı ----
  { const cg = new T.Group(); cg.position.set(XB - 0.22, 0, 0.2); hall.add(cg);
    box(0.4, 0.04, 1.1, marbleTopM, 0, 0.84, 0, cg);
    box(0.36, 0.03, 1.0, walnutM, 0, 0.3, 0, cg);
    for (const [lx, lz] of [[-0.17, -0.5], [0.17, -0.5], [-0.17, 0.5], [0.17, 0.5]]) box(0.025, 0.82, 0.025, M.brass, lx, 0.41, lz, cg);
    for (const lz of [-0.38, 0.38]) {
      cyl(0.06, 0.08, 0.04, M.brass, 0, 0.88, lz, cg, 16); cyl(0.012, 0.012, 0.4, M.brass, 0, 1.08, lz, cg, 8);
      const sh = new T.Mesh(keep(new T.CylinderGeometry(0.11, 0.15, 0.2, 24, 1, true)), std({ color: '#f3ead8', emissive: '#8a6a3a', emissiveIntensity: 0.6, side: T.DoubleSide })); sh.position.set(0, 1.32, lz); cg.add(sh);
    }
    cyl(0.07, 0.05, 0.26, std({ color: '#1f2a2e', roughness: 0.2 }), 0, 0.99, 0, cg, 18);
    for (let i = 0; i < 7; i++) { const br = cyl(0.004, 0.004, 0.6, M.dark, Math.sin(i) * 0.04, 1.35, Math.cos(i * 1.7) * 0.05, cg, 4); br.rotation.set(Math.sin(i * 2) * 0.35, 0, Math.cos(i * 3) * 0.35);
      const lf = new T.Mesh(keep(new T.IcosahedronGeometry(0.035, 0)), M.green); lf.position.set(Math.sin(i) * 0.04 + Math.cos(i * 3) * 0.1, 1.62, Math.cos(i * 1.7) * 0.05 + Math.sin(i * 2) * 0.1); cg.add(lf); }
    const mir = new T.Mesh(keep(new T.CircleGeometry(0.5, 48)), mirrorM); mir.position.set(0.17, 1.75, 0); mir.rotation.y = -Math.PI / 2; cg.add(mir);
    const fr = new T.Mesh(keep(new T.TorusGeometry(0.51, 0.025, 10, 64)), M.brass); fr.position.set(0.16, 1.75, 0); fr.rotation.y = Math.PI / 2; cg.add(fr);
  }
  { const rc = document.createElement('canvas'); rc.width = rc.height = 512; const x = rc.getContext('2d');
    x.fillStyle = '#e7dccb'; x.fillRect(0, 0, 512, 512);
    x.strokeStyle = '#b89f7a'; x.lineWidth = 6; for (let r = 40; r < 256; r += 34) { x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); }
    x.strokeStyle = 'rgba(80,60,40,.25)'; x.lineWidth = 2; for (let i = 0; i < 24; i++) { x.beginPath(); x.moveTo(256, 256); x.lineTo(256 + Math.cos(i / 24 * 6.283) * 256, 256 + Math.sin(i / 24 * 6.283) * 256); x.stroke(); }
    const rug = new T.Mesh(keep(new T.CircleGeometry(1.0, 64)), std({ map: keep(canvasTex(rc)), roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set((XA + XB) / 2 - 0.35, 0.004, 0.45); hall.add(rug); }
  { const tr = new T.Group(); tr.position.set(XA + 0.5, 0, -2.0); hall.add(tr);
    cyl(0.26, 0.2, 0.5, std({ color: '#2e2b28', roughness: 0.6 }), 0, 0.25, 0, tr, 24);
    const tk = cyl(0.03, 0.05, 1.1, M.dark, 0, 1.0, 0, tr, 8); tk.rotation.z = 0.08;
    const olive = std({ color: '#7d8f6a', roughness: 0.8 });
    for (let i = 0; i < 9; i++) { const lf = new T.Mesh(keep(new T.IcosahedronGeometry(0.2 + (i % 3) * 0.05, 1)), olive); lf.position.set(Math.sin(i * 2.1) * 0.25, 1.5 + (i % 4) * 0.12, Math.cos(i * 2.1) * 0.25); lf.scale.y = 0.8; tr.add(lf); } }
  // merdiven altı bank
  { box(0.42, 0.06, 1.2, oakM, XA + 0.3, 0.45, -3.3, hall); box(0.42, 0.42, 0.06, M.dark, XA + 0.3, 0.21, -3.85, hall); box(0.42, 0.42, 0.06, M.dark, XA + 0.3, 0.21, -2.75, hall);
    const cu = new T.Mesh(pillowGeo(0.4, 0.08, 1.1, 0.5), M.fabric); cu.position.set(XA + 0.3, 0.52, -3.3); hall.add(cu); }
  // hol tavan lambası (pirinç halka, opal küreler)
  { const pg = new T.Group(); pg.position.set((XA + XB) / 2 - 0.35, CEIL, 0.45); hall.add(pg);
    cyl(0.006, 0.006, 0.5, M.metal, 0, -0.25, 0, pg, 6);
    const ring = new T.Mesh(keep(new T.TorusGeometry(0.32, 0.015, 8, 48)), M.brass); ring.rotation.x = Math.PI / 2; ring.position.y = -0.55; pg.add(ring);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, s2 = new T.Mesh(keep(new T.SphereGeometry(0.06, 14, 10)), glowM); s2.position.set(Math.cos(a) * 0.32, -0.6, Math.sin(a) * 0.32); pg.add(s2); }
    const FL = new T.PointLight('#ffe3bd', 40 * PH.lamps, 0, 1.5); FL.position.y = -0.75; pg.add(FL);
  }
  // ---- ev asansörü: pirinç çerçeveli silindir cam kabin, tüm katlara ----
  { const Lf = P.lift, lg = new T.Group(); lg.position.set(Lf.x, 0, Lf.z); core.add(lg);
    const open0 = Math.atan2(-0.82, -0.57), gap = 1.15, H = 3 * UP + 2.42;
    const tube = new T.Mesh(keep(new T.CylinderGeometry(Lf.r, Lf.r, H, 48, 1, true, open0 + gap / 2, Math.PI * 2 - gap)), std({ color: '#e6f2f0', roughness: 0.03, transparent: true, opacity: 0.2, side: T.DoubleSide }));
    tube.position.y = H / 2; lg.add(tube);
    const ringG = keep(new T.TorusGeometry(Lf.r + 0.015, 0.022, 10, 56));
    for (const y of [0.03, 2.25, CEIL, UP + 0.03, UP + 2.25, 2 * UP - 0.3, 2 * UP + 0.03, 2 * UP + 2.25, 3 * UP - 0.3, 3 * UP + 0.03, H - 0.03]) { const rg = new T.Mesh(ringG, M.brass); rg.rotation.x = Math.PI / 2; rg.position.y = y; lg.add(rg); }
    for (const a of [open0 + gap / 2, open0 - gap / 2, open0 + Math.PI]) cyl(0.022, 0.022, H, M.brass, Math.sin(a) * (Lf.r + 0.015), H / 2, Math.cos(a) * (Lf.r + 0.015), lg, 10);
    // kabin: zemin, tavan ışığı, küpeşte
    for (const y0 of [0, UP, 2 * UP, 3 * UP]) {
      cyl(Lf.r - 0.01, Lf.r - 0.01, 0.06, oakM, 0, y0 + 0.03, 0, lg, 40);
      cyl(Lf.r - 0.02, Lf.r - 0.02, 0.05, M.white, 0, y0 + 2.27, 0, lg, 40);
      const cl = new T.Mesh(keep(new T.CircleGeometry(Lf.r - 0.1, 32)), ledM); cl.rotation.x = Math.PI / 2; cl.position.y = y0 + 2.24; lg.add(cl);
      const hr = new T.Mesh(keep(new T.TorusGeometry(Lf.r - 0.05, 0.012, 8, 40, Math.PI * 2 - gap - 0.4)), M.brass); hr.rotation.set(Math.PI / 2, 0, -(open0 + gap / 2 + 0.2) + Math.PI / 2); hr.position.y = y0 + 0.95; lg.add(hr);
      // kat düğme paneli (kapının yanında)
      const pa = open0 + gap / 2 + 0.12; const pn = box(0.07, 0.3, 0.02, std({ color: '#1d1f22', roughness: 0.3 }), Math.sin(pa) * (Lf.r + 0.05), y0 + 1.2, Math.cos(pa) * (Lf.r + 0.05), lg); pn.rotation.y = pa;
      for (let i = 0; i < 4; i++) { const bt = new T.Mesh(keep(new T.CircleGeometry(0.012, 12)), ledM); bt.position.set(Math.sin(pa) * (Lf.r + 0.062), y0 + 1.1 + i * 0.065, Math.cos(pa) * (Lf.r + 0.062)); bt.rotation.y = pa; lg.add(bt); }
    }
    lg.traverse(o => { o.userData.spot = 'lift'; o.userData.noSunShadow = true; });
  }

  // ---- banyo ----
  const bathH = CEIL - 0.6;
  // mermer kaplama: lavabo duvarı tam boy, diğerleri 1,2 m
  box(0.02, bathH, ZN - ZB - WT, marbleWallM, XB - 0.01, bathH / 2, (ZB + WT + ZN) / 2, bath);
  box(0.02, 1.2, ZN - ZB - WT, marbleWallM, XA + 0.01, 0.6, (ZB + WT + ZN) / 2, bath);
  box(XB - XA, bathH, 0.02, marbleWallM, (XA + XB) / 2, bathH / 2, ZN - 0.01, bath);
  // asma lavabo dolabı (ceviz), mermer tezgâh, çanak lavabo, pirinç batarya
  { const vz = 3.15, vg = new T.Group(); vg.position.set(XB - 0.27, 0, vz); bath.add(vg);
    box(0.5, 0.34, 1.5, walnutM, 0, 0.62, 0, vg);
    for (const zz of [-0.37, 0.37]) box(0.005, 0.26, 0.7, std({ color: '#4a3324', roughness: 0.5 }), -0.252, 0.62, zz, vg);
    for (const zz of [-0.37, 0.37]) box(0.01, 0.012, 0.3, M.brass, -0.26, 0.74, zz, vg);
    box(0.54, 0.04, 1.54, marbleTopM, 0, 0.81, 0, vg);
    box(0.4, 0.006, 1.3, ledM, 0.02, 0.447, 0, vg); // dolap altı ışık
    for (const zz of [-0.37, 0.37]) {
      const bowl = new T.Mesh(keep(new T.SphereGeometry(0.2, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), porcelain); bowl.scale.set(1, 0.5, 1); bowl.position.set(-0.02, 0.93, zz); vg.add(bowl);
      const rim = new T.Mesh(keep(new T.TorusGeometry(0.2, 0.008, 8, 40)), porcelain); rim.rotation.x = Math.PI / 2; rim.position.set(-0.02, 0.93, zz); vg.add(rim);
      cyl(0.015, 0.015, 0.32, M.brass, 0.2, 1.08, zz, vg, 10);
      const sp = box(0.18, 0.02, 0.02, M.brass, 0.12, 1.23, zz, vg); void sp;
    }
    // ayna (arkadan LED aydınlatmalı)
    box(0.02, 1.0, 1.4, ledM, 0.24, 1.6, 0, vg);
    box(0.02, 0.96, 1.36, mirrorM, 0.22, 1.6, 0, vg);
    // aplikler
    for (const zz of [-0.82, 0.82]) { cyl(0.04, 0.04, 0.28, glowM, 0.15, 1.65, zz, vg, 16); box(0.08, 0.04, 0.04, M.brass, 0.2, 1.65, zz, vg); }
    // sabunluk, havlu, sabun
    cyl(0.04, 0.04, 0.12, std({ color: '#2a2a2a', roughness: 0.3 }), -0.05, 0.89, 0.0, vg, 14);
    const tw = new T.Mesh(pillowGeo(0.22, 0.06, 0.3, 0.4), std({ color: '#efe9de', roughness: 1, normalMap: H.weaveN })); tw.position.set(-0.08, 0.86, 0.13); vg.add(tw);
  }
  // asma klozet (kuzey duvarında) ve gömme rezervuar paneli
  { const tg = new T.Group(); tg.position.set(XA + 0.75, 0, ZN - 0.02); bath.add(tg);
    box(0.6, 1.05, 0.06, marbleWallM, 0, 0.525, -0.03, tg);
    box(0.2, 0.14, 0.01, chrome, 0, 1.0, -0.065, tg);
    const bw = new T.Mesh(pillowGeo(0.38, 0.32, 0.56, 0.75), porcelain); bw.position.set(0, 0.4, -0.34); tg.add(bw);
    const seat = new T.Mesh(pillowGeo(0.4, 0.04, 0.5, 0.8), porcelain); seat.position.set(0, 0.575, -0.36); tg.add(seat);
    // kâğıtlık
    box(0.03, 0.03, 0.14, M.brass, -0.42, 0.68, -0.1, tg); const roll = cyl(0.055, 0.055, 0.11, std({ color: '#ffffff', roughness: 1 }), -0.42, 0.62, -0.12, tg, 16); roll.rotation.x = Math.PI / 2; roll.rotation.z = Math.PI / 2;
  }
  // camlı duş (köşe): yağmur başlığı, niş, koyu taş zemin
  { const sx0 = XB - 1.05, sz0 = ZN - 1.05;
    box(0.012, 2.1, ZN - sz0 - 0.25, glassM, sx0, 1.05, sz0 + (ZN - sz0 - 0.25) / 2 + 0.25, bath);
    box(0.012, 0.012, 1.05, chrome, sx0, 2.12, sz0 + 0.52, bath);
    const tb = box(0.012, 0.012, 1.0, chrome, (sx0 + XB) / 2, 2.12, sz0 + 0.25, bath); tb.rotation.y = Math.PI / 2;
    plane(XB - sx0, ZN - sz0, std({ color: '#3d3b39', roughness: 0.5 }), (sx0 + XB) / 2, 0.003, (sz0 + ZN) / 2, -Math.PI / 2, 0, bath);
    box(0.06, 0.004, 0.5, chrome, (sx0 + XB) / 2, 0.006, (sz0 + ZN) / 2, bath);
    box(0.3, 0.015, 0.3, M.brass, XB - 0.45, 2.3, ZN - 0.45, bath);
    const arm = box(0.4, 0.02, 0.02, M.brass, XB - 0.25, 2.33, ZN - 0.45, bath); void arm;
    box(0.02, 0.12, 0.08, M.brass, XB - 0.03, 1.1, ZN - 0.45, bath);
    box(0.02, 0.3, 0.45, std({ color: '#5b5752', roughness: 0.4 }), XB - 0.021, 1.35, ZN - 0.45, bath); // niş
    cyl(0.03, 0.03, 0.16, std({ color: '#d9c7a3' }), XB - 0.07, 1.3, ZN - 0.55, bath, 12); cyl(0.028, 0.028, 0.14, std({ color: '#ffffff' }), XB - 0.07, 1.29, ZN - 0.38, bath, 12);
  }
  // havlu ısıtıcı (pirinç) ve havlular, bitki, tabure
  { const hx = XA + 0.04, hz = 2.75;
    for (const zz of [-0.25, 0.25]) box(0.03, 1.2, 0.03, M.brass, hx, 0.9, hz + zz, bath);
    for (let i = 0; i < 7; i++) box(0.02, 0.02, 0.5, M.brass, hx + 0.02, 0.4 + i * 0.16, hz, bath);
    const tw = new T.Mesh(pillowGeo(0.06, 0.6, 0.46, 0.35), std({ color: '#e9e2d6', roughness: 1, normalMap: H.weaveN })); tw.position.set(hx + 0.06, 1.05, hz); bath.add(tw);
    const pt = new T.Group(); pt.position.set(XA + 0.3, 0, ZN - 1.6); bath.add(pt);
    cyl(0.16, 0.13, 0.4, std({ color: '#e7e1d8', roughness: 0.5 }), 0, 0.2, 0, pt, 20);
    for (let i = 0; i < 6; i++) { const lf = new T.Mesh(keep(new T.ConeGeometry(0.05, 0.8, 6)), M.green); lf.position.set(Math.sin(i) * 0.06, 0.75, Math.cos(i) * 0.06); lf.rotation.set(Math.sin(i * 2) * 0.2, 0, Math.cos(i * 2) * 0.2); pt.add(lf); }
    cyl(0.17, 0.17, 0.45, walnutM, XA + 0.35, 0.225, 2.25, bath, 20);
  }
  // banyo spotları ve ışık
  for (const [lx, lz] of [[XA + 0.7, 2.6], [XA + 0.7, 4.2], [XB - 0.6, 3.15], [XB - 0.5, 4.5]]) { const sp = cyl(0.045, 0.045, 0.01, ledM, lx, bathH - 0.006, lz, bath, 16); void sp; }
  { const BL = new T.PointLight('#fff0dc', 28 * PH.lamps, 0, 1.5); BL.position.set((XA + XB) / 2, bathH - 0.35, (ZB + ZN) / 2); bath.add(BL); }

  // dokununca gidilecek yerler
  hall.traverse(o => { if (o.isMesh) { o.userData.spot = 'hall'; o.userData.noSunShadow = true; } });
  bath.traverse(o => { if (o.isMesh) { o.userData.spot = 'bath'; o.userData.noSunShadow = true; } });
  core.traverse(o => { o.userData.noSunShadow = true; });
  steps.traverse(o => { if (o.isMesh) o.userData.spot = 'stairs'; });
  const out = new T.Group(); out.position.y = UP;
  const HH = { ...H, P, WT, std, tex, plane, wallX, wallZ, leaf, casing, OUT: out, mats: { travM, bathFloorM, marbleWallM, marbleTopM, walnutM, oakM, glassM, porcelain, chrome, mirrorM, ledM, glowM } };
  HH.K = kit(HH);
  const f1 = buildFloor1(HH);
  const { f2, fac } = buildFloor2(HH);
  const { rf, rfac } = buildRoof(HH); fac.add(rfac); rfac.position.y = UP;
  const WP = makeWarp(W), archMats = new Set([M.plaster, M.ceiling, M.white, marbleWallM, HH.K.greenPaint]);
  const isArchM = o => o.userData.arch || archMats.has(o.material), faceBoxes = [];
  for (const g of [core, f1, f2, fac, rf]) { g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && !o.isInstancedMesh && isArchM(o)) faceBoxes.push(new T.Box3().setFromObject(o)); }); }
  for (const g of [f1, f2, fac, rf]) warpGroup(T, g, WP, isArchM, keep, faceBoxes);
  return { lower, core, f1, f2, fac, out, roof: rf };
}

// Gökyüzü + uzak tepeler (pencere ve dış manzara için), günün saatine göre
export function skyCanvas(PH, w = 1024, h = 512, seed = 1, hillFrac = 0.22, city = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, PH.sky[0]); g.addColorStop(0.7, PH.sky[1]); g.addColorStop(1, PH.sky[2]);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const night = !!PH.moon;
  if (night) { x.fillStyle = '#fff'; for (let i = 0; i < w * h / 2500; i++) { x.globalAlpha = 0.3 + rnd() * 0.7; x.fillRect(rnd() * w, rnd() * h * 0.7, 1.5, 1.5); } x.globalAlpha = 1; }
  else { for (let i = 0; i < 10; i++) { const cx = rnd() * w, cy = rnd() * h * 0.45, rw = 40 + rnd() * 120; x.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 6; k++) { x.beginPath(); x.ellipse(cx + (rnd() - 0.5) * rw, cy + (rnd() - 0.5) * 12, rw * (0.3 + rnd() * 0.4), 10 + rnd() * 10, 0, 0, 7); x.fill(); } } }
  const base = h * (1 - hillFrac);
  const layer = (col, amp, yb, freq) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 64; i++) { const px = (i / 64) * w; x.lineTo(px, yb - amp * (0.5 + 0.5 * Math.sin(i * freq + seed) * Math.cos(i * freq * 0.37))); } x.lineTo(w, h); x.fill(); };
  layer(night ? '#1a2238' : '#9aaebf', h * 0.08, base, 0.35);
  if (city) {
    const by = base - h * 0.13, u = w / 2048;
    if (night) { const gg = x.createLinearGradient(0, by - h * 0.25, 0, by); gg.addColorStop(0, 'rgba(255,160,80,0)'); gg.addColorStop(1, 'rgba(255,160,80,.32)'); x.fillStyle = gg; x.fillRect(0, by - h * 0.25, w, h * 0.25); }
    for (const [col, hmin, hmax, step, lit] of [[night ? '#161c31' : '#a9b8c8', 0.06, 0.2, 0.006, 0.45], [night ? '#0b0f1c' : '#8597ab', 0.05, 0.3, 0.009, 0.55]]) {
      let px = 0;
      while (px < w) {
        const bw = w * (step + rnd() * step * 2.5), bh = h * (hmin + rnd() * (hmax - hmin)) * (rnd() < 0.08 ? 1.7 : 1);
        x.fillStyle = col; x.fillRect(px, by - bh, bw - u, bh + (base - by) + h * 0.05);
        if (rnd() < 0.15) { x.fillRect(px + bw * 0.45, by - bh - h * 0.03, 1.5 * u, h * 0.03); if (night) { x.fillStyle = '#ff5040'; x.fillRect(px + bw * 0.45 - u, by - bh - h * 0.03 - 2 * u, 3 * u, 3 * u); } }
        const wcs = night ? ['#ffd88a', '#ffe9b8', '#fff3d6', '#ffc070', '#9fd0ff'] : ['rgba(255,255,255,.28)', 'rgba(40,60,80,.25)'];
        for (let yy = by - bh + 4 * u; yy < by - 3 * u; yy += 5 * u) for (let xx = px + 2 * u; xx < px + bw - 4 * u; xx += 4 * u) if (rnd() < (night ? lit : 0.12)) { x.fillStyle = wcs[Math.floor(rnd() * wcs.length)]; x.fillRect(xx, yy, 2 * u, 2.5 * u); }
        px += bw + (rnd() < 0.2 ? w * 0.005 : 0);
      }
    }
  }
  layer(night ? '#121a2c' : '#6f8c76', h * 0.05, base + h * 0.06, 0.6);
  x.fillStyle = night ? '#0c1220' : '#3f6248';
  for (let i = 0; i < w / 6; i++) { const px = rnd() * w, r = 4 + rnd() * 9; x.beginPath(); x.arc(px, base + h * 0.1 - r * 0.5, r, 0, 7); x.fill(); }
  x.fillRect(0, base + h * 0.1, w, h);
  return c;
}

// ======================= 1. KAT =======================
function buildFloor1(H) {
  const { T, M, box, cyl, keep, canvasTex, pillowGeo, PH, W, CEIL, P, WT, std, tex, plane, wallX, wallZ, leaf, casing, mats } = H;
  const { XA, XB, ZF, ZB, UP } = P;
  const { marbleTopM, walnutM, glassM, porcelain, chrome, mirrorM, ledM, glowM } = mats;
  const f1 = new T.Group(); f1.position.y = UP;
  const A = {}; for (const k of ['f1entry', 'living', 'dining', 'kitchen', 'wc1', 'terrace', 'shell']) { A[k] = new T.Group(); f1.add(A[k]); }
  const X0 = -W / 2, Z0 = -5, Z1 = 5, CH = CEIL, FH = UP, night = !!PH.moon;
  const xw = W / 2 + 0.01 + WT / 2, ZW = 3.4; // WC'nin kuzey duvarı
  const { floorM, travM, darkMarble, greenMarble, lacquer, velvet, leather, greenPaint, teak, concrete, cushionM, bronze, blackGlass, basic, uvPlane, wallRun, glazing, glassLeaf, plant, curtains } = H.K;

  // ---- döşeme ve tavan ----
  uvPlane(XA - X0, ZF - Z0, floorM, (X0 + XA) / 2, 0.002, (Z0 + ZF) / 2, -Math.PI / 2, 0, A.living);
  uvPlane(XA - X0, 1.6 - ZF, floorM, (X0 + XA) / 2, 0.002, (ZF + 1.6) / 2, -Math.PI / 2, 0, A.dining);
  uvPlane(XA - X0, Z1 - 1.6, floorM, (X0 + XA) / 2, 0.002, (1.6 + Z1) / 2, -Math.PI / 2, 0, A.kitchen);
  uvPlane(XB - XA, ZB - ZF, travM, (XA + XB) / 2, 0.003, (ZF + ZB) / 2, -Math.PI / 2, 0, A.f1entry, 1.2);
  uvPlane(XB - XA, ZW - ZB, mats.bathFloorM, (XA + XB) / 2, 0.003, (ZB + ZW) / 2, -Math.PI / 2, 0, A.wc1, 1.2);
  uvPlane(XB - XA, Z1 - ZW, floorM, (XA + XB) / 2, 0.003, (ZW + Z1) / 2, -Math.PI / 2, 0, A.kitchen);
  plane(XA - X0, Z1 - Z0, M.ceiling, (X0 + XA) / 2, CH, 0, Math.PI / 2, 0, A.shell);
  plane(XB - XA, Z1 - ZF, M.ceiling, (XA + XB) / 2, CH, (ZF + Z1) / 2, Math.PI / 2, 0, A.shell);
  // gömme spotlar
  for (const [x, z] of [[-1.6, -4.0], [0.2, -4.0], [1.8, -4.0], [-1.6, -1.4], [1.8, -1.4], [-2.0, 2.2], [2.0, 2.2], [-1.0, 4.4], [0.6, 4.4], [4.0, 4.3], [3.6, -0.1], [4.6, -0.1]]) { const d = new T.Mesh(keep(new T.CircleGeometry(0.045, 16)), ledM); d.rotation.x = Math.PI / 2; d.position.set(x, CH - 0.004, z); A.shell.add(d); }

  // ---- dış duvarlar (pencereli) ----
  const WL = [-4.3, -1.25, 0.15, 3.2];                    // oturma: batıya bakan büyük pencere
  wallRun('x', X0 - WT / 2, Z0 - WT, Z1 + WT, [WL], A.shell);
  glazing('x', X0 - WT / 2, WL[0], WL[1], WL[2], WL[3], A.living, 3);
  const WS = [-2.15, 2.15, 0.04, 3.25];                   // güney: yerden tavana sürme cam
  wallRun('z', Z0 - WT / 2, X0 - WT, W / 2 + 0.01, [WS], A.shell);
  glazing('z', Z0 - WT / 2, WS[0], WS[1], WS[2], WS[3], A.living, 4);
  box(XB + WT - W / 2, FH, (P.ZS - WT) - (Z0 - WT), M.plaster, (W / 2 + XB + WT) / 2, FH / 2, ((P.ZS - WT) + (Z0 - WT)) / 2, A.shell); // çekirdeğe kadar dolgu
  const NW = [-0.45, 0.85, 1.05, 2.45], ND = [1.35, 2.45, 0, 2.65], NP = [3.45, 4.75, 1.05, 2.45];
  wallRun('z', Z1 + WT / 2, X0 - WT, XB + WT, [NW, ND, NP], A.shell);
  glazing('z', Z1 + WT / 2, NW[0], NW[1], NW[2], NW[3], A.kitchen, 2);
  glazing('z', Z1 + WT / 2, NP[0], NP[1], NP[2], NP[3], A.kitchen, 2);
  const ED = [-0.5, 0.7, 0, 2.7], EW = [2.4, 3.0, 1.6, 2.3];
  wallRun('x', XB + WT / 2, ZF, Z1 + WT, [ED, EW], A.shell);
  glazing('x', XB + WT / 2, EW[0], EW[1], EW[2], EW[3], A.wc1, 1);
  // iç duvarlar: WC
  wallRun('z', ZB + WT / 2, XA, XB, [[2.76, 3.56, 0, 2.2]], A.wc1);
  wallZ(ZW + WT / 2, XA, XB, 0, FH, M.plaster, A.wc1);
  wallX(xw, ZB, ZW + WT, 0, FH, M.plaster, A.wc1);
  // süpürgelik
  for (const [x0, z0, x1, z1] of [[X0, Z0 + 0.01, W / 2, Z0 + 0.01], [X0 + 0.01, Z0, X0 + 0.01, Z1], [X0, Z1 - 0.01, 1.3, Z1 - 0.01]]) { const len = Math.hypot(x1 - x0, z1 - z0); const sk = box(len, 0.1, 0.015, M.white, (x0 + x1) / 2, 0.05, (z0 + z1) / 2, A.shell); sk.rotation.y = -Math.atan2(z1 - z0, x1 - x0); }

  // ---- giriş: çift kanatlı ceviz kapı, pirinç kollar, alabaster avize, yolluk ----
  casing(A.f1entry, [[0.2, ED[3] + 0.08, 0.08, XB - 0.02, (ED[3] + 0.08) / 2, ED[0] - 0.04], [0.2, ED[3] + 0.08, 0.08, XB - 0.02, (ED[3] + 0.08) / 2, ED[1] + 0.04], [0.2, 0.08, ED[1] - ED[0] + 0.16, XB - 0.02, ED[3] + 0.04, (ED[0] + ED[1]) / 2]]);
  for (const [z0, sgn] of [[ED[0] + 0.01, 1], [ED[1] - 0.01, -1]]) {
    const lf = leaf(0.585, ED[3] - 0.02, walnutM); lf.position.set(XB + 0.0, 0, z0); lf.rotation.y = sgn > 0 ? -Math.PI / 2 : Math.PI / 2; A.f1entry.add(lf);
    cyl(0.016, 0.016, 1.3, M.brass, XB - 0.07, 1.25, z0 + sgn * 0.5, A.f1entry, 10);
  }
  { const rc = document.createElement('canvas'); rc.width = 512; rc.height = 200; const x = rc.getContext('2d');
    x.fillStyle = '#d9cbb3'; x.fillRect(0, 0, 512, 200); x.strokeStyle = '#8c6d4f'; x.lineWidth = 8; x.strokeRect(14, 14, 484, 172); x.lineWidth = 2; x.strokeRect(28, 28, 456, 144);
    plane(2.4, 0.95, std({ map: keep(canvasTex(rc)), roughness: 1 }), 4.0, 0.006, 0.1, -Math.PI / 2, 0, A.f1entry); }
  { const pg = new T.Group(); pg.position.set(3.7, CH, 0.15); A.f1entry.add(pg);
    cyl(0.006, 0.006, 0.9, M.brass, 0, -0.45, 0, pg, 6);
    const gb = new T.Mesh(keep(new T.SphereGeometry(0.24, 24, 16)), glowM); gb.position.y = -1.12; pg.add(gb);
    cyl(0.07, 0.04, 0.05, M.brass, 0, -0.88, 0, pg, 16); }
  { const art = document.createElement('canvas'); art.width = 300; art.height = 400; const x = art.getContext('2d');
    x.fillStyle = '#efe6d6'; x.fillRect(0, 0, 300, 400); x.strokeStyle = '#1e1e1e'; x.lineWidth = 6; x.beginPath(); x.arc(150, 170, 90, 0.3, 5.6); x.stroke(); x.fillStyle = '#b46a3c'; x.beginPath(); x.arc(185, 210, 38, 0, 7); x.fill();
    plane(0.75, 1.0, std({ map: keep(canvasTex(art)), roughness: 0.8 }), 4.15, 1.65, ZB - 0.012, 0, Math.PI, A.f1entry); }

  // ---- misafir WC: koyu yeşil duvarlar, yeşil mermer tezgâh, taş çanak, yuvarlak ayna ----
  box(XB - XA - 0.02, CH, 0.012, greenPaint, (XA + XB) / 2, CH / 2, ZW - 0.006, A.wc1);
  box(0.012, CH, ZW - ZB - WT, greenPaint, XA + 0.006, CH / 2, (ZB + WT + ZW) / 2, A.wc1);
  box(0.012, CH, ZW - ZB - WT, greenPaint, XB - 0.006, CH / 2, (ZB + WT + ZW) / 2, A.wc1);
  { const vx = 4.1; box(1.0, 0.1, 0.46, greenMarble, vx, 0.84, ZW - 0.24, A.wc1);
    cyl(0.19, 0.15, 0.13, std({ color: '#8d8478', roughness: 0.7 }), vx, 0.955, ZW - 0.24, A.wc1, 28);
    box(0.03, 0.03, 0.18, M.brass, vx, 1.14, ZW - 0.1, A.wc1);
    const mr = new T.Mesh(keep(new T.CircleGeometry(0.34, 40)), mirrorM); mr.position.set(vx, 1.6, ZW - 0.015); mr.rotation.y = Math.PI; A.wc1.add(mr);
    const fr = new T.Mesh(keep(new T.TorusGeometry(0.35, 0.02, 8, 48)), M.brass); fr.position.set(vx, 1.6, ZW - 0.02); A.wc1.add(fr);
    for (const dx of [-0.52, 0.52]) { cyl(0.004, 0.004, CH - 1.85, M.brass, vx + dx, (CH + 1.85) / 2, ZW - 0.15, A.wc1, 4); const b = new T.Mesh(keep(new T.SphereGeometry(0.07, 16, 10)), glowM); b.position.set(vx + dx, 1.8, ZW - 0.15); A.wc1.add(b); } }
  { const tg = new T.Group(); tg.position.set(XB - 0.01, 0, 2.55); tg.rotation.y = -Math.PI / 2; A.wc1.add(tg);
    const bw = new T.Mesh(pillowGeo(0.36, 0.3, 0.52, 0.75), porcelain); bw.position.set(0, 0.4, 0.32); tg.add(bw);
    const st2 = new T.Mesh(pillowGeo(0.38, 0.04, 0.46, 0.8), porcelain); st2.position.set(0, 0.57, 0.33); tg.add(st2);
    box(0.18, 0.12, 0.012, M.brass, 0, 1.05, 0.01, tg); }
  { const L = new T.PointLight('#ffe6c4', 14 * PH.lamps, 0, 1.6); L.position.set(3.9, 2.6, 2.7); A.wc1.add(L); }
  { const lf = leaf(0.78, 2.18, walnutM); lf.position.set(2.78, 0, ZB + WT + 0.03); lf.rotation.y = -Math.PI / 2; A.wc1.add(lf); }

  // ---- oturma odası ----
  // TV duvarı (çekirdeğin batı yüzü): siyah mermer kaplama, asılı TV, lineer şömine, yüzer mermer bank
  const tz = -2.66;
  box(0.05, 3.1, 3.6, darkMarble, W / 2 - 0.015, 1.55, tz, A.living);
  box(0.05, 1.18, 2.08, M.black, W / 2 - 0.065, 1.8, tz, A.living);
  { const tc = document.createElement('canvas'); tc.width = 640; tc.height = 360; const x = tc.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, '#f0a868'); g.addColorStop(0.5, '#f6d7a8'); g.addColorStop(0.62, '#4f7fa0'); g.addColorStop(1, '#1f3e58'); x.fillStyle = g; x.fillRect(0, 0, 640, 360);
    x.fillStyle = '#fff3d4'; x.beginPath(); x.arc(420, 205, 34, 0, 7); x.fill(); x.fillStyle = 'rgba(255,240,200,.5)'; for (let i = 0; i < 12; i++) x.fillRect(380 + Math.sin(i) * 30, 228 + i * 9, 80 - i * 4, 2);
    x.fillStyle = '#2b2a35'; x.beginPath(); x.moveTo(0, 230); x.lineTo(120, 190); x.lineTo(230, 228); x.lineTo(0, 240); x.fill();
    plane(2.0, 1.125, basic(tc, { color: '#d6d6d6' }), W / 2 - 0.092, 1.8, tz, 0, -Math.PI / 2, A.living); }
  box(0.06, 0.44, 1.92, M.brass, W / 2 - 0.045, 0.62, tz, A.living);
  box(0.07, 0.38, 1.84, std({ color: '#0a0a0b', roughness: 0.9 }), W / 2 - 0.05, 0.62, tz, A.living);
  { const fc = document.createElement('canvas'); fc.width = 512; fc.height = 96; const x = fc.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 512, 96);
    for (let i = 0; i < 40; i++) { const px = 10 + i * 12.4 + Math.sin(i * 3) * 5, ht = 40 + Math.sin(i * 1.7) * 16 + (i % 3) * 8; const g = x.createRadialGradient(px, 92, 2, px, 92 - ht * 0.4, ht); g.addColorStop(0, 'rgba(255,240,180,1)'); g.addColorStop(0.35, 'rgba(255,150,40,.9)'); g.addColorStop(1, 'rgba(160,30,0,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(px, 92 - ht * 0.45, 9, ht * 0.55, 0, 0, 7); x.fill(); }
    const fl = plane(1.76, 0.32, basic(fc, { transparent: true, blending: T.AdditiveBlending, depthWrite: false }), W / 2 - 0.09, 0.6, tz, 0, -Math.PI / 2, A.living); void fl;
    box(0.04, 0.03, 1.78, std({ color: '#d8d2c8', roughness: 0.9 }), W / 2 - 0.09, 0.45, tz, A.living); }
  box(0.45, 0.2, 3.6, darkMarble, W / 2 - 0.24, 0.1, tz, A.living);
  const tvSet = new T.Group(); A.living.add(tvSet);
  // boucle kanepe (TV'ye bakar)
  { const sg = new T.Group(); sg.position.set(-1.55, 0, tz); tvSet.add(sg);
    box(0.95, 0.06, 2.9, M.black, 0, 0.03, 0, sg);
    const base = new T.Mesh(pillowGeo(1.02, 0.34, 3.0, 0.3), M.fabric); base.position.y = 0.23; sg.add(base);
    for (const z of [-0.98, 0, 0.98]) {
      const sc = new T.Mesh(pillowGeo(0.74, 0.17, 0.97, 0.65), M.fabric); sc.position.set(0.1, 0.47, z); sg.add(sc);
      const bc = new T.Mesh(pillowGeo(0.26, 0.52, 0.97, 0.7), M.fabric); bc.position.set(-0.36, 0.72, z); bc.rotation.z = 0.12; sg.add(bc);
    }
    for (const z of [-1.56, 1.56]) { const ar = new T.Mesh(pillowGeo(1.02, 0.5, 0.24, 0.55), M.fabric); ar.position.set(0, 0.42, z); sg.add(ar); }
    for (const [z, m] of [[-1.15, velvet], [-0.85, M.pillow1], [1.0, M.pillow2]]) { const tp = new T.Mesh(pillowGeo(0.13, 0.42, 0.42, 0.85), m); tp.position.set(-0.18, 0.72, z); tp.rotation.set(0.1, 0, 0.28); sg.add(tp); }
    const throwM = std({ color: '#b07a52', roughness: 1, normalMap: H.weaveN }); const tw = new T.Mesh(pillowGeo(0.6, 0.04, 0.5, 0.4), throwM); tw.position.set(0.1, 0.57, 1.05); tw.rotation.y = 0.2; sg.add(tw); }
  // konyak deri berjerler
  const armchair = (x, z, ry) => {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; tvSet.add(g);
    const s1 = new T.Mesh(pillowGeo(0.78, 0.22, 0.74, 0.5), leather); s1.position.y = 0.38; g.add(s1);
    const b1 = new T.Mesh(pillowGeo(0.78, 0.58, 0.2, 0.55), leather); b1.position.set(0, 0.72, -0.3); b1.rotation.x = -0.12; g.add(b1);
    for (const sx of [-0.4, 0.4]) { const a1 = new T.Mesh(pillowGeo(0.14, 0.36, 0.7, 0.5), leather); a1.position.set(sx, 0.55, 0); g.add(a1); }
    for (const [lx, lz] of [[-0.32, -0.28], [0.32, -0.28], [-0.32, 0.28], [0.32, 0.28]]) cyl(0.018, 0.012, 0.27, M.brass, lx, 0.135, lz, g, 8);
  };
  armchair(0.55, -4.3, -0.5); armchair(0.55, -1.02, -2.64);
  // orta sehpa (yuvarlak traverten) ve üstündekiler
  cyl(0.56, 0.56, 0.07, travM, -0.35, 0.4, tz, tvSet, 48); cyl(0.32, 0.38, 0.36, travM, -0.35, 0.18, tz, tvSet, 40);
  box(0.26, 0.04, 0.2, std({ color: '#2f4d6b' }), -0.45, 0.455, tz - 0.15, tvSet); box(0.24, 0.035, 0.18, std({ color: '#c9b79a' }), -0.44, 0.49, tz - 0.14, tvSet).rotation.y = 0.3;
  { const bw = new T.Mesh(keep(new T.SphereGeometry(0.13, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), std({ color: '#1d1d1f', roughness: 0.3 })); bw.position.set(-0.2, 0.5, tz + 0.18); tvSet.add(bw); }
  // halı
  { const rc = document.createElement('canvas'); rc.width = rc.height = 512; const x = rc.getContext('2d');
    x.fillStyle = '#e8e0d2'; x.fillRect(0, 0, 512, 512); x.strokeStyle = '#c4b49a'; x.lineWidth = 10; x.strokeRect(18, 18, 476, 476);
    x.strokeStyle = 'rgba(150,130,100,.25)'; x.lineWidth = 1; for (let i = 0; i < 512; i += 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke(); }
    plane(3.4, 4.0, std({ map: keep(canvasTex(rc)), roughness: 1, normalMap: H.weaveN }), -0.3, 0.005, tz, -Math.PI / 2, 0, tvSet); }
  // yan sehpalar + lambalar
  for (const z of [tz - 1.85, tz + 1.85]) {
    cyl(0.22, 0.22, 0.03, travM, -1.6, 0.56, z, tvSet, 32); cyl(0.03, 0.03, 0.55, M.brass, -1.6, 0.28, z, tvSet, 10); cyl(0.16, 0.16, 0.02, M.brass, -1.6, 0.01, z, tvSet, 24);
    cyl(0.07, 0.09, 0.3, std({ color: '#cdbfa8', roughness: 0.4 }), -1.6, 0.73, z, tvSet, 20);
    const sh = new T.Mesh(keep(new T.CylinderGeometry(0.14, 0.19, 0.24, 28, 1, true)), std({ color: '#f3ead8', emissive: '#8a6a3a', emissiveIntensity: 0.8, side: T.DoubleSide })); sh.position.set(-1.6, 1.0, z); tvSet.add(sh);
  }
  tvSet.traverse(o => { o.userData.fixed = true; });
  plant(-2.15, -4.65, 1.3, A.living); plant(2.05, -4.6, 1.15, A.living);
  // perdeler
  const linen = std({ color: '#eee7da', roughness: 1, normalMap: H.weaveN });
  void linen;
  curtains('z', Z0, WS[0], WS[1], CH, A.living, 1);
  curtains('x', X0, WL[0], WL[1], CH, A.living, 1);
  { const L = new T.PointLight('#ffe2bf', 55 * PH.lamps, 0, 1.6); L.position.set(-0.3, 3.0, tz); L.userData.fixed = true; A.living.add(L); }
  // ---- genişleyen batı yarısı: ikinci oturma grubu (karşılıklı kanepe + berjerler), okuma köşesi; son ölçülerle ----
  { const WP = makeWarp(W), g = new T.Group(); A.living.add(g);
    const xw = WP.wx(X0), cx = (xw + (-2.4)) / 2, cz = -2.95;
    const sofa = (x, z, len, ry, mat = M.fabric) => {
      const sg = new T.Group(); sg.position.set(x, 0, z); sg.rotation.y = ry; g.add(sg);
      box(0.95, 0.06, len - 0.1, M.black, 0, 0.03, 0, sg);
      const base = new T.Mesh(pillowGeo(1.0, 0.34, len, 0.3), mat); base.position.y = 0.23; sg.add(base);
      const n = Math.max(2, Math.round(len / 0.95));
      for (let i = 0; i < n; i++) { const z2 = -len / 2 + (i + 0.5) * len / n;
        const sc = new T.Mesh(pillowGeo(0.74, 0.17, len / n - 0.03, 0.65), mat); sc.position.set(0.1, 0.47, z2); sg.add(sc);
        const bc = new T.Mesh(pillowGeo(0.26, 0.52, len / n - 0.03, 0.7), mat); bc.position.set(-0.36, 0.72, z2); bc.rotation.z = 0.12; sg.add(bc); }
      for (const z2 of [-len / 2 - 0.1, len / 2 + 0.1]) { const ar = new T.Mesh(pillowGeo(1.0, 0.5, 0.22, 0.55), mat); ar.position.set(0, 0.42, z2); sg.add(ar); }
      return sg;
    };
    const chair = (x, z, ry, mat = leather) => {
      const c = new T.Group(); c.position.set(x, 0, z); c.rotation.y = ry; g.add(c);
      const s1 = new T.Mesh(pillowGeo(0.78, 0.22, 0.74, 0.5), mat); s1.position.y = 0.38; c.add(s1);
      const b1 = new T.Mesh(pillowGeo(0.78, 0.58, 0.2, 0.55), mat); b1.position.set(0, 0.72, -0.3); b1.rotation.x = -0.12; c.add(b1);
      for (const sx of [-0.4, 0.4]) { const a1 = new T.Mesh(pillowGeo(0.14, 0.36, 0.7, 0.5), mat); a1.position.set(sx, 0.55, 0); c.add(a1); }
      for (const [lx, lz] of [[-0.32, -0.28], [0.32, -0.28], [-0.32, 0.28], [0.32, 0.28]]) cyl(0.018, 0.012, 0.27, M.brass, lx, 0.135, lz, c, 8);
    };
    const sage = std({ color: '#9aa88f', roughness: 0.95, normalMap: H.weaveN, normalScale: new T.Vector2(0.4, 0.4) });
    // halı
    { const rc = document.createElement('canvas'); rc.width = rc.height = 512; const x = rc.getContext('2d');
      x.fillStyle = '#d9cbb3'; x.fillRect(0, 0, 512, 512); x.strokeStyle = '#a88f6c'; x.lineWidth = 12; x.strokeRect(22, 22, 468, 468);
      x.strokeStyle = 'rgba(120,95,70,.3)'; x.lineWidth = 3; for (let i = 60; i < 460; i += 40) { x.beginPath(); x.moveTo(60, i); x.lineTo(452, i); x.stroke(); }
      plane(3.6, 3.4, std({ map: keep(canvasTex(rc)), roughness: 1, normalMap: H.weaveN }), cx, 0.006, cz, -Math.PI / 2, 0, g); }
    // pencere önünde uzun kanepe (doğuya bakar) + karşısında adaçayı yeşili ikinci kanepe
    sofa(xw + 0.62, cz, 2.9, 0);
    sofa(cx + 1.7, cz, 2.3, Math.PI, sage);
    for (const [x, z, mm] of [[xw + 0.42, cz - 0.9, M.pillow2], [xw + 0.42, cz + 0.95, M.pillow1], [cx + 1.92, cz + 0.6, velvet]]) { const tp = new T.Mesh(pillowGeo(0.13, 0.42, 0.42, 0.85), mm); tp.position.set(x, 0.72, z); tp.rotation.z = x < cx ? 0.28 : -0.28; g.add(tp); }
    // dikdörtgen mermer sehpa + kitaplar + vazo
    box(1.3, 0.06, 0.72, marbleTopM, cx, 0.42, cz, g); for (const [dx, dz] of [[-0.55, -0.26], [0.55, -0.26], [-0.55, 0.26], [0.55, 0.26]]) box(0.04, 0.39, 0.04, M.brass, cx + dx, 0.195, cz + dz, g);
    box(0.26, 0.05, 0.2, std({ color: '#7a3a4a' }), cx - 0.3, 0.475, cz + 0.1, g); cyl(0.07, 0.05, 0.22, std({ color: '#e9e3d8', roughness: 0.25 }), cx + 0.35, 0.56, cz - 0.1, g, 18);
    // iki baş tarafta berjer
    chair(cx, cz - 1.95, 0); chair(cx, cz + 1.95, Math.PI);
    // köşelerde ayaklı lambalar
    for (const z of [cz - 1.7, cz + 1.7]) { cyl(0.14, 0.16, 0.03, M.brass, xw + 0.35, 0.015, z, g, 18); cyl(0.012, 0.012, 1.55, M.brass, xw + 0.35, 0.8, z, g, 8);
      const sh = new T.Mesh(keep(new T.CylinderGeometry(0.15, 0.2, 0.25, 26, 1, true)), std({ color: '#f3ead8', emissive: '#8a6a3a', emissiveIntensity: 0.8, side: T.DoubleSide })); sh.position.set(xw + 0.35, 1.62, z); g.add(sh); }
    // okuma köşesi: güney camının önünde iki şezlong koltuk + yuvarlak sehpa (manzaraya bakar)
    const rz = WP.wz(Z0) + 0.75;
    for (const x of [cx - 0.8, cx + 0.8]) chair(x, rz, Math.PI + (x < cx ? 0.25 : -0.25), std({ color: '#efe8dc', roughness: 1, normalMap: H.weaveN }));
    cyl(0.25, 0.25, 0.03, travM, cx, 0.5, rz - 0.05, g, 28); cyl(0.04, 0.12, 0.48, M.brass, cx, 0.24, rz - 0.05, g, 12);
    // kuzeybatı köşe: uzun alçak kitaplık + plak çalar
    { const kx = xw + 0.24, kz0 = -1.15, kz1 = -0.75; void kz0; void kz1; }
    plant(xw + 0.4, WP.wz(Z0) + 0.4, 1.4, g); plant(-2.2, -0.95, 1.1, g);
    const L = new T.PointLight('#ffe2bf', 45 * PH.lamps, 0, 1.6); L.position.set(cx, 3.0, cz); g.add(L);
    g.traverse(o => { o.userData.fixed = true; });
  }

  // ---- yemek alanı ----
  { const dg = new T.Group(); dg.position.set(0.05, 0, 0.5); A.dining.add(dg);
    box(2.6, 0.05, 1.05, marbleTopM, 0, 0.75, 0, dg);
    for (const sx of [-0.85, 0.85]) { box(0.14, 0.72, 0.72, walnutM, sx, 0.36, 0, dg); box(0.3, 0.03, 0.8, M.brass, sx, 0.015, 0, dg); }
    const chair = (x, z, ry) => {
      const c = new T.Group(); c.position.set(x, 0, z); c.rotation.y = ry; dg.add(c);
      const se = new T.Mesh(pillowGeo(0.48, 0.11, 0.46, 0.6), velvet); se.position.y = 0.47; c.add(se);
      const bk = new T.Mesh(pillowGeo(0.48, 0.52, 0.1, 0.6), velvet); bk.position.set(0, 0.78, -0.21); bk.rotation.x = -0.1; c.add(bk);
      for (const [lx, lz] of [[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]]) cyl(0.013, 0.01, 0.42, M.brass, lx, 0.21, lz, c, 8);
    };
    for (const x of [-0.85, 0, 0.85]) { chair(x, -0.6, 0); chair(x, 0.6, Math.PI); }
    chair(-1.38, 0, Math.PI / 2); chair(1.38, 0, -Math.PI / 2);
    for (const sx of [-0.45, 0.45]) { cyl(0.04, 0.05, 0.03, M.brass, sx, 0.79, 0, dg, 14); cyl(0.014, 0.014, 0.22, std({ color: '#f7f1e4' }), sx, 0.91, 0, dg, 10); }
    cyl(0.12, 0.08, 0.16, std({ color: '#e9e3d8', roughness: 0.3 }), 0, 0.855, 0, dg, 20);
    for (let i = 0; i < 6; i++) { const lf = new T.Mesh(keep(new T.SphereGeometry(0.06, 10, 8)), M.green); lf.scale.set(1.5, 0.6, 1); lf.position.set(Math.cos(i) * 0.12, 0.96 + (i % 2) * 0.04, Math.sin(i) * 0.1); dg.add(lf); }
    // doğrusal pirinç avize
    box(1.9, 0.03, 0.05, M.brass, 0, 2.6, 0, dg);
    for (const sx of [-0.8, 0.8]) cyl(0.004, 0.004, CH - 2.6, M.brass, sx, (CH + 2.6) / 2, 0, dg, 4);
    for (let i = 0; i < 8; i++) { const gb = new T.Mesh(keep(new T.SphereGeometry(0.07, 16, 10)), glowM); gb.position.set(-0.84 + i * 0.24, 2.5, 0); dg.add(gb); }
    const L = new T.PointLight('#ffdfb5', 40 * PH.lamps, 0, 1.6); L.position.set(0, 2.3, 0); dg.add(L);
  }
  // büfe + büyük tablo (batı duvarı)
  { const sx = X0 + 0.23; box(0.42, 0.74, 2.1, walnutM, sx, 0.45, 0.5, A.dining); box(0.44, 0.03, 2.12, marbleTopM, sx, 0.835, 0.5, A.dining);
    for (const z of [-0.2, 0.5, 1.2]) box(0.01, 0.5, 0.012, M.brass, sx + 0.215, 0.45, z, A.dining);
    cyl(0.08, 0.1, 0.36, std({ color: '#b5643c', roughness: 0.4 }), sx, 1.03, -0.15, A.dining, 20); cyl(0.06, 0.06, 0.24, std({ color: '#2f3a40', roughness: 0.2 }), sx, 0.97, 0.05, A.dining, 16);
    const ac = document.createElement('canvas'); ac.width = 600; ac.height = 420; const x = ac.getContext('2d');
    x.fillStyle = '#e9dfcf'; x.fillRect(0, 0, 600, 420);
    for (const [c, px, py, r] of [['#c98f6e', 200, 220, 140], ['#6e7c66', 380, 170, 110], ['#2f3a40', 330, 290, 70], ['#d9b26a', 150, 120, 50]]) { x.fillStyle = c; x.globalAlpha = 0.85; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); }
    x.globalAlpha = 1;
    plane(1.6, 1.12, std({ map: keep(canvasTex(ac)), roughness: 0.85 }), X0 + 0.025, 1.95, 0.5, 0, Math.PI / 2, A.dining);
    box(0.03, 1.18, 1.66, M.brass, X0 + 0.012, 1.95, 0.5, A.dining); }

  // ---- mutfak ----
  // batı duvarında boy dolapları: buzdolabı, fırın kolonu, şarap dolabı
  { const g = A.kitchen, d = 0.62, cx = X0 + d / 2, colH = 2.5;
    box(d, colH, 1.2, lacquer, cx, colH / 2, 2.35, g); box(0.004, colH - 0.1, 0.004, std({ color: '#cfc7b8' }), X0 + d + 0.001, colH / 2, 2.35, g);
    for (const z of [2.3, 2.4]) cyl(0.012, 0.012, 1.2, M.brass, X0 + d + 0.03, 1.25, z, g, 8);
    box(d, colH, 0.6, lacquer, cx, colH / 2, 3.25, g);
    for (const y of [0.95, 1.55]) { box(0.02, 0.5, 0.54, blackGlass, X0 + d + 0.005, y, 3.25, g); box(0.025, 0.02, 0.4, M.brass, X0 + d + 0.02, y + 0.2, 3.25, g); }
    box(d, colH, 0.6, std({ color: '#141416', roughness: 0.4 }), cx, colH / 2, 3.85, g);
    const btlM = [std({ color: '#3b1018', roughness: 0.2 }), std({ color: '#1c2e1c', roughness: 0.2 })];
    for (let r = 0; r < 9; r++) for (let k = 0; k < 3; k++) { const b = new T.Mesh(keep(new T.CircleGeometry(0.035, 12)), btlM[(r + k) % 2]); b.position.set(X0 + d + 0.002, 0.3 + r * 0.22, 3.68 + k * 0.17); b.rotation.y = Math.PI / 2; g.add(b); }
    box(0.01, colH - 0.2, 0.52, glassM, X0 + d + 0.01, colH / 2, 3.85, g); box(0.012, 0.012, 0.5, ledM, X0 + d + 0.006, colH - 0.12, 3.85, g);
    box(d, colH, 0.25, lacquer, cx, colH / 2, 4.28, g);
    box(d, CH - colH, 2.65, lacquer, cx, colH + (CH - colH) / 2, 3.07, g);
  }
  // kuzey tezgâhı: ocak + davlumbaz, pencere altında evye
  { const g = A.kitchen, cx0 = X0 + 0.62, cx1 = 1.1, cz = Z1 - 0.31, mx = (cx0 + cx1) / 2, w = cx1 - cx0;
    box(w, 0.8, 0.6, lacquer, mx, 0.5, cz, g); box(w, 0.1, 0.55, std({ color: '#1b1b1c' }), mx, 0.05, cz + 0.02, g);
    for (let i = 0; i < 5; i++) box(0.3, 0.012, 0.012, M.brass, cx0 + 0.3 + i * (w - 0.6) / 4, 0.82, cz - 0.31, g);
    box(w + 0.02, 0.04, 0.64, marbleTopM, mx, 0.92, cz - 0.01, g);
    box(0.78, 0.008, 0.5, blackGlass, -1.0, 0.944, cz, g);
    for (const [bx, bz, r] of [[-1.2, cz - 0.1, 0.09], [-0.8, cz - 0.1, 0.07], [-1.2, cz + 0.12, 0.07], [-0.8, cz + 0.12, 0.09]]) { const rr = new T.Mesh(keep(new T.TorusGeometry(r, 0.004, 4, 24)), std({ color: '#55575c' })); rr.rotation.x = Math.PI / 2; rr.position.set(bx, 0.95, bz); g.add(rr); }
    box(0.92, 1.15, 0.52, M.plaster, -1.0, CH - 0.575, Z1 - 0.26, g); box(0.94, 0.07, 0.54, M.brass, -1.0, CH - 1.12, Z1 - 0.26, g);
    box(0.68, 0.01, 0.4, std({ color: '#2a2a2c', metalness: 0.7, roughness: 0.3 }), 0.2, 0.942, cz, g);
    cyl(0.014, 0.014, 0.38, M.brass, 0.2, 1.13, Z1 - 0.1, g, 10);
    { const nk = new T.Mesh(keep(new T.TorusGeometry(0.09, 0.012, 8, 20, Math.PI)), M.brass); nk.position.set(0.2, 1.32, Z1 - 0.19); nk.rotation.y = Math.PI / 2; g.add(nk); }
    // mermer duvar kaplaması (pencere ve davlumbaz çevresi)
    const sp = (x0, x1, y0, y1) => box(x1 - x0, y1 - y0, 0.02, marbleTopM, (x0 + x1) / 2, (y0 + y1) / 2, Z1 - 0.011, g);
    sp(cx0, NW[0], 0.94, CH - 1.15); sp(NW[0], NW[1], 0.94, NW[2]); sp(NW[1], cx1, 0.94, CH);
    box(1.3, 0.04, 0.24, walnutM, 0.2, 2.75, Z1 - 0.12, g); // pencere üstü raf
    for (let i = 0; i < 5; i++) cyl(0.04, 0.04, 0.12 + (i % 2) * 0.06, std({ color: ['#e9e3d8', '#c9b79a', '#2f3a40'][i % 3], roughness: 0.3 }), -0.25 + i * 0.22, 2.83 + (i % 2) * 0.03, Z1 - 0.12, g, 14);
  }
  // ada: ceviz oluklu gövde, şelale mermer üst, 4 deri tabure, 3 cam sarkıt
  { const WPk = makeWarp(W), ig = new T.Group(); ig.position.set(WPk.wx(0.0), 0, WPk.wz(2.95)); A.kitchen.add(ig);
    box(2.7, 0.86, 0.95, walnutM, 0, 0.45, 0, ig);
    const fl = new T.InstancedMesh(keep(new T.CylinderGeometry(0.022, 0.022, 0.8, 8)), walnutM, 52), m4 = new T.Matrix4();
    for (let i = 0; i < 52; i++) { m4.makeTranslation(-1.3 + (i % 26) * 0.104, 0.46, i < 26 ? -0.48 : 0.48); fl.setMatrixAt(i, m4); }
    ig.add(fl);
    box(2.9, 0.06, 1.1, marbleTopM, 0, 0.92, 0, ig);
    for (const sx of [-1.42, 1.42]) box(0.06, 0.92, 1.1, marbleTopM, sx, 0.46, 0, ig);
    for (const x of [-0.95, -0.32, 0.32, 0.95]) {
      const st = new T.Group(); st.position.set(x, 0, -0.66); ig.add(st);
      const se = new T.Mesh(pillowGeo(0.4, 0.08, 0.38, 0.6), leather); se.position.y = 0.7; st.add(se);
      const bk = new T.Mesh(pillowGeo(0.38, 0.2, 0.06, 0.5), leather); bk.position.set(0, 0.86, -0.17); st.add(bk);
      for (const [lx, lz] of [[-0.15, -0.14], [0.15, -0.14], [-0.15, 0.14], [0.15, 0.14]]) cyl(0.011, 0.011, 0.66, M.brass, lx, 0.33, lz, st, 6);
      const fr = new T.Mesh(keep(new T.TorusGeometry(0.2, 0.008, 6, 24)), M.brass); fr.rotation.x = Math.PI / 2; fr.position.y = 0.25; st.add(fr);
    }
    const bowl = new T.Mesh(keep(new T.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), walnutM); bowl.position.set(-0.6, 1.08, 0.05); ig.add(bowl);
    for (const [fx, fz, c] of [[-0.66, 0.02, '#e3832a'], [-0.55, 0.1, '#d9b23a'], [-0.6, -0.06, '#8fb04a'], [-0.52, -0.02, '#e3832a']]) { const fr = new T.Mesh(keep(new T.SphereGeometry(0.045, 12, 8)), std({ color: c, roughness: 0.6 })); fr.position.set(fx, 1.0, fz); ig.add(fr); }
    cyl(0.07, 0.05, 0.3, std({ color: '#f2efe9', roughness: 0.25 }), 0.55, 1.1, 0.1, ig, 18);
    for (let i = 0; i < 8; i++) { const fl2 = new T.Mesh(keep(new T.SphereGeometry(0.045, 8, 6)), std({ color: i % 2 ? '#f3efe4' : '#e7c9b8', roughness: 0.8 })); fl2.position.set(0.55 + Math.cos(i) * 0.09, 1.32 + (i % 3) * 0.05, 0.1 + Math.sin(i) * 0.09); ig.add(fl2); }
    for (const x of [-0.95, 0, 0.95]) {
      cyl(0.005, 0.005, CH - 2.45, M.brass, x, (CH + 2.45) / 2, 0, ig, 4); cyl(0.05, 0.05, 0.04, M.brass, x, 2.47, 0, ig, 14);
      const gb = new T.Mesh(keep(new T.SphereGeometry(0.15, 24, 16)), glowM); gb.position.set(x, 2.3, 0); ig.add(gb);
    }
    const L = new T.PointLight('#ffe0b8', 45 * PH.lamps, 0, 1.6); L.position.set(0, 2.1, 0); ig.add(L);
    ig.traverse(o => { o.userData.fixed = true; });
    // kahvaltı köşesi (mutfağın genişleyen batı yarısı): köşe bank + yuvarlak masa + iki sandalye + sarkıt
    { const bg = new T.Group(); A.kitchen.add(bg);
      // yuvarlak masa + dört kadife sandalye (dolap sırasının önünde, ortada)
      const tx = WPk.wx(X0) + 2.05, tzz = WPk.wz(Z1) - 1.15;
      cyl(0.6, 0.6, 0.04, marbleTopM, tx, 0.75, tzz, bg, 40); cyl(0.06, 0.28, 0.73, M.black, tx, 0.365, tzz, bg, 16);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, c = new T.Group(); c.position.set(tx + Math.sin(a) * 0.78, 0, tzz + Math.cos(a) * 0.78); c.rotation.y = a + Math.PI; bg.add(c);
        const se = new T.Mesh(pillowGeo(0.46, 0.1, 0.44, 0.6), velvet); se.position.y = 0.47; c.add(se);
        const bk = new T.Mesh(pillowGeo(0.46, 0.45, 0.09, 0.6), velvet); bk.position.set(0, 0.75, -0.2); c.add(bk);
        for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) cyl(0.012, 0.01, 0.42, M.brass, lx, 0.21, lz, c, 8); }
      const bx = tx - 0.5, bz = tzz - 0.15;
      cyl(0.09, 0.07, 0.14, std({ color: '#e9e3d8', roughness: 0.3 }), bx + 0.5, 0.84, bz + 0.15, bg, 16);
      cyl(0.004, 0.004, CH - 1.9, M.brass, bx + 0.5, (CH + 1.9) / 2, bz + 0.15, bg, 4);
      const gb = new T.Mesh(keep(new T.SphereGeometry(0.2, 24, 16)), glowM); gb.position.set(bx + 0.5, 1.75, bz + 0.15); bg.add(gb);
      const L2 = new T.PointLight('#ffe0b8', 22 * PH.lamps, 0, 1.6); L2.position.set(bx + 0.5, 1.6, bz + 0.15); bg.add(L2);
      bg.traverse(o => { o.userData.fixed = true; });
    }
  }
  // kahve köşesi (doğu nişi)
  { const g = A.kitchen, cx = XB - 0.31; box(0.6, 0.86, 1.3, lacquer, cx, 0.47, 4.3, g); box(0.64, 0.04, 1.34, marbleTopM, cx - 0.01, 0.92, 4.3, g);
    box(0.32, 0.38, 0.36, chrome, cx, 1.13, 4.05, g); box(0.2, 0.05, 0.12, M.black, cx - 0.12, 1.0, 4.05, g);
    box(0.14, 0.3, 0.14, M.black, cx, 1.09, 4.5, g);
    for (let i = 0; i < 4; i++) cyl(0.035, 0.03, 0.08, porcelain, cx - 0.12, 0.98, 4.62 + i * 0.09, g, 14);
    for (const y of [1.55, 1.95]) { box(0.3, 0.035, 1.3, walnutM, XB - 0.15, y, 4.3, g); for (let i = 0; i < 4; i++) cyl(0.05, 0.05, 0.18, glassM, XB - 0.15, y + 0.11, 3.85 + i * 0.3, g, 14); }
    box(0.6, 2.5, 0.6, lacquer, XA + 0.31, 1.25, Z1 - 0.31, g); }

  // ---- teras (mutfaktan çıkılır): tik güverte, cam korkuluk, pergole altında lounge + ateş masası, açık yemek alanı, ızgara ----
  const TZ0 = Z1 + WT, TZ1 = 9.6, TX0 = X0 - WT, TX1 = XB + WT, tg = A.terrace;
  uvPlane(TX1 - TX0, TZ1 - TZ0, teak, (TX0 + TX1) / 2, 0.004, (TZ0 + TZ1) / 2, -Math.PI / 2, 0, tg, 1.2);
  box(TX1 - TX0, 0.45, TZ1 - TZ0, concrete, (TX0 + TX1) / 2, -0.225, (TZ0 + TZ1) / 2, tg);
  // fransız kapı (dışa açık iki cam kanat)
  { const lfA = glassLeaf(0.54, ND[3] - 0.02); lfA.position.set(ND[0] + 0.01, 0, Z1 + WT); lfA.rotation.y = -Math.PI / 2 + 0.1; tg.add(lfA);
    const lfB = glassLeaf(0.54, ND[3] - 0.02); lfB.position.set(ND[1] - 0.01, 0, Z1 + WT); lfB.rotation.y = -Math.PI / 2 - 0.1; lfB.scale.x = -1; tg.add(lfB);
    casing(tg, [[0.07, ND[3] + 0.05, 0.16, ND[0] - 0.03, (ND[3] + 0.05) / 2, Z1 + WT / 2], [0.07, ND[3] + 0.05, 0.16, ND[1] + 0.03, (ND[3] + 0.05) / 2, Z1 + WT / 2], [ND[1] - ND[0] + 0.12, 0.06, 0.16, (ND[0] + ND[1]) / 2, ND[3] + 0.03, Z1 + WT / 2]]); }
  // cam korkuluk + merdiven
  const rail = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), ang = -Math.atan2(z1 - z0, x1 - x0); const gp = box(len, 1.0, 0.015, glassM, (x0 + x1) / 2, 0.5, (z0 + z1) / 2, tg); gp.rotation.y = ang; const hr = box(len, 0.04, 0.06, bronze, (x0 + x1) / 2, 1.02, (z0 + z1) / 2, tg); hr.rotation.y = ang; gp.userData.arch = hr.userData.arch = true; };
  rail(TX0, TZ1, 0.3, TZ1); rail(1.7, TZ1, TX1, TZ1); rail(TX0, TZ0 + 0.2, TX0, TZ1); rail(TX1, TZ0 + 0.2, TX1, TZ1);
  for (let i = 0; i < 3; i++) box(1.4, 0.15, 0.32, concrete, 1.0, -0.075 - i * 0.15, TZ1 + 0.16 + i * 0.32, tg);
  // pergole + sarmaşık
  { const px0 = TX0 + 0.15, px1 = 1.05, pz0 = TZ0 + 0.5, pz1 = TZ1 - 0.25, ph = 2.75, wood = teak;
    for (const [x, z] of [[px0, pz1], [px1, pz1], [px1, pz0]]) box(0.12, ph, 0.12, wood, x, ph / 2, z, tg);
    for (const x of [px0, px1]) box(0.08, 0.2, pz1 - pz0 + 0.5, wood, x, ph + 0.1, (pz0 + pz1) / 2, tg);
    for (let z = pz0 - 0.1; z <= pz1 + 0.1; z += 0.38) box(px1 - px0 + 0.4, 0.14, 0.05, wood, (px0 + px1) / 2, ph + 0.27, z, tg);
    const leafGeo = keep(new T.CircleGeometry(0.06, 6)); const lm = std({ color: '#ffffff', roughness: 0.7, side: T.DoubleSide });
    const n = 320, iv = new T.InstancedMesh(leafGeo, lm, n), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3(1, 1, 1), m4 = new T.Matrix4();
    let sd = 3; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const greens = ['#4f7d45', '#5f8f4f', '#3f6b3a', '#6f9a58'];
    for (let i = 0; i < n; i++) {
      const hang = i < 60; const x = px0 + rnd() * (px1 - px0), z = pz0 + rnd() * (pz1 - pz0);
      v.set(hang ? (rnd() < 0.5 ? px0 : px1) + (rnd() - 0.5) * 0.1 : x, hang ? ph - rnd() * 1.4 : ph + 0.36 + rnd() * 0.06, hang ? pz0 + rnd() * (pz1 - pz0) : z);
      e.set(-Math.PI / 2 + (rnd() - 0.5) * 1.2, rnd() * 6.28, 0); q.setFromEuler(e); const k = 0.7 + rnd() * 0.8; sc.set(k, k, k);
      m4.compose(v, q, sc); iv.setMatrixAt(i, m4); iv.setColorAt(i, new T.Color(greens[i % 4]));
    }
    tg.add(iv);
    // U lounge: tik iskelet + krem minderler, ateş masası, dış mekân halısı
    const lounge = (x, z, w, d, ry) => {
      const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; tg.add(g);
      box(w, 0.3, d, wood, 0, 0.15, 0, g);
      const se = new T.Mesh(pillowGeo(w - 0.06, 0.15, d - 0.1, 0.6), cushionM); se.position.y = 0.37; g.add(se);
      const nb = Math.max(1, Math.round(w / 0.8));
      for (let i = 0; i < nb; i++) { const bc = new T.Mesh(pillowGeo(w / nb - 0.04, 0.45, 0.18, 0.7), cushionM); bc.position.set(-w / 2 + (i + 0.5) * w / nb, 0.66, -d / 2 + 0.12); bc.rotation.x = -0.15; g.add(bc); }
      return g;
    };
    lounge(TX0 + 0.6, 7.25, 2.5, 0.85, Math.PI / 2);
    lounge(-0.85, TZ1 - 0.6, 2.2, 0.85, Math.PI);
    for (const [x, z, m] of [[TX0 + 0.55, 6.6, M.pillow1], [TX0 + 0.55, 7.9, M.pillow2], [-0.3, TZ1 - 0.55, velvet]]) { const tp = new T.Mesh(pillowGeo(0.4, 0.38, 0.13, 0.85), m); tp.position.set(x, 0.66, z); tp.rotation.y = x < -2 ? Math.PI / 2 : 0; tg.add(tp); }
    box(1.2, 0.36, 0.75, concrete, -0.75, 0.18, 7.35, tg);
    box(0.7, 0.03, 0.25, std({ color: '#2a2622', roughness: 0.9 }), -0.75, 0.375, 7.35, tg);
    const fc = document.createElement('canvas'); fc.width = 256; fc.height = 128; const x = fc.getContext('2d');
    for (let i = 0; i < 14; i++) { const px = 20 + i * 16, ht = 50 + Math.sin(i * 1.9) * 25; const g = x.createRadialGradient(px, 124, 2, px, 124 - ht * 0.4, ht); g.addColorStop(0, 'rgba(255,240,180,1)'); g.addColorStop(0.4, 'rgba(255,140,30,.9)'); g.addColorStop(1, 'rgba(150,30,0,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(px, 124 - ht * 0.45, 10, ht * 0.55, 0, 0, 7); x.fill(); }
    const fm = basic(fc, { transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    for (const ry of [0, Math.PI / 2]) plane(0.66, 0.3, fm, -0.75, 0.53, 7.35, 0, ry, tg);
    const rc = document.createElement('canvas'); rc.width = rc.height = 256; const rx = rc.getContext('2d'); rx.fillStyle = '#5b5a57'; rx.fillRect(0, 0, 256, 256); rx.strokeStyle = '#7a7873'; rx.lineWidth = 6; for (let i = -256; i < 256; i += 24) { rx.beginPath(); rx.moveTo(i, 0); rx.lineTo(i + 256, 256); rx.stroke(); }
    plane(2.6, 2.9, std({ map: keep(canvasTex(rc)), roughness: 1 }), -0.85, 0.008, 7.4, -Math.PI / 2, 0, tg);
    const L = new T.PointLight('#ffb070', 22 * PH.lamps, 0, 1.8); L.position.set(-0.75, 0.9, 7.35); tg.add(L);
  }
  // açık yemek: tik masa + 6 sandalye, ışık zinciri
  { const g = new T.Group(); g.position.set(3.15, 0, 7.35); tg.add(g);
    box(1.9, 0.05, 0.95, teak, 0, 0.74, 0, g); for (const [lx, lz] of [[-0.85, -0.4], [0.85, -0.4], [-0.85, 0.4], [0.85, 0.4]]) box(0.07, 0.72, 0.07, teak, lx, 0.36, lz, g);
    const ch = (x, z, ry) => { const c = new T.Group(); c.position.set(x, 0, z); c.rotation.y = ry; g.add(c); box(0.5, 0.04, 0.48, teak, 0, 0.44, 0, c); const cu = new T.Mesh(pillowGeo(0.46, 0.07, 0.44, 0.6), cushionM); cu.position.y = 0.5; c.add(cu); box(0.5, 0.42, 0.04, teak, 0, 0.7, -0.22, c); for (const [lx, lz] of [[-0.22, -0.21], [0.22, -0.21], [-0.22, 0.21], [0.22, 0.21]]) box(0.04, 0.44, 0.04, teak, lx, 0.22, lz, c); };
    for (const x of [-0.65, 0, 0.65]) { ch(x, -0.6, 0); ch(x, 0.6, Math.PI); }
    cyl(0.09, 0.07, 0.2, concrete, 0, 0.86, 0, g, 16);
    for (const sx of [-0.45, 0.45]) { cyl(0.06, 0.06, 0.18, M.black, sx, 0.86, 0, g, 6); const c2 = new T.Mesh(keep(new T.SphereGeometry(0.035, 10, 8)), glowM); c2.position.set(sx, 0.86, 0); g.add(c2); }
    // ışık zinciri: evden direklere
    for (const px of [-1.25, 1.45]) { cyl(0.03, 0.03, 2.9, M.black, px, 1.45, TZ1 - 0.15 - 7.35, g, 8); }
    const bulbG = keep(new T.SphereGeometry(0.03, 8, 6));
    for (const [ax, bx] of [[-1.3, -1.25], [0, 0.1], [1.3, 1.45]]) {
      for (let i = 0; i <= 14; i++) { const t = i / 14, x = ax + (bx - ax) * t, z = (Z1 + WT - 7.35) + t * (TZ1 - 0.15 - (Z1 + WT)), y = 2.95 - Math.sin(t * Math.PI) * 0.45; const b = new T.Mesh(bulbG, glowM); b.position.set(x, y, z); g.add(b); }
    }
    const L = new T.PointLight('#ffd49a', 26 * PH.lamps, 0, 1.6); L.position.set(0, 2.4, 0); g.add(L);
  }
  // ızgara istasyonu + lavanta + zeytin
  { box(0.62, 0.88, 1.5, concrete, TX1 - 0.4, 0.44, 5.95 + 0.25, tg); box(0.66, 0.04, 1.54, darkMarble, TX1 - 0.4, 0.9, 6.2, tg);
    box(0.5, 0.06, 0.7, std({ color: '#1a1a1a', metalness: 0.7, roughness: 0.35 }), TX1 - 0.4, 0.95, 6.0, tg);
    const lid = box(0.5, 0.22, 0.04, std({ color: '#2a2a2a', metalness: 0.8, roughness: 0.3 }), TX1 - 0.4, 1.08, 5.66, tg); lid.rotation.x = 0.4;
    const trough = box(0.4, 0.4, 2.2, concrete, TX1 - 0.3, 0.2, 8.3, tg); void trough;
    const lv = new T.InstancedMesh(keep(new T.SphereGeometry(0.05, 6, 5)), std({ color: '#ffffff', roughness: 0.8 }), 90), m4 = new T.Matrix4();
    for (let i = 0; i < 90; i++) { const y = 0.45 + (i % 3) * 0.06; m4.makeTranslation(TX1 - 0.3 + Math.sin(i * 7) * 0.13, y, 7.3 + (i / 90) * 2.0); lv.setMatrixAt(i, m4); lv.setColorAt(i, new T.Color(i % 3 ? '#8a6bb0' : '#6f8a5a')); }
    tg.add(lv);
    for (const [x, z] of [[2.1, TZ1 - 0.35], [TX0 + 0.35, TZ0 + 0.3]]) { box(0.6, 0.6, 0.6, concrete, x, 0.3, z, tg); const t2 = new T.Group(); t2.position.set(x, 0.6, z); tg.add(t2); cyl(0.03, 0.05, 1.0, M.dark, 0, 0.5, 0, t2, 8); for (let i = 0; i < 8; i++) { const lf = new T.Mesh(keep(new T.IcosahedronGeometry(0.22 + (i % 3) * 0.04, 1)), std({ color: '#7d8f6a', roughness: 0.8 })); lf.position.set(Math.sin(i * 2.1) * 0.25, 1.1 + (i % 4) * 0.12, Math.cos(i * 2.1) * 0.25); lf.scale.y = 0.8; t2.add(lf); } }
    for (const [x, z] of [[-1.9, 9.25], [0.1, 6.0]]) { cyl(0.09, 0.09, 0.4, M.black, x, 0.2, z, tg, 6); const lb = new T.Mesh(keep(new T.SphereGeometry(0.05, 10, 8)), glowM); lb.position.set(x, 0.22, z); tg.add(lb); }
  }
  // dış manzara: çim, ağaçlar, gökyüzü silindiri
  { const gc = document.createElement('canvas'); gc.width = gc.height = 256; const x = gc.getContext('2d'); x.fillStyle = night ? '#1f3324' : '#6f9a4e'; x.fillRect(0, 0, 256, 256);
    let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(${night ? '40,70,45' : rnd() < 0.5 ? '120,160,80' : '80,120,55'},.5)`; x.fillRect(rnd() * 256, rnd() * 256, 2, 2); }
    const gt = keep(canvasTex(gc)); gt.wrapS = gt.wrapT = T.RepeatWrapping; gt.repeat.set(14, 14);
    const lawn = new T.Mesh(keep(new T.CircleGeometry(27, 48)), std({ map: gt, roughness: 1 })); lawn.rotation.x = -Math.PI / 2; lawn.position.set(1.4, -0.46, 2); H.OUT.add(lawn);
    const trunkM = std({ color: '#5a4330', roughness: 0.9 }), crownM = std({ color: night ? '#1d3322' : '#4a7a3e', roughness: 0.85 });
    for (let i = 0; i < 16; i++) { const a = rnd() * 6.283, r = 17 + rnd() * 7, tx = 1.4 + Math.cos(a) * r, tz2 = 2 + Math.sin(a) * r, h = 2.5 + rnd() * 3;
      cyl(0.12, 0.18, h, trunkM, tx, -0.46 + h / 2, tz2, H.OUT, 6); const cr = new T.Mesh(keep(new T.IcosahedronGeometry(1.2 + rnd() * 1.2, 1)), crownM); cr.position.set(tx, -0.46 + h + 0.6, tz2); cr.scale.y = 1.2; H.OUT.add(cr); }
    const st = keep(canvasTex(skyCanvas(PH, 4096, 512, 9, 0.22, true))); st.wrapS = T.RepeatWrapping; st.repeat.set(2, 1); st.anisotropy = 4;
    const sky = new T.Mesh(keep(new T.CylinderGeometry(29, 29, 32, 48, 1, true)), keep(new T.MeshBasicMaterial({ map: st, side: T.BackSide, depthWrite: false, fog: false }))); sky.position.set(1.4, 8, 2); sky.renderOrder = -1; H.OUT.add(sky);
    const cap = new T.Mesh(keep(new T.CircleGeometry(29, 48)), keep(new T.MeshBasicMaterial({ color: PH.sky[0], side: T.DoubleSide }))); cap.rotation.x = Math.PI / 2; cap.position.set(1.4, 23.9, 2); H.OUT.add(cap);
  }
  // güneş (1. ve 2. kat; dış grupta)
  { const sun = new T.DirectionalLight(PH.light, PH.li * 1.5); sun.position.set(5, 12, -9); sun.target.position.set(0, 0, 0);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 }); H.OUT.add(sun); H.OUT.add(sun.target); }

  for (const [k, g] of Object.entries(A)) g.traverse(o => { if (o.isMesh && k !== 'shell') o.userData.spot = k; });
  return f1;
}

// 1. ve 2. katın ortak malzemeleri ve yardımcıları
function kit(H) {
  const { T, M, box, cyl, keep, canvasTex, std, tex, wallX, wallZ, mats, P, pillowGeo } = H;
  const { glassM } = mats, FH = P.UP;
  // ---- malzemeler ----
  const floorM = std({ map: tex(H.planksCanvas(), 1, 1), color: '#f6efe6', roughness: 0.35 });
  const travM = std({ map: tex(marbleCanvas({ base: '#e9e1d3', vein: 'rgba(160,140,115,.45)', seed: 17, tiles: 1 }), 1, 1), roughness: 0.22 });
  const darkMarble = std({ map: tex(marbleCanvas({ base: '#232327', vein: 'rgba(235,235,235,.55)', seed: 51, n: 1024 }), 1, 1), roughness: 0.1 });
  const greenMarble = std({ map: tex(marbleCanvas({ base: '#24423a', vein: 'rgba(225,235,225,.5)', seed: 57, n: 512 }), 1, 1), roughness: 0.12 });
  const lacquer = std({ color: '#ebe5da', roughness: 0.32 });
  const velvet = std({ color: '#6e7c66', roughness: 0.92, normalMap: H.weaveN, normalScale: new T.Vector2(0.3, 0.3) });
  const leather = std({ color: '#8a4f2a', roughness: 0.42 });
  const greenPaint = std({ color: '#2f4a40', roughness: 0.85 });
  const teak = H.woodMat('#9a6b45', 512, 128, false, 61, 0.6);
  const concrete = std({ color: '#b8b2a7', roughness: 0.92 });
  const cushionM = std({ color: '#efe8dc', roughness: 1, normalMap: H.weaveN });
  const bronze = std({ color: '#3a332c', metalness: 0.6, roughness: 0.4 });
  const blackGlass = std({ color: '#0d0e10', metalness: 0.4, roughness: 0.08 });
  const basic = (c, o = {}) => keep(new T.MeshBasicMaterial({ map: keep(canvasTex(c)), ...o }));
  // UV'si metreye göre ölçeklenen düzlem (döşemeler için)
  const uvPlane = (w, h, mat, x, y, z, rx, ry, par, sc = 1.6) => {
    const geo = keep(new T.PlaneGeometry(w, h)), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / sc, uv.getY(i) * h / sc);
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.userData.arch = true; par.add(m); return m;
  };
  // boşluklu duvar: axis 'x' → x = c sabit, a = z ekseni; 'z' → z = c sabit, a = x ekseni. holes: [a0, a1, y0, y1]
  const wallRun = (axis, c, a0, a1, holes, par, mat = M.plaster, h0 = 0, h1 = FH) => {
    const seg = (s0, s1, y0, y1) => { if (s1 - s0 < 0.002 || y1 - y0 < 0.002) return; if (axis === 'x') wallX(c, s0, s1, y0, y1, mat, par); else wallZ(c, s0, s1, y0, y1, mat, par); };
    let cur = a0;
    for (const [s0, s1, y0, y1] of holes.slice().sort((p, q) => p[0] - q[0])) { seg(cur, s0, h0, h1); seg(s0, s1, h0, y0); seg(s0, s1, y1, h1); cur = s1; }
    seg(cur, a1, h0, h1);
  };
  const glazing = (axis, c, s0, s1, y0, y1, par, n = 1) => {
    const n0 = par.children.length; glazing0(axis, c, s0, s1, y0, y1, par, n); par.children.slice(n0).forEach(o => { o.userData.arch = true; });
  };
  const glazing0 = (axis, c, s0, s1, y0, y1, par, n = 1) => {
    const w = s1 - s0, h = y1 - y0, mid = (s0 + s1) / 2, ym = (y0 + y1) / 2;
    if (axis === 'x') {
      box(0.012, h, w, glassM, c, ym, mid, par);
      for (let i = 0; i <= n; i++) box(0.07, h, 0.05, bronze, c, ym, s0 + i * w / n, par);
      box(0.07, 0.05, w, bronze, c, y0 + 0.025, mid, par); box(0.07, 0.05, w, bronze, c, y1 - 0.025, mid, par);
    } else {
      box(w, h, 0.012, glassM, mid, ym, c, par);
      for (let i = 0; i <= n; i++) box(0.05, h, 0.07, bronze, s0 + i * w / n, ym, c, par);
      box(w, 0.05, 0.07, bronze, mid, y0 + 0.025, c, par); box(w, 0.05, 0.07, bronze, mid, y1 - 0.025, c, par);
    }
  };
  const glassLeaf = (w, h) => {
    const g = new T.Group();
    box(w, 0.07, 0.05, bronze, w / 2, 0.035, 0, g); box(w, 0.07, 0.05, bronze, w / 2, h - 0.035, 0, g);
    box(0.07, h, 0.05, bronze, 0.035, h / 2, 0, g); box(0.07, h, 0.05, bronze, w - 0.035, h / 2, 0, g);
    box(w - 0.1, 0.03, 0.03, bronze, w / 2, h * 0.38, 0, g);
    box(w - 0.1, h - 0.1, 0.01, glassM, w / 2, h / 2, 0, g);
    box(0.025, 0.45, 0.03, M.brass, w - 0.12, 1.05, 0.045, g);
    return g;
  };
  const plant = (x, z, s, par, potM = concrete) => {
    const g = new T.Group(); g.position.set(x, 0, z); par.add(g);
    cyl(0.2 * s, 0.16 * s, 0.45 * s, potM, 0, 0.225 * s, 0, g, 20);
    for (let i = 0; i < 9; i++) { const lf = new T.Mesh(keep(new T.SphereGeometry(0.13 * s, 10, 8)), M.green); lf.scale.set(1, 0.45, 1.6); lf.position.set(Math.sin(i * 2.4) * 0.18 * s, (0.7 + (i % 5) * 0.22) * s, Math.cos(i * 2.4) * 0.18 * s); lf.rotation.set(Math.sin(i) * 0.6, i, Math.cos(i) * 0.5); g.add(lf); }
    cyl(0.012 * s, 0.018 * s, 1.1 * s, M.dark, 0, 0.9 * s, 0, g, 6);
    return g;
  };

  // Perde: iki yanda toplanmış kalın keten (kıvrımlı), arada tül, üstte pirinç korniş.
  // axis 'z': cam z = c düzleminde, x boyunca s0..s1; 'x': cam x = c düzleminde, z boyunca. inward: odaya doğru yön (+1 / -1)
  const curtainM = std({ color: '#e9e0d1', roughness: 1, normalMap: H.weaveN, normalScale: new T.Vector2(0.5, 0.5) });
  const sheerM = keep(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false }));
  const curtains = (axis, c, s0, s1, h, par, inward = 1, sheer = true, panelW = 0.5) => {
    const ht = h - 0.1, d0 = c + 0.16 * inward, at = (a, dd) => (axis === 'z' ? [a, dd] : [dd, a]);
    const panel = a0 => {
      const n = 5, fw = panelW / n;
      for (let i = 0; i < n; i++) {
        const f = new T.Mesh(pillowGeo(fw + 0.035, ht, 0.08, 0.55), curtainM), a = a0 + (i + 0.5) * fw, [x, z] = at(a, d0 + ((i % 2) ? 0.03 : -0.01) * inward);
        f.position.set(x, ht / 2 + 0.03, z); if (axis === 'x') f.rotation.y = Math.PI / 2; par.add(f);
      }
    };
    panel(s0 - 0.1); panel(s1 + 0.1 - panelW);
    if (sheer && s1 - s0 > 0.6) { const [x, z] = at((s0 + s1) / 2, c + 0.08 * inward); const sh = axis === 'z' ? box(s1 - s0, ht, 0.01, sheerM, x, ht / 2 + 0.03, z, par) : box(0.01, ht, s1 - s0, sheerM, x, ht / 2 + 0.03, z, par); sh.userData.arch = true; }
    const [rx, rz] = at((s0 + s1) / 2, d0);
    const rod = axis === 'z' ? box(s1 - s0 + 0.5, 0.025, 0.025, M.brass, rx, ht + 0.07, rz, par) : box(0.025, 0.025, s1 - s0 + 0.5, M.brass, rx, ht + 0.07, rz, par); rod.userData.arch = true;
  };
  return { floorM, travM, darkMarble, greenMarble, lacquer, velvet, leather, greenPaint, teak, concrete, cushionM, bronze, blackGlass, basic, uvPlane, wallRun, glazing, glassLeaf, plant, curtains };
}

// ======================= 2. KAT (yatak katı) =======================
// Güneyde ebeveyn odası (yatağın karşısında duvara asılı TV + altında elektrikli şömine), arkasında giyinme odası ve
// ebeveyn banyosu; kuzeyde misafir odası ve ortak banyo; hepsi merdiven holüne açılır. Dış cephe (fac) 1. kattan da görünür.
function buildFloor2(H) {
  const { T, M, box, cyl, keep, canvasTex, pillowGeo, PH, W, CEIL, P, WT, std, plane, wallX, wallZ, leaf, mats, K } = H;
  const { XA, XB, ZF, UP } = P;
  const { marbleTopM, marbleWallM, walnutM, oakM, glassM, porcelain, chrome, mirrorM, ledM, glowM, bathFloorM } = mats;
  const { floorM, darkMarble, lacquer, velvet, leather, bronze, blackGlass, basic, uvPlane, wallRun, glazing, glassLeaf, plant, concrete, curtains, teak, cushionM } = K;
  const f2 = new T.Group(); f2.position.y = 2 * UP;
  const fac = new T.Group(); fac.position.y = 2 * UP;
  const A = {}; for (const k of ['f2hall', 'master', 'dressing', 'ensuite', 'guest', 'bath2', 'shell']) { A[k] = new T.Group(); f2.add(A[k]); }
  const X0 = -W / 2, Z0 = -5, Z1 = 5, CH = CEIL, FH = UP;
  const XD = 0.3, XG = 3.4, ZM = ZF, ZDE = 2.6, ZH = 2.06, XW = XD + WT / 2;
  const taupe = std({ color: '#8c7b6b', roughness: 0.95, normalMap: H.weaveN, normalScale: new T.Vector2(0.35, 0.35) });
  const ivory = std({ color: '#f4efe6', roughness: 1, normalMap: H.weaveN });
  const sheetM = std({ color: '#fbfaf7', roughness: 1 });
  const smoke = std({ color: '#4e443d', roughness: 0.45 });
  const linen = std({ color: '#eee7da', roughness: 1, normalMap: H.weaveN });

  // ---- döşemeler ve tavan ----
  uvPlane(W / 2 - X0, ZM + WT / 2 - Z0, floorM, (X0 + W / 2) / 2, 0.002, (Z0 + ZM + WT / 2) / 2, -Math.PI / 2, 0, A.master);
  uvPlane(XW - X0, ZDE - ZM - WT / 2, floorM, (X0 + XW) / 2, 0.002, (ZM + WT / 2 + ZDE) / 2, -Math.PI / 2, 0, A.dressing);
  uvPlane(XW - X0, Z1 - ZDE, bathFloorM, (X0 + XW) / 2, 0.002, (ZDE + Z1) / 2, -Math.PI / 2, 0, A.ensuite, 1.2);
  uvPlane(XA - XW, ZH - ZM - WT / 2, floorM, (XW + XA) / 2, 0.002, (ZM + WT / 2 + ZH) / 2, -Math.PI / 2, 0, A.f2hall);
  uvPlane(XB - XA, ZH - ZF, floorM, (XA + XB) / 2, 0.002, (ZF + ZH) / 2, -Math.PI / 2, 0, A.f2hall);
  uvPlane(XG + WT / 2 - XW, Z1 - ZH, floorM, (XW + XG + WT / 2) / 2, 0.002, (ZH + Z1) / 2, -Math.PI / 2, 0, A.guest);
  uvPlane(XB - XG - WT / 2, Z1 - ZH, bathFloorM, (XG + WT / 2 + XB) / 2, 0.002, (ZH + Z1) / 2, -Math.PI / 2, 0, A.bath2, 1.2);
  plane(XA - X0, Z1 - Z0, M.ceiling, (X0 + XA) / 2, CH, 0, Math.PI / 2, 0, A.shell);
  plane(XB - XA, Z1 - ZF, M.ceiling, (XA + XB) / 2, CH, (ZF + Z1) / 2, Math.PI / 2, 0, A.shell);
  for (const [x, z] of [[-1.9, -4.3], [1.7, -4.3], [-1.9, -1.2], [1.7, -1.2], [-1.4, 0.5], [-1.9, 3.2], [-0.6, 3.2], [1.2, 0.7], [2.6, 0.7], [1.9, 3.6], [4.4, 3.4], [4.4, -0.1]]) { const d = new T.Mesh(keep(new T.CircleGeometry(0.045, 16)), ledM); d.rotation.x = Math.PI / 2; d.position.set(x, CH - 0.004, z); A.shell.add(d); }

  // ---- iç duvarlar ----
  wallRun('z', ZM + WT / 2, X0, W / 2 + 0.01, [[-1.0, -0.2, 0, 2.4], [1.3, 2.2, 0, 2.2]], A.shell);
  wallX(XW, ZM + WT, Z1, 0, FH, M.plaster, A.shell);
  wallRun('z', ZDE, X0, XD, [[-1.6, -0.8, 0, 2.2]], A.shell);
  wallRun('z', ZH, XD + WT, XB, [[2.6, 3.32, 0, 2.2], [3.62, 4.32, 0, 2.2]], A.shell);
  wallX(XG + WT / 2, ZH + WT / 2, Z1, 0, FH, M.plaster, A.shell);
  // kapılar (açık kanatlar)
  { const a = leaf(0.88, 2.18, walnutM); a.position.set(1.32, 0, ZM - 0.04); a.rotation.y = Math.PI; A.master.add(a);
    const b = leaf(0.78, 2.18, walnutM); b.position.set(-1.58, 0, ZDE + WT / 2); b.rotation.y = -Math.PI / 2; A.ensuite.add(b);
    const c = leaf(0.7, 2.18, walnutM); c.position.set(3.3, 0, ZH + WT / 2 + 0.03); c.rotation.y = -Math.PI / 2; c.scale.x = 1; A.guest.add(c);
    const d = leaf(0.68, 2.18, walnutM); d.position.set(3.64, 0, ZH + WT / 2); d.rotation.y = -Math.PI / 2; A.bath2.add(d); }
  for (const [x0, z0, x1, z1, par] of [[X0, Z0 + 0.01, W / 2, Z0 + 0.01, A.master], [X0 + 0.01, Z0, X0 + 0.01, ZM, A.master], [XW + 0.07, ZM, XW + 0.07, ZH, A.f2hall]]) { const len = Math.hypot(x1 - x0, z1 - z0); const sk = box(len, 0.1, 0.015, M.white, (x0 + x1) / 2, 0.05, (z0 + z1) / 2, par); sk.rotation.y = -Math.atan2(z1 - z0, x1 - x0); }

  // ---- dış cephe (1. kattan ve terastan da görünür) ----
  const WW = [3.9, 4.6, 1.5, 2.6];
  wallRun('x', X0 - WT / 2, Z0 - WT, Z1 + WT, [WW], fac); glazing('x', X0 - WT / 2, WW[0], WW[1], WW[2], WW[3], fac, 1);
  const WS = [-1.9, 2.1, 0.04, 3.25];
  wallRun('z', Z0 - WT / 2, X0 - WT, W / 2 + 0.01, [WS], fac); glazing('z', Z0 - WT / 2, WS[0], 0.6, WS[2], WS[3], fac, 3); glazing('z', Z0 - WT / 2, 1.3, WS[1], WS[2], WS[3], fac, 1);
  box(0.72, 0.05, 0.08, bronze, 0.95, WS[3] - 0.025, Z0 - WT / 2, fac); box(0.72, 0.02, 0.08, bronze, 0.95, WS[2] + 0.01, Z0 - WT / 2, fac);
  box(XB + WT - W / 2, FH, P.ZS - Z0, M.plaster, (W / 2 + XB + WT) / 2, FH / 2, (P.ZS - WT + Z0 - WT) / 2, fac);
  const NE = [-1.85, -0.35, 1.1, 2.6], NGD = [1.25, 2.05, 0, 2.6], NG = [2.25, 2.95, 1.0, 2.4], NB = [4.05, 4.85, 1.9, 2.6];
  wallRun('z', Z1 + WT / 2, X0 - WT, XB + WT, [NE, NGD, NG, NB], fac);
  for (const h of [NE, NG, NB]) glazing('z', Z1 + WT / 2, h[0], h[1], h[2], h[3], fac, 2);
  const EH = [-0.35, 0.55, 0.9, 2.6];
  wallRun('x', XB + WT / 2, ZF, Z1 + WT, [EH], fac); glazing('x', XB + WT / 2, EH[0], EH[1], EH[2], EH[3], fac, 1);
  // ---- balkonlar (genişlemiş son ölçülerle; genişletme dokunmaz) ----
  { const WP = makeWarp(W), bal = new T.Group(); fac.add(bal);
    const slab = (x0, x1, z0, z1) => { box(x1 - x0, 0.22, z1 - z0, M.plaster, (x0 + x1) / 2, -0.11, (z0 + z1) / 2, bal); box(x1 - x0 + 0.02, 0.24, 0.04, M.white, (x0 + x1) / 2, -0.1, z0 < 0 ? z0 : z1, bal);
      uvPlane(x1 - x0, z1 - z0, teak, (x0 + x1) / 2, 0.004, (z0 + z1) / 2, -Math.PI / 2, 0, bal, 1.2); };
    const glassRail = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), ang = -Math.atan2(z1 - z0, x1 - x0);
      const gp = box(len, 1.0, 0.015, glassM, (x0 + x1) / 2, 0.5, (z0 + z1) / 2, bal); gp.rotation.y = ang; const hr = box(len, 0.04, 0.06, bronze, (x0 + x1) / 2, 1.02, (z0 + z1) / 2, bal); hr.rotation.y = ang; };
    // ebeveyn balkonu (güney)
    const mz0 = WP.wz(Z0 - WT), mz1 = mz0 - 1.6, mx0 = WP.wx(WS[0]) - 0.2, mx1 = WP.wx(WS[1]) + 0.2;
    slab(mx0, mx1, mz1, mz0); glassRail(mx0, mz1, mx1, mz1); glassRail(mx0, mz1, mx0, mz0); glassRail(mx1, mz1, mx1, mz0);
    // misafir balkonu (kuzey)
    const gz0 = WP.wz(Z1 + WT), gz1 = gz0 + 1.35, gx0 = WP.wx(NGD[0]) - 0.9, gx1 = WP.wx(NG[1]) + 0.1;
    slab(gx0, gx1, gz0, gz1); glassRail(gx0, gz1, gx1, gz1); glassRail(gx0, gz0, gx0, gz1); glassRail(gx1, gz0, gx1, gz1);
    // misafir balkon kapısı: dışa açık iki cam kanat
    const dx0 = WP.wx(NGD[0]), dx1 = WP.wx(NGD[1]), lw = (dx1 - dx0) / 2 - 0.01;
    const la = glassLeaf(lw, 2.58); la.position.set(dx0 + 0.01, 0, gz0); la.rotation.y = -Math.PI / 2 + 0.25; bal.add(la);
    const lb = glassLeaf(lw, 2.58); lb.position.set(dx1 - 0.01, 0, gz0); lb.rotation.y = -Math.PI / 2 - 0.25; lb.scale.x = -1; bal.add(lb);
    bal.traverse(o => { o.userData.fixed = true; });
    // balkon eşyaları (yalnız bu katta görünür)
    const mb = new T.Group(); A.master.add(mb);
    for (const sx of [-1, 1]) { const c = new T.Group(); c.position.set((mx0 + mx1) / 2 + sx * 0.75 - 0.6, 0, mz1 + 0.75); c.rotation.y = Math.PI + sx * 0.35; mb.add(c);
      box(0.7, 0.3, 0.75, teak, 0, 0.15, 0, c); const se = new T.Mesh(pillowGeo(0.64, 0.14, 0.7, 0.6), cushionM); se.position.y = 0.37; c.add(se);
      const bk = new T.Mesh(pillowGeo(0.64, 0.5, 0.14, 0.6), cushionM); bk.position.set(0, 0.62, -0.32); bk.rotation.x = -0.2; c.add(bk); }
    cyl(0.25, 0.25, 0.04, marbleTopM, (mx0 + mx1) / 2 - 0.6, 0.45, mz1 + 0.75, mb, 28); cyl(0.04, 0.12, 0.43, M.brass, (mx0 + mx1) / 2 - 0.6, 0.215, mz1 + 0.75, mb, 12);
    plant(mx0 + 0.35, mz1 + 0.35, 1.1, mb); plant(mx1 - 0.35, mz1 + 0.35, 1.0, mb);
    const gb = new T.Group(); A.guest.add(gb);
    const tx = (gx0 + dx0) / 2 + 0.05, tz = (gz0 + gz1) / 2 + 0.05;
    cyl(0.28, 0.28, 0.03, teak, tx, 0.72, tz, gb, 24); cyl(0.03, 0.18, 0.71, M.black, tx, 0.355, tz, gb, 12);
    for (const sx of [-1, 1]) { const c = new T.Group(); c.position.set(tx + sx * 0.55, 0, tz); c.rotation.y = -sx * Math.PI / 2; gb.add(c);
      box(0.46, 0.04, 0.44, teak, 0, 0.45, 0, c); const cu = new T.Mesh(pillowGeo(0.42, 0.06, 0.4, 0.6), cushionM); cu.position.y = 0.5; c.add(cu); box(0.46, 0.4, 0.04, teak, 0, 0.7, -0.2, c);
      for (const [lx, lz] of [[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]]) box(0.035, 0.45, 0.035, teak, lx, 0.225, lz, c); }
    plant(gx1 - 0.3, gz1 - 0.3, 0.9, gb); cyl(0.07, 0.07, 0.3, M.black, gx1 - 0.3, 0.15, gz0 + 0.3, gb, 6);
    const lb2 = new T.Mesh(keep(new T.SphereGeometry(0.04, 10, 8)), glowM); lb2.position.set(gx1 - 0.3, 0.18, gz0 + 0.3); gb.add(lb2);
    for (const g2 of [mb, gb]) g2.traverse(o => { o.userData.fixed = true; });
  }
  // kat döşemesi / çatı + beyaz saçak bandı
  { const ox0 = X0 - WT - 0.3, ox1 = XB + WT + 0.3, oz0 = Z0 - WT - 0.3, oz1 = Z1 + WT + 0.3, y = FH - 0.15;
    box(XA - ox0, 0.3, oz1 - oz0, M.plaster, (ox0 + XA) / 2, y, (oz0 + oz1) / 2, fac);
    box(ox1 - XA, 0.3, oz1 - ZF, M.plaster, (XA + ox1) / 2, y, (ZF + oz1) / 2, fac);
    box(ox1 - XA, 0.3, P.ZS - oz0, M.plaster, (XA + ox1) / 2, y, (oz0 + P.ZS) / 2, fac); }
  box(XB - X0 + 2 * WT + 0.62, 0.32, 0.04, M.white, (X0 + XB) / 2, FH - 0.15, Z1 + WT + 0.31, fac);
  box(XB - X0 + 2 * WT + 0.62, 0.32, 0.04, M.white, (X0 + XB) / 2, FH - 0.15, Z0 - WT - 0.31, fac);

  // ---- ebeveyn odası ----
  const bz = -2.8, m = A.master;
  // yatak başı duvarı: ceviz panel + kanallı kadife başlık
  box(0.03, CH, 3.9, walnutM, X0 + 0.015, CH / 2, bz, m);
  for (let i = 0; i < 6; i++) { const ch = new T.Mesh(pillowGeo(0.16, 1.45, 0.43, 0.45), taupe); ch.position.set(X0 + 0.11, 1.1, bz - 1.075 + i * 0.43); m.add(ch); }
  { const bg = new T.Group(); bg.position.set(X0 + 1.2, 0, bz); m.add(bg);
    box(2.25, 0.3, 2.15, walnutM, 0, 0.15, 0, bg); box(2.2, 0.02, 2.1, ledM, 0, 0.012, 0, bg).scale.set(0.98, 1, 0.98);
    const mt = new T.Mesh(pillowGeo(2.1, 0.28, 2.02, 0.3), sheetM); mt.position.y = 0.44; bg.add(mt);
    const dv = new T.Mesh(pillowGeo(1.6, 0.1, 2.12, 0.5), ivory); dv.position.set(0.28, 0.6, 0); bg.add(dv);
    const tr = new T.Mesh(pillowGeo(0.55, 0.06, 2.18, 0.45), taupe); tr.position.set(0.78, 0.66, 0); bg.add(tr);
    for (const z of [-0.5, 0.5]) { const pw = new T.Mesh(pillowGeo(0.32, 0.22, 0.68, 0.85), sheetM); pw.position.set(-0.8, 0.72, z); pw.rotation.z = 0.35; bg.add(pw); const pw2 = new T.Mesh(pillowGeo(0.28, 0.2, 0.64, 0.85), ivory); pw2.position.set(-0.62, 0.7, z); pw2.rotation.z = 0.3; bg.add(pw2); }
    for (const [z, mm] of [[-0.3, velvet], [0.3, M.pillow1]]) { const dp = new T.Mesh(pillowGeo(0.14, 0.36, 0.4, 0.85), mm); dp.position.set(-0.42, 0.76, z); dp.rotation.z = 0.25; bg.add(dp); }
    const bench = new T.Mesh(pillowGeo(0.45, 0.2, 1.6, 0.5), velvet); bench.position.set(1.42, 0.42, 0); bg.add(bench);
    for (const z of [-0.7, 0.7]) for (const dx of [-0.17, 0.17]) cyl(0.015, 0.012, 0.32, M.brass, 1.42 + dx, 0.16, z, bg, 8);
  }
  for (const s of [-1, 1]) {
    const z = bz + s * 1.42, nx = X0 + 0.3;
    box(0.5, 0.42, 0.55, walnutM, nx, 0.41, z, m); box(0.52, 0.03, 0.57, marbleTopM, nx, 0.635, z, m); box(0.012, 0.012, 0.25, M.brass, nx + 0.255, 0.5, z, m);
    cyl(0.004, 0.004, CH - 1.35, M.brass, nx + 0.05, (CH + 1.35) / 2, z, m, 4);
    const gb = new T.Mesh(keep(new T.SphereGeometry(0.11, 20, 14)), glowM); gb.position.set(nx + 0.05, 1.25, z); m.add(gb);
    box(0.16, 0.025, 0.12, std({ color: s > 0 ? '#2f4d6b' : '#8b2e2e' }), nx - 0.02, 0.665, z + 0.05, m);
  }
  // halı
  { const rc = document.createElement('canvas'); rc.width = rc.height = 512; const x = rc.getContext('2d');
    x.fillStyle = '#d9cfc0'; x.fillRect(0, 0, 512, 512); x.strokeStyle = 'rgba(120,100,80,.25)'; for (let i = 0; i < 512; i += 3) { x.beginPath(); x.moveTo(0, i); x.lineTo(512, i + Math.sin(i) * 3); x.stroke(); }
    x.strokeStyle = '#b5a48b'; x.lineWidth = 8; x.strokeRect(20, 20, 472, 472);
    plane(3.2, 3.8, std({ map: keep(canvasTex(rc)), roughness: 1, normalMap: H.weaveN }), X0 + 1.85, 0.005, bz, -Math.PI / 2, 0, m); }
  // TV duvarı (çekirdeğin batı yüzü): ceviz çıta panel, duvara asılı TV, altında elektrikli şömine
  { const n = 30, len = 3.9, sl = new T.InstancedMesh(keep(new T.BoxGeometry(0.03, CH, 0.06)), walnutM, n), m4 = new T.Matrix4();
    for (let i = 0; i < n; i++) { m4.makeTranslation(W / 2 - 0.03, CH / 2, bz - len / 2 + (i + 0.5) * len / n); sl.setMatrixAt(i, m4); }
    m.add(sl); box(0.02, CH, len, smoke, W / 2 - 0.006, CH / 2, bz, m);
    box(0.045, 1.0, 1.72, M.black, W / 2 - 0.075, 1.62, bz, m);
    const tc = document.createElement('canvas'); tc.width = 640; tc.height = 360; const x = tc.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, '#13233f'); g.addColorStop(0.6, '#3f5f8a'); g.addColorStop(1, '#0e1726'); x.fillStyle = g; x.fillRect(0, 0, 640, 360);
    x.fillStyle = '#f3f1e8'; x.beginPath(); x.arc(470, 90, 40, 0, 7); x.fill(); x.fillStyle = '#13233f'; x.beginPath(); x.arc(490, 80, 38, 0, 7); x.fill();
    x.fillStyle = '#0b111d'; x.beginPath(); x.moveTo(0, 300); x.lineTo(160, 220); x.lineTo(300, 280); x.lineTo(450, 200); x.lineTo(640, 290); x.lineTo(640, 360); x.lineTo(0, 360); x.fill();
    plane(1.66, 0.93, basic(tc, { color: '#d0d0d0' }), W / 2 - 0.1, 1.62, bz, 0, -Math.PI / 2, m);
    box(0.085, 0.52, 1.58, blackGlass, W / 2 - 0.07, 0.62, bz, m);
    const fc = document.createElement('canvas'); fc.width = 512; fc.height = 128; const fx = fc.getContext('2d');
    for (let i = 0; i < 34; i++) { const px = 12 + i * 14.6, ht = 55 + Math.sin(i * 1.3) * 20 + (i % 4) * 6; const gg = fx.createRadialGradient(px, 124, 2, px, 124 - ht * 0.4, ht); gg.addColorStop(0, 'rgba(255,245,200,1)'); gg.addColorStop(0.35, 'rgba(255,140,40,.9)'); gg.addColorStop(1, 'rgba(150,25,0,0)'); fx.fillStyle = gg; fx.beginPath(); fx.ellipse(px, 124 - ht * 0.45, 9, ht * 0.55, 0, 0, 7); fx.fill(); }
    plane(1.46, 0.36, basic(fc, { transparent: true, blending: T.AdditiveBlending, depthWrite: false }), W / 2 - 0.115, 0.6, bz, 0, -Math.PI / 2, m);
    const logs = new T.Mesh(keep(new T.BoxGeometry(0.03, 0.03, 1.36)), std({ color: '#ff8a3a', emissive: '#ff5a10', emissiveIntensity: 0.8 })); logs.position.set(W / 2 - 0.12, 0.42, bz); m.add(logs);
    box(0.02, 0.02, 1.6, M.brass, W / 2 - 0.115, 0.89, bz, m);
    box(0.46, 0.3, 2.4, walnutM, W / 2 - 0.24, 0.17, bz, m); box(0.48, 0.03, 2.42, marbleTopM, W / 2 - 0.25, 0.335, bz, m);
    for (const dz of [-0.6, 0, 0.6]) box(0.004, 0.24, 0.004, std({ color: '#4a3324' }), W / 2 - 0.471, 0.17, bz + dz, m);
    box(0.3, 0.012, 2.2, ledM, W / 2 - 0.25, 0.012, bz, m); }
  // pencere önü okuma köşesi: şezlong koltuk, puf, ayaklı lamba, bitki
  { const g = new T.Group(); g.position.set(1.4, 0, -4.15); g.rotation.y = -2.3; m.add(g);
    const s1 = new T.Mesh(pillowGeo(0.8, 0.22, 0.78, 0.55), ivory); s1.position.y = 0.4; g.add(s1);
    const b1 = new T.Mesh(pillowGeo(0.8, 0.75, 0.22, 0.6), ivory); b1.position.set(0, 0.82, -0.32); b1.rotation.x = -0.25; g.add(b1);
    for (const sx of [-0.42, 0.42]) { const a1 = new T.Mesh(pillowGeo(0.12, 0.28, 0.72, 0.5), ivory); a1.position.set(sx, 0.6, 0); g.add(a1); }
    for (const [lx, lz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) cyl(0.016, 0.012, 0.3, walnutM, lx, 0.15, lz, g, 8);
    const ot = new T.Mesh(pillowGeo(0.55, 0.3, 0.45, 0.6), ivory); ot.position.set(0, 0.22, 0.8); g.add(ot);
    const thr = new T.Mesh(pillowGeo(0.6, 0.04, 0.4, 0.4), taupe); thr.position.set(0.05, 0.53, 0.05); thr.rotation.y = 0.4; g.add(thr); }
  { cyl(0.14, 0.16, 0.03, M.brass, 0.7, 0.015, -4.55, m, 20); cyl(0.012, 0.012, 1.6, M.brass, 0.7, 0.8, -4.55, m, 8);
    const sh = new T.Mesh(keep(new T.CylinderGeometry(0.15, 0.2, 0.25, 26, 1, true)), std({ color: '#f3ead8', emissive: '#8a6a3a', emissiveIntensity: 0.8, side: T.DoubleSide })); sh.position.set(0.7, 1.65, -4.55); m.add(sh); }
  plant(-2.05, -4.55, 1.2, m);
  void linen;
  curtains('z', Z0, WS[0], WS[1], CH, m, 1);
  { const ring = new T.Group(); ring.position.set(X0 + 1.6, CH, bz); m.add(ring);
    for (const r2 of [0.45, 0.3]) { const tr = new T.Mesh(keep(new T.TorusGeometry(r2, 0.012, 8, 56)), M.brass); tr.rotation.x = Math.PI / 2; tr.position.y = -0.55 - (0.45 - r2) * 0.6; ring.add(tr); }
    for (const sx of [-0.4, 0.4]) cyl(0.004, 0.004, 0.55, M.brass, sx, -0.275, 0, ring, 4);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, gb = new T.Mesh(keep(new T.SphereGeometry(0.045, 12, 8)), glowM); gb.position.set(Math.cos(a) * 0.45, -0.6, Math.sin(a) * 0.45); ring.add(gb); }
    const L = new T.PointLight('#ffdcb4', 45 * PH.lamps, 0, 1.6); L.position.y = -0.9; ring.add(L); }

  // ---- giyinme odası (büyük): boydan boya ışıklı camlı dolap, ayakkabı/çanta rafları, üç parçalı boy aynası,
  //      aynanın önünde kadife şezlong, ortada mücevher adası ve kapitone yuvarlak puf, iki avize ----
  { const g = A.dressing, z0 = ZM + WT, z1 = ZDE - WT / 2, zl = z1 - z0, zc = (z0 + z1) / 2;
    // batı duvarı: açık gövde (kıyafetler cam ardında görünür)
    box(0.02, 2.7, zl, smoke, X0 + 0.01, 1.35, zc, g);
    for (const y of [0.02, 2.68]) box(0.6, 0.04, zl, smoke, X0 + 0.3, y, zc, g);
    for (let i = 0; i <= 3; i++) box(0.6, 2.7, 0.04, smoke, X0 + 0.3, 1.35, z0 + 0.02 + i * (zl - 0.04) / 3, g);
    box(0.58, 0.03, zl - 0.06, smoke, X0 + 0.3, 1.42, zc, g);
    const cols = ['#f3efe6', '#1f2937', '#b9a58f', '#7a3a4a', '#e8dccb', '#30475e', '#c9b79a', '#2b2b2b', '#6e7c66', '#d9b8a8'];
    const NC = 22, cl = new T.InstancedMesh(keep(new T.BoxGeometry(0.35, 0.95, 0.03)), std({ color: '#ffffff', roughness: 0.95 }), NC * 2), m4 = new T.Matrix4();
    for (let i = 0; i < NC * 2; i++) { const row = i < NC ? 0 : 1, k = i % NC; m4.makeTranslation(X0 + 0.32, row ? 1.95 : 0.95, z0 + 0.1 + k * (zl - 0.2) / (NC - 1)); cl.setMatrixAt(i, m4); cl.setColorAt(i, new T.Color(cols[(i * 3) % cols.length])); }
    g.add(cl);
    for (const y of [1.45, 2.45]) cyl(0.01, 0.01, zl - 0.06, chrome, X0 + 0.32, y, zc, g, 8).rotation.x = Math.PI / 2;
    box(0.01, 2.6, zl - 0.04, keep(new T.MeshBasicMaterial({ color: '#dfe9e6', transparent: true, opacity: 0.07, depthWrite: false })), X0 + 0.605, 1.35, zc, g);
    for (const y of [0.42, 1.48, 2.62]) box(0.01, 0.01, zl - 0.06, ledM, X0 + 0.59, y, zc, g);
    // doğu duvarı (güney): ayakkabı ve çanta rafları
    const sz0 = z0, sz1 = 0.95, sl = sz1 - sz0, sc = (sz0 + sz1) / 2;
    box(0.02, 2.5, sl, lacquer, XD - 0.01, 1.25, sc, g);
    for (const z of [sz0 + 0.02, sz1 - 0.02]) box(0.42, 2.5, 0.04, lacquer, XD - 0.21, 1.25, z, g);
    for (let rr = 0; rr < 7; rr++) box(0.4, 0.015, sl - 0.02, std({ color: '#d9d1c4' }), XD - 0.21, 0.29 + rr * 0.32, sc, g);
    const sh = new T.InstancedMesh(keep(new T.BoxGeometry(0.22, 0.09, 0.1)), std({ color: '#ffffff', roughness: 0.5 }), 36);
    for (let i = 0; i < 36; i++) { const rr = Math.floor(i / 6), k = i % 6; m4.makeTranslation(XD - 0.24, 0.35 + rr * 0.32, sz0 + 0.12 + k * (sl - 0.24) / 5); sh.setMatrixAt(i, m4); sh.setColorAt(i, new T.Color(['#1a1a1a', '#8b2e2e', '#c9b79a', '#f3efe6', '#5a3a2a'][(i * 7) % 5])); }
    g.add(sh);
    for (const [y, c] of [[2.27, '#b07a52'], [2.27, '#1f2937']]) { const bag = new T.Mesh(pillowGeo(0.28, 0.2, 0.12, 0.5), std({ color: c, roughness: 0.5 })); bag.position.set(XD - 0.22, y + 0.11, c === '#b07a52' ? sz0 + 0.3 : sz0 + 0.75); g.add(bag); }
    // doğu duvarı (kuzey): üç parçalı boy aynası + ışık
    const mz = 1.78, mirFrame = (w, x, z, ry) => { const f = new T.Group(); f.position.set(x, 0, z); f.rotation.y = ry; g.add(f); box(w + 0.05, 2.05, 0.03, M.brass, 0, 1.15, 0.0, f); box(w, 2.0, 0.012, mirrorM, 0, 1.15, 0.02, f); return f; };
    mirFrame(0.75, XD - 0.02, mz, -Math.PI / 2);
    mirFrame(0.5, XD - 0.2, mz - 0.6, -Math.PI / 2 + 0.55);
    mirFrame(0.5, XD - 0.2, mz + 0.6, -Math.PI / 2 - 0.55);
    box(0.04, 0.02, 0.8, ledM, XD - 0.04, 2.22, mz, g);
    // aynanın önünde kadife şezlong (oturma)
    { const c = new T.Group(); c.position.set(XD - 1.0, 0, mz); g.add(c);
      const se = new T.Mesh(pillowGeo(0.5, 0.18, 1.25, 0.6), velvet); se.position.y = 0.42; c.add(se);
      const bk = new T.Mesh(pillowGeo(0.16, 0.38, 0.55, 0.6), velvet); bk.position.set(0, 0.62, -0.4); bk.rotation.x = 0.25; c.add(bk);
      for (const [lx, lz] of [[-0.2, -0.55], [0.2, -0.55], [-0.2, 0.55], [0.2, 0.55]]) cyl(0.014, 0.01, 0.33, M.brass, lx, 0.165, lz, c, 8);
      const tp = new T.Mesh(pillowGeo(0.12, 0.32, 0.36, 0.85), M.pillow1); tp.position.set(-0.08, 0.66, -0.25); tp.rotation.z = 0.3; c.add(tp);
      c.traverse(o => { o.userData.snap = 1.2; o.userData.noSat = true; }); }
    // mücevher adası (güney) + kapitone yuvarlak puf (kuzey) + yuvarlak halı
    box(1.1, 0.88, 0.55, walnutM, -1.15, 0.44, 0.3, g); box(1.12, 0.03, 0.57, glassM, -1.15, 0.9, 0.3, g);
    for (let i = 0; i < 6; i++) { const gg = new T.Mesh(keep(new T.TorusGeometry(0.03, 0.006, 6, 16)), M.brass); gg.position.set(-1.52 + i * 0.15, 0.86, 0.3); gg.rotation.x = Math.PI / 2; g.add(gg); }
    for (const dz of [-0.17, 0.17]) box(0.25, 0.012, 0.012, M.brass, -1.15, 0.6, 0.3 + dz * 1.65, g);
    const pz = 1.6, pf = new T.Mesh(keep(new T.CylinderGeometry(0.48, 0.48, 0.3, 40)), velvet); pf.position.set(-1.45, 0.2, pz); g.add(pf);
    const top = new T.Mesh(pillowGeo(0.92, 0.14, 0.92, 0.95), velvet); top.position.set(-1.45, 0.38, pz); g.add(top);
    const btn = new T.Mesh(keep(new T.SphereGeometry(0.03, 10, 8)), M.brass); btn.position.set(-1.45, 0.455, pz); g.add(btn);
    { const rc = document.createElement('canvas'); rc.width = rc.height = 256; const x = rc.getContext('2d'); x.fillStyle = '#efe6da'; x.fillRect(0, 0, 256, 256); x.strokeStyle = 'rgba(160,130,100,.4)'; x.lineWidth = 3; for (let rr = 16; rr < 128; rr += 14) { x.beginPath(); x.arc(128, 128, rr, 0, 7); x.stroke(); }
      const rug = new T.Mesh(keep(new T.CircleGeometry(1.0, 48)), std({ map: keep(canvasTex(rc)), roughness: 1, normalMap: H.weaveN })); rug.rotation.x = -Math.PI / 2; rug.position.set(-1.45, 0.005, pz); g.add(rug); }
    // avizeler + ışık
    for (const [cx, cz] of [[-1.15, 0.3], [-1.45, pz]]) {
      const cg = new T.Group(); cg.position.set(cx, CH, cz); g.add(cg);
      cyl(0.004, 0.004, 0.6, M.brass, 0, -0.3, 0, cg, 4);
      for (let i = 0; i < 9; i++) { const gb = new T.Mesh(keep(new T.SphereGeometry(0.05, 12, 8)), glowM); gb.position.set(Math.cos(i * 2.4) * 0.18, -0.65 - (i % 3) * 0.08, Math.sin(i * 2.4) * 0.18); cg.add(gb); }
    }
    const L = new T.PointLight('#ffe6c4', 26 * PH.lamps, 0, 1.6); L.position.set(-1.2, 2.6, zc); g.add(L); }

  // ---- ebeveyn banyosu: ayaklı küvet (pencere önünde), çift lavabo, yağmur duş, WC ----
  { const g = A.ensuite, z0 = ZDE + WT / 2, bH = CH;
    box(0.02, bH, Z1 - z0, marbleWallM, X0 + 0.01, bH / 2, (z0 + Z1) / 2, g);
    { const w0 = -1.85, w1 = -0.35, y0 = 1.1, y1 = 2.6, zz = Z1 - 0.01;
      box(w0 - X0, bH, 0.02, marbleWallM, (X0 + w0) / 2, bH / 2, zz, g); box(XD - w1, bH, 0.02, marbleWallM, (w1 + XD) / 2, bH / 2, zz, g);
      box(w1 - w0, y0, 0.02, marbleWallM, (w0 + w1) / 2, y0 / 2, zz, g); box(w1 - w0, bH - y1, 0.02, marbleWallM, (w0 + w1) / 2, (y1 + bH) / 2, zz, g); }
    box(0.02, 1.2, Z1 - z0, marbleWallM, XD - 0.01, 0.6, (z0 + Z1) / 2, g);
    const tub = new T.Mesh(keep(new T.CylinderGeometry(0.44, 0.38, 0.58, 48)), porcelain); tub.scale.set(1.95, 1, 1); tub.position.set(-1.2, 0.29, 4.45); g.add(tub);
    const water = new T.Mesh(keep(new T.CircleGeometry(0.4, 40)), std({ color: '#cfe3e4', roughness: 0.05, transparent: true, opacity: 0.85 })); water.scale.set(1.95, 1, 1); water.rotation.x = -Math.PI / 2; water.position.set(-1.2, 0.5, 4.45); g.add(water);
    const rim = new T.Mesh(keep(new T.TorusGeometry(0.42, 0.025, 8, 48)), porcelain); rim.scale.set(1.95, 1, 1); rim.rotation.x = Math.PI / 2; rim.position.set(-1.2, 0.58, 4.45); g.add(rim);
    cyl(0.018, 0.018, 1.0, M.brass, -0.12, 0.5, 4.0, g, 10); const sp = box(0.22, 0.02, 0.02, M.brass, -0.22, 1.0, 4.0, g); void sp;
    const tw = new T.Mesh(pillowGeo(0.45, 0.06, 0.32, 0.5), std({ color: '#efe9de', roughness: 1, normalMap: H.weaveN })); tw.position.set(-1.2, 0.62, 4.05); g.add(tw);
    // çift lavabo (batı duvarı)
    const vg = new T.Group(); vg.position.set(X0 + 0.28, 0, 3.3); g.add(vg);
    box(0.5, 0.34, 1.25, walnutM, 0, 0.62, 0, vg); box(0.54, 0.04, 1.29, marbleTopM, 0, 0.81, 0, vg); box(0.4, 0.006, 1.1, ledM, -0.02, 0.447, 0, vg);
    for (const zz of [-0.31, 0.31]) {
      const bowl = new T.Mesh(keep(new T.SphereGeometry(0.19, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), porcelain); bowl.scale.set(1, 0.5, 1); bowl.position.set(0.02, 0.93, zz); vg.add(bowl);
      cyl(0.014, 0.014, 0.3, M.brass, -0.2, 1.07, zz, vg, 10); box(0.17, 0.02, 0.02, M.brass, -0.12, 1.21, zz, vg);
      const mr = new T.Mesh(keep(new T.CircleGeometry(0.27, 40)), mirrorM); mr.position.set(-0.24, 1.6, zz); mr.rotation.y = Math.PI / 2; vg.add(mr);
      const fr = new T.Mesh(keep(new T.TorusGeometry(0.28, 0.016, 8, 48)), M.brass); fr.position.set(-0.235, 1.6, zz); fr.rotation.y = Math.PI / 2; vg.add(fr);
    }
    for (const zz of [-0.62, 0, 0.62]) { cyl(0.035, 0.035, 0.24, glowM, -0.16, 1.65, zz, vg, 14); box(0.08, 0.03, 0.03, M.brass, -0.21, 1.65, zz, vg); }
    // cam yağmur duşu (güneydoğu köşe)
    const sx0 = -0.6, sz1 = z0 + 1.1;
    box(0.012, 2.1, sz1 - z0 - 0.3, glassM, sx0, 1.05, z0 + 0.3 + (sz1 - z0 - 0.3) / 2 - 0.0, g);
    box(XD - sx0, 2.1, 0.012, glassM, (sx0 + XD) / 2 + 0.15, 1.05, sz1, g).scale.x = 0.7;
    plane(XD - sx0, sz1 - z0, std({ color: '#3d3b39', roughness: 0.5 }), (sx0 + XD) / 2, 0.004, (z0 + sz1) / 2, -Math.PI / 2, 0, g);
    box(XD - sx0, bH, 0.02, marbleWallM, (sx0 + XD) / 2, bH / 2, z0 + 0.01, g); box(0.02, bH, sz1 - z0, marbleWallM, XD - 0.024, bH / 2, (z0 + sz1) / 2, g);
    box(0.32, 0.015, 0.32, M.brass, (sx0 + XD) / 2, 2.35, (z0 + sz1) / 2, g); box(0.02, 0.02, 0.3, M.brass, (sx0 + XD) / 2, 2.37, (z0 + sz1) / 2 - 0.3, g);
    box(0.36, 0.06, 0.8, marbleTopM, XD - 0.2, 0.45, (z0 + sz1) / 2, g);
    // WC (doğu duvarı)
    const tg = new T.Group(); tg.position.set(XD - 0.01, 0, 4.4); tg.rotation.y = -Math.PI / 2; g.add(tg);
    const bw = new T.Mesh(pillowGeo(0.36, 0.3, 0.52, 0.75), porcelain); bw.position.set(0, 0.4, 0.32); tg.add(bw);
    const st = new T.Mesh(pillowGeo(0.38, 0.04, 0.46, 0.8), porcelain); st.position.set(0, 0.57, 0.33); tg.add(st);
    box(0.2, 0.13, 0.012, M.brass, 0, 1.0, 0.01, tg);
    plant(-2.3, 4.78, 0.85, g, std({ color: '#e7e1d8', roughness: 0.5 }));
    const L = new T.PointLight('#fff0dc', 22 * PH.lamps, 0, 1.6); L.position.set(-1.1, 2.7, 3.8); g.add(L); }

  // ---- misafir odası: genişlemiş son ölçülere göre elle yerleşim (genişletme bu eşyalara dokunmaz) ----
  { const g = new T.Group(), WP = makeWarp(W); A.guest.add(g);
    const gx0 = WP.wx(XW + WT / 2), gx1 = XG, gz0 = WP.wz(ZH + WT / 2), gz1 = WP.wz(Z1);    // iç yüzler
    // yatak: başı doğu duvarında (yatak x ekseni boyunca uzanır), kuzeyde balkon kapısı açık kalır
    const bz = (gz0 + gz1) / 2 + 0.15, bxe = gx1 - 0.02, bx = bxe - 1.2;
    const hb = new T.Mesh(pillowGeo(0.16, 1.15, 1.95, 0.45), velvet); hb.position.set(bxe - 0.08, 1.0, bz); g.add(hb);
    box(2.08, 0.3, 1.75, oakM, bxe - 0.16 - 1.04, 0.15, bz, g);
    const mt = new T.Mesh(pillowGeo(1.98, 0.26, 1.62, 0.3), sheetM); mt.position.set(bxe - 0.16 - 1.02, 0.43, bz); g.add(mt);
    const dv = new T.Mesh(pillowGeo(1.45, 0.08, 1.72, 0.5), std({ color: '#d9cdbd', roughness: 1, normalMap: H.weaveN })); dv.position.set(bxe - 0.16 - 1.3, 0.58, bz); g.add(dv);
    const thr = new T.Mesh(pillowGeo(0.5, 0.05, 1.8, 0.45), velvet); thr.position.set(bxe - 0.16 - 1.75, 0.64, bz); g.add(thr);
    for (const dz of [-0.42, 0.42]) { const pw = new T.Mesh(pillowGeo(0.3, 0.2, 0.62, 0.85), sheetM); pw.position.set(bxe - 0.42, 0.68, bz + dz); pw.rotation.z = 0.35; g.add(pw); }
    const ott = new T.Mesh(pillowGeo(0.45, 0.4, 1.2, 0.6), velvet); ott.position.set(bxe - 0.16 - 2.08 - 0.35, 0.22, bz); g.add(ott);
    for (const sz of [-1, 1]) { const nz = bz + sz * 1.2;
      box(0.42, 0.52, 0.48, oakM, bxe - 0.24, 0.26, nz, g); box(0.2, 0.012, 0.012, M.brass, bxe - 0.452, 0.4, nz, g);
      cyl(0.065, 0.085, 0.24, std({ color: '#cdbfa8', roughness: 0.4 }), bxe - 0.24, 0.64, nz, g, 16);
      const sh = new T.Mesh(keep(new T.CylinderGeometry(0.12, 0.15, 0.2, 24, 1, true)), std({ color: '#f3ead8', emissive: '#8a6a3a', emissiveIntensity: 0.8, side: T.DoubleSide })); sh.position.set(bxe - 0.24, 0.86, nz); g.add(sh); }
    // halı
    { const rc = document.createElement('canvas'); rc.width = rc.height = 256; const x = rc.getContext('2d'); x.fillStyle = '#c9b79a'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#a28b6d'; x.lineWidth = 6; for (let i = -256; i < 512; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 256); x.stroke(); }
      plane(2.6, 2.4, std({ map: keep(canvasTex(rc)), roughness: 1 }), bxe - 1.5, 0.005, bz, -Math.PI / 2, 0, g); }
    // gardırop: batı duvarı boyunca, 3 kapaklı, pirinç kulplu
    { const wl = 1.9, wz0 = gz0 + 0.25, wxc = gx0 + 0.31; box(0.62, 2.45, wl, lacquer, wxc, 1.225, wz0 + wl / 2, g);
      for (let i = 1; i < 3; i++) box(0.004, 2.35, 0.004, std({ color: '#cfc7b8' }), wxc + 0.311, 1.225, wz0 + i * wl / 3, g);
      for (const z of [wz0 + wl / 3 - 0.05, wz0 + wl / 3 + 0.05, wz0 + 2 * wl / 3 + 0.05]) cyl(0.01, 0.01, 0.55, M.brass, wxc + 0.33, 1.2, z, g, 8); }
    // doğu duvarı: çalışma masası + sandalye, üstünde tablo
    { const dz = gz1 - 0.95, dx = gx0 + 0.3;
      box(0.55, 0.04, 1.3, walnutM, dx, 0.76, dz, g); for (const s2 of [-0.6, 0.6]) box(0.5, 0.74, 0.04, walnutM, dx, 0.37, dz + s2, g);
      cyl(0.08, 0.1, 0.03, M.brass, dx, 0.795, dz - 0.4, g, 14); cyl(0.01, 0.01, 0.4, M.brass, dx, 0.99, dz - 0.4, g, 6); void 0;
      const sh = new T.Mesh(keep(new T.CylinderGeometry(0.06, 0.13, 0.12, 20, 1, true)), std({ color: '#1f5a3a', emissive: '#0d2a1a', side: T.DoubleSide })); sh.position.set(dx + 0.05, 1.2, dz - 0.4); g.add(sh);
      box(0.2, 0.03, 0.26, std({ color: '#8b2e2e' }), dx, 0.79, dz + 0.3, g);
      const ch = new T.Group(); ch.position.set(dx + 0.55, 0, dz); ch.rotation.y = -Math.PI / 2; g.add(ch);
      const s1 = new T.Mesh(pillowGeo(0.48, 0.1, 0.46, 0.6), leather); s1.position.y = 0.47; ch.add(s1);
      const b1 = new T.Mesh(pillowGeo(0.46, 0.4, 0.08, 0.5), leather); b1.position.set(0, 0.74, -0.21); ch.add(b1);
      for (const [lx, lz] of [[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]]) cyl(0.012, 0.01, 0.43, M.brass, lx, 0.215, lz, ch, 8);
      const ar = document.createElement('canvas'); ar.width = 400; ar.height = 300; const x = ar.getContext('2d'); const gg = x.createLinearGradient(0, 0, 400, 300); gg.addColorStop(0, '#9fb5a0'); gg.addColorStop(1, '#e7d7c0'); x.fillStyle = gg; x.fillRect(0, 0, 400, 300); x.fillStyle = 'rgba(60,70,60,.6)'; x.beginPath(); x.moveTo(0, 220); x.quadraticCurveTo(200, 120, 400, 210); x.lineTo(400, 300); x.lineTo(0, 300); x.fill();
      plane(1.1, 0.8, std({ map: keep(canvasTex(ar)), roughness: 0.8 }), gx1 - 0.015, 2.05, bz, 0, -Math.PI / 2, g); box(0.02, 0.84, 1.14, M.brass, gx1 - 0.008, 2.05, bz, g); }
    // okuma köşesi (güneybatı): koltuk + ayaklı lamba + bitki
    { const ac = new T.Group(); ac.position.set(gx0 + 1.3, 0, gz0 + 0.5); ac.rotation.y = 0.35; g.add(ac);
      const s1 = new T.Mesh(pillowGeo(0.66, 0.2, 0.62, 0.5), leather); s1.position.y = 0.38; ac.add(s1);
      const b1 = new T.Mesh(pillowGeo(0.66, 0.52, 0.16, 0.5), leather); b1.position.set(0, 0.7, -0.25); ac.add(b1);
      for (const [lx, lz] of [[-0.27, -0.24], [0.27, -0.24], [-0.27, 0.24], [0.27, 0.24]]) cyl(0.014, 0.01, 0.27, M.brass, lx, 0.135, lz, ac, 8);
      cyl(0.12, 0.14, 0.03, M.brass, gx0 + 1.95, 0.015, gz0 + 0.3, g, 18); cyl(0.01, 0.01, 1.5, M.brass, gx0 + 1.95, 0.75, gz0 + 0.3, g, 8);
      const ls = new T.Mesh(keep(new T.CylinderGeometry(0.14, 0.18, 0.22, 24, 1, true)), std({ color: '#f3ead8', emissive: '#8a6a3a', emissiveIntensity: 0.8, side: T.DoubleSide })); ls.position.set(gx0 + 1.95, 1.55, gz0 + 0.3); g.add(ls);
      plant(2.3, gz1 - 0.3, 1.0, g); }
    const L = new T.PointLight('#ffe2bf', 22 * PH.lamps, 0, 1.6); L.position.set(bx, 2.8, bz); g.add(L);
    g.traverse(o => { o.userData.fixed = true; });
  }

  // ---- ortak banyo ----
  { const g = A.bath2, x0 = XG + WT / 2, z0 = ZH + WT / 2;
    box(0.02, CH, Z1 - z0, marbleWallM, XB - 0.01, CH / 2, (z0 + Z1) / 2, g); box(XB - x0, CH, 0.02, marbleWallM, (x0 + XB) / 2, CH / 2, Z1 - 0.01, g);
    box(0.02, 1.2, Z1 - z0, marbleWallM, x0 + 0.01, 0.6, (z0 + Z1) / 2, g);
    const vg = new T.Group(); vg.position.set(XB - 0.26, 0, 2.95); g.add(vg);
    box(0.48, 0.32, 1.0, walnutM, 0, 0.62, 0, vg); box(0.52, 0.04, 1.04, marbleTopM, 0, 0.8, 0, vg); box(0.38, 0.006, 0.9, ledM, 0.02, 0.457, 0, vg);
    const bowl = new T.Mesh(keep(new T.SphereGeometry(0.19, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), porcelain); bowl.scale.set(1, 0.5, 1); bowl.position.set(-0.02, 0.92, 0); vg.add(bowl);
    cyl(0.014, 0.014, 0.3, M.brass, 0.18, 1.06, 0, vg, 10); box(0.17, 0.02, 0.02, M.brass, 0.1, 1.2, 0, vg);
    box(0.02, 0.9, 0.95, ledM, 0.25, 1.62, 0, vg); box(0.02, 0.86, 0.91, mirrorM, 0.235, 1.62, 0, vg);
    const tg = new T.Group(); tg.position.set(x0 + 0.01, 0, 3.55); tg.rotation.y = Math.PI / 2; g.add(tg);
    const bw = new T.Mesh(pillowGeo(0.36, 0.3, 0.52, 0.75), porcelain); bw.position.set(0, 0.4, 0.32); tg.add(bw);
    const st = new T.Mesh(pillowGeo(0.38, 0.04, 0.46, 0.8), porcelain); st.position.set(0, 0.57, 0.33); tg.add(st);
    box(0.2, 0.13, 0.012, M.brass, 0, 1.0, 0.01, tg);
    const sz0 = 4.0; box(XB - x0 - 0.35, 2.1, 0.012, glassM, x0 + (XB - x0 - 0.35) / 2, 1.05, sz0, g);
    plane(XB - x0, Z1 - sz0, std({ color: '#3d3b39', roughness: 0.5 }), (x0 + XB) / 2, 0.004, (sz0 + Z1) / 2, -Math.PI / 2, 0, g);
    box(0.28, 0.015, 0.28, M.brass, (x0 + XB) / 2, 2.3, (sz0 + Z1) / 2, g);
    for (let i = 0; i < 5; i++) box(0.02, 0.02, 0.45, M.brass, x0 + 0.05, 0.5 + i * 0.18, 2.5, g);
    const tw = new T.Mesh(pillowGeo(0.06, 0.5, 0.4, 0.35), std({ color: '#e9e2d6', roughness: 1, normalMap: H.weaveN })); tw.position.set(x0 + 0.09, 0.95, 2.5); g.add(tw);
    const L = new T.PointLight('#fff0dc', 14 * PH.lamps, 0, 1.6); L.position.set((x0 + XB) / 2, 2.7, 3.4); g.add(L); }

  // ---- hol: konsol, tablo, yolluk, sarkıtlar ----
  { const g = A.f2hall;
    box(1.0, 0.04, 0.38, marbleTopM, 1.6, 0.82, ZH - WT / 2 - 0.2, g); box(0.96, 0.3, 0.34, walnutM, 1.6, 0.65, ZH - WT / 2 - 0.2, g);
    for (const dx of [-0.45, 0.45]) box(0.03, 0.5, 0.03, M.brass, 1.6 + dx, 0.25, ZH - WT / 2 - 0.2, g);
    cyl(0.08, 0.06, 0.3, std({ color: '#2f3a40', roughness: 0.25 }), 1.4, 1.0, ZH - WT / 2 - 0.2, g, 18);
    const ac = document.createElement('canvas'); ac.width = 500; ac.height = 360; const x = ac.getContext('2d');
    x.fillStyle = '#f0e8da'; x.fillRect(0, 0, 500, 360); x.strokeStyle = '#2a2a2a'; x.lineWidth = 5; for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(150 + i * 50, 180, 60 + i * 12, Math.PI * 0.9, Math.PI * 2.1); x.stroke(); } x.fillStyle = '#c98f6e'; x.beginPath(); x.arc(340, 150, 40, 0, 7); x.fill();
    plane(1.3, 0.94, std({ map: keep(canvasTex(ac)), roughness: 0.8 }), XW + WT / 2 + 0.012, 1.7, 0.75, 0, Math.PI / 2, g); box(0.02, 0.98, 1.34, M.brass, XW + WT / 2 + 0.004, 1.7, 0.75, g);
    const rc = document.createElement('canvas'); rc.width = 512; rc.height = 160; const rx = rc.getContext('2d'); rx.fillStyle = '#cdbfa8'; rx.fillRect(0, 0, 512, 160); rx.strokeStyle = '#7a6a55'; rx.lineWidth = 6; rx.strokeRect(12, 12, 488, 136);
    plane(2.9, 0.9, std({ map: keep(canvasTex(rc)), roughness: 1 }), 2.0, 0.005, 0.75, -Math.PI / 2, 0, g);
    for (const x2 of [1.2, 2.8]) { cyl(0.004, 0.004, 0.8, M.brass, x2, CH - 0.4, 0.75, g, 4); const gb = new T.Mesh(keep(new T.SphereGeometry(0.13, 20, 14)), glowM); gb.position.set(x2, CH - 0.92, 0.75); g.add(gb); }
    plant(XB - 0.35, -1.0 + 0.6, 0.9, g);
    curtains('x', XB, EH[0], EH[1], CH, g, -1, true, 0.35);
    const L = new T.PointLight('#ffe2bf', 24 * PH.lamps, 0, 1.6); L.position.set(2.0, 2.8, 0.75); g.add(L); }

  for (const [k, g] of Object.entries(A)) g.traverse(o => { if (o.isMesh && k !== 'shell') o.userData.spot = k; });
  return { f2, fac };
}

// ======================= ÇATI: kapalı cam köşk + açık güverte =======================
// Merdiven ve asansör çatıya çıkar. Köşkte asılı şömine etrafında lounge, ışıklı arka raflı bar, teleskop, bitkiler;
// kuzeyde jakuzili, şezlonglu açık güverte. Cam kabuk (rfac) dışarıdan da görünür; içi (rf) yalnız çatıdayken çizilir.
function buildRoof(H) {
  const { T, M, box, cyl, keep, canvasTex, pillowGeo, PH, W, P, WT, std, plane, mats, K } = H;
  const { XA, XB, ZS, ZF, UP } = P;
  const { marbleTopM, walnutM, glassM, porcelain, ledM, glowM } = mats;
  const { travM, teak, velvet, leather, concrete, cushionM, bronze, basic, uvPlane, glazing, plant, curtains } = K;
  const rf = new T.Group(); rf.position.y = 3 * UP;
  const rfac = new T.Group(); rfac.position.y = 3 * UP;
  const A = {}; for (const k of ['roofLounge', 'roofBar', 'roofView', 'roofDeck']) { A[k] = new T.Group(); rf.add(A[k]); }
  const X0 = -W / 2 - WT, X1 = XB + WT, Z0 = -5 - WT, Z1 = 5 + WT, PZ = 3.0, PH2 = 3.8, f2x1 = XA + 1.03;
  const night = !!PH.moon;
  const steel = std({ color: '#1e1f22', metalness: 0.6, roughness: 0.35 });
  const linen = std({ color: '#e9e2d4', roughness: 1, normalMap: H.weaveN });

  // ---- döşemeler (merdiven boşluğu açık): beyaz mermer ----
  const whiteFl = std({ map: H.tex ? H.tex(marbleCanvas({ base: '#f6f5f2', vein: 'rgba(150,150,158,.3)', seed: 23, tiles: 1, grout: 'rgba(170,170,175,.45)' }), 1, 1) : null, roughness: 0.18 });
  uvPlane(XA - X0, PZ - Z0, whiteFl, (X0 + XA) / 2, 0.003, (Z0 + PZ) / 2, -Math.PI / 2, 0, A.roofLounge, 1.2);
  uvPlane(X1 - XA, PZ - ZF, whiteFl, (XA + X1) / 2, 0.003, (ZF + PZ) / 2, -Math.PI / 2, 0, A.roofBar, 1.2);
  uvPlane(X1 - XA, ZS - Z0, whiteFl, (XA + X1) / 2, 0.003, (Z0 + ZS) / 2, -Math.PI / 2, 0, A.roofView, 1.2);
  uvPlane(X1 - X0, Z1 - PZ, teak, (X0 + X1) / 2, 0.003, (PZ + Z1) / 2, -Math.PI / 2, 0, A.roofDeck, 1.2);
  // merdiven boşluğu korkuluğu (batı ve güney kenar)
  for (const [x0, z0, x1, z1] of [[XA - 0.02, ZS, XA - 0.02, ZF], [XA, ZS + 0.02, XB, ZS + 0.02]]) {
    const len = Math.hypot(x1 - x0, z1 - z0), ang = -Math.atan2(z1 - z0, x1 - x0);
    const g1 = box(len, 1.0, 0.015, glassM, (x0 + x1) / 2, 0.5, (z0 + z1) / 2, A.roofView); g1.rotation.y = ang;
    const h1 = new T.Mesh(keep(new T.CylinderGeometry(0.022, 0.022, len, 12)), M.brass); h1.rotation.set(0, ang, Math.PI / 2); h1.position.set((x0 + x1) / 2, 1.0, (z0 + z1) / 2); A.roofView.add(h1);
  }

  // ---- cam köşk kabuğu (dışarıdan görünür) ----
  glazing('z', Z0 + 0.03, X0, X1, 0.02, PH2, rfac, 7);
  glazing('x', X0 + 0.03, Z0, PZ, 0.02, PH2, rfac, 7);
  glazing('x', X1 - 0.03, Z0, PZ, 0.02, PH2, rfac, 7);
  glazing('z', PZ, X0, 0.4, 0.02, PH2, rfac, 3); glazing('z', PZ, 1.6, X1, 0.02, PH2, rfac, 4);
  box(1.2, PH2 - 2.6, 0.07, bronze, 1.0, (PH2 + 2.6) / 2, PZ, rfac); box(1.2, 0.012 + PH2 - 2.6 - 0.05, 0.012, glassM, 1.0, (PH2 + 2.6) / 2, PZ, rfac);
  { const sl = new T.Group(); sl.position.set(1.0 + 0.55, 0, PZ + 0.05); rfac.add(sl); box(0.62, 2.58, 0.05, bronze, 0, 1.29, 0, sl); box(0.54, 2.5, 0.012, glassM, 0, 1.29, 0, sl); }
  // cam çatı + çelik kirişler
  box(X1 - X0, 0.012, PZ - Z0, glassM, (X0 + X1) / 2, PH2, (Z0 + PZ) / 2, rfac);
  for (let x = X0; x <= X1 + 0.01; x += (X1 - X0) / 7) box(0.07, 0.2, PZ - Z0, steel, x, PH2 - 0.08, (Z0 + PZ) / 2, rfac);
  for (const z of [Z0, (Z0 + PZ) / 2, PZ]) box(X1 - X0, 0.2, 0.08, steel, (X0 + X1) / 2, PH2 - 0.08, z, rfac);
  // güverte korkuluğu (cam) + çatı kenar bandı
  const rail = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), ang = -Math.atan2(z1 - z0, x1 - x0); const gp = box(len, 1.05, 0.015, glassM, (x0 + x1) / 2, 0.525, (z0 + z1) / 2, rfac); gp.rotation.y = ang; const hr = box(len, 0.04, 0.06, bronze, (x0 + x1) / 2, 1.06, (z0 + z1) / 2, rfac); hr.rotation.y = ang; };
  rail(X0, Z1, X1, Z1); rail(X0, PZ, X0, Z1); rail(X1, PZ, X1, Z1);
  // dizi ampuller (çatı kirişlerinde)
  { const n = 64, bl = new T.InstancedMesh(keep(new T.SphereGeometry(0.03, 8, 6)), glowM, n), m4 = new T.Matrix4();
    for (let i = 0; i < n; i++) { const row = i % 4, k = Math.floor(i / 4); m4.makeTranslation(X0 + 0.4 + k * (X1 - X0 - 0.8) / 15, PH2 - 0.22 - Math.sin((k / 15) * Math.PI) * 0.25, Z0 + 0.9 + row * (PZ - Z0 - 1.8) / 3); bl.setMatrixAt(i, m4); }
    rf.add(bl); }

  // köşk köşelerinde toplanmış perdeler (manzara açık kalsın: tülsüz)
  curtains('z', Z0 + 0.03, X0 + 0.15, XA - 0.1, PH2 - 0.2, A.roofLounge, 1, false, 0.6);
  curtains('x', X0 + 0.03, Z0 + 0.15, PZ - 0.15, PH2 - 0.2, A.roofLounge, 1, false, 0.6);
  // ---- çalışma katı: U kitaplık + şehre bakan masa hall.js'de eklenir. Burada (son ölçülerle) kuzeybatıda asılı şömineli
  // okuma köşesi, güneybatıda şezlong ve teleskop. Genişletme bu eşyalara dokunmaz. ----
  const g = A.roofLounge;
  const fx = -4.9, fz = 2.3;
  { cyl(0.09, 0.09, PH2 - 2.2, steel, fx, (PH2 + 2.2) / 2, fz, g, 16);
    const hood = new T.Mesh(keep(new T.CylinderGeometry(0.1, 0.5, 0.75, 32, 1, true)), std({ color: '#141416', metalness: 0.5, roughness: 0.4, side: T.DoubleSide })); hood.position.set(fx, 1.85, fz); g.add(hood);
    const bowl = new T.Mesh(keep(new T.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), std({ color: '#141416', metalness: 0.5, roughness: 0.4, side: T.DoubleSide })); bowl.position.set(fx, 1.0, fz); g.add(bowl);
    cyl(0.012, 0.012, 1.0, steel, fx, 0.5, fz, g, 8);
    const fc = document.createElement('canvas'); fc.width = 256; fc.height = 128; const x = fc.getContext('2d');
    for (let i = 0; i < 12; i++) { const px = 24 + i * 18, ht = 60 + Math.sin(i * 1.7) * 25; const gg = x.createRadialGradient(px, 124, 2, px, 124 - ht * 0.4, ht); gg.addColorStop(0, 'rgba(255,245,200,1)'); gg.addColorStop(0.4, 'rgba(255,140,30,.9)'); gg.addColorStop(1, 'rgba(150,30,0,0)'); x.fillStyle = gg; x.beginPath(); x.ellipse(px, 124 - ht * 0.45, 11, ht * 0.55, 0, 0, 7); x.fill(); }
    const fm = basic(fc, { transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    for (const ry of [0, Math.PI / 3, -Math.PI / 3]) plane(0.7, 0.42, fm, fx, 1.2, fz, 0, ry, g);
    const L = new T.PointLight('#ffa85a', 28 * PH.lamps, 0, 1.7); L.position.set(fx, 1.25, fz); g.add(L); }
  const sofa = (x, z, len, ry) => {
    const s = new T.Group(); s.position.set(x, 0, z); s.rotation.y = ry; g.add(s);
    box(len, 0.08, 0.95, M.black, 0, 0.04, 0, s);
    const b = new T.Mesh(pillowGeo(len, 0.34, 1.0, 0.3), cushionM); b.position.y = 0.25; s.add(b);
    const n = Math.round(len / 0.95);
    for (let i = 0; i < n; i++) { const zx = -len / 2 + (i + 0.5) * len / n;
      const sc = new T.Mesh(pillowGeo(len / n - 0.03, 0.16, 0.74, 0.65), cushionM); sc.position.set(zx, 0.48, 0.1); s.add(sc);
      const bc = new T.Mesh(pillowGeo(len / n - 0.03, 0.5, 0.24, 0.7), cushionM); bc.position.set(zx, 0.72, -0.36); bc.rotation.x = -0.12; s.add(bc); }
    return s;
  };
  sofa(fx, 3.28, 2.6, Math.PI);
  for (const [x, m] of [[fx - 0.8, velvet], [fx + 0.8, M.pillow1]]) { const tp = new T.Mesh(pillowGeo(0.42, 0.4, 0.13, 0.85), m); tp.position.set(x, 0.75, 3.62); g.add(tp); }
  { const fur = std({ color: '#f4f1ec', roughness: 1, normalMap: H.weaveN, normalScale: new T.Vector2(1.2, 1.2) }); const th = new T.Mesh(pillowGeo(0.9, 0.05, 0.7, 0.5), fur); th.position.set(fx + 0.5, 0.58, 3.2); th.rotation.y = 0.2; g.add(th); }
  for (const x of [fx - 0.75, fx + 0.75]) { const c = new T.Group(); c.position.set(x, 0, 1.25); c.rotation.y = x < fx ? 0.25 : -0.25; g.add(c);
    const s1 = new T.Mesh(pillowGeo(0.74, 0.22, 0.7, 0.5), leather); s1.position.y = 0.38; c.add(s1);
    const b1 = new T.Mesh(pillowGeo(0.74, 0.5, 0.18, 0.5), leather); b1.position.set(0, 0.7, -0.28); c.add(b1);
    for (const [lx, lz] of [[-0.3, -0.27], [0.3, -0.27], [-0.3, 0.27], [0.3, 0.27]]) cyl(0.016, 0.012, 0.27, M.brass, lx, 0.135, lz, c, 8); }
  { const rc = document.createElement('canvas'); rc.width = rc.height = 512; const x = rc.getContext('2d'); x.fillStyle = '#d8cdbb'; x.fillRect(0, 0, 512, 512);
    x.strokeStyle = 'rgba(110,90,70,.35)'; x.lineWidth = 3; for (let rr = 20; rr < 256; rr += 18) { x.beginPath(); x.arc(256, 256, rr, 0, 7); x.stroke(); }
    const rug = new T.Mesh(keep(new T.CircleGeometry(1.55, 64)), std({ map: keep(canvasTex(rc)), roughness: 1, normalMap: H.weaveN })); rug.rotation.x = -Math.PI / 2; rug.position.set(fx, 0.006, fz); g.add(rug); }
  for (const x of [fx - 1.7, fx + 1.7]) { cyl(0.24, 0.24, 0.04, marbleTopM, x, 0.5, 3.2, g, 28); cyl(0.04, 0.12, 0.48, M.brass, x, 0.24, 3.2, g, 12); }
  box(0.22, 0.04, 0.16, std({ color: '#2f4d6b' }), fx - 1.7, 0.54, 3.2, g); cyl(0.05, 0.05, 0.12, porcelain, fx + 1.7, 0.58, 3.2, g, 14);
  // güneybatı: cama bakan okuma şezlongu + yanında ayaklı lamba, köşede teleskop
  { const lg = new T.Group(); lg.position.set(-4.3, 0, -4.85); lg.rotation.y = -Math.PI / 2; g.add(lg);
    box(0.7, 0.2, 1.8, walnutM, 0, 0.1, 0, lg);
    const cu = new T.Mesh(pillowGeo(0.66, 0.16, 1.3, 0.6), linen); cu.position.set(0, 0.28, 0.22); lg.add(cu);
    const bk = new T.Mesh(pillowGeo(0.66, 0.16, 0.65, 0.6), linen); bk.position.set(0, 0.5, -0.6); bk.rotation.x = 0.75; lg.add(bk);
    const tw = new T.Mesh(pillowGeo(0.5, 0.05, 0.5, 0.4), velvet); tw.position.set(0, 0.38, 0.5); lg.add(tw); }
  { const fl = new T.Group(); fl.position.set(-5.5, 0, -4.2); g.add(fl);
    cyl(0.14, 0.16, 0.03, M.brass, 0, 0.015, 0, fl, 18); cyl(0.012, 0.012, 1.55, M.brass, 0, 0.8, 0, fl, 8);
    const sh = new T.Mesh(keep(new T.CylinderGeometry(0.15, 0.2, 0.25, 26, 1, true)), std({ color: '#f3ead8', emissive: '#8a6a3a', emissiveIntensity: 0.8, side: T.DoubleSide })); sh.position.y = 1.62; fl.add(sh);
    const L = new T.PointLight('#ffdcae', 8 * PH.lamps, 3, 2); L.position.y = 1.5; fl.add(L); }
  { const t = new T.Group(); t.position.set(-6.25, 0, -5.0); t.rotation.y = 0.8; g.add(t);
    for (let i = 0; i < 3; i++) { const a = i * 2.094; const lgg = cyl(0.012, 0.012, 1.15, M.brass, Math.cos(a) * 0.2, 0.55, Math.sin(a) * 0.2, t, 6); lgg.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); }
    const tb = cyl(0.06, 0.045, 0.95, std({ color: '#efeae2', roughness: 0.3 }), 0, 1.25, 0, t, 20); tb.rotation.x = 1.0; tb.rotation.y = 0.4;
    cyl(0.065, 0.065, 0.06, M.brass, 0, 1.25, 0, t, 16); }
  plant(-6.35, 3.3, 1.5, g); plant(-2.0, -5.05, 1.3, g); plant(-2.7, 3.35, 1.2, g); plant(1.6, 3.35, 1.4, g); plant(5.0, 3.3, 1.2, g);
  { const L = new T.PointLight('#ffe0b8', 22 * PH.lamps, 0, 1.6); L.position.set(-4.5, 3.0, -1.9); g.add(L); }
  g.traverse(o => { o.userData.fixed = true; });

  // ---- açık güverte: jakuzi, şezlonglar, saksılar ----
  { const d = A.roofDeck;
    const jx = -1.25, jz = 4.1, jw = 1.9, jd = 1.55;
    box(jw, 0.72, jd, teak, jx, 0.36, jz, d);
    const wc = document.createElement('canvas'); wc.width = wc.height = 256; const x = wc.getContext('2d'); const wg = x.createRadialGradient(128, 128, 10, 128, 128, 180); wg.addColorStop(0, night ? '#3fb6d8' : '#7fd8ea'); wg.addColorStop(1, night ? '#0d5f86' : '#2c9cc2'); x.fillStyle = wg; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2; for (let i = 0; i < 24; i++) { x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 20, 0, 3); x.stroke(); }
    const water = plane(jw - 0.2, jd - 0.2, basic(wc, { color: night ? '#c8f2ff' : '#ffffff' }), jx, 0.727, jz, -Math.PI / 2, 0, d); void water;
    box(jw, 0.05, 0.1, marbleTopM, jx, 0.74, jz - jd / 2 + 0.05, d); box(jw, 0.05, 0.1, marbleTopM, jx, 0.74, jz + jd / 2 - 0.05, d);
    box(0.1, 0.05, jd, marbleTopM, jx - jw / 2 + 0.05, 0.74, jz, d); box(0.1, 0.05, jd, marbleTopM, jx + jw / 2 - 0.05, 0.74, jz, d);
    box(0.9, 0.2, 0.32, teak, jx + 0.2, 0.1, jz - jd / 2 - 0.16, d);
    for (const lx of [2.1, 3.0]) { const lg = new T.Group(); lg.position.set(lx, 0, 4.05); d.add(lg);
      box(0.68, 0.06, 1.9, teak, 0, 0.3, 0, lg); for (const [a, b2] of [[-0.3, -0.85], [0.3, -0.85], [-0.3, 0.85], [0.3, 0.85]]) box(0.05, 0.28, 0.05, teak, a, 0.14, b2, lg);
      const cu = new T.Mesh(pillowGeo(0.62, 0.08, 1.35, 0.5), cushionM); cu.position.set(0, 0.38, 0.25); lg.add(cu);
      const bk = new T.Mesh(pillowGeo(0.62, 0.08, 0.6, 0.5), cushionM); bk.position.set(0, 0.55, -0.62); bk.rotation.x = 0.7; lg.add(bk);
      const tw = new T.Mesh(pillowGeo(0.4, 0.04, 0.55, 0.4), std({ color: lx < 2.5 ? '#5b8fa8' : '#e7c9b8', roughness: 1 })); tw.position.set(0, 0.44, 0.45); lg.add(tw); }
    cyl(0.17, 0.17, 0.45, concrete, 2.55, 0.225, 3.4, d, 20);
    for (const [px, pz] of [[4.2, 4.7], [5.0, 4.7]]) { box(0.7, 0.5, 0.5, concrete, px, 0.25, pz, d); for (let i = 0; i < 10; i++) { const gr = cyl(0.008, 0.002, 0.7, M.green, px + Math.sin(i * 1.7) * 0.22, 0.85, pz + Math.cos(i * 2.3) * 0.15, d, 4); gr.rotation.set(Math.sin(i) * 0.3, 0, Math.cos(i) * 0.3); } }
    plant(4.6, 3.6, 1.3, d);
    for (const [lx, lz] of [[-2.3, 3.3], [0.2, 4.9], [2.8, 3.3]]) { cyl(0.08, 0.08, 0.35, M.black, lx, 0.175, lz, d, 6); const lb = new T.Mesh(keep(new T.SphereGeometry(0.045, 10, 8)), glowM); lb.position.set(lx, 0.2, lz); d.add(lb); } }

  for (const [k, gg] of Object.entries(A)) gg.traverse(o => { if (o.isMesh) o.userData.spot = k; });
  rfac.traverse(o => { o.userData.arch = true; });
  return { rf, rfac };
}

// ---- Genişletme: üst katlar çekirdeğin (merdiven + asansör) batısına ve kuzey/güneyine doğru S kat açılır ----
// Çekirdek sütunu (x ≥ W/2) ve z ∈ [ZS, ZB] bandı yerinde kalır; alt kat hiç değişmez.
export function makeWarp(W, S = 1.8) {
  const P = LOWER(W), xp = W / 2, z0 = P.ZS, z1 = P.ZB;
  const wx = x => (x < xp ? xp + (x - xp) * S : x);
  const wz = z => (z < z0 ? z0 + (z - z0) * S : z > z1 ? z1 + (z - z1) * S : z);
  const ux = x => (x < xp ? xp + (x - xp) / S : x);
  const uz = z => (z < z0 ? z0 + (z - z0) / S : z > z1 ? z1 + (z - z1) / S : z);
  return { S, wx, wz, ux, uz };
}

// Bir katı genişlet: mimari (duvar, döşeme, tavan, cam) köşelerinden çarpıtılır; eşyalar boyutunu korur,
// birbirine değenler tek parça taşınır, duvara yakın olanlar duvarla birlikte gider, sarkıtlar altındakini izler.
function warpGroup(T, root, WP, isArch, keep, faceBoxes) {
  const { wx, wz } = WP;
  root.updateMatrixWorld(true);
  const objs = []; root.traverse(o => { if (o !== root && (o.isMesh || o.isLight)) objs.push(o); });
  for (const o of objs) root.attach(o);
  for (const c of root.children.slice()) if (!c.isMesh && !c.isLight && !c.children.length) root.remove(c);
  root.updateMatrixWorld(true);
  const arch = [], items = [], lights = [], bigInst = [];
  const bbOf = o => {
    if (o.isInstancedMesh) { o.computeBoundingBox(); return o.boundingBox.clone().applyMatrix4(o.matrix); }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    return o.geometry.boundingBox.clone().applyMatrix4(o.matrix);
  };
  for (const o of root.children) {
    if (o.userData.fixed) continue;
    if (o.isLight) { lights.push(o); continue; }
    if (!o.isMesh) continue;
    const b = bbOf(o), ext = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    if (o.isInstancedMesh) { (ext > 3.4 ? bigInst : items).push({ o, b }); continue; }
    if (isArch(o) || ext > 3.4) arch.push({ o, b }); else items.push({ o, b });
  }
  // duvar yüzleri (yapışma için), çarpıtmadan önceki konumlarıyla
  const fx = [], fz = [], ry = root.position.y;
  for (const b of faceBoxes) {
    const sx = b.max.x - b.min.x, sz = b.max.z - b.min.z, sy = b.max.y - b.min.y;
    if (sy < 0.9) continue;
    if (sx < 0.3 && sz > 0.2) fx.push({ a: b.min.x, b: b.max.x, lo: b.min.z, hi: b.max.z, y0: b.min.y - ry, y1: b.max.y - ry });
    if (sz < 0.3 && sx > 0.2) fz.push({ a: b.min.z, b: b.max.z, lo: b.min.x, hi: b.max.x, y0: b.min.y - ry, y1: b.max.y - ry });
  }
  // mimari: köşe noktalarını çarpıt (düz yatay düzlemlerde doku yoğunluğu korunur)
  for (const { o } of arch) {
    const g = keep(o.geometry.clone()); g.applyMatrix4(o.matrix);
    const pa = g.attributes.position, uv = g.attributes.uv, before = [];
    for (let i = 0; i < pa.count; i++) before.push([pa.getX(i), pa.getZ(i)]);
    for (let i = 0; i < pa.count; i++) pa.setXYZ(i, wx(pa.getX(i)), pa.getY(i), wz(pa.getZ(i)));
    if (uv && o.geometry.type === 'PlaneGeometry') {
      let flatY = true; for (let i = 1; i < pa.count; i++) if (Math.abs(pa.getY(i) - pa.getY(0)) > 1e-4) flatY = false;
      if (flatY) for (const k of [0, 1]) {
        const get = i => (k ? uv.getY(i) : uv.getX(i)), oth = i => (k ? uv.getX(i) : uv.getY(i));
        let i0 = 0; for (let i = 1; i < uv.count; i++) if (get(i) < get(i0)) i0 = i;
        let i1 = -1; for (let i = 0; i < uv.count; i++) if (Math.abs(get(i) - get(i0)) > 1e-6 && Math.abs(oth(i) - oth(i0)) < 1e-6) { i1 = i; break; }
        if (i1 < 0) continue;
        const ax = Math.abs(before[i1][0] - before[i0][0]) > Math.abs(before[i1][1] - before[i0][1]) ? 0 : 1;
        const oldE = Math.abs(before[i1][ax] - before[i0][ax]), newE = Math.abs(ax ? pa.getZ(i1) - pa.getZ(i0) : pa.getX(i1) - pa.getX(i0));
        if (oldE < 1e-6) continue;
        const ratio = newE / oldE, base = get(i0);
        for (let i = 0; i < uv.count; i++) { const v = base + (get(i) - base) * ratio; if (k) uv.setY(i, v); else uv.setX(i, v); }
        uv.needsUpdate = true;
      }
    }
    pa.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
    o.geometry = g; o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1);
  }
  // büyük çoğaltılmış nesneler (yaprak, ampul dizisi): her biri kendi yerine
  const m = new T.Matrix4(), w = new T.Matrix4(), inv = new T.Matrix4(), p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
  for (const { o } of bigInst) {
    inv.copy(o.matrix).invert();
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); w.multiplyMatrices(o.matrix, m); w.decompose(p, q, s); p.x = wx(p.x); p.z = wz(p.z); w.compose(p, q, s); m.multiplyMatrices(inv, w); o.setMatrixAt(i, m); }
    o.instanceMatrix.needsUpdate = true; o.computeBoundingBox(); o.computeBoundingSphere();
  }
  // eşyalar: değen parçalar kümelenir
  const n = items.length, par = items.map((_, i) => i), find = i => (par[i] === i ? i : (par[i] = find(par[i])));
  const flat = b => b.min.y < 0.03 && b.max.y - b.min.y < 0.04 && Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > 0.6; // yerdeki halılar
  const E = 0.012;
  for (let i = 0; i < n; i++) {
    const a = items[i].b; if (flat(a)) continue;
    for (let j = i + 1; j < n; j++) {
      const c = items[j].b; if (flat(c)) continue;
      if (a.min.x - E <= c.max.x && c.min.x - E <= a.max.x && a.min.y - E <= c.max.y && c.min.y - E <= a.max.y && a.min.z - E <= c.max.z && c.min.z - E <= a.max.z) par[find(i)] = find(j);
    }
  }
  const groups = new Map();
  items.forEach((it, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, { list: [], b: it.b.clone() }); const G = groups.get(r); G.list.push(it.o); G.b.union(it.b); });
  const disp = (B, axis, lim = 0.45) => {
    const faces = axis === 'x' ? fx : fz, f = axis === 'x' ? wx : wz;
    const mn = axis === 'x' ? B.min.x : B.min.z, mx = axis === 'x' ? B.max.x : B.max.z, lo = axis === 'x' ? B.min.z : B.min.x, hi = axis === 'x' ? B.max.z : B.max.x;
    let best = null, gap = lim;
    for (const F of faces) {
      if (F.hi < lo - 0.05 || F.lo > hi + 0.05 || F.y1 < B.min.y + 0.05 || F.y0 > B.max.y - 0.05) continue;
      const g1 = mn - F.b; if (g1 > -0.06 && g1 < gap) { gap = g1; best = F.b; }
      const g2 = F.a - mx; if (g2 > -0.06 && g2 < gap) { gap = g2; best = F.a; }
    }
    const c = (mn + mx) / 2;
    return best === null ? f(c) - c : f(best) - best;
  };
  const G = [...groups.values()];
  for (const g of G) { const lim = Math.max(0.45, ...g.list.map(o => o.userData.snap || 0)); g.noSat = g.list.some(o => o.userData.noSat); g.dx = disp(g.b, 'x', lim); g.dz = disp(g.b, 'z', lim); g.hang = g.b.min.y > 1.3; }
  const support = (x, z, y) => {
    let best = null;
    for (const g of G) { if (g.hang || g.b.max.y > y + 0.01) continue; if (x < g.b.min.x || x > g.b.max.x || z < g.b.min.z || z > g.b.max.z) continue; if (!best || g.b.max.y > best.b.max.y) best = g; }
    return best;
  };
  const area = b => (b.max.x - b.min.x) * (b.max.z - b.min.z);
  const isFlat = g => g.b.min.y < 0.03 && g.b.max.y - g.b.min.y < 0.04;
  const gapXZ = (a, c) => Math.hypot(Math.max(0, a.min.x - c.max.x, c.min.x - a.max.x), Math.max(0, a.min.z - c.max.z, c.min.z - a.max.z));
  // iki eşya arasında duvar var mı (ayrı odalar)?
  const wallBetween = (a, c) => {
    const ax = (a.min.x + a.max.x) / 2, az = (a.min.z + a.max.z) / 2, cx = (c.min.x + c.max.x) / 2, cz = (c.min.z + c.max.z) / 2, y0 = Math.max(a.min.y, c.min.y), y1 = Math.min(a.max.y, c.max.y) + 0.5;
    for (const F of fx) { const m = (F.a + F.b) / 2; if (F.y1 < y0 || F.y0 > y1 || (m - ax) * (m - cx) >= 0) continue; const t = (m - ax) / (cx - ax), zc = az + (cz - az) * t; if (zc >= F.lo - 0.02 && zc <= F.hi + 0.02) return true; }
    for (const F of fz) { const m = (F.a + F.b) / 2; if (F.y1 < y0 || F.y0 > y1 || (m - az) * (m - cz) >= 0) continue; const t = (m - az) / (cz - az), xc = ax + (cx - ax) * t; if (xc >= F.lo - 0.02 && xc <= F.hi + 0.02) return true; }
    return false;
  };
  const bigs = G.filter(g => !g.hang && !isFlat(g) && area(g.b) >= 0.75);
  for (const g of G) {
    if (g.hang || g.noSat || isFlat(g) || area(g.b) >= 0.75) continue;
    let best = null, bd = 0.8; for (const h of bigs) { const d = gapXZ(g.b, h.b); if (d < bd && !wallBetween(g.b, h.b)) { bd = d; best = h; } }
    if (best) { g.dx = best.dx; g.dz = best.dz; }
  }
  for (const g of G) if (isFlat(g)) {
    let best = null; for (const h of bigs) { const cx = (h.b.min.x + h.b.max.x) / 2, cz = (h.b.min.z + h.b.max.z) / 2; if (cx >= g.b.min.x && cx <= g.b.max.x && cz >= g.b.min.z && cz <= g.b.max.z && (!best || area(h.b) > area(best.b))) best = h; }
    if (best) { g.dx = best.dx; g.dz = best.dz; }
  }
  for (const g of G) if (g.hang) { const sp = support((g.b.min.x + g.b.max.x) / 2, (g.b.min.z + g.b.max.z) / 2, g.b.min.y); if (sp) { g.dx = sp.dx; g.dz = sp.dz; } }
  for (const g of G) for (const o of g.list) { o.position.x += g.dx; o.position.z += g.dz; }
  for (const L of lights) {
    const sp = support(L.position.x, L.position.z, L.position.y);
    if (sp) { L.position.x += sp.dx; L.position.z += sp.dz; } else { L.position.x = wx(L.position.x); L.position.z = wz(L.position.z); }
  }
  root.updateMatrixWorld(true);
}

// Bölgeler ve kapılar (gezinme rotası için)
export function zoneGraph(W, DOOR) {
  const P = LOWER(W), WP = makeWarp(W), LOWZ = new Set(['study', 'garden', 'hall', 'bath']);
  const zoneOf = p0 => {
    const up = (p0.y ?? 1.6) > P.UP + 0.4, p = up ? { x: WP.ux(p0.x), y: p0.y, z: WP.uz(p0.z) } : p0;
    if ((p.y ?? 1.6) > 3 * P.UP + 0.4) {
      const x = p0.x, z = p0.z;
      if (z > WP.wz(3.06)) return 'roofDeck';
      if (x > -2.3 && x < 2.5 && z > -4.45 && z < 0.65) return 'roofLib';
      return x < -2.3 ? 'roofWest' : 'roofIn';
    }
    if ((p.y ?? 1.6) > 2 * P.UP + 0.4) {
      if (p.x < W / 2 + 0.06 && p.z < P.ZF + 0.06) return 'master';
      if (p.x < 0.36) return p.z < 2.6 ? 'dressing' : 'ensuite';
      return p.z > 2.06 ? (p.x < 3.46 ? 'guest' : 'bath2') : 'f2hall';
    }
    if ((p.y ?? 1.6) > P.UP + 0.4) return p.z > 5.06 ? 'terrace' : (p.x > W / 2 + 0.06 && p.z > P.ZB + 0.06 && p.z < 3.46) ? 'wc1' : 'f1';
    return p.x < -W / 2 ? 'garden' : p.x <= W / 2 + 0.06 ? 'study' : p.z > P.ZB + 0.06 ? 'bath' : 'hall';
  };
  // kapı: [bölge A, A tarafındaki nokta, bölge B, B tarafındaki nokta]
  const doors = [
    ['study', [-W / 2 + 0.7, DOOR.z], 'garden', [-W / 2 - 0.9, DOOR.z]],
    ['study', [W / 2 - 0.7, P.door.z], 'hall', [W / 2 + 0.9, P.door.z]],
    ['hall', [P.bathDoor.x, P.ZB - 0.6], 'bath', [P.bathDoor.x, P.ZB + 0.7]],
    ['f1', [3.16, P.ZB - 0.6], 'wc1', [3.16, P.ZB + 0.6]],
    ['f1', [1.9, 4.2], 'terrace', [1.9, 5.9]],
    ['f2hall', [1.75, 0.15], 'master', [1.75, -1.3]],
    ['master', [-0.6, -1.3], 'dressing', [-0.6, 0.05]],
    ['dressing', [-1.2, 2.05], 'ensuite', [-1.2, 3.2]],
    ['f2hall', [2.96, 1.4], 'guest', [2.96, 2.8]],
    ['f2hall', [3.97, 1.4], 'bath2', [3.97, 2.8]],
    ['roofIn', [-0.2, 2.6], 'roofDeck', [-0.2, 5.0]],
    ['roofIn', [-1.6, 2.45], 'roofWest', [-3.25, 2.45]],
    ['roofWest', [-3.25, -1.9], 'roofLib', [-1.4, -1.9]],
  ];
  function route(from, to) {
    if (from === to) return [];
    const prev = { [from]: null }, q = [from];
    while (q.length) {
      const z = q.shift(); if (z === to) break;
      for (const d of doors) for (const [a, pa, b, pb] of [[d[0], d[1], d[2], d[3]], [d[2], d[3], d[0], d[1]]]) if (a === z && !(b in prev)) { prev[b] = { z, pa, pb }; q.push(b); }
    }
    const path = []; let z = to;
    const wp = (pt, zn) => (LOWZ.has(zn) || zn.startsWith('roof') ? pt : [WP.wx(pt[0]), WP.wz(pt[1])]);
    while (prev[z]) { path.unshift([wp(prev[z].pa, prev[z].z), wp(prev[z].pb, z)]); z = prev[z].z; }
    return path;
  }
  return { zoneOf, route };
}
