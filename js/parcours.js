// Parcours et chrono. Sans 3D : testé dans Node avec la physique.
export const RAYON = 11;
export const PARCOURS = {
  navigation: [], // navigation libre dans toute la zone : le but vient de la route tracée sur la carte
  course: [ // triangle : près, largue, portant, puis arrivée au près
    { ligne: true, nom: 'Départ', a: [-32, 0], b: [32, 0] }, { nom: 'Bouée au vent', x: 12, z: -230 }, { nom: 'Bouée de largue', x: 140, z: -115 }, { nom: 'Bouée sous le vent', x: -12, z: 30 }, { ligne: true, nom: 'Arrivée', a: [-30, -92], b: [30, -92] }],
  libre: [{ nom: 'Bouée au vent', x: 25, z: -105 }, { nom: 'Bouée sous le vent', x: -30, z: 25 }, { nom: 'Bouée au vent', x: -40, z: -120 }, { nom: 'Bouée de largue', x: 85, z: -60 }] };
const croise = (m, p, e) => { // le segment p→e coupe-t-il la ligne, vers le vent (-z) ?
  const z = m.a[1]; if (!(p.z > z && e.z <= z)) return false; const x = p.x + (e.x - p.x) * (p.z - z) / (p.z - e.z); return x >= m.a[0] && x <= m.b[0]; };
export class Course {
  constructor(type = 'course') { this.type = type; this.marques = PARCOURS[type]; this.i = 0; this.passees = 0; this.debut = null; this.fin = null; this.inter = []; }
  get cible() { return this.fin === null ? this.marques[this.i] ?? null : null; }
  temps(t) { return this.debut === null ? 0 : (this.fin ?? t) - this.debut; }
  // point à viser : la bouée, ou l'endroit de la ligne le plus proche
  vise(x) { const m = this.cible || this.marques.at(-1); if (!m) return null; return m.ligne ? { x: Math.max(m.a[0] + 6, Math.min(m.b[0] - 6, x)), z: m.a[1] } : m; }
  maj(e, avant) {
    const m = this.cible; if (!m) return [];
    if (!(m.ligne ? croise(m, avant, e) : Math.hypot(e.x - m.x, e.z - m.z) < RAYON)) return [];
    this.passees++;
    if (this.type === 'libre') { this.i = (this.i + 1) % this.marques.length; return [{ type: 'passee', nom: m.nom, suivante: this.cible.nom }]; }
    if (this.i === 0) { this.debut = e.t; this.i = 1; return [{ type: 'depart' }]; }
    const T = e.t - this.debut; this.inter.push(T); this.i++;
    if (this.i === this.marques.length) { this.fin = e.t; return [{ type: 'arrivee', T }]; }
    return [{ type: 'passee', nom: m.nom, suivante: this.cible.nom, T, n: this.inter.length - 1 }];
  }
}
export const DEPART = { course: { x: -36, z: 40, h: 52 * Math.PI / 180 }, libre: { x: -20, z: 0, h: 70 * Math.PI / 180 }, navigation: { x: 0, z: 40, h: 65 * Math.PI / 180, maree: 1 } };
