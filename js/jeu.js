// Affichage, commandes et boucle de jeu. La physique est dans physique.js, le parcours dans parcours.js.
import * as T from 'three';
import { Simulation, REGLAGES, METEO, DEG, NOEUD, angle } from './physique.js';
import { hauteur, risee } from './vagues.js';
import { Course, DEPART, PARCOURS, RAYON } from './parcours.js';
import { Pilote } from './pilote.js';
import { U, creeCiel, AMBIANCES } from './ciel.js';
import { creeMer } from './mer.js';
import { creeEmbruns, creePluie, creeRubans, creeCote, creePost } from './effets.js';
import { creeBateau } from './bateau.js';
import { creeSon } from './son.js';
import { memo, pret } from './stockage.js';
const $ = i => document.getElementById(i), V = (x, y, z) => new T.Vector3(x, y, z), cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k, fr = (x, n = 1) => x.toFixed(n).replace('.', ',');
const tactile = matchMedia('(pointer:coarse)').matches, scene3 = $('jeu');
await pret;

// --- choix du joueur
const LIS = v => '× ' + fr(v, 2), CHOIX = { parcours: [['course', 'Course'], ['libre', 'Entraînement']], mode: [['simple', 'Simple'], ['expert', 'Expert']], meteo: Object.entries(METEO).map(([k, m]) => [k, m.nom]), qualite: [['auto', 'Auto'], ['0', 'Basse'], ['1', 'Moyenne'], ['2', 'Haute']], son: [['oui', 'Oui'], ['non', 'Non']], filets: [['oui', 'Oui'], ['non', 'Non']] };
const opt = { parcours: 'course', mode: 'simple', meteo: 'brise', qualite: 'auto', son: 'oui', filets: 'oui' };
{ const s = memo('voile-options') || {}; for (const k in CHOIX) if (CHOIX[k].some(c => c[0] === s[k])) opt[k] = s[k]; }
const CURS = [['barre', 'Vivacité de la barre', .5, 1.8], ['inertie', 'Inertie du bateau', .4, 2], ['vitesse', 'Vitesse du bateau', .7, 2]];
{ const s = memo('voile-reglages') || {}; for (const [k, , a, b] of CURS) if (s[k] >= a && s[k] <= b) REGLAGES[k] = s[k]; }

