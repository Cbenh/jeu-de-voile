// Affichage, commandes et boucle de jeu. La physique est dans physique.js, le parcours dans parcours.js.
import * as T from 'three';
import { Simulation, REGLAGES, METEO, DEG, NOEUD, PAS, angle } from './physique.js';
import { hauteurVue as hauteur } from './vagues.js';
import { profondeur, courant, position, TOURS, LIMITE, MILLE } from './geographie.js';
import { Centrale, Route, PiloteAuto, routage, versBut, texteCap, releve, distance } from './navigation.js';
import { NAVIRES, situe, cpa, choque } from './trafic.js';
import { creeMonde } from './monde.js';
import { dessine as dessineCarte, projette as projetteCarte } from './carte.js';
import { Course, DEPART, PARCOURS, RAYON } from './parcours.js';
import { Pilote } from './pilote.js';
import { U, creeCiel, AMBIANCES } from './ciel.js';
import { creeMer } from './mer.js';
import { creeOcean, possible as ultraPossible } from './ocean.js';
import { creeEmbruns, creePluie, creeRubans, creePost } from './effets.js';
import { creeBateau } from './bateau.js';
import { creeSon } from './son.js';
import { memo, pret } from './stockage.js';
const $ = i => document.getElementById(i), V = (x, y, z) => new T.Vector3(x, y, z), cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k, fr = (x, n = 1) => x.toFixed(n).replace('.', ',');
const tactile = matchMedia('(pointer:coarse)').matches, scene3 = $('jeu');
await pret;

// --- choix du joueur
const LIS = v => '× ' + fr(v, 2), CHOIX = { parcours: [['course', 'Course'], ['libre', 'Entraînement'], ['navigation', 'Navigation']], meteo: Object.entries(METEO).map(([k, m]) => [k, m.nom]), qualite: [['auto', 'Auto'], ['0', 'Basse'], ['1', 'Moyenne'], ['2', 'Haute'], ['3', matchMedia('(pointer:coarse)').matches ? 'Ultra mobile' : 'Ultra']], son: [['oui', 'Oui'], ['non', 'Non']], filets: [['oui', 'Oui'], ['non', 'Non']] };
const opt = { parcours: 'course', meteo: 'brise', qualite: 'auto', son: 'oui', filets: 'oui' };
{ const s = memo('voile-options') || {}; for (const k in CHOIX) if (CHOIX[k].some(c => c[0] === s[k])) opt[k] = s[k]; }
const CURS = [['barre', 'Vivacité de la barre', .5, 1.8], ['inertie', 'Inertie du bateau', .4, 2], ['vitesse', 'Vitesse du bateau', .7, 2]];
{ const s = memo('voile-reglages') || {}; for (const [k, , a, b] of CURS) if (s[k] >= a && s[k] <= b) REGLAGES[k] = s[k]; }

// --- scène
const R = new T.WebGLRenderer({ canvas: $('mer'), antialias: false, powerPreference: 'high-performance' }); R.info.autoReset = false;
R.toneMapping = T.NoToneMapping; R.outputColorSpace = T.LinearSRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG\n float fogFactor=1.-exp(-pow(vFogDepth*fogDensity,1.35));gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);\n#endif`;
const S = new T.Scene(), cam = new T.PerspectiveCamera(45, 1, .4, 8000), soleilVue = { value: V(0, 0, 0) }; S.fog = new T.FogExp2(0xffffff, .001);
const ciel = creeCiel(S, R, tactile ? 2560 : 4096, tactile ? 512 : 768), mer = creeMer(S, R, tactile), monde = creeMonde(S), embruns = creeEmbruns(S), pluie = creePluie(S), rubans = creeRubans(S), post = creePost(R), son = creeSon();
const sun = new T.DirectionalLight(0xffffff, 3); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 16, bottom: -13, near: 5, far: 80 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .04; S.add(sun, sun.target);
const hemi = new T.HemisphereLight(0xffffff, 0x2a5560, .5); S.add(hemi);
const bateau = creeBateau(S, soleilVue), B = bateau.groupe; S.environmentIntensity = .85;

// --- marques du parcours
const marques = new T.Group(); S.add(marques); let flotteurs = [];
const mBouee = new T.MeshStandardMaterial({ color: '#ff6a10', roughness: .38, emissive: '#ff4a00', emissiveIntensity: .12 }), mNoir = new T.MeshStandardMaterial({ color: '#15202a', roughness: .6 }), mJaune = new T.MeshStandardMaterial({ color: '#ffc21f', roughness: .4, emissive: '#ffb000', emissiveIntensity: .12 }), mTissu = new T.MeshStandardMaterial({ color: '#ff5a3d', side: T.DoubleSide, roughness: .8 });
function poseMarques(type) {
  marques.clear(); flotteurs = [];
  const pose = (x, z, ligne, i) => { const g = new T.Group(), M = ligne ? mJaune : mBouee; const ajoute = (geo, m, y) => { const o = new T.Mesh(geo, m); o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    if (ligne) { ajoute(new T.SphereGeometry(.62, 24, 16), M, .25); ajoute(new T.CylinderGeometry(.03, .03, 3.4, 8), mNoir, 2); ajoute(new T.PlaneGeometry(1.3, .8), mTissu, 3.25).position.x = .66; } else { ajoute(new T.CylinderGeometry(1.02, 1.12, 2.5, 32), M, 1.15); ajoute(new T.TorusGeometry(.92, .12, 10, 32).rotateX(Math.PI / 2), M, 2.38); ajoute(new T.CircleGeometry(.95, 32).rotateX(-Math.PI / 2), M, 2.46); ajoute(new T.CylinderGeometry(1.075, 1.085, .42, 32), mNoir, 1.5); ajoute(new T.TorusGeometry(1.08, .1, 10, 32).rotateX(Math.PI / 2), mNoir, .05); }
    marques.add(g); flotteurs.push({ g, x, z, i }); };
  PARCOURS[type].forEach((m, i) => { if (m.ligne) { pose(...m.a, 1, i); pose(...m.b, 1, i); } else pose(m.x, m.z, 0, i); });
}
const NC = 96, cercle = new T.LineLoop(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(NC * 3), 3)), new T.LineBasicMaterial({ color: '#ffc21f', transparent: true, opacity: .8 })); cercle.frustumCulled = false; S.add(cercle);

