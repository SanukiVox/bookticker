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
  const XA = W / 2 + 0.13, XB = XA + 2.7, ZS = -4.6, ZF = -0.6, ZB = 1.9, ZN = 5.0, UP = 3.8, TOP = 7.3;
  return { XA, XB, ZS, ZF, ZB, ZN, UP, TOP, door: { z: 0.66, w: 0.96, h: 2.2 }, bathDoor: { x: 3.5, w: 0.84, h: 2.15 }, lift: { x: XB - 0.52, z: ZB - 0.55, r: 0.48 } };
};

// Alt kat holü + merdiven + banyo
export function buildLowerHall(H) {
  const { T, M, box, cyl, keep, canvasTex, pillowGeo, windowCanvas, phase, PH, W, CEIL } = H;
  const P = LOWER(W), { XA, XB, ZS, ZF, ZB, ZN, UP, TOP } = P, WT = 0.12;
  const root = new T.Group();
  const hall = new T.Group(), bath = new T.Group(); root.add(hall, bath);
  const std = (o) => keep(new T.MeshStandardMaterial(o));
  const tex = (c, rx, ry) => { const t = keep(canvasTex(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); return t; };
  const plane = (w, h, mat, x, y, z, rx, ry, par) => { const m = new T.Mesh(keep(new T.PlaneGeometry(w, h)), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); par.add(m); return m; };
  // duvar kutusu: iki uç arasında (x ya da z boyunca), y0..y1
  const wallX = (x, z0, z1, y0, y1, mat, par) => box(WT, y1 - y0, z1 - z0, mat, x, (y0 + y1) / 2, (z0 + z1) / 2, par);
  const wallZ = (z, x0, x1, y0, y1, mat, par) => box(x1 - x0, y1 - y0, WT, mat, (x0 + x1) / 2, (y0 + y1) / 2, z, par);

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
  plane(XB - XA, ZB - ZF, oakM, (XA + XB) / 2, UP + 0.002, (ZF + ZB) / 2, -Math.PI / 2, 0, hall);    // üst kat zemini (merdiven başı)
  plane(XB - XA, ZB - ZS, M.ceiling, (XA + XB) / 2, TOP, (ZS + ZB) / 2, Math.PI / 2, 0, hall);        // merdiven boşluğu tavanı

  // ---- duvarlar ----
  const d = P.door, dz0 = d.z - d.w / 2, dz1 = d.z + d.w / 2;
  const xw = W / 2 + 0.01 + WT / 2;
  wallX(xw, ZS - WT, dz0, 0, TOP, M.plaster, hall); wallX(xw, dz1, ZB + WT, 0, TOP, M.plaster, hall); wallX(xw, dz0, dz1, d.h, TOP, M.plaster, hall);
  wallX(xw, ZB + WT, ZN + WT, 0, UP, M.plaster, bath);
  wallX(XB + WT / 2, ZS - WT, ZN + WT, 0, TOP, M.plaster, hall);
  // güney duvarı: yüksek pencere boşluğu
  const wx0 = 3.35, wx1 = 4.75, wy0 = 2.3, wy1 = 6.7, zs = ZS - WT / 2;
  wallZ(zs, XA - WT, wx0, 0, TOP, M.plaster, hall); wallZ(zs, wx1, XB + WT, 0, TOP, M.plaster, hall);
  wallZ(zs, wx0, wx1, 0, wy0, M.plaster, hall); wallZ(zs, wx0, wx1, wy1, TOP, M.plaster, hall);
  { const wt = keep(canvasTex(windowCanvas(phase))); const win = plane(wx1 - wx0, wy1 - wy0, keep(new T.MeshBasicMaterial({ map: wt })), (wx0 + wx1) / 2, (wy0 + wy1) / 2, ZS - 0.02, 0, 0, hall); void win;
    for (const xx of [wx0, (wx0 + wx1) / 2, wx1]) box(0.05, wy1 - wy0, 0.08, M.dark, xx, (wy0 + wy1) / 2, ZS + 0.01, hall);
    for (const yy of [wy0, wy0 + (wy1 - wy0) * 0.62, wy1]) box(wx1 - wx0, 0.05, 0.08, M.dark, (wx0 + wx1) / 2, yy, ZS + 0.01, hall);
    box(wx1 - wx0 + 0.12, 0.05, 0.22, marbleTopM, (wx0 + wx1) / 2, wy0 - 0.02, ZS + 0.08, hall); }
  // hol / banyo arası (kapılı)
  const bd = P.bathDoor, bx0 = bd.x - bd.w / 2, bx1 = bd.x + bd.w / 2, zb = ZB + WT / 2;
  wallZ(zb, XA, bx0, 0, CEIL, M.plaster, hall); wallZ(zb, bx1, XB, 0, CEIL, M.plaster, hall); wallZ(zb, bx0, bx1, bd.h, CEIL, M.plaster, hall);
  wallZ(ZN + WT / 2, XA, XB, 0, UP, M.plaster, bath);
  wallZ(ZB + WT / 2, XA, XB, UP, TOP, M.plaster, hall); // merdiven başının arka duvarı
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
    return g;
  };
  { const lf = leaf(d.w - 0.02, d.h - 0.01, walnutM); lf.position.set(W / 2 + 0.17, 0, dz0 + 0.02); lf.rotation.y = Math.PI / 2; hall.add(lf); }
  casing(bath, [[0.06, bd.h + 0.06, 0.2, bx0 - 0.03, (bd.h + 0.06) / 2, ZB + WT / 2], [0.06, bd.h + 0.06, 0.2, bx1 + 0.03, (bd.h + 0.06) / 2, ZB + WT / 2], [bd.w + 0.12, 0.06, 0.2, bd.x, bd.h + 0.03, ZB + WT / 2]]);
  { const lf = leaf(bd.w - 0.02, bd.h - 0.01, walnutM); lf.position.set(bx1 - 0.01, 0, ZB + WT + 0.03); lf.rotation.y = 0; bath.add(lf); }

  // ---- U merdiven: yüzer meşe basamaklar, cam korkuluk, pirinç küpeşte ----
  const R = (UP / 20), TR = 0.27, f1x = [XB - 1.05, XB - 0.03], f2x = [XA + 0.03, XA + 1.03], zTop = ZF - 0.1, zLand = zTop - 10 * TR;
  const steps = new T.Group(); hall.add(steps);
  for (let i = 0; i < 10; i++) {
    box(f1x[1] - f1x[0], 0.06, TR + 0.02, oakM, (f1x[0] + f1x[1]) / 2, (i + 1) * R - 0.03, zTop - (i + 0.5) * TR, steps);
    box(f2x[1] - f2x[0], 0.06, TR + 0.02, oakM, (f2x[0] + f2x[1]) / 2, UP / 2 + (i + 1) * R - 0.03, zLand + (i + 0.5) * TR, steps);
    // ince LED basamak ışığı (duvar tarafı)
    box(0.02, 0.012, TR * 0.7, ledM, f1x[1] - 0.01, (i + 1) * R + 0.12, zTop - (i + 0.5) * TR, steps);
  }
  box(XB - XA - 0.06, 0.2, zLand - ZS + 0.02, oakM, (XA + XB) / 2, UP / 2 - 0.1, (ZS + zLand) / 2, steps); // sahanlık
  // basamak altı taşıyıcı (kesintisiz kiriş)
  const slope = Math.atan2(UP / 2, 10 * TR), runL = Math.hypot(UP / 2, 10 * TR);
  { const s1 = box(0.06, 0.28, runL, M.white, f1x[0] + 0.03, UP / 4 - 0.12, (zTop + zLand) / 2, steps); s1.rotation.x = slope;
    const s2 = box(0.06, 0.28, runL, M.white, f2x[1] - 0.03, UP * 0.75 - 0.12, (zTop + zLand) / 2, steps); s2.rotation.x = -slope; }
  // cam korkuluk + küpeşte (iki kolun iç kenarında ve üst katta boşluk kenarında)
  const rail = (x, y0, zA, zB, rise) => {
    const len = Math.hypot(zB - zA, rise), ang = Math.atan2(rise, zB - zA);
    const gp = box(0.015, 0.95, len, glassM, x, y0 + rise / 2 + 0.5, (zA + zB) / 2, steps); gp.rotation.x = -ang;
    const hr = new T.Mesh(keep(new T.CylinderGeometry(0.022, 0.022, len + 0.1, 12)), M.brass); hr.rotation.x = Math.PI / 2 - ang; hr.position.set(x, y0 + rise / 2 + 1.0, (zA + zB) / 2); steps.add(hr);
  };
  rail(f1x[0] - 0.01, 0, zTop, zLand, UP / 2);
  rail(f2x[1] + 0.01, UP / 2, zLand, zTop, UP / 2);
  { const x0 = f2x[1] + 0.02, len = XB - x0;
    box(len, 1.0, 0.015, glassM, x0 + len / 2, UP + 0.5, ZF - 0.02, hall);
    const hr = new T.Mesh(keep(new T.CylinderGeometry(0.022, 0.022, len, 12)), M.brass); hr.rotation.z = Math.PI / 2; hr.position.set(x0 + len / 2, UP + 1.0, ZF - 0.02); hall.add(hr);
    box(XB - XA, 0.3, 0.04, M.white, (XA + XB) / 2, CEIL + 0.15, ZF - 0.02, hall); }
  // duvar küpeştesi
  { const hr = new T.Mesh(keep(new T.CylinderGeometry(0.018, 0.018, runL, 10)), M.brass); hr.rotation.x = Math.PI / 2 + slope; hr.position.set(XB - 0.06, UP / 4 + 0.9, (zTop + zLand) / 2); hall.add(hr); }

  // ---- merdiven boşluğu avizesi: farklı boylarda cam küreler ----
  { const ch = new T.Group(); ch.position.set((f1x[0] + f2x[1]) / 2, TOP, (ZS + ZF) / 2); hall.add(ch);
    cyl(0.25, 0.25, 0.03, M.brass, 0, -0.015, 0, ch, 32);
    let s = 5; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const globe = keep(new T.SphereGeometry(0.085, 18, 12));
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4, r = 0.08 + rnd() * 0.2, drop = 1.4 + rnd() * 1.6, x = Math.cos(a) * r, z = Math.sin(a) * r;
      cyl(0.003, 0.003, drop, M.metal, x, -drop / 2, z, ch, 4);
      const gl = new T.Mesh(globe, glowM); gl.position.set(x, -drop - 0.08, z); ch.add(gl);
    }
    const L1 = new T.PointLight('#ffdcae', 110 * PH.lamps, 0, 1.6); L1.position.set(0, -2.6, 0); ch.add(L1); }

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
  // üst kat merdiven başı: konsol ve tablo
  { box(1.4, 0.04, 0.38, marbleTopM, XA + 0.85, UP + 0.8, ZB - 0.2, hall);
    for (const lx of [-0.62, 0.62]) box(0.03, 0.8, 0.3, M.brass, XA + 0.85 + lx, UP + 0.4, ZB - 0.2, hall);
    const ac = document.createElement('canvas'); ac.width = 400; ac.height = 520; const x = ac.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 400, 520); gr.addColorStop(0, '#d9c3a0'); gr.addColorStop(1, '#8c6b4f'); x.fillStyle = gr; x.fillRect(0, 0, 400, 520);
    x.fillStyle = 'rgba(40,30,25,.75)'; x.beginPath(); x.arc(200, 230, 120, 0, 7); x.fill(); x.fillStyle = '#efe3cf'; x.fillRect(60, 380, 280, 14);
    plane(1.0, 1.3, std({ map: keep(canvasTex(ac)), roughness: 0.8 }), XA + 0.85, UP + 1.85, ZB - 0.01, 0, Math.PI, hall);
    box(1.08, 1.38, 0.03, M.brass, XA + 0.85, UP + 1.85, ZB, hall); }

  // ---- ev asansörü: pirinç çerçeveli silindir cam kabin, tüm katlara ----
  { const Lf = P.lift, lg = new T.Group(); lg.position.set(Lf.x, 0, Lf.z); hall.add(lg);
    const open0 = Math.atan2(-0.82, -0.57), gap = 1.15, H = TOP - 0.02;
    const tube = new T.Mesh(keep(new T.CylinderGeometry(Lf.r, Lf.r, H, 48, 1, true, open0 + gap / 2, Math.PI * 2 - gap)), std({ color: '#e6f2f0', roughness: 0.03, transparent: true, opacity: 0.2, side: T.DoubleSide }));
    tube.position.y = H / 2; lg.add(tube);
    const ringG = keep(new T.TorusGeometry(Lf.r + 0.015, 0.022, 10, 56));
    for (const y of [0.03, 2.25, CEIL, UP + 0.03, UP + 2.25, H - 0.03]) { const rg = new T.Mesh(ringG, M.brass); rg.rotation.x = Math.PI / 2; rg.position.y = y; lg.add(rg); }
    for (const a of [open0 + gap / 2, open0 - gap / 2, open0 + Math.PI]) cyl(0.022, 0.022, H, M.brass, Math.sin(a) * (Lf.r + 0.015), H / 2, Math.cos(a) * (Lf.r + 0.015), lg, 10);
    // kabin: zemin, tavan ışığı, küpeşte
    cyl(Lf.r - 0.01, Lf.r - 0.01, 0.06, oakM, 0, 0.03, 0, lg, 40);
    cyl(Lf.r - 0.02, Lf.r - 0.02, 0.05, M.white, 0, 2.27, 0, lg, 40);
    const cl = new T.Mesh(keep(new T.CircleGeometry(Lf.r - 0.1, 32)), ledM); cl.rotation.x = Math.PI / 2; cl.position.y = 2.24; lg.add(cl);
    const hr = new T.Mesh(keep(new T.TorusGeometry(Lf.r - 0.05, 0.012, 8, 40, Math.PI * 2 - gap - 0.4)), M.brass); hr.rotation.set(Math.PI / 2, 0, -(open0 + gap / 2 + 0.2) + Math.PI / 2); hr.position.y = 0.95; lg.add(hr);
    // kat düğme paneli (kapının yanında)
    const pa = open0 + gap / 2 + 0.12; const pn = box(0.07, 0.3, 0.02, std({ color: '#1d1f22', roughness: 0.3 }), Math.sin(pa) * (Lf.r + 0.05), 1.2, Math.cos(pa) * (Lf.r + 0.05), lg); pn.rotation.y = pa;
    for (let i = 0; i < 4; i++) { const bt = new T.Mesh(keep(new T.CircleGeometry(0.012, 12)), ledM); bt.position.set(Math.sin(pa) * (Lf.r + 0.062), 1.1 + i * 0.065, Math.cos(pa) * (Lf.r + 0.062)); bt.rotation.y = pa; lg.add(bt); }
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
  hall.traverse(o => { if (o.isMesh) { if (o.userData.spot !== 'lift') o.userData.spot = 'hall'; o.userData.noSunShadow = true; } });
  bath.traverse(o => { if (o.isMesh) { o.userData.spot = 'bath'; o.userData.noSunShadow = true; } });
  return root;
}

