// Voilier de 10 m, repris de la scène vidéo. Coque, gréement, voiles, spi, équipage. Étrave vers -z, tribord vers +x. 1 unité = 1 m.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const PI = Math.PI, V = (x, y, z) => new T.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export function creeBateau(scene, soleilVue) {
  const B = new T.Group(); B.rotation.order = 'YXZ'; scene.add(B);
  const mats = {}, mat = (c, r = .5, m = 0) => mats[c + r + m] ||= new T.MeshStandardMaterial({ color: new T.Color(c), roughness: r, metalness: m });
  const add = (g, m, x = 0, y = 0, z = 0, p = B) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const rod = (a, b, r, m, p = B) => { const d = b.clone().sub(a), o = add(new T.CylinderGeometry(r, r, d.length(), 8), m, 0, 0, 0, p); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; };

  // --- coque et pont
  const beam = s => 1.68 * Math.pow(Math.sin(Math.min(1, Math.pow(s, .72) * 1.02) * PI * .5), .95) * (1 - .16 * Math.pow(s, 6)), sheer = s => 1.28 - .42 * s + .22 * s * s, deep = s => -.52 * Math.sin(PI * Math.min(1, .06 + s * .90));
  const garde = new Set();
  { const g = new T.BufferGeometry(), NS = 60, NP = 60, p = [], c = [], ix = [];
    for (let i = 0; i <= NS; i++) { const s = i / NS, b = beam(s), y1 = sheer(s), y0 = deep(s);
      for (let j = 0; j <= NP; j++) { const a = (j / NP - .5) * PI, k = Math.abs(a) / (PI / 2), y = lerp(y0, y1, Math.pow(k, 1.9)); p.push(Math.sign(a) * b * Math.pow(Math.sin(k * PI / 2), .62), y, -5 + 10 * s);
        c.push(...(y < .10 ? [.03, .07, .13] : y < .22 ? [.95, .28, .17] : y > y1 - .13 ? [.03, .09, .17] : [.93, .95, .95])); } }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NP; j++) { const a = i * (NP + 1) + j, b = a + NP + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals();
    garde.add(add(g, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .32, clearcoat: 1, clearcoatRoughness: .06, side: T.DoubleSide })));
    const cv = document.createElement('canvas'), al = (k => () => (k = (k * 16807) % 2147483647) / 2147483647)(11); cv.width = 512; cv.height = 1024; const x = cv.getContext('2d');
    for (let i = 0; i < 26; i++) { const X = i * 19.7; let y = -al() * 300; while (y < 1024) { const L = 330 + al() * 260, v = al() * 34 - 17; x.fillStyle = `rgb(${170 + v},${128 + v * .9},${84 + v * .7})`; x.fillRect(X, y, 20, L); for (let k = 0; k < 16; k++) { x.fillStyle = `rgba(${al() > .5 ? '70,42,18' : '225,185,135'},${.05 + al() * .1})`; x.fillRect(X + al() * 19, y + al() * L, 1 + al() * 1.5, 40 + al() * 200); } x.fillStyle = 'rgba(35,24,14,.8)'; x.fillRect(X, y, 20, 2); for (const c of [6, 14]) { x.fillStyle = 'rgba(60,36,16,.7)'; x.fillRect(X + c, y + 8, 2, 2); } y += L; } x.fillStyle = '#1d1712'; x.fillRect(X, 0, 2.2, 1024); }
    const tx = new T.CanvasTexture(cv); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.anisotropy = 8; tx.colorSpace = T.SRGBColorSpace;
    const d = new T.BufferGeometry(), dp = [], uv = [], di = [];
    for (let i = 0; i <= NS; i++) { const s = i / NS, b = beam(s) * .985; for (let j = 0; j <= 8; j++) { const k = j / 4 - 1; dp.push(k * b, sheer(s) - .03 + .07 * (1 - k * k) * Math.min(1, b), -5 + 10 * s); uv.push(k * b * .42, s); } }
    for (let i = 0; i < NS; i++) for (let j = 0; j < 8; j++) { const a = i * 9 + j, b = a + 9; di.push(a, b, a + 1, b, b + 1, a + 1); }
    d.setAttribute('position', new T.Float32BufferAttribute(dp, 3)); d.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); d.setIndex(di); d.computeVertexNormals();
    garde.add(add(d, new T.MeshStandardMaterial({ map: tx, roughness: .75, side: T.DoubleSide })));
    add(new T.BoxGeometry(beam(1) * 1.93, .72, .06), mat('#e9eeee', .3), 0, .74, 5); }

  // --- rouf, cockpit, gréement
  const white = mat('#eef2f1', .35), steel = mat('#c8d2d8', .25, .8), alu = mat('#dfe5e8', .35, .5), carbon = mat('#20282e', .35, .2), noir = mat('#0d1c28', .5);
  { const sh = new T.Shape(); sh.moveTo(-.95, 0); sh.lineTo(-.78, .42); sh.quadraticCurveTo(0, .56, .78, .42); sh.lineTo(.95, 0);
    const g = new T.ExtrudeGeometry(sh, { depth: 3.4, bevelEnabled: true, bevelSize: .05, bevelThickness: .12, bevelSegments: 3, steps: 12 }), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = cl(p.getZ(i) / 3.4); p.setY(i, p.getY(i) * (.25 + .75 * Math.pow(k, .6))); p.setX(i, p.getX(i) * (.62 + .38 * k)); } g.computeVertexNormals(); add(g, white, 0, .98, -2.4);
    for (const s of [-1, 1]) { const w = add(new T.BoxGeometry(.03, .15, 1.7), mat('#0b1822', .08, .3), s * .86, 1.18, 0); w.rotation.z = s * .38; w.rotation.y = s * -.06; }
    add(new T.BoxGeometry(.7, .05, .8), mat('#1b2c38', .1), 0, 1.5, .25); add(new T.BoxGeometry(1.5, .05, 3.3), mat('#3c2f22', .9), 0, 1.1, 3); }
  const roues = [];
  for (const s of [-1, 1]) {
    add(new T.BoxGeometry(.36, .26, 3.2), white, s * .98, 1.16, 2.8); rod(V(s * .62, 1.1, 3.8), V(s * .62, 1.75, 3.78), .06, white);
    const R = new T.Group(); R.position.set(s * .62, 1.75, 3.75); B.add(R); roues.push(R);
    const parts = [new T.TorusGeometry(.42, .035, 8, 28)]; for (let i = 0; i < 3; i++) parts.push(new T.CylinderGeometry(.015, .015, .84, 6).rotateZ(i * PI / 3)); garde.add(add(mergeGeometries(parts), carbon, 0, 0, 0, R));
    for (const z of [1.8, 2.7]) add(new T.CylinderGeometry(.11, .14, .22, 16), steel, s * 1.02, 1.4, z);
    let pv = null; for (const f of [.10, .26, .42, .58, .74, .92]) { const a = V(s * beam(f) * .95, sheer(f), -5 + 10 * f), b = a.clone().add(V(0, .62, 0)); rod(a, b, .018, steel); if (pv) { rod(pv, b, .009, steel); rod(pv.clone().add(V(0, -.3, 0)), b.clone().add(V(0, -.3, 0)), .007, steel); } pv = b; }
    rod(V(s * 1.55, 1.1, -.75), V(s * 1.15, 5.55, -.75), .016, steel); rod(V(s * 1.15, 5.55, -.75), V(s * 1.15, 9.75, -.75), .015, steel); rod(V(s * 1.15, 9.75, -.75), V(0, 13.6, -1), .014, steel); rod(V(s * 1.2, 1, 5), V(0, 14.5, -1), .012, steel);
    for (const y of [5.6, 9.8]) rod(V(s * 1.15, y - .05, -.75), V(0, y, -1), .035, alu);
  }
  rod(V(0, 1.2, -4.3), V(0, 1.42, -7.2), .075, carbon); rod(V(0, 1.3, -1), V(0, 14.6, -1), .095, alu);
  add(new T.CapsuleGeometry(.22, 1.5, 6, 14), noir, 0, -1.9, .2).rotation.x = PI / 2; add(new T.BoxGeometry(.13, 1.6, .9), noir, 0, -1.1, .1);
  const ETA = V(0, 1.45, -4.72), ETH = V(0, 13.3, -1.12); rod(ETA, ETH, .028, steel);
  // safran, visible et animé
  const safran = new T.Group(); safran.position.set(0, 0, 4.75); B.add(safran); garde.add(add(new T.BoxGeometry(.07, 1.5, .5), noir, 0, -.6, .1, safran));
  // girouette en tête de mât
  const gir = new T.Group(); gir.position.set(0, 14.85, -1); B.add(gir);
  { const m = new T.MeshStandardMaterial({ color: '#ff4a2e', emissive: '#ff4a2e', emissiveIntensity: .5 }); garde.add(add(mergeGeometries([new T.CylinderGeometry(.025, .025, 1.1, 6).rotateX(PI / 2), new T.ConeGeometry(.11, .34, 8).rotateX(-PI / 2).translate(0, 0, -.6), new T.BoxGeometry(.02, .26, .34).translate(0, 0, .5)]), m, 0, 0, 0, gir)); }

  // --- équipage : barreur debout côté au vent, équipiers assis au rappel ; chacun est fusionné par matériau
  const fusionne = (racine, saute = () => false) => { racine.updateMatrixWorld(true); const inv = racine.matrixWorld.clone().invert(), lots = new Map(), vieux = [];
    racine.traverse(o => { if (!o.isMesh || saute(o)) return; const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld).applyMatrix4(inv); g.deleteAttribute('uv'); if (!lots.has(o.material)) lots.set(o.material, []); lots.get(o.material).push(g); vieux.push(o); });
    for (const o of vieux) { o.removeFromParent(); o.geometry.dispose(); } for (const [m, gs] of lots) garde.add(add(mergeGeometries(gs), m, 0, 0, 0, racine)); };
  const equipier = (c, assis) => { const g = new T.Group(); B.add(g); const j = mat(c, .7), n = mat('#1b2733', .85), k = mat('#c98f69', .6), w = mat('#f2f4f4', .7), gil = mat('#c92a1e', .75), bot = mat('#e9ecec', .6);
    const os = (a, b, r, m) => { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), o = add(new T.CapsuleGeometry(r, L, 4, 10), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, g); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); };
    const hy = assis ? .16 : .86, inc = assis ? -.10 : .05; // face à -z
    for (const s of [-1, 1]) { const X = s * .11;
      if (assis) { os([X, hy, 0], [X * 1.3, hy + .10, -.40], .078, n); os([X * 1.3, hy + .10, -.40], [X * 1.3, hy - .28, -.52], .06, n); os([X * 1.3, hy - .36, -.50], [X * 1.3, hy - .37, -.64], .05, bot); } else { os([X, hy, 0], [X * 1.5, .47, -.05], .082, n); os([X * 1.5, .47, -.05], [X * 1.7, .10, .02], .062, n); os([X * 1.7, .05, 0], [X * 1.8, .05, -.14], .052, bot); }
      const e = [s * .21, hy + .50, -inc * .3], c1 = assis ? [s * .29, hy + .26, -.10] : [s * .30, hy + .27, -.20], m = assis ? [s * .18, hy + .17, -.33] : [s * .22, hy + .22, -.46]; os(e, c1, .056, j); os(c1, m, .046, j); add(new T.SphereGeometry(.052, 10, 8), k, ...m, g); }
    const tr = add(new T.CapsuleGeometry(.165, .30, 6, 16), j, 0, hy + .30, 0, g); tr.scale.set(1.12, 1, .74); tr.rotation.x = -inc; const gl = add(new T.CapsuleGeometry(.17, .16, 6, 16), gil, 0, hy + .36, 0, g); gl.scale.set(1.14, 1, .84); gl.rotation.x = -inc;
    os([0, hy + .60, 0], [0, hy + .68, -.01], .055, k); const t = add(new T.SphereGeometry(.112, 18, 14), k, 0, hy + .80, -.02, g); t.scale.set(.88, 1.1, 1); add(new T.SphereGeometry(.122, 18, 10, 0, 2 * PI, 0, PI * .52), w, 0, hy + .83, -.015, g).scale.set(.92, 1.05, 1.02); add(new T.BoxGeometry(.15, .014, .12), w, 0, hy + .835, -.165, g); add(new T.BoxGeometry(.15, .035, .02), noir, 0, hy + .805, -.125, g);
    fusionne(g); return g; };
  const barreur = equipier('#e8b11c', false), rappel = [['#d8452f', .35], ['#dfe5e8', 1.15], ['#2f6fb0', 1.95]].map(([c, z]) => Object.assign(equipier(c, true), { z0: z }));
  // accastillage : sac de grand-voile, bouée de sauvetage, compas, panneaux, chariot
  add(new T.TorusGeometry(.24, .075, 10, 24), mat('#f3f0e6', .6), -.75, 1.62, 4.95); add(new T.TorusGeometry(.245, .078, 10, 5, .5), mat('#e2452b', .6), -.75, 1.62, 4.95);
  for (const [z, l] of [[-3.1, .52], [-1.55, .4]]) add(new T.BoxGeometry(l, .05, l), mat('#1a2a35', .06, .2), 0, 1.24 + (z > -2 ? .12 : 0), z); add(new T.CylinderGeometry(.09, .11, .1, 16), noir, 0, 1.6, 1.15); add(new T.BoxGeometry(1.7, .05, .07), noir, 0, 1.17, 1.62);
  for (const s of [-1, 1]) { add(new T.BoxGeometry(.035, .03, 2.6), noir, s * 1.18, 1.19, .2); for (const z of [-4.3, 4.7]) add(new T.BoxGeometry(.05, .06, .22), steel, s * (z < 0 ? .3 : 1.15), z < 0 ? 1.3 : 1.12, z); }
  rod(V(.95, 1.05, 4.95), V(1.0, 2.35, 5.3), .016, white);

  // Tout ce qui ne bouge pas est fusionné par matériau : une dizaine d'appels de dessin au lieu de 150.
  fusionne(B, o => garde.has(o));

  // relief de la toile : coutures et plis fins, commun à toutes les voiles
  const relief = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 512, 512); let k = 5; const al = () => (k = (k * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) { const X = al() * 512, Y = al() * 512, L = 60 + al() * 200, a = (al() - .5) * .7 + (al() > .7 ? 1.2 : 0), g = al() > .5 ? 255 : 0; x.save(); x.translate(X, Y); x.rotate(a); const q = x.createLinearGradient(0, -9, 0, 9); q.addColorStop(0, `rgba(${g},${g},${g},0)`); q.addColorStop(.5, `rgba(${g},${g},${g},.10)`); q.addColorStop(1, `rgba(${g},${g},${g},0)`); x.fillStyle = q; x.fillRect(-L / 2, -9, L, 18); x.restore(); }
    for (let i = 1; i < 14; i++) { x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 512 * i / 14); x.lineTo(512, 512 * i / 14 - 9); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.3)'; x.beginPath(); x.moveTo(0, 512 * i / 14 + 2.5); x.lineTo(512, 512 * i / 14 - 6.5); x.stroke(); } const t = new T.CanvasTexture(c); t.anisotropy = 4; return t; })();
  // --- voiles : grilles recalculées à chaque image, toile translucide à contre-jour
  const toile = o => { const m = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .58, bumpMap: relief, bumpScale: 1.6, envMapIntensity: .75, ...o }); m.onBeforeCompile = s => { s.uniforms.uSv = soleilVue; s.fragmentShader = 'uniform vec3 uSv;\n' + s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.86,.66)*max(dot(-normal,uSv),0.)*directionalLights[0].color*.20;`); }; return m; };
  const tex = f => { const c = document.createElement('canvas'); c.width = c.height = 1024; f(c.getContext('2d'), 1024, 1024); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const voile = (n, m, mt) => { const g = new T.BufferGeometry(), ix = [], uv = []; for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) uv.push(j / n, i / m); for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array((n + 1) * (m + 1) * 3), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const o = add(g, mt); o.frustumCulled = false; return o; };
  const GN = 18, GM = 26, FN = 16, FM = 24;
  const laizes = (x, w, h, n, pente, c = 'rgba(70,80,90,.35)', l = 2) => { x.strokeStyle = c; x.lineWidth = l; for (let i = 1; i < n; i++) { x.beginPath(); x.moveTo(0, h * i / n); x.lineTo(w, h * i / n - pente); x.stroke(); } };
  const gv = voile(GN, GM, toile({ map: tex((x, w, h) => { x.fillStyle = '#f3f1e8'; x.fillRect(0, 0, w, h); laizes(x, w, h, 14, 18); laizes(x, w, h, 6, 0, 'rgba(30,40,50,.6)', 7); x.fillStyle = '#12304d'; x.font = '700 88px Arial'; x.save(); x.translate(300, 640); x.scale(1, .42); x.fillText('FRA', 40, 0); x.fillText('1027', 40, 110); x.restore(); for (const v of [.17, .34]) { x.fillStyle = 'rgba(60,70,80,.35)'; x.fillRect(0, h * (1 - v) - 5, w, 10); } }) }));
  const foc = voile(FN, FM, toile({ map: tex((x, w, h) => { x.fillStyle = '#f0452c'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff4e6'; x.fillRect(0, h * .56, w, h * .12); x.fillStyle = '#ffc02e'; x.fillRect(0, h * .68, w, h * .045); laizes(x, w, h, 12, 30, 'rgba(60,10,5,.3)', 2.5); }) }));
  // spi asymétrique, repris de la vidéo
  const SN = 32, SM = 26, spi = voile(SN, SM, toile({ map: tex((x, w, h) => { x.fillStyle = '#f0452c'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff4e6'; x.fillRect(0, h * .40, w, h * .13); x.fillStyle = '#ffc02e'; x.fillRect(0, h * .53, w, h * .05); x.fillStyle = '#12304d'; x.fillRect(0, 0, w, h * .2); laizes(x, w, h, 12, 0, 'rgba(60,10,5,.3)', 2.5); for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(w * i / 6, 0); x.lineTo(w * i / 6, h); x.stroke(); } }) })); spi.visible = false;
  const row = new Float64Array((SN + 1) * 2), clew = V(0, 0, 0), ss = (x, a, b) => { const k = cl((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  function majSpi(e, t) {
    const p = ss(e.spiP, 0, 1), k0 = ss(e.spi, .12, 1), plein = cl(e.spiPlein * 1.25), ouv = lerp(38, 62, e.foc), a = PI * p, Cx = lerp(3.4, 4.5, e.foc) * Math.cos(a), Cy = 2.4 + .5 * Math.sin(a) + .5 * e.foc, Cz = -.8 - 5.1 * Math.sin(a) - 1.6 * e.foc, HY = lerp(2.6, 14.35, k0), HX = 0, HZ = lerp(-6.4, -1.35, k0), TX = 0, TY = 1.75, TZ = -7.05,
      b = lerp(ouv, -ouv, p) * PI / 180, dx = Math.sin(b), dz = -Math.cos(b), vol = .35 + .65 * plein, col = Math.max(Math.pow(Math.sin(PI * p), 3), (1 - plein) * .85), sd = 3 * Math.pow(Math.sin(PI * p), 3) * lerp(1, -1, ss(p, .54, .68)), P = spi.geometry.attributes.position.array; let o = 0;
    for (let i = 0; i <= SM; i++) { const v = i / SM, lb = 4 * v * (1 - v), tx = lerp(TX, HX, v) + dx * lb * .9 * k0, tz = lerp(TZ, HZ, v) + dz * lb * 1.1 * k0, ty = lerp(TY, HY, v), cx = lerp(Cx * k0, HX, v) + dx * lb * 1.2 * (1 - col * .5) * k0 + Math.sign(.5 - p) * lb * .5 * (1 - col), cz = lerp(lerp(-5.5, Cz, k0), HZ, v) + dz * lb * .9 * k0, cy = lerp(Cy, HY, v), ch = Math.hypot(cx - tx, cz - tz), L = Math.max(ch * 1.03, 9.7 * (1 - v * v) * (1 - .18 * col) * k0 * vol + .05), k = 1 - v;
      const f = m => { let l = 0; const ax = tx + dx * m + (cx - tx) * .12 + dz * sd * k, az = tz + dz * m + (cz - tz) * .12 - dx * sd * k, bx = cx + dx * m * .95 - (cx - tx) * .05 - dz * sd * k, bz = cz + dz * m * .95 - (cz - tz) * .05 + dx * sd * k; for (let j = 0; j <= SN; j++) { const u = j / SN, w = 1 - u, A = w * w * w, E = 3 * u * w * w, G = 3 * u * u * w, H = u * u * u, X = A * tx + E * ax + G * bx + H * cx, Z = A * tz + E * az + G * bz + H * cz; if (j) l += Math.hypot(X - row[j * 2 - 2], Z - row[j * 2 - 1]); row[j * 2] = X; row[j * 2 + 1] = Z; } return l; };
      let lo = 0, hi = 16; for (let z = 0; z < 10; z++) { const m = (lo + hi) / 2; f(m) < L ? lo = m : hi = m; } f(lo);
      for (let j = 0; j <= SN; j++) { const u = j / SN, s = Math.sin(PI * u); let x = row[j * 2], z = row[j * 2 + 1], y = lerp(ty, cy, u) + s * lb * .35; const fl = (.04 + .55 * col) * s, wv = Math.sin(u * 11 - t * 9 + v * 5) + .6 * Math.sin(v * 17 + t * 12 - u * 6); x += dz * -wv * fl * .55 * (1 - v * v); z += dx * wv * fl * .55 * (1 - v * v); y += col * (-.5 * s * (1 - v) + .22 * Math.sin(u * 8 + v * 9 - t * 8) * s * (1 - v)); P[o++] = x; P[o++] = y; P[o++] = z; } }
    clew.set(P[SN * 3], P[SN * 3 + 1], P[SN * 3 + 2]); spi.geometry.attributes.position.needsUpdate = true; spi.geometry.computeVertexNormals();
  }
  // penons du foc (rouge et vert) et pavillon : petites bandes souples
  const bandes = (n, s, mt) => { const g = new T.BufferGeometry(), ix = []; for (let b = 0; b < n; b++) for (let i = 0; i < s; i++) { const a = (b * (s + 1) + i) * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * (s + 1) * 6), 3).setUsage(T.DynamicDrawUsage)); g.setIndex(ix); const o = add(g, mt); o.frustumCulled = false; o.castShadow = false; return o; };
  const penons = [['#e01f1f', -1], ['#0d8f3f', 1]].map(([c, s]) => Object.assign(bandes(3, 5, new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .25, side: T.DoubleSide, roughness: .8 })), { s }));
  const pavillon = bandes(1, 9, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .8 })); { const c = []; for (let i = 0; i <= 9; i++) for (let j = 0; j < 2; j++) c.push(...(i < 3 ? [.01, .06, .32] : i < 7 ? [.9, .9, .9] : [.75, .02, .03])); pavillon.geometry.setAttribute('color', new T.Float32BufferAttribute(c, 3)); }
  const sac = add(new T.CapsuleGeometry(.13, 4.2, 6, 12), mat('#16324a', .85));
  const bome = add(new T.CylinderGeometry(.085, .085, 5.1, 10), alu), axe = V(0, 1, 0), dir = V(0, 0, 0);
  // écoutes : un cylindre unité étiré entre deux points, sans recréer de géométrie
  const corde = mat('#ffc21f', .6), cordes = [0, 1, 2].map(() => garde.add(add(new T.CylinderGeometry(1, 1, 1, 6), corde)) && B.children.at(-1));
  const tends = (o, a, b, r = .022) => { dir.subVectors(b, a); const L = dir.length(); o.position.copy(a).addScaledVector(dir, .5); o.scale.set(r, L, r); o.quaternion.setFromUnitVectors(axe, dir.multiplyScalar(1 / L)); };
  const A = V(0, 0, 0), C = V(0, 0, 0), D = V(0, 0, 0);
  let creux = 0, creuxF = 0, aFoc = 0, cx = 0; const normale = V(0, 0, 0);

  function maj(e, t, dt) {
    const cre = .84 + .16 * e.creux, ris = e.ris, a0 = e.bome, sens = -e.cote, k = 1 - Math.exp(-dt * 7), f = e.faseye;
    creux += (sens * (1 - f) - creux) * k;
    // le foc suit la grand-voile ; déventé plein vent arrière, il pend et bat
    const awa = Math.abs(e.awa) * 180 / PI, mou = Math.max(e.faseyeFoc, cl((awa - 145) / 25) * .75);
    creuxF += (sens * (1 - mou) - creuxF) * k;
    aFoc = e.focA;
    let P = gv.geometry.attributes.position.array, o = 0;
    for (let i = 0; i <= GM; i++) { const v = i / GM, a = a0 * (1 + .18 * v) + sens * .05 * v, w = 5 * (1 - .05 * ris) * (1 - v) * (1 + .55 * v) + .25 * v, y0 = 2.35 + (11.9 - 2 * ris) * v, sa = Math.sin(a), ca = Math.cos(a);
      for (let j = 0; j <= GN; j++) { const u = j / GN, c = w * (.125 * cre * creux * 4 * u * (1 - u) * (1.2 - .4 * u) + (.012 + .075 * f) * Math.sin(u * 9 - t * (9 + 8 * f) + v * 4) * u * (.3 + v) * (1 - v * .4) * (f > .02 ? 1 : .3)); P[o++] = sa * w * u + ca * c; P[o++] = y0 + .12 * u * (1 - v); P[o++] = -.92 + ca * w * u - sa * c; } }
    gv.geometry.attributes.position.needsUpdate = true; gv.geometry.computeVertexNormals();
    P = foc.geometry.attributes.position.array; o = 0; const enr = 1 - .97 * ss(e.spi, .3, .75); // le foc s'enroule quand le spi monte
    for (let i = 0; i <= FM; i++) { const v = i / FM, a = aFoc * (1 + .25 * v), w = 5.5 * (1 - v) * (1 + .1 * v) * enr + .05, sa = Math.sin(a), ca = Math.cos(a), x0 = lerp(ETA.x, ETH.x, v * .97), y0 = lerp(ETA.y, ETH.y, v * .97), z0 = lerp(ETA.z, ETH.z, v * .97);
      for (let j = 0; j <= FN; j++) { const u = j / FN, c = w * (.14 * cre * creuxF * 4 * u * (1 - u) * (1.25 - .5 * u) + (.01 + .09 * mou) * Math.sin(u * 10 - t * (10 + 7 * mou) + v * 5) * u); P[o++] = x0 + sa * w * u + ca * c; P[o++] = y0 + (.35 - .25 * v) * u * (1 - v); P[o++] = z0 + ca * w * u - sa * c; } }
    foc.geometry.attributes.position.needsUpdate = true; foc.geometry.computeVertexNormals();
    const sb = Math.sin(a0), cb = Math.cos(a0); bome.position.set(sb * 2.55, 2.22, -.92 + cb * 2.55); bome.quaternion.setFromUnitVectors(axe, dir.set(sb, .02, cb).normalize());
    A.set(sb * 4.2, 2.15, -.92 + cb * 4.2); tends(cordes[0], A, C.set(0, 1.2, 1.6), .03);
    const p = FN * 3; A.set(P[p], P[p + 1], P[p + 2]); D.set(-e.cote * 1.3, 1.25, 1.2); tends(cordes[1], A, D); tends(cordes[2], D, C.set(-e.cote * 1.02, 1.45, 1.8));
    const spiHaut = e.spi > .02; spi.visible = spiHaut; if (spiHaut) { majSpi(e, t); A.copy(clew); D.set(-e.cote * 1.35, 1.2, 4.2); tends(cordes[1], A, D); tends(cordes[2], D, C.set(-e.cote * 1.02, 1.45, 2.7)); }
    for (const r of roues) r.rotation.z = -e.safran * 2.2;
    sac.position.copy(bome.position).addScaledVector(V(0, 1, 0), .16 + .05 * ris); sac.quaternion.copy(bome.quaternion); sac.scale.set(1 + .35 * ris, 1, 1 + .35 * ris);
    // penons : à plat si le foc est bien réglé ; au vent ils volent quand il est trop choqué, sous le vent quand il est trop bordé
    const Fp = foc.geometry.attributes.position.array, trop = e.reglageFoc === 'choque' || f > .4, peu = e.reglageFoc === 'borde';
    for (const q of penons) { const G = q.geometry.attributes.position.array; let n = 0; q.visible = e.spi < .4; const auVent = q.s === e.cote, ag = auVent ? (trop ? 1 : 0) : (peu ? 1 : 0);
      for (const v of [6, 11, 16]) { const i0 = (v * (FN + 1) + 3) * 3, i1 = i0 + 3; dir.set(Fp[i1] - Fp[i0], Fp[i1 + 1] - Fp[i0 + 1], Fp[i1 + 2] - Fp[i0 + 2]).normalize(); normale.set(dir.z, 0, -dir.x).normalize().multiplyScalar(q.s);
        for (let i = 0; i <= 5; i++) { const u = i / 5 * .55, os = Math.sin(t * (ag ? 17 : 8) - i * 1.1 + v) * (ag ? .13 : .015) * i / 5, m = ag * (.5 + .5 * Math.sin(t * 5 + v)) * u * .9, X = Fp[i0] + dir.x * u * (1 - ag * .35) + normale.x * (.035 + Math.abs(os)), Y = Fp[i0 + 1] + dir.y * u + m + os, Z = Fp[i0 + 2] + dir.z * u * (1 - ag * .35) + normale.z * (.035 + Math.abs(os)); G[n++] = X; G[n++] = Y + .035; G[n++] = Z; G[n++] = X; G[n++] = Y - .035; G[n++] = Z; } } q.geometry.attributes.position.needsUpdate = true; q.geometry.computeVertexNormals(); }
    { const G = pavillon.geometry.attributes.position.array, sa = Math.sin(e.awa), ca = Math.cos(e.awa); let n = 0; for (let i = 0; i <= 9; i++) { const u = i / 9 * .85, w = Math.sin(t * 11 - i * .9) * .07 * i / 9, X = .995 - sa * u + ca * w, Z = 5.27 + ca * u + sa * w, Y = 2.28 - u * .12; G[n++] = X; G[n++] = Y; G[n++] = Z; G[n++] = X; G[n++] = Y - .5; G[n++] = Z; } pavillon.geometry.attributes.position.needsUpdate = true; pavillon.geometry.computeVertexNormals(); }
    // équipage au vent quand ça gîte
    cx += (e.cote - cx) * (1 - Math.exp(-dt * 2.2)); const pas = 1 - Math.abs(cx);
    for (const g of rappel) { const x = cx * 1.36; g.position.set(x, 1.10 + pas * .45, g.z0); g.rotation.set(-.12 * Math.abs(e.gite) * 2, -Math.sign(cx || 1) * PI / 2 * cl(Math.abs(cx) * 1.6), 0); }
    barreur.position.set(cx * .66, 1.12, 4.3); barreur.rotation.set(0, -cx * .22, -e.gite * .55);
    safran.rotation.y = e.safran * .55; gir.rotation.y = -e.awa;
  }
  return { groupe: B, maj, spi, gv, foc };
}