// --- scène
const R = new T.WebGLRenderer({ canvas: $('mer'), antialias: false, powerPreference: 'high-performance' }); R.info.autoReset = false;
R.toneMapping = T.NoToneMapping; R.outputColorSpace = T.LinearSRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG\n float fogFactor=1.-exp(-pow(vFogDepth*fogDensity,1.35));gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);\n#endif`;
const S = new T.Scene(), cam = new T.PerspectiveCamera(45, 1, .3, 3200), soleilVue = { value: V(0, 0, 0) }; S.fog = new T.FogExp2(0xffffff, .001);
const ciel = creeCiel(S, R, tactile ? 2560 : 4096, tactile ? 512 : 768), mer = creeMer(S, R, tactile), cote = creeCote(S), embruns = creeEmbruns(S), pluie = creePluie(S), rubans = creeRubans(S), post = creePost(R), son = creeSon();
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
let larg = 1, haut = 1, tourne = false, niveau = tactile ? 1 : 2, ech = 1;
const NIV = [{ dpr: 1, ms: 2, g: [100, 150], omb: 0, fx: false, part: .4 }, { dpr: 1.5, ms: 4, g: [130, 200], omb: 1024, fx: true, part: .7 }, { dpr: 2, ms: 4, g: [180, 280], omb: 2048, fx: true, part: 1 }];
function taille() {
  tourne = tactile && innerHeight > innerWidth; larg = tourne ? innerHeight : innerWidth; haut = tourne ? innerWidth : innerHeight;
  scene3.classList.toggle('tourne', tourne); scene3.style.width = larg + 'px'; scene3.style.height = haut + 'px'; scene3.style.transform = tourne ? `translateX(${innerWidth}px) rotate(90deg)` : '';
  const N = NIV[niveau], d = Math.min(devicePixelRatio || 1, N.dpr) * ech, w = Math.round(larg * d), h = Math.round(haut * d); R.setPixelRatio(1); R.setSize(w, h, false); post.regle(w, h, N.ms, N.fx); cam.aspect = larg / haut; embruns.u.uPx.value = h * 1.2;
}
function qualite(n) {
  niveau = n; const N = NIV[n]; mer.densite(...N.g); sun.castShadow = N.omb > 0; if (N.omb) { sun.shadow.mapSize.setScalar(N.omb); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  embruns.limite(1600 * N.part); pluie.m.geometry.setDrawRange(0, Math.floor(pluie.N * N.part) * 2); rubans.montre(120 * N.part); taille();
}
addEventListener('resize', taille);
const point = ev => tourne ? { x: ev.clientY, y: innerWidth - ev.clientX } : { x: ev.clientX, y: ev.clientY };
const cadre = el => { const r = el.getBoundingClientRect(); return tourne ? { left: r.top, top: innerWidth - r.right, width: r.height, height: r.width } : r; };

// --- commandes
const cmd = { barre: 0, ecoute: .5, foc: .5, ris: 0, creux: 1, spi: false, expert: false }, touches = new Set(), glisse = {}; let doigt = 0;
function curseur(el, nom, f) {
  let id = null; const lit = ev => f(point(ev), cadre(el));
  el.addEventListener('pointerdown', ev => { if (id !== null) return; id = ev.pointerId; try { el.setPointerCapture(id); } catch { } glisse[nom] = true; agit(); lit(ev); ev.preventDefault(); });
  el.addEventListener('pointermove', ev => { if (ev.pointerId === id) lit(ev); });
  const fin = ev => { if (ev.pointerId !== id) return; id = null; glisse[nom] = false; if (nom === 'barre') doigt = 0; }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, fin);
}
curseur($('barre'), 'barre', (p, r) => { doigt = cl((p.x - r.left - r.width / 2) / (r.width / 2 - 30), -1, 1); });
for (const n of ['ecoute', 'foc']) curseur($(n), n, (p, r) => { cmd[n] = cl((p.y - r.top - 30) / (r.height - 60)); });
let aAgi = false; const agit = () => { if (!aAgi && !menu) { aAgi = true; $('aide').classList.remove('la'); } };
const CLES = { ArrowLeft: 'g', ArrowRight: 'd', ArrowUp: 'b', ArrowDown: 'c', KeyQ: 'g', KeyA: 'g', KeyD: 'd', KeyW: 'fb', KeyS: 'fc' };
addEventListener('keydown', ev => {
  if (menu) { if (ev.key === 'Escape' && enCours) reprend(); return; } const k = CLES[ev.code]; if (k) { touches.add(k); agit(); ev.preventDefault(); return; } if (ev.repeat || ev.ctrlKey || ev.metaKey) return;
  const l = ev.key.toLowerCase(); if (l === 'v') vueSuivante(); else if (l === 'r') $('ris').click(); else if (l === 'p') $('spi').click(); else if (l === 'c') $('creux').click(); else if (ev.key === 'Escape') ouvre();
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
$('ris').onclick = () => { if (!cmd.expert) return; cmd.ris = (cmd.ris + 1) % 3; message(['Toute la toile', 'Un ris', 'Deux ris'][cmd.ris], 1.4); }; $('creux').onclick = () => { if (!cmd.expert) return; cmd.creux = (cmd.creux + 1) % 3; message(['Voiles plates : moins de gîte', 'Creux moyen', 'Voiles creuses : plus de puissance'][cmd.creux], 1.6); };
$('spi').onclick = () => { cmd.spi = !cmd.spi; message(cmd.spi ? 'On hisse le spi' : 'On affale le spi', 1.6); agit(); };

// --- partie
const sim = new Simulation(); let course = new Course('libre'), demo = new Pilote({ spi: true }), menu = true, enCours = false, vues = 0, camH = 0, camD = 19, camY = 0, coup = 0, traceT = 0, trace = [], record = null, finT = 0, horsZone = 0;
const cleRecord = () => `voile-record:${opt.parcours}:${opt.meteo}:${opt.mode}`, duree = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 9.95 ? '0' : ''}${fr(s)}`; };
function lance(type, o = {}) {
  sim.remet({ ...DEPART[type], meteo: opt.meteo, ...o }); const e = sim.e; course = new Course(type); poseMarques(type); mer.vide(); trace = []; traceT = 0; finT = 0;
  Object.assign(cmd, { barre: 0, ecoute: e.ecoute, foc: e.foc, ris: Math.round(e.ris), creux: 1, spi: false, expert: opt.mode === 'expert' }); camH = e.h; bouge.y = null; ciel.ambiance(opt.meteo, e.grain, 0, 0); ciel.tout(e.grain);
}
function applique() { document.body.dataset.mode = opt.mode; son.coupe(opt.son === 'non'); rubans.m.visible = opt.filets === 'oui'; const q = opt.qualite === 'auto' ? (tactile ? 1 : 2) : +opt.qualite; if (q !== niveau || opt.qualite !== 'auto') { ech = 1; if (q !== niveau) qualite(q); else taille(); } }
function ouvre() { menu = true; touches.clear(); $('menu').hidden = false; $('reprendre').hidden = !enCours; $('resultat').hidden = true; message(''); }
function reprend() { menu = false; $('menu').hidden = true; cmd.expert = opt.mode === 'expert'; son.demarre(); }
function part() { lance(opt.parcours); record = memo(cleRecord()); menu = false; enCours = true; $('menu').hidden = true; son.demarre(); if (!aAgi) $('aide').classList.add('la'); message(opt.parcours === 'course' ? 'Coupe la ligne entre les deux bouées jaunes' : 'Passe la bouée, puis la suivante', 3.5); }
$('partir').onclick = part; $('reprendre').onclick = reprend; $('pause').onclick = ouvre;
let tMsg = 0; function message(s, d = 3) { $('message').textContent = s; $('message').classList.toggle('la', !!s); tMsg = d; }
const pc = x => Math.round(x * 100) + ' %';
const DIT = {
  virement: v => v.garde > .5 ? `Beau virement : ${pc(v.garde)} de vitesse gardée` : `Virement lent : ${pc(v.garde)} de vitesse gardée. Prends plus d’élan.`, empannage: v => v.brutal ? '' : `Empannage en douceur : ${pc(v.garde)} de vitesse gardée`,
  choc: () => 'Empannage brutal ! Borde la grand-voile avant de passer.', bloque: () => 'Face au vent. Garde la barre d’un côté pour abattre.', spi: () => 'Spi en l’air', lof: () => 'Départ au lof ! Choque le spi et abats.',
  depart: () => 'C’est parti ! Bouée au vent.', passee: v => { const d = v.T !== undefined && record?.inter?.[v.n] ? v.T - record.inter[v.n] : null; return `${v.nom} passée${v.T !== undefined ? ` en ${duree(v.T)}` : ''}${d !== null ? ` (${d < 0 ? '−' : '+'}${fr(Math.abs(d))} s)` : ''}. Ensuite : ${v.suivante.toLowerCase()}.`; },
  arrivee: v => { const mieux = !record || v.T < record.T; if (mieux) memo(cleRecord(), { T: v.T, inter: course.inter }); $('r-temps').textContent = duree(v.T); $('r-note').textContent = mieux ? (record ? `Nouveau record, ${fr(record.T - v.T)} s de mieux` : 'Premier temps enregistré') : `Record : ${duree(record.T)}`; finT = 3.2; enCours = false; return `Arrivée en ${duree(v.T)}`; } };
const VUES = ['Poursuite', 'Vue haute', 'À la barre']; function vueSuivante() { vues = (vues + 1) % 3; message(VUES[vues], 1.2); } $('vue').onclick = vueSuivante;

// --- menu
function dessineMenu() {
  for (const k in CHOIX) $('m-' + k).innerHTML = CHOIX[k].map(([v, n]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${opt[k] === v}">${n}</button>`).join('');
  $('m-sens').innerHTML = CURS.map(([k, n]) => `<div class="pas"><span>${n}</span><button data-s="${k}" data-d="-0.1" aria-label="Moins">−</button><output>${LIS(REGLAGES[k])}</output><button data-s="${k}" data-d="0.1" aria-label="Plus">+</button></div>`).join('');
}
$('menu').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; const { k, v, s, d } = b.dataset;
  if (k) { opt[k] = v; memo('voile-options', opt); applique(); if (!enCours && k === 'meteo') lance('libre'); dessineMenu(); if (enCours && 'parcours meteo'.includes(k)) $('m-note').textContent = 'Ce choix s’applique à la prochaine partie.'; }
  else if (s) { const c = CURS.find(c => c[0] === s); REGLAGES[s] = Math.round(cl(REGLAGES[s] + +d, c[2], c[3]) * 100) / 100; memo('voile-reglages', REGLAGES); dessineMenu(); } });