// --- écran : le jeu est toujours en paysage. Sur un téléphone tenu en portrait, l'image est tournée d'un quart de tour.
let larg = 1, haut = 1, tourne = false, niveau = 1, ech = 1;
const NIV = [{ dpr: 1, ms: 2, g: [100, 150], omb: 0, fx: false, part: .4 }, { dpr: 1.35, ms: 2, g: [130, 200], omb: 1024, fx: true, part: .7 }, { dpr: 2, ms: 4, g: [180, 280], omb: 2048, fx: true, part: 1 }, tactile ? { dpr: 1.5, ms: 2, g: [190, 300], omb: 1024, fx: true, part: .7, ultra: true } : { dpr: 2, ms: 4, g: [330, 560], omb: 4096, fx: true, part: 1, ultra: true }];
function taille() {
  tourne = tactile && innerHeight > innerWidth; larg = tourne ? innerHeight : innerWidth; haut = tourne ? innerWidth : innerHeight;
  scene3.classList.toggle('tourne', tourne); scene3.style.width = larg + 'px'; scene3.style.height = haut + 'px'; scene3.style.transform = tourne ? `translateX(${innerWidth}px) rotate(90deg)` : '';
  const N = NIV[niveau], d = Math.min(devicePixelRatio || 1, N.dpr) * ech, w = Math.round(larg * d), h = Math.round(haut * d); R.setPixelRatio(1); R.setSize(w, h, false); post.regle(w, h, N.ms, N.fx); if (N.ultra) ocean.taille(w, h); cam.aspect = larg / haut; embruns.u.uPx.value = h * 1.2;
}
let ocean = null;
function qualite(n) {
  if (n === 3) { if (!ultraPossible(R)) { n = 2; message('Ultra n’est pas possible sur cette machine', 3); } else ocean ??= creeOcean(R, mer.mesh.material, tactile); }
  ocean?.active(mer.mesh, n === 3); niveau = n; const N = NIV[n]; mer.densite(...N.g); sun.castShadow = N.omb > 0; if (N.omb) { sun.shadow.mapSize.setScalar(N.omb); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  embruns.limite(1600 * N.part); pluie.m.geometry.setDrawRange(0, Math.floor(pluie.N * N.part) * 2); rubans.montre(120 * N.part); taille();
}
addEventListener('resize', taille);
const point = ev => tourne ? { x: ev.clientY, y: innerWidth - ev.clientX } : { x: ev.clientX, y: ev.clientY };
const cadre = el => { const r = el.getBoundingClientRect(); return tourne ? { left: r.top, top: innerWidth - r.right, width: r.height, height: r.width } : r; };

// --- commandes
const cmd = { barre: 0, ecoute: .5, foc: .5, ris: 0, creux: 1, spi: false, moteur: 0, expert: true }, touches = new Set(), glisse = {}; let doigt = 0;
function curseur(el, nom, f) {
  let id = null; const lit = ev => f(point(ev), cadre(el));
  el.addEventListener('pointerdown', ev => { if (id !== null) return; id = ev.pointerId; try { el.setPointerCapture(id); } catch { } glisse[nom] = true; agit(); lit(ev); ev.preventDefault(); });
  el.addEventListener('pointermove', ev => { if (ev.pointerId === id) lit(ev); });
  const fin = ev => { if (ev.pointerId !== id) return; id = null; glisse[nom] = false; if (nom === 'barre') doigt = 0; }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, fin);
}
curseur($('barre'), 'barre', (p, r) => { lachePilote(); doigt = cl((p.x - r.left - r.width / 2) / (r.width / 2 - 30), -1, 1); });
for (const n of ['ecoute', 'foc']) curseur($(n), n, (p, r) => { cmd[n] = cl((p.y - r.top - 30) / (r.height - 60)); });
let aAgi = false; const agit = () => { if (!aAgi && !menu) { aAgi = true; $('aide').classList.remove('la'); } };
const CLES = { ArrowLeft: 'g', ArrowRight: 'd', ArrowUp: 'b', ArrowDown: 'c', KeyQ: 'g', KeyA: 'g', KeyD: 'd', KeyW: 'fb', KeyS: 'fc' };
addEventListener('keydown', ev => {
  if (menu) { if (ev.key === 'Escape' && enCours) reprend(); return; } if (ev.key === 'Escape' && carteOuverte) { basculeCarte(); return; } const k = CLES[ev.code]; if (k) { touches.add(k); agit(); if (k === 'g' || k === 'd') lachePilote(); ev.preventDefault(); return; } if (ev.repeat || ev.ctrlKey || ev.metaKey) return;
  const l = ev.key.toLowerCase(); if (l === 'v') vueSuivante(); else if (l === 'r') $('ris').click(); else if (l === 'p') $('spi').click(); else if (l === 'c') $('creux').click(); else if (l === 'm') basculeCarte(); else if (l === 't') $('p-actif').click(); else if (l === 'o') $('p-mode').click(); else if (l === 'x') $('p-vire').click(); else if (l === '+' || l === '=') reglePilote(1); else if (l === '-') reglePilote(-1); else if (ev.key === 'PageUp') reglePilote(10); else if (ev.key === 'PageDown') reglePilote(-10); else if (ev.key === 'Escape') ouvre();
});
addEventListener('keyup', ev => { const k = CLES[ev.code]; if (k) touches.delete(k); }); addEventListener('blur', () => touches.clear());
for (const n of ['touchstart', 'touchmove', 'gesturestart']) addEventListener(n, ev => { if (!ev.target.closest?.('#menu')) ev.preventDefault(); }, { passive: false });
for (const b of document.querySelectorAll('#jeu > div:not(#menu) button')) b.addEventListener('touchend', ev => { ev.preventDefault(); b.click(); });
function commandes(dt) {
  if (glisse.barre) cmd.barre = Math.sign(doigt) * Math.pow(Math.abs(doigt), 1.5); // plus fin autour du centre
  else { const v = touches.has('d') - touches.has('g'), w = v ? 2.2 : 4.5; cmd.barre += cl(v - cmd.barre, -w * dt, w * dt); }
  if (!glisse.ecoute) cmd.ecoute = cl(cmd.ecoute + (touches.has('c') - touches.has('b')) * .55 * dt);
  if (!glisse.foc) cmd.foc = cl(cmd.foc + (touches.has('fc') - touches.has('fb')) * .55 * dt);
}
const CREUX = ['Plat', 'Moyen', 'Creux'];
$('ris').onclick = () => { cmd.ris = (cmd.ris + 1) % 3; message(['Toute la toile', 'Un ris', 'Deux ris'][cmd.ris], 1.4); }; $('creux').onclick = () => { cmd.creux = (cmd.creux + 1) % 3; message(['Voiles plates : moins de gîte', 'Creux moyen', 'Voiles creuses : plus de puissance'][cmd.creux], 1.6); };
$('spi').onclick = () => { cmd.spi = !cmd.spi; message(cmd.spi ? 'On hisse le spi' : 'On affale le spi', 1.6); agit(); };

