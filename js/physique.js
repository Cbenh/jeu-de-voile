// Physique du voilier. Aucune dépendance 3D : ce module tourne aussi dans Node (voir tests/).
// Repère : x = est, z = sud. Un cap h (radians) pointe vers (sin h, -cos h). Unités : mètres, secondes, radians.
// Conventions de signe : positif = tribord (droite).
import { hauteur, amplitudes, risee } from './vagues.js';
import { profondeur, courant, TIRANT } from './geographie.js';

export const PAS = 1 / 60, NOEUD = 0.5144, DEG = Math.PI / 180;
const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const doux = (x, a, b) => { const k = borne((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const interp = (T, x) => { let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const [a, u] = T[i], [b, v] = T[i + 1]; return u + (v - u) * borne((x - a) / (b - a)); };
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a)); // ramène dans ]-pi, pi]

// Réglages de sensation, modifiables en cours de jeu.
export const REGLAGES = { barre: 1, inertie: 1, vitesse: 1 };
// vent en noeuds, variation = force des risées, mer = état de la mer, grain = passage de grains
export const METEO = {
  petit: { nom: 'Petit temps', vent: 8, variation: .8, mer: .45 }, brise: { nom: 'Belle brise', vent: 13, variation: 1, mer: 1 },
  grains: { nom: 'Grains', vent: 14, variation: 1.1, mer: 1.25, grain: 1 }, gros: { nom: 'Gros temps', vent: 25, variation: .9, mer: 2 }, brume: { nom: 'Brume', vent: 10, variation: .7, mer: .55 } };

// Polaire : vitesse cible en noeuds selon l'angle au vent réel, pour 12 noeuds de vent.
const POLAIRE = [[0, -1], [18, -.8], [28, .4], [35, 2.2], [40, 4.1], [45, 5.9], [52, 6.6], [60, 7], [75, 7.4], [90, 7.6], [110, 7.8], [130, 7.5], [150, 6.7], [180, 5.8]];
// Au près la coque plafonne vite ; au portant le bateau peut déjauger.
const PLAFOND = [[45, 1.1], [90, 1.22], [130, 1.45], [180, 1.5]];
export const polaire = (twaDeg, tws) => interp(POLAIRE, Math.abs(twaDeg)) * NOEUD * borne(Math.pow(tws / (12 * NOEUD), .75), 0, interp(PLAFOND, Math.abs(twaDeg)));

// Angles idéaux selon l'angle au vent apparent (degrés).
const BOME = [[0, 5], [20, 5], [30, 10], [45, 21], [60, 33], [90, 57], [120, 76], [145, 85], [180, 85]];
const FOC = [[0, 9], [20, 9], [30, 13], [45, 24], [60, 36], [90, 59], [120, 75], [150, 82], [180, 82]];
const SPI = [[60, .05], [80, .22], [100, .42], [130, .68], [155, .88], [180, .95]];
export const bomeIdeale = a => interp(BOME, Math.abs(a)), focIdeal = a => interp(FOC, Math.abs(a)), spiIdeal = a => interp(SPI, Math.abs(a));
// Écoutes : 0 = bordée à fond, 1 = choquée en grand. Plus fines près de l'axe, là où ça compte.
export const bomeMax = e => 5 + 80 * Math.pow(borne(e), 1.4), ecoutePour = b => Math.pow(borne((b - 5) / 80), 1 / 1.4);
export const focMax = e => 9 + 74 * Math.pow(borne(e), 1.4), ecouteFocPour = b => Math.pow(borne((b - 9) / 74), 1 / 1.4);

// Un grain toutes les 100 s : montée 10 s, plein 18 s, descente 14 s.
export const grain = t => { const p = (t + 62) % 100; return doux(p, 0, 10) * (1 - doux(p, 28, 42)); };
// Vent réel : fonction du temps et du lieu, identique d'une partie à l'autre.
export function vent(t, meteo = 'brise', x = 0, z = 0) {
  const M = METEO[meteo], s = (p, f) => Math.sin(t * 2 * Math.PI / p + f), r = risee(x, z, t), g = M.grain ? grain(t) : 0;
  return { tws: M.vent * NOEUD * (1 + M.variation * (.05 * s(31, 1) + .03 * s(7.3, 4) - .05 + .28 * r) + .6 * g), wd: (5 * s(67, .6) + 3 * s(29, 2.2) + 1.2 * s(9.7, 5) + 5 * r * s(43, 1) + 12 * g) * DEG, risee: r, grain: g, mer: M.mer * (1 + .3 * g) };
}
// Vent apparent = vent réel - vitesse du bateau, en vecteurs.
export function ventApparent(tws, wd, h, vx, vz) {
  const ax = -Math.sin(wd) * tws - vx, az = Math.cos(wd) * tws - vz;
  return { ax, az, aws: Math.hypot(ax, az), awa: angle(Math.atan2(-ax, az) - h) };
}

export function etatInitial(o = {}) {
  const e = { t: 0, meteo: 'brise', x: 0, z: 0, h: 70 * DEG, u: 3.2, r: 0, safran: 0, ecoute: .5, foc: .5, ris: 0, creux: 1, spi: 0, spiP: 0, gite: 0, giteV: 0, bome: 0, focA: 0, cote: 0, derive: 0,
    tws: 0, wd: 0, twa: 0, aws: 0, awa: 0, risee: 0, grain: 0, mer: 1, ideal: .5, idealFoc: .5, tolerance: [.4, .6], toleranceFoc: [.4, .6], reglage: 'bon', reglageFoc: 'bon', faseye: 0, faseyeFoc: 0, spiPlein: 0, maree: 0, moteur: 0, cx: 0, cz: 0, vx: 0, vz: 0, prof: 30, echoue: 0, manoeuvre: null, bloque: 0, ...o };
  const v = vent(e.t, e.meteo, e.x, e.z), a = ventApparent(v.tws, v.wd, e.h, Math.sin(e.h) * e.u, -Math.cos(e.h) * e.u), awaD = Math.abs(a.awa) / DEG;
  e.twsMoy = v.tws; e.tws = v.tws; e.wd = v.wd; e.mer = v.mer; e.amp = amplitudes(v.mer); e.twa = angle(v.wd - e.h); e.ax = a.ax; e.az = a.az;
  e.cote = Math.sign(a.awa) || 1; e.spiP = e.cote > 0 ? 1 : 0; e.ideal = ecoutePour(bomeIdeale(awaD)); e.idealFoc = ecouteFocPour(focIdeal(awaD));
  if (o.ecoute === undefined) e.ecoute = e.ideal; if (o.foc === undefined) e.foc = e.idealFoc; if (o.ris === undefined) e.ris = e.risAuto = risConseille(v.tws, 0);
  e.bome = -e.cote * Math.min(bomeMax(e.ecoute), awaD) * DEG; e.focA = -e.cote * Math.min(focMax(e.foc), awaD) * DEG;
  return e;
}
// Voilure conseillée, avec une marge pour ne pas hésiter autour d'un seuil.
export const risConseille = (tws, actuel) => { const n = tws / NOEUD; let r = actuel; if (n > 17.5) r = Math.max(r, 1); if (n > 22.5) r = 2; if (n < 20.5) r = Math.min(r, 1); if (n < 15.5) r = 0; return r; };
export const creuxConseille = tws => tws / NOEUD < 9.5 ? 2 : tws / NOEUD < 16.5 ? 1 : 0;

// Qualité d'une voile tenue à `mag` degrés de l'axe : trop bordée = perte progressive, trop choquée = faseyement.
function juge(mag, ideale, awaD) {
  const tol = 6 + .09 * ideale, d = mag - ideale, lache = 1 - doux(awaD - mag, 0, .55 * Math.max(8, awaD - ideale));
  return { d, tol, lache, q: d < 0 ? .5 + .5 * Math.exp(-Math.pow(d / (3 * tol), 2)) : Math.exp(-Math.pow(d / (2.4 * tol), 2)) * (1 - lache), etat: d < -tol ? 'borde' : d > tol ? 'choque' : 'bon' };
}

// Un pas de simulation. Modifie e et renvoie la liste des évènements.
// cmd = { barre: -1..1, ecoute: 0..1, spi: bool } et, en expert : { expert: true, foc: 0..1, ris: 0..2, creux: 0..2 }.
// En navigation : moteur -1, 0 ou 1. e.maree = 1 active le courant.
// Sans `expert`, l'équipage règle seul le foc, le spi, les ris et le creux.
export function pas(e, cmd, dt = PAS) {
  const ev = [], R = REGLAGES;
  e.t += dt;
  const v = vent(e.t, e.meteo, e.x, e.z); e.tws = v.tws; e.wd = v.wd; e.risee = v.risee; e.grain = v.grain;
  if (Math.abs(v.mer - e.mer) > 1e-5) { e.mer = v.mer; e.amp = amplitudes(v.mer); }
  e.twsMoy += (e.tws - e.twsMoy) * dt / 6;
  e.twa = angle(e.wd - e.h);
  const sh = Math.sin(e.h), ch = Math.cos(e.h), lat = -e.cote * e.derive;
  if (e.maree) { const k = courant(e.x, e.z, e.t), m = e.echoue ? 0 : e.maree; e.cx = k.x * m; e.cz = k.z * m; }
  // vitesse sur le fond = vitesse dans l'eau + courant ; c'est elle qui crée le vent apparent
  const vx = sh * e.u + ch * lat + e.cx, vz = -ch * e.u + sh * lat + e.cz; e.vx = vx; e.vz = vz;
  const a = ventApparent(e.tws, e.wd, e.h, vx, vz); e.aws = a.aws; e.awa = a.awa; e.ax = a.ax; e.az = a.az;
  const twaD = Math.abs(e.twa) / DEG; let awaD = Math.abs(e.awa) / DEG;

  // Manoeuvres de l'équipage : écoutes, ris, spi.
  const glisse = (x, c, b, l) => x + borne(borne(c) - x, -b * dt, l * dt);
  e.ecoute = glisse(e.ecoute, cmd.ecoute, .9, 1.5);
  if (!cmd.expert) e.risAuto = risConseille(e.twsMoy, e.risAuto ?? 0);
  e.ris += borne((cmd.expert ? cmd.ris ?? 0 : e.risAuto) - e.ris, -dt / 3, dt / 3);
  e.creux += borne((cmd.expert ? cmd.creux ?? 1 : creuxConseille(e.twsMoy)) - e.creux, -dt, dt);
  const s0 = e.spi; e.spi = borne(e.spi + (cmd.spi ? 1 : -1.2) * dt / 4); if (e.spi === 1 && s0 < 1) ev.push({ type: 'spi' });
  const S = doux(e.spi, .45, 1);

  // Changement de bord : la voile passe seule. Plein vent arrière, il faut dépasser l'axe de 8° pour empanner.
  const nouveau = Math.sign(e.awa) || e.cote;
  if (nouveau !== e.cote) {
    if (awaD < 90 ? awaD > 2 : awaD < 172) {
      const type = awaD < 90 ? 'virement' : 'empannage', course = Math.abs(e.bome) / (85 * DEG);
      e.cote = nouveau;
      const brutal = type === 'empannage' && course > .5;
      if (!e.manoeuvre || e.manoeuvre.type !== type) e.manoeuvre = { type, u0: type === 'virement' ? Math.max(e.uAvant || e.u, .5) : Math.max(e.u, .5), t: 0, brutal };
      if (brutal) { e.u *= 1 - .45 * (course - .2); e.giteV += -e.cote * 1.1 * course; ev.push({ type: 'choc', force: course }); }
    } else if (awaD >= 172) awaD = 180;
  }
  if (twaD > 50) e.uAvant = e.u; // vitesse juste avant de lofer, pour noter le virement

  // Grand-voile : tenue par l'écoute, ou en drapeau dans le lit du vent.
  const mag = Math.min(bomeMax(e.ecoute), awaD), passe = (x) => Math.sign(x) === Math.sign(e.cote) && Math.abs(x) > .03, traverse = passe(e.bome);
  const vb = (traverse ? 190 : 70) * DEG * dt; e.bome += borne(-e.cote * mag * DEG - e.bome, -vb, vb);
  const G = juge(mag, bomeIdeale(awaD), awaD);
  e.ideal = ecoutePour(bomeIdeale(awaD)); e.tolerance = [ecoutePour(mag - G.d - G.tol), ecoutePour(mag - G.d + G.tol)];

  // Voile d'avant : foc, ou spi quand il est en haut (la même commande sert aux deux).
  const siS = spiIdeal(awaD), auSpi = e.spi > .5;
  e.idealFoc = auSpi ? siS : ecouteFocPour(focIdeal(awaD));
  e.foc = glisse(e.foc, cmd.expert ? cmd.foc ?? e.idealFoc : e.idealFoc, 1, 1.5);
  const magF = Math.min(focMax(e.foc), awaD), F = juge(magF, focIdeal(awaD), awaD), vf = (passe(e.focA) ? 160 : 80) * DEG * dt;
  e.focA += borne(-e.cote * magF * DEG - e.focA, -vf, vf);
  const ds = e.foc - siS, degonfle = 1 - doux(awaD, 52, 70), pCible = e.cote > 0 ? 1 : 0, bascule = Math.abs(pCible - e.spiP);
  e.spiP += borne(pCible - e.spiP, -dt / 2, dt / 2);
  const qS = (ds > 0 ? Math.exp(-Math.pow(ds / .24, 2)) : .55 + .45 * Math.exp(-Math.pow(ds / .25, 2))) * (1 - degonfle) * (1 - .25 * doux(awaD, 163, 178)) * (1 - .8 * Math.min(1, bascule * 2));
  e.spiPlein += (qS * S - e.spiPlein) * dt * 3;
  if (auSpi) { e.toleranceFoc = [borne(siS - .11), borne(siS + .11)]; e.reglageFoc = degonfle > .5 ? 'loin' : ds > .11 ? 'choque' : ds < -.11 ? 'borde' : 'bon'; }
  else { e.toleranceFoc = [ecouteFocPour(magF - F.d - F.tol), ecouteFocPour(magF - F.d + F.tol)]; e.reglageFoc = F.etat; }

  const interdit = 1 - doux(twaD, 30, 43); e.faseye = Math.max(G.lache, interdit); e.faseyeFoc = Math.max(F.lache, interdit);
  e.reglage = twaD < 40 ? 'face' : G.etat;
  const qG = traverse ? .25 : G.q, pF = cmd.expert && !auSpi ? .42 * (1 - doux(awaD, 140, 170)) : 0; // en simple, le foc suit la grand-voile
  e.qualite = qG * (1 - pF) + F.q * pF;

  // Vitesse : on tend vers la polaire, avec de l'inertie (on relance plus vite qu'on ne s'arrête).
  const n = e.tws / NOEUD, surface = 1 - .2 * e.ris, gd = Math.abs(e.gite) / DEG;
  let vmax = polaire(twaD, e.tws) * R.vitesse;
  if (vmax > 0) {
    vmax *= e.qualite * (1 - (1 - surface) * .55 * (1 - doux(n, 14, 24))) * (1 - .05 * Math.abs(e.creux - creuxConseille(e.tws)));
    vmax *= 1 + S * (.27 * qS * doux(twaD, 75, 105) * (1 - .4 * doux(twaD, 165, 180)) - .22 * (1 - qS));
    vmax *= 1 - .05 * Math.min(e.mer, 2.2) * (1 - doux(twaD, 60, 100)); // au près, la mer freine
  }
  vmax *= 1 - .5 * doux(gd, 22, 38);
  e.moteur += borne((cmd.moteur ?? 0) - e.moteur, -dt / 1.5, dt / 1.5); // diesel : 5,5 noeuds en avant, 2 en arrière
  if (e.moteur > .05) vmax = Math.max(vmax, 0) < .1 && vmax < 0 ? 2.83 * e.moteur : Math.hypot(vmax, 2.83 * e.moteur); else if (e.moteur < -.05) vmax = Math.min(vmax, .5) + 1.6 * e.moteur;
  e.u += (vmax - e.u) * dt / ((vmax > e.u ? 4.5 : 7) * R.inertie);
  e.u -= e.u * Math.abs(e.u) / 3.5 * .11 * e.safran * e.safran * dt; // le safran freine
  // Pente de la vague sous la coque : le bateau accélère en descente (surf) et peine en montée.
  const H = (l, w) => hauteur(e.x + sh * l + ch * w, e.z - ch * l + sh * w, e.t, e.amp);
  const pente = (H(3.2, 0) - H(-3.2, 0)) / 6.4, devers = (H(0, 1.5) - H(0, -1.5)) / 3;
  e.u -= 9.8 * pente * .2 * dt; e.surf = -pente;

  // Barre : effet presque nul à l'arrêt, franc au-delà de 2 noeuds.
  e.safran += borne(borne(cmd.barre, -1, 1) - e.safran, -4 * dt, 4 * dt);
  const eff = e.u * e.u / (e.u * e.u + 1.7);
  let rc = e.safran * 27 * DEG * R.barre * eff * (e.moteur < 0 && e.u < 0 ? -1 : 1);
  rc += e.cote * (5 + 11 * S) * DEG * doux(gd, 25, 37) * eff; // trop de gîte : le bateau part au lof, surtout sous spi
  rc -= devers * 7 * DEG * eff;
  if (twaD < 42 && e.u < 1.1 && Math.abs(e.moteur) < .1) { // planté face au vent : l'étrave tombe, du côté choisi à la barre
    const s = Math.abs(cmd.barre) > .15 ? Math.sign(cmd.barre) : -Math.sign(e.twa || 1);
    rc += s * 13 * DEG * (1 - Math.max(0, e.u) / 1.1);
  }
  e.r += (rc - e.r) * dt / (.38 * R.inertie); e.h += e.r * dt;

  // Gîte : ressort amorti. Poussée du vent apparent, réduite par les ris, un creux plat et une écoute choquée.
  const charge = (1 - e.faseye) * (1 + .55 * borne(-G.d / 40)) * Math.sin(Math.min(awaD, 90) * DEG + .5) * surface * (1 + .13 * (e.creux - 1)) * (1 + .75 * e.spiPlein * Math.sin(awaD * DEG));
  const M = .26 * e.aws * e.aws * Math.cos(mag * DEG * (1 - .35 * e.spiPlein)) * charge, gc = -e.cote * 41 * (1 - Math.exp(-Math.max(0, M) / 31)) * DEG;
  e.giteV += ((gc - e.gite) * 3.6 - e.giteV * 2.5) * dt; e.gite += e.giteV * dt;
  e.derive += (Math.abs(Math.sin(e.gite)) - e.derive) * dt;
  const alof = gd > 33 && S > .5; if (alof && !e.alof) ev.push({ type: 'lof' }); e.alof = alof || (e.alof && gd > 26);

  // Échouage : la quille touche quand il n'y a plus assez d'eau. On ne peut repartir que vers le large.
  const nx = e.x + vx * dt, nz = e.z + vz * dt, creuxHoule = .35 * (e.amp[0] + e.amp[1]), p1 = profondeur(nx, nz); e.prof = p1;
  if (p1 < TIRANT + creuxHoule && p1 <= profondeur(e.x, e.z)) { if (!e.echoue) ev.push({ type: 'echoue' }); e.echoue = 1; if (e.u > 0) e.u *= Math.exp(-dt * 5); e.r *= Math.exp(-dt * 2); }
  else { e.x = nx; e.z = nz; if (e.echoue && p1 > TIRANT + creuxHoule + .3) { e.echoue = 0; ev.push({ type: 'flotte' }); } }

  // Bilan des manoeuvres
  const m = e.manoeuvre;
  if (m) { m.t += dt; if ((m.type === 'virement' ? twaD > 47 && m.t > .5 : m.t > 2.5) || m.t > 14) { ev.push({ type: m.type, garde: borne(e.u / m.u0, 0, 1), brutal: m.brutal }); e.manoeuvre = null; } }
  e.bloque = twaD < 38 && e.u < .7 && !e.echoue && Math.abs(e.moteur) < .1 ? e.bloque + dt : 0;
  if (e.bloque > 1.2 && e.bloque - dt <= 1.2) ev.push({ type: 'bloque' });
  return ev;
}

// Pas fixe, indépendant de l'affichage : accumulateur + interpolation entre les deux derniers états.
const LISSE = ['t', 'x', 'z', 'h', 'gite', 'bome', 'focA', 'u', 'safran', 'spi', 'spiP', 'ris', 'awa'];
export class Simulation {
  constructor(o) { this.remet(o); }
  remet(o) { this.e = etatInitial(o); this.avant = { ...this.e }; this.reste = 0; }
  avance(dt, cmd, apres) {
    const ev = []; this.reste += Math.min(dt, .25);
    while (this.reste >= PAS - 1e-9) { Object.assign(this.avant, this.e); ev.push(...pas(this.e, typeof cmd === 'function' ? cmd(this.e) : cmd)); if (apres) ev.push(...apres(this.e, this.avant)); this.reste -= PAS; }
    return ev;
  }
  vue() { // état lissé pour l'affichage
    const k = borne(this.reste / PAS), o = { ...this.e };
    for (const c of LISSE) o[c] = this.avant[c] + (c === 'awa' ? angle(this.e[c] - this.avant[c]) : this.e[c] - this.avant[c]) * k;
    return o;
  }
}