// Bölgeler ve kapılar (gezinme rotası için)
export function zoneGraph(W, DOOR) {
  const P = LOWER(W);
  const zoneOf = p => p.x < -W / 2 ? 'garden' : p.x <= W / 2 + 0.06 ? 'study' : p.z > P.ZB + 0.06 ? 'bath' : 'hall';
  // kapı: [bölge A, A tarafındaki nokta, bölge B, B tarafındaki nokta]
  const doors = [
    ['study', [-W / 2 + 0.7, DOOR.z], 'garden', [-W / 2 - 0.9, DOOR.z]],
    ['study', [W / 2 - 0.7, P.door.z], 'hall', [W / 2 + 0.9, P.door.z]],
    ['hall', [P.bathDoor.x, P.ZB - 0.6], 'bath', [P.bathDoor.x, P.ZB + 0.7]],
  ];
  function route(from, to) {
    if (from === to) return [];
    const prev = { [from]: null }, q = [from];
    while (q.length) {
      const z = q.shift(); if (z === to) break;
      for (const d of doors) for (const [a, pa, b, pb] of [[d[0], d[1], d[2], d[3]], [d[2], d[3], d[0], d[1]]]) if (a === z && !(b in prev)) { prev[b] = { z, pa, pb }; q.push(b); }
    }
    const path = []; let z = to;
    while (prev[z]) { path.unshift([prev[z].pa, prev[z].pb]); z = prev[z].z; }
    return path;
  }
  return { zoneOf, route };
}