// --- partie
const sim = new Simulation(); let course = new Course('libre'), demo = new Pilote({ spi: true }), menu = true, enCours = false, vues = 0, camH = 0, camD = 19, camY = 0, coup = 0, traceT = 0, trace = [], record = null, temps = 1, carteOuverte = false, finT = 0, horsZone = 0;
const cleRecord = () => `voile-record:${opt.parcours}:${opt.meteo}:expert`, duree = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 9.95 ? '0' : ''}${fr(s)}`; };
function lance(type, o = {}) {
  sim.remet({ ...DEPART[type], meteo: opt.meteo, ...o }); const e = sim.e; course = new Course(type); poseMarques(type); mer.vide(); trace = []; traceT = 0; finT = 0;
  Object.assign(cmd, { barre: 0, ecoute: e.ecoute, foc: e.foc, ris: Math.round(e.ris), creux: 1, spi: false, moteur: 0, expert: true }); centrale.remet(); route.vide(); pil.debraye(); temps = 1; navires = []; alarmes.clear(); vueCarte.suit = true; curseurCarte = null; document.body.dataset.parcours = type; camH = e.h; bouge.y = null; ciel.ambiance(opt.meteo, e.grain, 0, 0); ciel.tout(e.grain);
}
function applique() { son.coupe(opt.son === 'non'); rubans.m.visible = opt.filets === 'oui'; const q = opt.qualite === 'auto' ? Math.min(niveau, 1) : +opt.qualite; if (q !== niveau || opt.qualite !== 'auto') { ech = 1; if (q !== niveau) qualite(q); else taille(); } }
function ouvre() { if (carteOuverte) basculeCarte(); menu = true; touches.clear(); $('menu').hidden = false; $('reprendre').hidden = !enCours; $('resultat').hidden = true; message(''); }
function reprend() { menu = false; $('menu').hidden = true; son.demarre(); }
function part() { lance(opt.parcours); record = memo(cleRecord()); menu = false; enCours = true; $('menu').hidden = true; son.demarre(); if (!aAgi) $('aide').classList.add('la'); message({ course: 'Coupe la ligne entre les deux bouées jaunes', libre: 'Passe la bouée, puis la suivante', navigation: 'Ouvre la carte et touche un point pour y aller' }[opt.parcours], 4.5); }
$('partir').onclick = part; $('reprendre').onclick = reprend; $('pause').onclick = ouvre;
let tMsg = 0; function message(s, d = 3) { $('message').textContent = s; $('message').classList.toggle('la', !!s); tMsg = d; }
const pc = x => Math.round(x * 100) + ' %';
const DIT = {
  virement: v => v.garde > .5 ? `Beau virement : ${pc(v.garde)} de vitesse gardée` : `Virement lent : ${pc(v.garde)} de vitesse gardée. Prends plus d’élan.`, empannage: v => v.brutal ? '' : `Empannage en douceur : ${pc(v.garde)} de vitesse gardée`,
  choc: () => 'Empannage brutal ! Borde la grand-voile avant de passer.', bloque: () => 'Face au vent. Garde la barre d’un côté pour abattre.', spi: () => 'Spi en l’air', lof: () => 'Départ au lof ! Choque le spi et abats.',
  echoue: () => { temps = 1; coup = .5; son.choc(1); pil.debraye(); return 'Échoué ! Choque tout, puis moteur en arrière.'; }, flotte: () => 'Le bateau flotte à nouveau', abordage: v => { temps = 1; coup = 1; son.choc(1); return `Abordage avec ${v.nom} !`; },
  point: v => { if (v.fin) { temps = 1; if (pil.actif && pil.mode === 'route') pil.engage(sim.e, 'cap'); return 'Arrivé à destination'; } return `Point ${v.n} passé`; },
  depart: () => 'C’est parti ! Bouée au vent.', passee: v => { const d = v.T !== undefined && record?.inter?.[v.n] ? v.T - record.inter[v.n] : null; return `${v.nom} passée${v.T !== undefined ? ` en ${duree(v.T)}` : ''}${d !== null ? ` (${d < 0 ? '−' : '+'}${fr(Math.abs(d))} s)` : ''}. Ensuite : ${v.suivante.toLowerCase()}.`; },
  arrivee: v => { const mieux = !record || v.T < record.T; if (mieux) memo(cleRecord(), { T: v.T, inter: course.inter }); $('r-temps').textContent = duree(v.T); $('r-note').textContent = mieux ? (record ? `Nouveau record, ${fr(record.T - v.T)} s de mieux` : 'Premier temps enregistré') : `Record : ${duree(record.T)}`; finT = 3.2; enCours = false; return `Arrivée en ${duree(v.T)}`; } };
const VUES = ['Poursuite', 'Vue haute', 'À la barre']; function vueSuivante() { vues = (vues + 1) % 3; message(VUES[vues], 1.2); } $('vue').onclick = vueSuivante;

// --- menu
const NOTES = { course: 'Triangle contre la montre : près, largue, portant, puis arrivée au près.', libre: 'Une bouée après l’autre, sans chrono, pour régler et manœuvrer.', navigation: 'Zone de 3,5 milles avec îles, hauts-fonds, courant et navires. Carte marine, route, routage, moteur et temps accéléré.' };
const noteMenu = () => { $('m-note').textContent = NOTES[opt.parcours]; };
function dessineMenu() {
  for (const k in CHOIX) $('m-' + k).innerHTML = CHOIX[k].map(([v, n]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${opt[k] === v}">${n}</button>`).join('');
  $('m-sens').innerHTML = CURS.map(([k, n]) => `<div class="pas"><span>${n}</span><button data-s="${k}" data-d="-0.1" aria-label="Moins">−</button><output>${LIS(REGLAGES[k])}</output><button data-s="${k}" data-d="0.1" aria-label="Plus">+</button></div>`).join('');
}
$('menu').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; const { k, v, s, d } = b.dataset;
  if (k) { opt[k] = v; memo('voile-options', opt); applique(); if (!enCours && k === 'meteo') lance('libre'); dessineMenu(); if (enCours && 'parcours meteo'.includes(k)) $('m-note').textContent = 'Ce choix s’applique à la prochaine partie.'; else noteMenu(); }
  else if (s) { const c = CURS.find(c => c[0] === s); REGLAGES[s] = Math.round(cl(REGLAGES[s] + +d, c[2], c[3]) * 100) / 100; memo('voile-reglages', REGLAGES); dessineMenu(); } });
const installe = navigator.standalone || matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches;
if (document.fullscreenEnabled && !installe) { $('plein').hidden = false; $('plein').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await screen.orientation?.lock?.('landscape'); } } catch { } }; }

// quand on quitte l'application : pause et silence ; si iOS a repris la carte graphique entre-temps, on recharge
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (enCours && !menu) ouvre(); son.pause(); } else son.reveille(); });
$('mer').addEventListener('webglcontextrestored', () => location.reload());

