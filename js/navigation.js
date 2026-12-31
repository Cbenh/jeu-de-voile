// Instruments, route, pilote automatique et routage. Sans 3D : testé dans Node.
import { angle, DEG, NOEUD, polaire } from './physique.js';
import { profondeur, fondRapide, courant, MILLE } from './geographie.js';
const borne = (x, a, b) => Math.max(a, Math.min(b, x)), TAU = 2 * Math.PI;
export const cap360 = a => ((Math.round(a / DEG) % 360) + 360) % 360, releve = (a, b) => Math.atan2(b.x - a.x, -(b.z - a.z)), distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
export const texteCap = a => String(cap360(a)).padStart(3, '0') + '°';

// --- centrale : valeurs lissées, comme sur un vrai bus d'instruments
export class Centrale {
  constructor() { this.remet(); }
  remet() { this.v = null; this.log = 0; }
  maj(e, dt) {
    const b = { stw: e.u, aws: e.aws, tws: e.tws, vx: e.vx ?? 0, vz: e.vz ?? 0, gite: Math.abs(e.gite), prof: e.prof ?? 30, ax: Math.cos(e.awa), ay: Math.sin(e.awa), tx: Math.cos(e.twa), ty: Math.sin(e.twa), wx: Math.cos(e.wd), wy: Math.sin(e.wd) };
    if (!this.v) this.v = { ...b }; else { const k = 1 - Math.exp(-dt / 1.4); for (const c in b) this.v[c] += (b[c] - this.v[c]) * k; }
    this.log += Math.abs(e.u) * dt; const v = this.v, sog = Math.hypot(v.vx, v.vz);
    return this.d = { stw: v.stw / NOEUD, sog: sog / NOEUD, cog: sog > .2 ? Math.atan2(v.vx, -v.vz) : e.h, hdg: e.h, aws: v.aws / NOEUD, awa: Math.atan2(v.ay, v.ax), tws: v.tws / NOEUD, twa: Math.atan2(v.ty, v.tx), twd: Math.atan2(v.wy, v.wx), vmg: v.stw * v.tx / Math.hypot(v.tx, v.ty) / NOEUD, gite: v.gite, prof: v.prof, log: this.log / MILLE };
  }
}

// --- route : suite de points à passer
export class Route {
  constructor() { this.pts = []; this.i = 0; this.de = null; this.rayon = 35; }
  get but() { return this.pts[this.i] || null; }
  pose(pts, de) { this.pts = pts.map(p => ({ x: p.x, z: p.z })); this.i = 0; this.de = de ? { x: de.x, z: de.z } : null; }
  ajoute(p, de) { if (!this.but) { this.pts = []; this.i = 0; this.de = { x: de.x, z: de.z }; } this.pts.push({ x: p.x, z: p.z }); }
  ote(n) { this.pts.splice(n, 1); if (n < this.i) this.i--; if (this.i >= this.pts.length) this.vide(); }
  vide() { this.pts = []; this.i = 0; this.de = null; }
  maj(e) { // point passé : dans le rayon, ou franchi par le travers de près
    const b = this.but; if (!b) return []; const d = distance(e, b), s = this.pts[this.i + 1]; let ok = d < this.rayon;
    if (!ok && s && d < 90) { const c = releve(b, s); ok = Math.abs(angle(releve(e, b) - c)) > Math.PI / 2; }
    if (!ok) return []; this.de = { x: b.x, z: b.z }; this.i++; const fin = !this.but, n = this.i; if (fin) this.vide(); return [{ type: 'point', n, fin }];
  }
  reste(e) { let d = 0, p = e; for (let i = this.i; i < this.pts.length; i++) { d += distance(p, this.pts[i]); p = this.pts[i]; } return d; }
}
// Vers le but : distance, relèvement, écart de route (+ = on est à droite de la route), vitesse de rapprochement, temps.
export function versBut(e, d, but, de, reste) {
  if (!but) return null; const dtw = distance(e, but), btw = releve(e, but), vmc = d.sog * Math.cos(angle(d.cog - btw)); let xte = 0;
  if (de) { const c = releve(de, but); xte = (e.x - de.x) * Math.cos(c) + (e.z - de.z) * Math.sin(c); }
  return { dtw, btw, vmc, xte, reste: reste ?? dtw, ttg: vmc > .3 ? (reste ?? dtw) / (vmc * NOEUD) : null };
}

