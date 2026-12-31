// Géographie fictive de la zone de navigation : relief, fonds, courant, balises. Sans 3D.
// Une seule fonction d'altitude sert à la carte marine, au relief affiché, à la couleur de l'eau et à l'échouage.
export const LIMITE = 3300, TIRANT = 2.1, MILLE = 1852; // demi-côté de la zone (m), tirant d'eau (m), mille nautique (m)
const relief = (x, z) => Math.sin(x * .0061 + 1.7 * Math.sin(z * .0043)) * .5 + Math.sin(z * .0097 + x * .0035 + 1) * .3 + Math.sin(x * .021 + z * .017) * .2;
const doux = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };
export const ILES = [
  { nom: 'Grande Île', x: 1180, z: -680, rx: 470, rz: 290, rot: .35, h: 64 }, { nom: 'Le Rocher', x: -960, z: -1040, rx: 150, rz: 120, rot: 0, h: 22 },
  { nom: 'Île du Sud', x: -720, z: 1300, rx: 390, rz: 250, rot: -.3, h: 42 }, { nom: 'L’Îlot', x: 1950, z: 760, rx: 130, rz: 190, rot: .2, h: 16 }];
export const HAUTS_FONDS = [{ nom: 'Basse du Milieu', x: 520, z: 640, r: 125, haut: -1.1 }, { nom: 'Plateau des Cormorans', x: -1540, z: -150, r: 190, haut: .5 }, { nom: 'La Jument', x: 620, z: -1480, r: 90, haut: -1.4 }];
export const NOMS = [...ILES.map(i => ({ nom: i.nom, x: i.x, z: i.z, terre: 1 })), { nom: 'Côte Nord', x: 200, z: -2850, terre: 1 }, ...HAUTS_FONDS.map(h => ({ nom: h.nom, x: h.x, z: h.z + h.r * .5 })), { nom: 'Anse du Phare', x: 1240, z: -270 }, { nom: 'Chenal Nord', x: -300, z: -1900 }, { nom: 'Baie du Large', x: -200, z: 380 }];
// distance normalisée à une île : 1 sur le rivage
const rayon = (i, x, z) => { const c = Math.cos(i.rot), s = Math.sin(i.rot), dx = x - i.x, dz = z - i.z; return Math.hypot((dx * c + dz * s) / i.rx, (-dx * s + dz * c) / i.rz) * (1 + .17 * relief(x * 2.6 + i.x, z * 2.6)); };
export function altitude(x, z) {
  let a = -31 + 7 * relief(x * .7 + 900, z * .7);
  for (const i of ILES) { if (Math.abs(x - i.x) > i.rx * 3.4 && Math.abs(z - i.z) > i.rz * 3.4) continue; const s = 1 - rayon(i, x, z); a = doux(a, s > 0 ? i.h * Math.pow(s, .7) * (1 + .22 * relief(x * 5, z * 5)) : s * 33, 4); }
  for (const h of HAUTS_FONDS) { const d = Math.hypot(x - h.x, z - h.z) / h.r; if (d < 1.4) a = doux(a, h.haut - 24 * d * d * (1 + .25 * relief(x * 6, z * 6)), 2); }
  const s = (-2380 + 230 * relief(x * .55 + 300, 0) - z) / 480; return doux(a, s > 0 ? 125 * Math.pow(Math.min(s, 1.7), .85) * (1 + .32 * relief(x * 1.8, z * 1.8)) : s * 30, 4);
}
export const profondeur = (x, z) => -altitude(x, z);
// Lecture rapide des fonds pour le routage : grille de 25 m, calculée une fois.
let grille = null; const GN = 265, GP = 2 * LIMITE / (GN - 1);
export function fondRapide(x, z) {
  if (!grille) { grille = new Float32Array(GN * GN); for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) grille[j * GN + i] = profondeur(i * GP - LIMITE, j * GP - LIMITE); }
  const u = Math.max(0, Math.min(GN - 1.001, (x + LIMITE) / GP)), v = Math.max(0, Math.min(GN - 1.001, (z + LIMITE) / GP)), i = u | 0, j = v | 0, k = j * GN + i; return Math.min(grille[k], grille[k + 1], grille[k + GN], grille[k + GN + 1]);
}
// Courant de marée : porte à l'est-nord-est puis à l'opposé (cycle raccourci à 50 min), accéléré au ras des îles et sur les hauts-fonds.
export function courant(x, z, t) {
  let v = .46 * Math.cos(t * 2 * Math.PI / 3000 + .35), a = 1.18 + .25 * relief(x * .8, z * .8);
  for (const i of ILES) { const d = rayon(i, x, z); if (d < 2.4) v *= 1 + .9 * Math.exp(-Math.pow((d - 1.35) / .35, 2)); }
  const p = profondeur(x, z); v *= Math.max(0, Math.min(1, (p - .5) / 5)); return { x: Math.sin(a) * v, z: -Math.cos(a) * v };
}
// N, S, E, O : cardinales (passer au nord, au sud…) ; bab, tri : latérales (région A, rouge à bâbord en entrant).
export const BALISES = [{ type: 'S', x: 520, z: 815, nom: 'Basse S' }, { type: 'N', x: 520, z: 455, nom: 'Basse N' }, { type: 'E', x: -1290, z: -150, nom: 'Cormorans E' }, { type: 'O', x: -1810, z: -170, nom: 'Cormorans O' }, { type: 'N', x: 620, z: -1620, nom: 'La Jument' }, { type: 'bab', x: 1190, z: -215, nom: 'Anse n° 2' }, { type: 'tri', x: 1290, z: -190, nom: 'Anse n° 1' }];
export const PHARE = { x: 1330, z: -600, nom: 'Phare de Grande Île', feu: 'Fl(2) 10s 82m 18M' };
export const TOURS = { ile: [{ x: 840, z: -190 }, { x: 1470, z: -60 }, { x: 1960, z: -240 }, { x: 2060, z: -590 }, { x: 1680, z: -1110 }, { x: 930, z: -1260 }, { x: 400, z: -1090 }, { x: 330, z: -650 }, { x: 40, z: -40 }] };
// Position affichée : repère fictif en plein océan, pour ne jamais ressembler à une vraie carte.
export const position = (x, z) => { const f = (v, p, n) => { const a = Math.abs(v), d = Math.floor(a), m = ((a - d) * 60).toFixed(3).padStart(6, '0').replace('.', ','); return `${String(d).padStart(n, '0')}°${m}′${v >= 0 ? p[0] : p[1]}`; }; return `${f(40 - z / 111120, 'NS', 2)}  ${f(-30 + x / (111120 * .766), 'EO', 3)}`; };