// --- navigation : centrale, route, pilote automatique, trafic, alarmes
const centrale = new Centrale(), route = new Route(), pil = new PiloteAuto(), alarmes = new Map(); let navires = [], D = null, but = null, cible = null;
const estNav = () => course.type === 'navigation';
function lachePilote() { if (pil.actif) { pil.debraye(); message('Pilote débrayé : tu as la barre', 1.8); } }
function reglePilote(d) { if (!pil.actif) return; if (pil.mode === 'route') { pil.engage(sim.e, 'cap'); message('Pilote : cap', 1.4); } pil.regle(d); }
const MODES = { cap: 'Cap', vent: 'Vent', route: 'Route' };
$('p-actif').onclick = () => { if (pil.actif) lachePilote(); else { pil.engage(sim.e, pil.mode === 'route' && !but ? 'cap' : pil.mode); message(`Pilote : tient ${pil.mode === 'cap' ? 'le cap ' + texteCap(pil.consigne) : pil.mode === 'vent' ? 'l’angle au vent' : 'la route'}`, 1.8); } agit(); };
$('p-mode').onclick = () => { const L = but ? ['cap', 'vent', 'route'] : ['cap', 'vent'], m = L[(L.indexOf(pil.mode) + 1) % L.length]; if (pil.actif) pil.engage(sim.e, m); else pil.mode = m; agit(); };
$('p-vire').onclick = () => { if (!pil.actif) return; const portant = Math.abs(sim.e.twa) > Math.PI / 2; pil.vire(sim.e); message(portant ? 'Empannage : borde la grand-voile' : 'Paré à virer… on vire', 2); };
for (const [id, d] of [['p-m10', -10], ['p-m1', -1], ['p-p1', 1], ['p-p10', 10]]) $(id).onclick = () => reglePilote(d);
$('moteur').onclick = () => { cmd.moteur = cmd.moteur === 0 ? 1 : cmd.moteur === 1 ? -1 : 0; message(['Moteur en arrière', 'Moteur arrêté', 'Moteur en avant'][cmd.moteur + 1], 1.4); };
$('temps').onclick = () => { temps = { 1: 3, 3: 8, 8: 1 }[temps]; };
// commande envoyée à chaque pas de physique : le pilote remplace la main sur la barre
const ordre = e => { if (pil.actif) cmd.barre = pil.barre(e, PAS, but, route.but ? route.de : null); return cmd; };
function apresPas(e, a) {
  const ev = [...course.maj(e, a), ...route.maj(e)]; centrale.maj(e, PAS);
  if (estNav()) for (const n of NAVIRES) { const s = situe(n, e.t); if (choque(e, s)) { const k = Math.atan2(e.x - s.x, e.z - s.z); e.x += Math.sin(k) * 9; e.z += Math.cos(k) * 9; e.u = -.5; ev.push({ type: 'abordage', nom: n.nom }); } }
  return ev;
}
function majNavigation(e) {
  navires = estNav() ? NAVIRES.map(n => situe(n, e.t)) : []; D = centrale.d || centrale.maj(e, 0); const m = course.vise(e.x); but = route.but || (m && course.cible ? { x: m.x, z: m.z } : null); cible = versBut(e, D, but, route.but ? route.de : null, route.but ? route.reste(e) : null);
  const mis = new Set(), al = (k, s) => { mis.add(k); if (!alarmes.has(k) && temps > 1) { temps = 1; } alarmes.set(k, s); };
  if (D.prof < 5 && !e.echoue) al('fond', `Peu d’eau : ${fr(D.prof)} m`);
  else if (estNav()) { const c = D.cog; for (let k = 60; k <= 260; k += 40) if (D.sog > 1 && profondeur(e.x + Math.sin(c) * k, e.z - Math.cos(c) * k) < 3) { al('devant', `Danger à ${k} m devant`); break; } }
  for (const n of navires) { const r = cpa(e, n); if (r.cpa < 120 && r.tcpa < 200 && r.d < 1300) al(n.n.nom, `${n.n.nom} : passe à ${Math.round(r.cpa / 10) * 10} m dans ${Math.max(1, Math.round(r.tcpa / 60))} min`); }
  if (pil.actif && pil.alarme && !cmd.moteur) al('pilote', pil.alarme);
  for (const k of [...alarmes.keys()]) if (!mis.has(k)) alarmes.delete(k);
}

// --- tableau de bord
const NOM = { bon: 'bien réglé', borde: 'trop bordé : choque', choque: 'trop choqué : borde', loin: 'dégonflé : abats' }, ecrit = {}, texte = (id, s) => { if (ecrit[id] !== s) { ecrit[id] = s; $(id).textContent = s; } }, tour = (id, a) => $(id).setAttribute('transform', `rotate(${(a / DEG).toFixed(1)})`);
const deg = a => Math.round(Math.abs(a) / DEG) + '°', dist = m => m < 926 ? `${Math.round(m)} m` : `${fr(m / MILLE, 2)} M`, minutes = s => s === null ? '– –' : s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${String(Math.round(s % 3600 / 60)).padStart(2, '0')}`;
let chiffresT = 0;
function tableau(e, dt) {
  const spi = e.spi > .5; tour('c-vent', angle(e.wd - e.h)); tour('c-app', e.awa); tour('c-bome', -e.bome); tour('c-foc', -e.focA); $('c-foc').style.opacity = spi ? 0 : 1 - e.faseyeFoc * .6; $('c-spi').style.opacity = e.spi; $('c-spi').setAttribute('transform', `scale(${e.spiP > .5 ? 1 : -1} 1)`);
  $('c-bouee').style.opacity = but ? 1 : 0; if (but) tour('c-bouee', angle(releve(e, but) - e.h));
  if ((chiffresT -= dt) <= 0) { chiffresT = .2;
    texte('i-stw', fr(Math.max(0, D.stw))); texte('i-sog', fr(D.sog)); texte('i-prof', fr(Math.max(0, D.prof), D.prof < 20 ? 1 : 0)); texte('i-aws', fr(D.aws, D.aws < 9.95 ? 1 : 0)); texte('i-awa', deg(D.awa)); texte('i-gite', deg(D.gite)); texte('i-tws', fr(D.tws, D.tws < 9.95 ? 1 : 0)); texte('i-twa', deg(D.twa)); texte('i-vmg', fr(Math.abs(D.vmg)));
    texte('chrono', course.type === 'libre' ? `${course.passees} ${course.passees > 1 ? 'bouées' : 'bouée'}` : estNav() ? `${fr(D.log, 2)} M` : duree(course.temps(e.t)));
    texte('suite', cible ? `${route.but ? `Point ${route.i + 1}` : course.cible.nom} ${texteCap(cible.btw)} ${dist(cible.dtw)}` : estNav() ? 'Parcourus au loch' : 'Terminé');
    const A = [...alarmes.values()]; $('alarme').classList.toggle('la', A.length > 0); if (A.length) texte('alarme', A[0]);
    document.body.dataset.pilote = pil.actif ? 'oui' : 'non'; texte('p-mode', MODES[pil.mode]); texte('p-cons', pil.mode === 'vent' ? `${deg(pil.consigne)} ${pil.consigne > 0 ? 'Td' : 'Bd'}` : texteCap(pil.consigne));
    texte('v-moteur', ['Arrière', 'Arrêt', 'Avant'][cmd.moteur + 1]); texte('v-temps', `× ${temps}`);
    if (carteOuverte) { const c = cible; texte('b-but', c ? `${route.but ? `Point ${route.i + 1}/${route.pts.length}` : course.cible.nom} : ${texteCap(c.btw)}, ${dist(c.dtw)}` : 'Touche la carte pour choisir un point'); texte('b-det', c ? `Total ${dist(c.reste)}, ${minutes(c.ttg)}${route.but ? `, écart ${Math.round(Math.abs(c.xte))} m ${c.xte > 0 ? 'à droite' : 'à gauche'}` : ''}` : position(e.x, e.z)); const k = Math.hypot(e.cx, e.cz); texte('b-fond', `Fond ${texteCap(D.cog)} ${fr(D.sog)} nd${k > .05 ? `, courant ${texteCap(Math.atan2(e.cx, -e.cz))} ${fr(k / NOEUD)} nd` : ''}`); $('k-efface').hidden = !route.but; }
  }
  let s, c = e.reglage; if (c === 'face') { s = Math.abs(cmd.moteur) ? 'Au moteur' : 'Trop près du vent : abats'; if (cmd.moteur) c = 'bon'; } else if (c !== 'bon') s = 'Grand-voile ' + (c === 'borde' ? 'trop bordée : choque' : 'trop choquée : borde'); else if (e.reglageFoc !== 'bon') { c = e.reglageFoc; s = (spi ? 'Spi ' : 'Foc ') + NOM[c]; } else if (Math.abs(e.gite) > 31 * DEG) { c = 'borde'; s = cmd.ris < 2 ? 'Trop de gîte : prends un ris' : 'Trop de gîte : choque'; } else s = 'Bien réglé';
  texte('etat', s); if (document.body.dataset.voile !== c) document.body.dataset.voile = c;
  for (const [id, val, tol, et] of [['ecoute', cmd.ecoute, e.tolerance, e.reglage], ['foc', cmd.foc, e.toleranceFoc, e.reglageFoc]]) { const el = $(id), H = el.clientHeight - 60; if (H <= 0) continue; const [z, p] = el.querySelectorAll('i'); p.style.transform = `translateY(${val * H}px)`; const a = cl(tol[0]), b = cl(tol[1]); z.style.transform = `translateY(${a * H}px)`; z.style.height = (b - a) * H + 44 + 'px'; z.style.opacity = e.reglage === 'face' || et === 'loin' ? .25 : 1; }
  texte('n-foc', spi ? 'Spi' : 'Foc'); texte('v-ris', ['Aucun', '1 ris', '2 ris'][cmd.ris]); texte('v-creux', CREUX[cmd.creux]); texte('v-spi', cmd.spi ? (e.spi < 1 ? 'Monte…' : 'Affaler') : 'Hisser');
  const L = $('barre').clientWidth / 2 - 30, v = pil.actif ? e.safran : cmd.barre; $('b-pouce').style.transform = `translateX(${(glisse.barre ? doigt : Math.sign(v) * Math.pow(Math.abs(v), 1 / 1.5)) * L}px)`;
}
// ruban de compas : cap au centre, but en jaune, consigne du pilote en rouge, route fond en bleu, vent en blanc
const ajuste = (c, d) => { const w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return w > 4 && h > 4; }, densite = () => Math.min(devicePixelRatio || 1, 2);
const rub = $('ruban').getContext('2d'), POLICE = '"Saira Semi Condensed","Arial Narrow",sans-serif';
function ruban(e) {
  const d = densite(); if (!ajuste($('ruban'), d)) return; const x = rub, w = x.canvas.width, h = x.canvas.height, k = w / (100 * DEG), X = a => w / 2 + angle(a - e.h) * k, vu = a => Math.abs(angle(a - e.h)) < 50 * DEG;
  x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(9,32,50,.80)'; x.beginPath(); x.roundRect(0, 0, w, h, 12 * d); x.fill(); x.save(); x.clip(); x.textAlign = 'center'; x.textBaseline = 'middle'; const c0 = Math.round(e.h / DEG / 5) * 5;
  for (let a = c0 - 55; a <= c0 + 55; a += 5) { const p = X(a * DEG), q = ((a % 360) + 360) % 360; x.strokeStyle = 'rgba(247,245,238,.75)'; x.lineWidth = 1.5 * d; x.beginPath(); x.moveTo(p, h); x.lineTo(p, h - (q % 10 ? 6 : 10) * d); x.stroke(); if (q % 30 === 0) { x.fillStyle = q % 90 ? '#dbe8ef' : '#ffc21f'; x.font = `700 ${15 * d}px ${POLICE}`; x.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'O' }[q] ?? String(q).padStart(3, '0'), p, h - 20 * d); } }
  const tri = (a, col, haut) => { if (!vu(a)) return; const p = X(a), y = haut ? 0 : h; x.fillStyle = col; x.beginPath(); x.moveTo(p, y + (haut ? 11 : -11) * d); x.lineTo(p - 7 * d, y); x.lineTo(p + 7 * d, y); x.fill(); };
  tri(D.twd, '#fff', 1); if (but) tri(releve(e, but), '#ffc21f', 1); if (pil.actif && pil.mode !== 'vent') tri(pil.consigne, '#ff5a3d', 1); if (D.sog > .5) tri(D.cog, '#7fd4ff', 0); x.restore();
  x.fillStyle = '#f7f5ee'; x.beginPath(); x.roundRect(w / 2 - 29 * d, h / 2 - 14 * d, 58 * d, 28 * d, 7 * d); x.fill(); x.fillStyle = '#0b2a42'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${21 * d}px ${POLICE}`; x.fillText(texteCap(e.h), w / 2, h / 2 + 1.5 * d);
}