const installe = navigator.standalone || matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches;
if (document.fullscreenEnabled && !installe) { $('plein').hidden = false; $('plein').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await screen.orientation?.lock?.('landscape'); } } catch { } }; }

// quand on quitte l'application : pause et silence ; si iOS a repris la carte graphique entre-temps, on recharge
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (enCours && !menu) ouvre(); son.pause(); } else son.reveille(); });
$('mer').addEventListener('webglcontextrestored', () => location.reload());

// --- tableau de bord
const NOM = { bon: 'bien réglé', borde: 'trop bordé : choque', choque: 'trop choqué : borde', loin: 'dégonflé : abats' }, ecrit = {}, texte = (id, s) => { if (ecrit[id] !== s) { ecrit[id] = s; $(id).textContent = s; } }, tour = (id, a) => $(id).setAttribute('transform', `rotate(${(a / DEG).toFixed(1)})`);
function tableau(e) {
  texte('noeuds', fr(Math.max(0, e.u) / NOEUD)); texte('angle', Math.round(Math.abs(e.twa) / DEG) + '°'); texte('force', `${Math.round(e.tws / NOEUD)} nd${e.grain > .15 ? ', grain' : e.risee > .35 ? ', risée' : ''}`); texte('gite', `Gîte ${Math.round(Math.abs(e.gite) / DEG)}°`);
  const spi = e.spi > .5; tour('c-vent', angle(e.wd - e.h)); tour('c-app', e.awa); tour('c-bome', -e.bome); tour('c-foc', -e.focA); $('c-foc').style.opacity = spi ? 0 : 1 - e.faseyeFoc * .6; $('c-spi').style.opacity = e.spi; $('c-spi').setAttribute('transform', `scale(${e.spiP > .5 ? 1 : -1} 1)`);
  const v = course.vise(e.x); tour('c-bouee', angle(Math.atan2(v.x - e.x, -(v.z - e.z)) - e.h));
  let s, c = e.reglage; const X = cmd.expert || spi; if (c === 'face') s = 'Trop près du vent : abats'; else if (c !== 'bon') s = (X ? 'Grand-voile ' : 'Trop ') + (c === 'borde' ? (X ? 'trop bordée : choque' : 'bordée : choque') : (X ? 'trop choquée : borde' : 'choquée : borde')); else if ((cmd.expert || (spi && e.reglageFoc === 'loin')) && e.reglageFoc !== 'bon') { c = e.reglageFoc; s = (spi ? 'Spi ' : 'Foc ') + NOM[c]; } else if (Math.abs(e.gite) > 31 * DEG) { c = 'borde'; s = cmd.expert && cmd.ris < 2 ? 'Trop de gîte : prends un ris' : 'Trop de gîte : choque'; } else s = 'Bien réglé';
  texte('etat', s); if (document.body.dataset.voile !== c) document.body.dataset.voile = c;
  for (const [id, val, tol, et] of [['ecoute', cmd.ecoute, e.tolerance, e.reglage], ['foc', cmd.foc, e.toleranceFoc, e.reglageFoc]]) { const el = $(id), H = el.clientHeight - 60; if (H <= 0) continue; const [z, p] = el.querySelectorAll('i'); p.style.transform = `translateY(${val * H}px)`; const a = cl(tol[0]), b = cl(tol[1]); z.style.transform = `translateY(${a * H}px)`; z.style.height = (b - a) * H + 44 + 'px'; z.style.opacity = e.reglage === 'face' || et === 'loin' ? .25 : 1; }
  texte('n-foc', spi ? 'Spi' : 'Foc'); texte('v-ris', cmd.expert ? ['Aucun', '1 ris', '2 ris'][cmd.ris] : ''); texte('v-creux', CREUX[cmd.creux]); texte('v-spi', cmd.spi ? (e.spi < 1 ? 'Monte…' : 'Affaler') : 'Hisser');
  const L = $('barre').clientWidth / 2 - 30; $('b-pouce').style.transform = `translateX(${(glisse.barre ? doigt : Math.sign(cmd.barre) * Math.pow(Math.abs(cmd.barre), 1 / 1.5)) * L}px)`;
  texte('chrono', course.type === 'libre' ? `${course.passees}` : duree(course.temps(e.t))); texte('suite', course.type === 'libre' ? (course.passees > 1 ? 'bouées passées' : 'bouée passée') : course.cible ? `${course.i ? course.i + '/4 ' : ''}${course.cible.nom}` : 'Terminé');
}
// mini-carte : nord en haut, risées en sombre, bords de près vers la prochaine marque
const carte = $('carte').getContext('2d'); let carteT = 0;
function dessineCarte(e) {
  const N = 264, x = carte, m = course.marques, xs = m.flatMap(k => k.ligne ? [k.a[0], k.b[0]] : [k.x]), zs = m.map(k => k.ligne ? k.a[1] : k.z); xs.push(e.x); zs.push(e.z);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), T0 = Math.max(x1 - x0, z1 - z0, 150) + 60, k = N / T0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, X = a => (a - cx) * k + N / 2, Z = a => (a - cz) * k + N / 2;
  x.fillStyle = '#1b5a72'; x.fillRect(0, 0, N, N); const G = 22, c = N / G; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const r = risee((i + .5) * c / k - N / 2 / k + cx, (j + .5) * c / k - N / 2 / k + cz, e.t); if (r > .08) { x.fillStyle = `rgba(4,28,48,${r * .62})`; x.fillRect(i * c, j * c, c + .5, c + .5); } }
  const v = course.cible; if (v) { const p = v.ligne ? { x: 0, z: v.a[1] } : v; if (Math.abs(angle(e.wd - Math.atan2(p.x - e.x, -(p.z - e.z)))) < 1.2) { x.strokeStyle = 'rgba(255,255,255,.55)'; x.setLineDash([8, 8]); x.lineWidth = 2; for (const s of [-1, 1]) { const a = e.wd + s * 47 * DEG; x.beginPath(); x.moveTo(X(p.x), Z(p.z)); x.lineTo(X(p.x - Math.sin(a) * 400), Z(p.z + Math.cos(a) * 400)); x.stroke(); } x.setLineDash([]); } }
  x.strokeStyle = 'rgba(247,245,238,.75)'; x.lineWidth = 3; x.lineJoin = 'round'; x.beginPath(); trace.forEach((p, i) => i ? x.lineTo(X(p[0]), Z(p[1])) : x.moveTo(X(p[0]), Z(p[1]))); x.lineTo(X(e.x), Z(e.z)); x.stroke();
  m.forEach((q, i) => { const cible = q === v, fait = course.type === 'course' && i < course.i; x.fillStyle = x.strokeStyle = cible ? '#ffc21f' : fait ? '#7d9cab' : '#ff8a4a'; if (q.ligne) { x.lineWidth = cible ? 5 : 3; x.beginPath(); x.moveTo(X(q.a[0]), Z(q.a[1])); x.lineTo(X(q.b[0]), Z(q.b[1])); x.stroke(); } else { x.beginPath(); x.arc(X(q.x), Z(q.z), cible ? 10 : 7, 0, 7); x.fill(); } });
  x.save(); x.translate(X(e.x), Z(e.z)); x.rotate(e.h); x.fillStyle = '#fff'; x.strokeStyle = '#0b2a42'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -17); x.lineTo(9, 12); x.lineTo(0, 7); x.lineTo(-9, 12); x.closePath(); x.stroke(); x.fill(); x.restore();
  x.save(); x.translate(N - 30, 32); x.rotate(e.wd); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, 20); x.lineTo(-11, 0); x.lineTo(-4, 0); x.lineTo(-4, -18); x.lineTo(4, -18); x.lineTo(4, 0); x.lineTo(11, 0); x.closePath(); x.fill(); x.restore();
}
const pv = V(0, 0, 0);
function repere(e) { // étiquette de la marque, collée au bord de l'écran si elle est hors champ
  const c = course.vise(e.x), d = Math.hypot(c.x - e.x, c.z - e.z); pv.set(c.x, 4.6, c.z).applyMatrix4(cam.matrixWorldInverse); const der = pv.z > -1; pv.applyMatrix4(cam.projectionMatrix);
  let x = pv.x; if (der) x = angle(Math.atan2(c.x - e.x, -(c.z - e.z)) - camH) > 0 ? 2 : -2;
  const X = (x * .5 + .5) * larg, xx = cl(X, 74, larg - (cmd.expert ? 230 : 160)), yy = cl((-(der ? 0 : pv.y) * .5 + .5) * haut, Math.min(170, haut * .46), haut * .62), hors = der || Math.abs(X - xx) > 4;
  $('repere').style.transform = `translate(${xx.toFixed(1)}px,${yy.toFixed(1)}px)`; texte('r-dist', `${hors && x < 0 ? '◀ ' : ''}${course.cible?.ligne ? course.cible.nom : 'Bouée'} ${Math.round(d)} m${hors && x > 0 ? ' ▶' : ''}`);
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
  cam.fov = fov; cam.lookAt(vise); if (v === 2) cam.rotateZ(e.gite * .25); if (!etroit && !libre && v !== 2) cam.setViewOffset(larg, haut, larg * .02, 0, larg, haut); else if (libre) cam.setViewOffset(larg, haut, etroit ? 0 : -larg * .22, 0, larg, haut); else cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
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
function image(ms) {
  const dt = Math.min(.1, (ms - avant) / 1000 || 0); avant = ms; if (dt >= .1) saut = true; nI++;
  if (ms - t0 > 1500) { ips = nI * 1000 / (ms - t0); nI = 0; t0 = ms; texte('ips', `${Math.round(ips)} images/s, qualité ${['basse', 'moyenne', 'haute'][niveau]}${ech < 1 ? ' réduite' : ''}`);
    const trop = ips < (tactile ? 29 : 48) && (!saut || ips < 9); lent = trop ? lent + 1 : 0; saut = false; if (lent >= 2 && opt.qualite === 'auto') { lent = -1; if (niveau > 0) qualite(niveau - 1); else if (ech > .7) { ech = .7; taille(); } } }
  avance(dt);
}
function avance(dt) {
  const fige = menu && enCours, d = fige ? 0 : dt; let c = cmd;
  if (menu && !enCours) c = demo.commande(sim.e, course.vise(sim.e.x)); else if (!fige) commandes(dt);
  if (!fige) for (const ev of sim.avance(dt, c, (e, a) => course.maj(e, a))) { if (ev.type === 'choc') { coup = ev.force; son.choc(ev.force); } if (menu) continue; const s = DIT[ev.type]?.(ev); if (s) message(s, ev.type === 'passee' ? 4 : 3); }
  const e = sim.vue(), t = e.t, fx = Math.sin(e.h), fz = -Math.cos(e.h), sx = Math.cos(e.h), sz = Math.sin(e.h), H = (x, z) => hauteur(x, z, t, e.amp);
  if (!cmd.expert) cmd.foc = e.foc;
  U.uT.value = t; U.uAmp.value = e.amp; U.uB.value.set(e.x, 0, e.z); U.uH.value = e.h; U.uVent.value = e.twsMoy / NOEUD; U.uPh.value = e.u / 3.6; ciel.ambiance(opt.meteo, e.grain, d, e.tws);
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
  projette(e, d); ciel.maj(); mer.sillage(e); son.maj(e, menu);
  R.info.reset(); stats = post.rend(S, cam, performance.now() / 1000, { petit: 1.02, brise: .92, grains: 1.0, gros: 1.08, brume: .92 }[opt.meteo] * (1 + .35 * e.grain));
  if (!menu) { tableau(e); repere(e); if ((carteT -= dt) < 0) { carteT = .12; dessineCarte(e); } if ((traceT -= dt) < 0) { traceT = 1; trace.push([e.x, e.z]); if (trace.length > 600) trace.shift(); }
    if (aAgi === false && t > 9) agit();
    if (Math.hypot(e.x - 30, e.z + 100) > 420) { if (!horsZone) message('Tu t’éloignes du parcours', 3); horsZone = 1; } else horsZone = 0; }
  if (tMsg > 0 && (tMsg -= dt) <= 0) message(''); if (finT > 0 && (finT -= dt) <= 0) { ouvre(); $('resultat').hidden = false; }
}
applique(); dessineMenu(); qualite(opt.qualite === 'auto' ? niveau : +opt.qualite); lance('libre'); $('charge').remove(); $('menu').hidden = false; R.setAnimationLoop(image);
window.__jeu = { sim, cmd, R, opt, avance, lance, part, qualite, ouvre, vueSuivante, applique, Pilote, get course() { return course; }, get stats() { return stats; }, get ips() { return ips; }, stop: () => R.setAnimationLoop(null) };
