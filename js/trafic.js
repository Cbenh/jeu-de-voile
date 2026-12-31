// Autres navires et calcul de risque d'abordage (AIS). Sans 3D.
import { angle, NOEUD } from './physique.js';
export const NAVIRES = [
  { nom: 'ASTREA', type: 'cargo', long: 96, large: 15, v: 10.5, pts: [[-3100, -1780], [-900, -1700], [900, -1860], [3150, -1700]] },
  { nom: 'MARIE-LOUP', type: 'chalutier', long: 17, large: 5.5, v: 3.8, pts: [[250, 1250], [1350, 1250], [1500, 350], [760, 60], [-150, 560]] , boucle: 1 },
  { nom: 'PÉTREL', type: 'voilier', long: 11, large: 3.4, v: 5.4, pts: [[-560, -420], [-420, -1420], [-1450, -1450], [-1950, -620], [-1150, -480]], boucle: 1 }];
for (const n of NAVIRES) { const P = n.boucle ? [...n.pts, n.pts[0]] : [...n.pts, ...n.pts.slice(0, -1).reverse()]; n.P = P; n.L = [0]; for (let i = 1; i < P.length; i++) n.L.push(n.L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); }
export function situe(n, t) {
  const V = n.v * NOEUD, tot = n.L.at(-1), pt = s => { s = ((s % tot) + tot) % tot; let i = 1; while (n.L[i] < s) i++; const k = (s - n.L[i - 1]) / (n.L[i] - n.L[i - 1]); return [n.P[i - 1][0] + (n.P[i][0] - n.P[i - 1][0]) * k, n.P[i - 1][1] + (n.P[i][1] - n.P[i - 1][1]) * k]; };
  const s = V * t + tot * .12, a = pt(s - n.long * .6), b = pt(s), c = pt(s + n.long * .6), h = Math.atan2(c[0] - a[0], -(c[1] - a[1])); // le lissage arrondit les virages
  return { n, x: (a[0] + b[0] * 2 + c[0]) / 4, z: (a[1] + b[1] * 2 + c[1]) / 4, h, vx: Math.sin(h) * V, vz: -Math.cos(h) * V };
}
// CPA : distance au point le plus proche ; TCPA : temps pour y être.
export function cpa(e, s) { const dx = s.x - e.x, dz = s.z - e.z, ux = s.vx - (e.vx || 0), uz = s.vz - (e.vz || 0), u = ux * ux + uz * uz, t = u < 1e-4 ? 0 : Math.max(0, -(dx * ux + dz * uz) / u); return { d: Math.hypot(dx, dz), cpa: Math.hypot(dx + ux * t, dz + uz * t), tcpa: t }; }
export function choque(e, s) { const dx = e.x - s.x, dz = e.z - s.z, a = dx * Math.sin(s.h) - dz * Math.cos(s.h), b = dx * Math.cos(s.h) + dz * Math.sin(s.h); return Math.abs(a) < s.n.long / 2 + 4 && Math.abs(b) < s.n.large / 2 + 2; }