// --- carte marine
const vueCarte = { cx: 0, cz: 0, k: .3, rot: 0, suit: true, nord: true }, COUCHES = [['vent', 'Vent'], ['courant', 'Courant'], ['', 'Fonds']]; let couche = 0, curseurCarte = null, carteT = 0; const mini = $('mini').getContext('2d'), grande = $('g-carte').getContext('2d');
const etatCarte = (e, x) => ({ e, meteo: opt.meteo, twd: D.twd, trace: trace.length ? [...trace, e] : [], route, but, marques: course.marques, i: course.type === 'course' ? course.i : -1, cible: course.cible, navires, ...x }); 
function dessineMini(e) { const d = densite(); if (!ajuste($('mini'), d)) return; const N = $('mini').width, V = { rot: 0 };
  if (estNav()) { const r = but ? cl(distance(e, but) * .75, 350, 1500) : 700; Object.assign(V, { cx: but ? (e.x + but.x) / 2 : e.x, cz: but ? (e.z + but.z) / 2 : e.z, k: N / 2 / r / 1.15 }); if (but && distance(e, but) > 2000) { V.cx = e.x; V.cz = e.z; } }
  else { const m = course.marques, xs = m.flatMap(k => k.ligne ? [k.a[0], k.b[0]] : [k.x]), zs = m.map(k => k.ligne ? k.a[1] : k.z); xs.push(e.x); zs.push(e.z); const a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), f = Math.max(...zs); Object.assign(V, { cx: (a + b) / 2, cz: (c + f) / 2, k: N / (Math.max(b - a, f - c, 150) + 70) }); }
  dessineCarte(mini, N, N, V, etatCarte(e, { mini: 1, px: d })); }
