// Pilote automatique : démonstration derrière le menu et tests. Il louvoie, empanne et réduit la toile.
import { angle, DEG, creuxConseille, risConseille } from './physique.js';
export class Pilote {
  constructor(o = {}) { this.bord = 0; this.o = o; }
  commande(e, but) {
    const cap = Math.atan2(but.x - e.x, -(but.z - e.z)), c = angle(e.wd - cap) / DEG; let vise = c;
    if (Math.abs(c) < 50) { if (!this.bord || Math.abs(c) > 44) this.bord = Math.sign(e.twa) || 1; if (Math.sign(c) !== this.bord && Math.abs(c) > 38) this.bord = Math.sign(c) || 1; vise = this.bord * 50; } else { this.bord = 0; vise = Math.sign(c) * Math.min(Math.abs(c), 172); }
    // au portant, on borde la grand-voile juste avant d'empanner
    const d = angle(e.twa - vise * DEG), empanne = Math.abs(e.twa) > 2.2 && Math.sign(vise) !== Math.sign(e.twa) && Math.abs(vise) > 90;
    const T = Math.abs(e.twa) / DEG, spi = !!this.o.spi && T > 95 && Math.abs(vise) > 95 && e.twsMoy < 9.5 && Math.hypot(but.x - e.x, but.z - e.z) > 35;
    return { barre: Math.max(-1, Math.min(1, d * 3 - e.r * 1.2)), ecoute: empanne ? .1 : e.ideal, foc: e.idealFoc, ris: risConseille(e.twsMoy, Math.round(e.ris)), creux: creuxConseille(e.twsMoy), spi, expert: !!this.o.expert };
  }
}