// --- pilote automatique. 'cap' : tient le compas. 'vent' : tient l'angle au vent réel. 'route' : va au but, en compensant le courant et en louvoyant si besoin.
export class PiloteAuto {
  constructor() { this.mode = 'cap'; this.actif = false; this.consigne = 0; this.i = 0; this.bord = 0; this.alarme = ''; }
  engage(e, mode = this.mode) { this.actif = true; this.mode = mode; this.i = 0; this.bord = 0; this.twa = e.twa; this.derive = 0; this.consigne = mode === 'vent' ? e.twa : e.h; if (mode === 'vent' && Math.abs(this.consigne) < 42 * DEG) this.consigne = Math.sign(this.consigne || 1) * 42 * DEG; }
  debraye() { this.actif = false; this.alarme = ''; }
  regle(d) { if (this.mode === 'route') return; const s = d * DEG; if (this.mode === 'vent') { const c = angle(this.consigne - s); this.consigne = Math.abs(c) < 38 * DEG ? Math.sign(this.consigne) * 38 * DEG : c; } else this.consigne = angle(this.consigne + s); }
  vire(e) { if (this.mode === 'route') { this.bord = -(this.bord || Math.sign(e.twa)); this.force = 1; } else if (this.mode === 'vent') this.consigne = -this.consigne; else this.consigne = angle(2 * e.wd - this.consigne); this.i = 0; }
  // renvoie la barre, entre -1 et 1. `but` : point à viser en mode route.
  barre(e, dt, but, de) {
    this.twa = angle(this.twa + angle(e.twa - this.twa) * Math.min(1, dt / 1.2)); let err; this.alarme = '';
    const sog = Math.hypot(e.vx || 0, e.vz || 0); if (sog > .6) this.derive += (angle(Math.atan2(e.vx, -e.vz) - e.h) - this.derive) * Math.min(1, dt / 5);
    if (this.mode === 'vent') err = angle(this.twa - this.consigne);
    else { let c = this.consigne;
      if (this.mode === 'route') { if (!but) { this.mode = 'cap'; this.consigne = c = e.h; } else {
        c = releve(e, but); const dist = distance(e, but); if (de) { const r = releve(de, but), x = (e.x - de.x) * Math.cos(r) + (e.z - de.z) * Math.sin(r); if (dist > 60) c -= borne(x / 60, -.5, .5); }
        const v = angle(e.wd - c) / DEG; // angle au vent de la route
        if (Math.abs(v) < 48 || (this.force && Math.abs(v) < 80)) { if (!this.bord) this.bord = Math.sign(e.twa) || 1; const direct = angle(e.wd - releve(e, but)) / DEG; if (!this.force && Math.sign(direct) !== this.bord && Math.abs(direct) > 40) this.bord = -this.bord; if (this.force) { this.force += dt; if (this.force > 25) this.force = 0; } c = angle(e.wd - this.bord * 50 * DEG); }
        else { this.bord = 0; c = angle(c - this.derive); } this.consigne = c; } }
      if (Math.abs(angle(e.wd - c)) < 36 * DEG) this.alarme = 'Consigne trop près du vent'; err = angle(c - e.h); }
    if (Math.abs(err) < 12 * DEG) this.i = borne(this.i + err * dt * .5, -.45, .45); else this.i *= 1 - dt;
    if (Math.abs(err) > 20 * DEG && Math.abs(e.safran) > .9 && e.u < .8) this.alarme = 'Pas assez de vitesse pour gouverner';
    return borne(err * 2.4 - e.r * 2.6 + this.i, -1, 1);
  }
}

// --- routage par isochrones : à chaque pas on avance dans toutes les directions que permet la polaire, et on garde les points les plus loin.
export function routage(de, but, o) { // o = { tws, wd, t, courant, fond }
  const D = distance(de, but), fond = o.fond ?? 4, vv = c => Math.max(0, polaire(Math.abs(angle(o.wd - c)) / DEG, o.tws)) * .92, libre = (a, b) => { const n = Math.ceil(distance(a, b) / 30); for (let i = 1; i <= n; i++) if (fondRapide(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n) < fond) return false; return true; };
  if (profondeur(but.x, but.z) < fond) return { erreur: 'Pas assez d’eau à l’arrivée' };
  const va = (p, c, dt) => { const v = vv(c); if (v < .5) return null; const k = o.courant ? courant(p.x, p.z, o.t + p.T) : { x: 0, z: 0 }, bord = Math.sign(angle(o.wd - c)) || 1, perte = p.bord && p.bord !== bord ? 14 : 0, d = Math.max(0, dt - perte); return { x: p.x + Math.sin(c) * v * d + k.x * dt, z: p.z - Math.cos(c) * v * d + k.z * dt, T: p.T + dt, bord, p, c }; };
  let front = [{ x: de.x, z: de.z, T: 0, bord: 0, p: null }], fin = null; const dt = borne(D / 3.4 / 22, 14, 60);
  for (let n = 0; n < 170 && front.length; n++) {
    const tri = new Map();
    for (const p of front) {
      // arrivée directe possible pendant ce pas ?
      const c0 = releve(p, but), d0 = distance(p, but); for (const j of [0, -.12, .12, -.25, .25]) { const q = va(p, c0 + j, dt); if (!q) continue; const f = d0 / Math.max(.3, ((q.x - p.x) * Math.sin(c0) - (q.z - p.z) * Math.cos(c0)) / dt), lat = Math.abs((q.x - p.x) * Math.cos(c0) + (q.z - p.z) * Math.sin(c0)); if (f <= dt * 1.02 && lat < dt * .9 && libre(p, but) && (!fin || p.T + f < fin.T)) fin = { x: but.x, z: but.z, T: p.T + f, p }; }
      for (let k = 0; k < 48; k++) { const q = va(p, k / 48 * TAU, dt); if (!q || Math.abs(q.x) > 3250 || Math.abs(q.z) > 3250) continue; const s = Math.round(releve(de, q) / TAU * 144), r = distance(de, q), b = distance(q, but), cle = s + (r < D * .25 ? 0 : q.bord * 1000), a = tri.get(cle); if ((!a || r - b * .35 > a.n) && libre(p, q)) { q.n = r - b * .35; tri.set(cle, q); } }
    }
    if (fin) break; front = [...tri.values()];
  }
  if (!fin) return { erreur: 'Aucune route trouvée' };
  let L = []; for (let p = fin; p; p = p.p) L.unshift(p); // on ne garde que les vrais changements de cap
  const simple = (a, tol) => { if (a.length < 3) return a; const u = a[0], v = a.at(-1), c = releve(u, v); let m = 0, k = 0; for (let i = 1; i < a.length - 1; i++) { const d = Math.abs((a[i].x - u.x) * Math.cos(c) + (a[i].z - u.z) * Math.sin(c)); if (d > m) { m = d; k = i; } } if (m < tol && libre(u, v)) return [u, v]; return [...simple(a.slice(0, k + 1), tol).slice(0, -1), ...simple(a.slice(k), tol)]; };
  return { pts: simple(L, 26).slice(1).map(p => ({ x: p.x, z: p.z })), T: fin.T };
}