function dessineGrande(e) { const d = densite(), c = $('g-carte'); if (!ajuste(c, d)) return; if (vueCarte.suit) { vueCarte.cx = e.x; vueCarte.cz = e.z; } vueCarte.rot = vueCarte.nord ? 0 : -e.h; dessineCarte(grande, c.width, c.height, { ...vueCarte, k: vueCarte.k * d }, etatCarte(e, { px: d, couche: COUCHES[couche][0], curseur: curseurCarte })); }
function basculeCarte() { if (menu) return; carteOuverte = !carteOuverte; document.body.classList.toggle('carte', carteOuverte); $('grande').hidden = !carteOuverte; $('fiche').hidden = true; curseurCarte = null; carteT = 0; if (carteOuverte && !estNav()) { vueCarte.k = $('g-carte').clientHeight / 420; vueCarte.suit = false; vueCarte.cx = 40; vueCarte.cz = -100; } else if (carteOuverte) vueCarte.suit = true; agit(); }
$('carte').onclick = basculeCarte; $('k-ferme').onclick = basculeCarte;
const zoom = (f, p) => { const c = $('g-carte'), k = cl(vueCarte.k * f, .05, 3); if (p && !vueCarte.suit) { const a = projetteCarte(vueCarte, c.clientWidth, c.clientHeight).inv(p.x, p.y); vueCarte.k = k; const b = projetteCarte(vueCarte, c.clientWidth, c.clientHeight).inv(p.x, p.y); vueCarte.cx += a.x - b.x; vueCarte.cz += a.z - b.z; } else vueCarte.k = k; carteT = 0; };
$('k-plus').onclick = () => zoom(1.5); $('k-moins').onclick = () => zoom(1 / 1.5); $('k-centre').onclick = () => { vueCarte.suit = true; carteT = 0; };
$('k-nord').onclick = () => { vueCarte.nord = !vueCarte.nord; $('k-nord').textContent = vueCarte.nord ? 'Nord' : 'Cap'; carteT = 0; };
$('k-couche').onclick = () => { couche = (couche + 1) % 3; $('k-couche').textContent = COUCHES[couche][1]; carteT = 0; };
$('k-tour').onclick = () => { route.pose(TOURS.ile, sim.e); vueCarte.suit = false; vueCarte.cx = 1050; vueCarte.cz = -560; vueCarte.k = Math.min($('g-carte').clientWidth / 2700, $('g-carte').clientHeight / 1900); suitRoute('Tour de Grande Île'); };
$('k-efface').onclick = () => { route.vide(); $('fiche').hidden = true; curseurCarte = null; if (pil.actif && pil.mode === 'route') pil.engage(sim.e, 'cap'); carteT = 0; };
// gestes : glisser, pincer, molette, toucher
{ const c = $('g-carte'), P = new Map(); let bouge0 = 0, ecart = 0; const loc = ev => { const p = point(ev), r = cadre(c); return { x: p.x - r.left, y: p.y - r.top }; };
  c.addEventListener('pointerdown', ev => { try { c.setPointerCapture(ev.pointerId); } catch { } P.set(ev.pointerId, loc(ev)); if (P.size === 1) bouge0 = 0; else { bouge0 = 99; const [a, b] = [...P.values()]; ecart = Math.hypot(a.x - b.x, a.y - b.y); } ev.preventDefault(); });
  c.addEventListener('pointermove', ev => { const a = P.get(ev.pointerId); if (!a) return; const b = loc(ev); bouge0 += Math.hypot(b.x - a.x, b.y - a.y); if (bouge0 > 8 || P.size > 1) { if (vueCarte.suit) vueCarte.suit = false; const J = projetteCarte(vueCarte, c.clientWidth, c.clientHeight), u = J.inv(a.x, a.y), v = J.inv(b.x, b.y), n = P.size; vueCarte.cx -= (v.x - u.x) / n; vueCarte.cz -= (v.z - u.z) / n; } P.set(ev.pointerId, b); if (P.size === 2) { const [q, w] = [...P.values()], d = Math.hypot(q.x - w.x, q.y - w.y); if (ecart > 10) zoom(d / ecart, { x: (q.x + w.x) / 2, y: (q.y + w.y) / 2 }); ecart = d; } carteT = 0; });
  const fin = ev => { if (!P.has(ev.pointerId)) return; const p = P.get(ev.pointerId); P.delete(ev.pointerId); if (ev.type === 'pointerup' && bouge0 <= 8 && !P.size) touche(p); }; for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, fin);
  c.addEventListener('wheel', ev => { ev.preventDefault(); if (vueCarte.suit) vueCarte.suit = false; zoom(Math.exp(-ev.deltaY * .0016), loc(ev)); }, { passive: false }); }
let choisi = null;
function touche(p) {
  const c = $('g-carte'), J = projetteCarte(vueCarte, c.clientWidth, c.clientHeight), m = J.inv(p.x, p.y), e = sim.e, pres = q => { const [a, b] = J.P(q.x, q.z); return Math.hypot(a - p.x, b - p.y) < 24; }; choisi = null; const F = (t, s, b) => { $('f-titre').textContent = t; $('f-texte').textContent = s; for (const [id, v] of Object.entries({ 'f-aller': b.aller, 'f-ajoute': b.ajoute, 'f-routage': b.routage, 'f-ote': b.ote })) $(id).hidden = !v; $('fiche').hidden = false; carteT = 0; };
  const n = navires.find(pres); if (n) { curseurCarte = null; const r = cpa(e, n); return F(`${n.n.nom}, ${n.n.type} de ${n.n.long} m`, `Route ${texteCap(n.h)} à ${fr(n.n.v)} nd, distance ${dist(r.d)}. Au plus près : ${dist(r.cpa)}${r.tcpa > 5 ? ` dans ${minutes(r.tcpa)}` : ', il s’éloigne'}.`, {}); }
  const i = route.pts.findIndex(pres); if (i >= 0) { choisi = { i }; curseurCarte = null; const q = route.pts[i]; return F(`Point ${i + 1}`, `${position(q.x, q.z)}. ${dist(distance(e, q))} au ${texteCap(releve(e, q))}.`, { ote: 1 }); }
  if (Math.abs(m.x) > LIMITE || Math.abs(m.z) > LIMITE) return; const f = profondeur(m.x, m.z); choisi = m; curseurCarte = m; const k = courant(m.x, m.z, e.t), v = Math.hypot(k.x, k.z); F(f < 0 ? 'À terre' : `${fr(f, f < 20 ? 1 : 0)} m d’eau`, `${position(m.x, m.z)}. ${dist(distance(e, m))} au ${texteCap(releve(e, m))}${estNav() && f > 1 ? `. Courant ${fr(v / NOEUD)} nd` : ''}.`, { aller: f > 3, ajoute: f > 3 && route.but, routage: f > 4 });
}
const fermeFiche = () => { $('fiche').hidden = true; curseurCarte = null; carteT = 0; }; $('f-ferme').onclick = fermeFiche;
// une nouvelle route passe le pilote en mode Route ; s'il est débrayé, il la prendra au prochain appui
const suitRoute = s => { but = route.but; pil.mode = 'route'; if (pil.actif) pil.engage(sim.e, 'route'); fermeFiche(); message(pil.actif ? s : `${s}. Pilote pour la suivre`, 3); };
$('f-aller').onclick = () => { route.pose([choisi], sim.e); suitRoute('Route tracée'); }; $('f-ajoute').onclick = () => { route.ajoute(choisi, sim.e); fermeFiche(); }; $('f-ote').onclick = () => { route.ote(choisi.i); fermeFiche(); };
$('f-routage').onclick = () => { $('f-texte').textContent = 'Calcul de la route la plus rapide…'; const b = choisi; setTimeout(() => { const e = sim.e, r = routage(e, b, { tws: e.twsMoy, wd: D.twd, t: e.t, courant: !!e.maree }); if (r.erreur) { $('f-texte').textContent = r.erreur; return; } route.pose(r.pts, e); suitRoute(`Routage : ${r.pts.length} ${r.pts.length > 1 ? 'points' : 'point'}, environ ${minutes(r.T)}`); saut = true; }, 60); };

const pv = V(0, 0, 0);
function repere(e) { // étiquette du but, collée au bord de l'écran si elle est hors champ
  $('repere').hidden = !but || carteOuverte; if (!but || carteOuverte) return; const c = but, d = distance(e, c); pv.set(c.x, 4.6, c.z).applyMatrix4(cam.matrixWorldInverse); const der = pv.z > -1; pv.applyMatrix4(cam.projectionMatrix);
  let x = pv.x; if (der) x = angle(releve(e, c) - camH) > 0 ? 2 : -2;
  const X = (x * .5 + .5) * larg, xx = cl(X, 74, larg - 230), yy = cl((-(der ? 0 : pv.y) * .5 + .5) * haut, Math.min(252, haut * .64), haut * .66), hors = der || Math.abs(X - xx) > 4;
  $('repere').style.transform = `translate(${xx.toFixed(1)}px,${yy.toFixed(1)}px)`; texte('r-dist', `${hors && x < 0 ? '◀ ' : ''}${route.but ? `Point ${route.i + 1}` : course.cible?.ligne ? course.cible.nom : 'Bouée'} ${dist(d)}${hors && x > 0 ? ' ▶' : ''}`);
}

// --- caméra
const vise = V(0, 0, 0); let orbite = 0;
function camera(e, dt, y) {
  camH += angle(e.h - camH) * (1 - Math.exp(-dt * 2.1)); camD = lerp(camD, 16.5 + 1.7 * Math.max(0, e.u), 1 - Math.exp(-dt * .9)); camY = lerp(camY, y, 1 - Math.exp(-dt * 1.6)); coup *= Math.exp(-dt * 5);
  const libre = menu && !enCours; orbite = libre ? orbite + dt * .07 : 0; const h = camH + (libre ? 2.5 + orbite : 0), fx = Math.sin(h), fz = -Math.cos(h), etroit = cam.aspect < .9;
  let D = camD * (etroit ? 1.25 : 1), Y = 7.4 + .36 * (D - 17), av = 7, ty = 4.4, fov = 44; const v = libre ? 0 : vues;
  if (libre) { D = 23; Y = 4.2; av = 0; ty = 5.6; fov = 40; } else if (v === 1) { D *= .85; Y = 36; av = 5; ty = 0; }
  if (v === 2) { B.updateMatrixWorld(true); cam.position.copy(B.localToWorld(pv.set(e.cote * 1.2, 3.35, 5.1))); vise.set(e.x + Math.sin(e.h) * 40, camY + 1.5, e.z - Math.cos(e.h) * 40); fov = 60; }
  else { cam.position.set(e.x - fx * D, camY + Y + coup * .5 * Math.sin(e.t * 40), e.z - fz * D); const s = hauteur(cam.position.x, cam.position.z, e.t, e.amp, D) + 1.6; if (cam.position.y < s) cam.position.y = s; vise.set(e.x + fx * av, camY + ty, e.z + fz * av); }
  cam.fov = fov; cam.lookAt(vise); if (v === 2) cam.rotateZ(e.gite * .25); if (!etroit && !libre && (v !== 2 || carteOuverte)) cam.setViewOffset(larg, haut, carteOuverte ? $('grande').clientWidth / 2 : larg * .02, 0, larg, haut); else if (libre) cam.setViewOffset(larg, haut, etroit ? 0 : -larg * .22, 0, larg, haut); else cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
}

// --- embruns : l'étrave projette de l'eau quand elle s'enfonce dans une vague
let enfAv = 0, tapeT = 0, resteE = 0; const pe = V(0, 0, 0);
function projette(e, dt) {
  if (dt <= 0) return; const t = e.t, fx = Math.sin(e.h), fz = -Math.cos(e.h), sx = Math.cos(e.h), sz = Math.sin(e.h), rnd = Math.random; B.localToWorld(pe.set(0, .35, -4.75)); const enf = hauteur(pe.x, pe.z, t, e.amp) - pe.y, vit = cl((enf - enfAv) / dt, -4, 4); enfAv = enf;
  const F = cl((vit * .55 + enf * .9 + .25) * e.u / 3.4, 0, 2.2); tapeT -= dt; let n = (F * 75 + Math.max(0, e.u) * 7) * NIV[niveau].part * dt; if (F > .75 && tapeT < 0 && enf > -.2) { n += 70 * F * NIV[niveau].part; tapeT = 1; son.choc(cl(F * .35)); }
  resteE += n; for (; resteE >= 1; resteE--) { const s = rnd() < .5 ? -1 : 1, l = -4.8 + rnd() * 2.3, w = .25 + (l + 4.8) * .45, q = rnd(), o = 1 + 2.4 * rnd() * (.5 + F * .5), X = e.x + sx * s * w - fx * l, Z = e.z + sz * s * w - fz * l; embruns.lance(t, X, hauteur(X, Z, t, e.amp) + .1, Z, sx * s * o + fx * e.u * .8, .8 + (1 + 2.6 * q) * (.45 + F * .62), sz * s * o + fz * e.u * .8, .6 + .8 * rnd(), rnd() < .75 ? .05 + .10 * rnd() : .25 + .35 * rnd() * F); }
  // vent fort : la crête des vagues s'arrache
  const f = cl((e.tws / NOEUD - 17) / 12); if (f > 0) for (let i = 0; i < 26 * f * NIV[niveau].part; i++) { const X = e.x + (rnd() - .5) * 80, Z = e.z + (rnd() - .5) * 80, h = hauteur(X, Z, t, e.amp); if (h > (e.amp[0] + e.amp[1] + e.amp[2]) * .42) embruns.lance(t, X, h + .1, Z, (rnd() - .5) * 2, .8 + rnd(), 3 + 3 * rnd(), .7 + rnd() * .8, .4 + .9 * rnd()); }
}

// --- boucle
let avant = 0, ips = 60, nI = 0, t0 = 0, lent = 0, saut = false, stats = { a: 0, t: 0 }; const bouge = { y: null, p: 0, r: 0 };
// Qualité automatique : on baisse d'un cran si l'appareil peine. Si la baisse n'accélère rien (images/s bridées par le système), on revient en arrière et on n'y touche plus.
let essai = null, fige0 = false;
function adapte() {
  if (opt.qualite !== 'auto' || fige0 || (saut && ips > 9)) { lent = 0; return; }
  if (essai) { if (essai.attente-- > 0) return; const a = essai; essai = null; if (ips < a.ips * 1.12) { fige0 = true; ech = a.ech; if (a.niveau !== niveau) qualite(a.niveau); else taille(); return; } }
  lent = ips < (tactile ? 29 : 48) ? lent + 1 : 0; if (lent < 2) return; lent = 0;
  if (niveau === 0 && ech <= .7) return; essai = { niveau, ech, ips, attente: 1 }; if (niveau > 0) qualite(niveau - 1); else { ech = .7; taille(); }
}
function image(ms) {
  const dt = Math.min(.1, (ms - avant) / 1000 || 0); avant = ms; if (dt >= .1) saut = true; nI++;
  if (ms - t0 > 1500) { ips = nI * 1000 / (ms - t0); nI = 0; t0 = ms; texte('ips', `${Math.round(ips)} images/s, qualité ${['basse', 'moyenne', 'haute', 'ultra'][niveau]}${ech < 1 ? ' réduite' : ''}`);
    adapte(); saut = false; }
  avance(dt);
}
function avance(dt) {
  const fige = menu && enCours, d = fige ? 0 : dt; let c = cmd;
  if (menu && !enCours) c = demo.commande(sim.e, course.vise(sim.e.x)); else if (!fige) commandes(dt);
  const joue = !fige && !(menu && !enCours); let evs = []; if (!fige) for (let i = 0, n = joue ? temps : 1; i < n; i++) evs = evs.concat(sim.avance(dt, joue ? ordre : c, joue ? apresPas : (e, a) => course.maj(e, a)));
  for (const ev of evs) { if (ev.type === 'choc') { coup = ev.force; son.choc(ev.force); } if (menu) continue; const s = DIT[ev.type]?.(ev); if (s) message(s, ev.type === 'passee' || ev.type === 'echoue' ? 4 : 3); }
  const e = sim.vue(), t = e.t, fx = Math.sin(e.h), fz = -Math.cos(e.h), sx = Math.cos(e.h), sz = Math.sin(e.h), H = (x, z) => hauteur(x, z, t, e.amp);
  if (joue || fige) majNavigation(e); monde.maj(e, navires);
  U.uT.value = t; U.uAmp.value = e.amp; if (niveau === 3) ocean.maj(e, opt.meteo, METEO[opt.meteo].vent, d); U.uB.value.set(e.x, 0, e.z); U.uH.value = e.h; U.uVent.value = e.twsMoy / NOEUD; U.uPh.value = e.u / 3.6; ciel.ambiance(opt.meteo, e.grain, d, e.tws);
  // flottaison : mer sous la coque, tangage étrave/poupe, roulis des vagues + gîte, avec l'inertie de la coque
  const y0 = H(e.x, e.z), yf = H(e.x + fx * 4, e.z + fz * 4), yb = H(e.x - fx * 4, e.z - fz * 4), ys = H(e.x + sx * 1.6, e.z + sz * 1.6), yp = H(e.x - sx * 1.6, e.z - sz * 1.6), y = (y0 * 2 + yf + yb) / 4 - .03, p = Math.atan2(yf - yb, 8) * .85 + .01, r = Math.atan2(ys - yp, 3.2) * .3;
  if (bouge.y === null) Object.assign(bouge, { y, p, r }); { const k = 1 - Math.exp(-d * 7); bouge.y += (y - bouge.y) * k; bouge.p += (p - bouge.p) * k; bouge.r += (r - bouge.r) * k; }
  B.position.set(e.x, bouge.y, e.z); B.rotation.set(bouge.p, -e.h, -e.gite + bouge.r); bateau.maj(e, t, d); B.updateMatrixWorld(true);
  for (const f of flotteurs) { const D = Math.hypot(f.x - e.x, f.z - e.z); f.g.position.set(f.x, hauteur(f.x, f.z, t, e.amp, D), f.z); f.g.rotation.set(.13 * Math.sin(t * 1.3 + f.x), 0, .13 * Math.sin(t * 1.7 + f.z)); }
  { const m = course.cible; cercle.visible = !!m && !(menu && !enCours); if (m) { const P = cercle.geometry.attributes.position.array; for (let i = 0; i < NC; i++) { let x, z; if (m.ligne) { const k = i < NC / 2 ? i / (NC / 2 - 1) : (NC - 1 - i) / (NC / 2 - 1); x = lerp(m.a[0], m.b[0], k); z = m.a[1]; } else { const a = i / NC * 2 * Math.PI; x = m.x + RAYON * Math.cos(a); z = m.z + RAYON * Math.sin(a); } P[i * 3] = x; P[i * 3 + 1] = hauteur(x, z, t, e.amp, Math.hypot(x - e.x, z - e.z)) + .16; P[i * 3 + 2] = z; } cercle.geometry.attributes.position.needsUpdate = true; } }
  camera(e, dt, bouge.y); ciel.dome.position.copy(cam.position);
  const L = U.uSol.value, f = U.uF.value; sun.color.setRGB(L.x, L.y, L.z); sun.intensity = 3.3 * f; hemi.color.setRGB(U.uHz.value.x, U.uHz.value.y, U.uHz.value.z); S.fog.color.setRGB(U.uHz.value.x, U.uHz.value.y, U.uHz.value.z); S.fog.density = U.uBrume.value;
  sun.target.position.set(e.x, B.position.y + 5, e.z); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 40); soleilVue.value.copy(U.uSun.value).transformDirection(cam.matrixWorldInverse);
  // sphère équivalente aux voiles : reflet et ombre dans l'eau, déviation du vent
  const spi = e.spi > .5, lee = -e.cote; B.localToWorld(pv.set(lee * (spi ? 1.6 : .7), 6, spi ? -3.5 : -.6)); U.uSp.value.set(pv.x, pv.y, pv.z, spi ? 4.2 : 3.1); const cv = spi ? [.62, .12, .07] : [.55, .50, .46]; U.uTr.value.set(cv[0] * (.35 + f * .65), cv[1] * (.35 + f * .65), cv[2] * (.35 + f * .65), .8);
  const aw = Math.hypot(e.ax, e.az) || 1; rubans.u.uDir.value.set(e.ax / aw, e.az / aw); rubans.u.uDep.value.x += e.ax * d; rubans.u.uDep.value.y += e.az * d; rubans.u.uL.value = .18 + aw * .024; rubans.u.uO.value = .12 + .09 * f; const wx = -Math.sin(e.wd) * e.tws, wz = Math.cos(e.wd) * e.tws; embruns.u.uW.value.set(wx * .6, 0, wz * .6); pluie.u.uW.value.set(wx, 0, wz); pluie.m.visible = U.uPluie.value > .03;
  projette(e, d * (joue ? temps : 1)); ciel.maj(); mer.sillage(e); son.maj(e, menu);
  R.info.reset(); if (niveau === 3) { ocean.miroir(S, cam, B.position.y * .6, [mer.mesh, ciel.dome, rubans.m, pluie.m, embruns.m, cercle], sun); R.shadowMap.autoUpdate = false; }
  stats = post.rend(S, cam, performance.now() / 1000, { petit: 1.02, brise: .92, grains: 1.0, gros: 1.08, brume: .92 }[opt.meteo] * (1 + .35 * e.grain)); R.shadowMap.autoUpdate = true;
  if (!menu) { tableau(e, dt); repere(e); if (!carteOuverte) ruban(e); if ((carteT -= dt) < 0) { carteT = carteOuverte ? .16 : .2; if (carteOuverte) dessineGrande(e); else dessineMini(e); } if ((traceT -= d * temps) < 0) { traceT = estNav() ? 4 : 1; trace.push({ x: e.x, z: e.z }); if (trace.length > 1500) trace.shift(); }
    if (aAgi === false && t > 9) agit();
    if (estNav() ? Math.max(Math.abs(e.x), Math.abs(e.z)) > LIMITE - 150 : Math.hypot(e.x - 30, e.z + 100) > 420) { if (!horsZone) message(estNav() ? 'Bord de la carte : fais demi-tour' : 'Tu t’éloignes du parcours', 3); horsZone = 1; } else horsZone = 0; }
  if (tMsg > 0 && (tMsg -= dt) <= 0) message(''); if (finT > 0 && (finT -= dt) <= 0) { ouvre(); $('resultat').hidden = false; }
}
applique(); dessineMenu(); noteMenu(); qualite(opt.qualite === 'auto' ? niveau : +opt.qualite); lance('libre'); $('charge').remove(); $('menu').hidden = false; R.setAnimationLoop(image);
window.__jeu = { sim, cmd, R, opt, avance, lance, part, qualite, ouvre, vueSuivante, applique, adapte, force: v => { ips = v; saut = false; }, get niveau() { return [niveau, ech]; }, Pilote, pil, route, centrale, basculeCarte, vueCarte, get D() { return D; }, get temps() { return temps; }, set temps(v) { temps = v; }, get course() { return course; }, get stats() { return stats; }, get ips() { return ips; }, stop: () => R.setAnimationLoop(null) };
