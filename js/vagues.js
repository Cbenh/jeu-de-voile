// Une seule définition de la mer, utilisée en JS (flottaison, surf) et en GLSL (affichage).
// [direction x, direction z, nombre d'onde, amplitude, exposant] : l'exposant dit comment la vague grossit avec l'état de la mer.
// Profil exp(sin - 1) : crêtes pointues, creux larges.
export const HOULE = [[-.30, .95, .105, .34, 1.7], [.25, .97, .20, .44, 1.25], [-.45, .89, .36, .24, 1], [.75, .66, .62, .13, .8], [-.1, 1, 1.15, .075, .6], [-.8, .6, 1.9, .035, .5]];
export const amplitudes = m => HOULE.map(([, , , A, p]) => A * Math.pow(m, p));
const PLATE = amplitudes(1), fondu = (D, k) => Math.exp(-Math.max(D - 12, 0) * (.0015 + .018 * k));
// D = distance au bateau : les vagues courtes s'effacent au loin, comme dans la grille affichée.
export function hauteur(x, z, t, amp = PLATE, D = 0) {
  let h = 0;
  for (let i = 0; i < HOULE.length; i++) { const [a, b, k] = HOULE[i], A = amp[i] * (D > 12 ? fondu(D, k) : 1); h += A * (Math.exp(Math.sin((x * a + z * b) * k - Math.sqrt(9.8 * k) * t * .8) - 1) * 1.6 - .75); }
  return h;
}
// Mer affichée : identique, sauf en qualité Ultra où des vagues s'ajoutent (voir ocean.js). La physique, elle, ne change pas.
export const MerVue = { plus: null, amp: null };
export const hauteurVue = (x, z, t, amp, D = 0) => MerVue.plus ? hauteur(x, z, t, MerVue.amp || amp, D) + MerVue.plus(x, z) * Math.exp(-Math.max(D - 60, 0) * .006) : hauteur(x, z, t, amp, D);
// Risées : zones de vent plus fort qui descendent sous le vent. Même formule en GLSL pour les voir sur l'eau.
export function risee(x, z, t) {
  const y = z - 4.5 * t, f = Math.sin(x * .031 + 1.3 * Math.sin(y * .017)) * Math.sin(y * .026 + 1.1 * Math.sin(x * .021 + 2)) + .35 * Math.sin(x * .07 + y * .05), k = Math.max(0, Math.min(1, (f - .35) / .65));
  return k * k * (3 - 2 * k);
}
export const NV = HOULE.length;
export const GLSL_HOULE = `uniform float uAmp[${NV}];
void onde(vec2 p,vec2 d,float k,float w,float A,float t,inout float h,inout vec2 g){float a=dot(p,d)*k-w*t;float e=A*1.6*exp(sin(a)-1.);h+=e-A*.75;g+=e*cos(a)*k*d;}
void houle(vec2 p,float t,float D,out float h,out vec2 g){h=0.;g=vec2(0.);float q=max(D-12.,0.);
${HOULE.map(([a, b, k], i) => ` onde(p,vec2(${a.toFixed(3)},${b.toFixed(3)}),${k.toFixed(3)},${(Math.sqrt(9.8 * k) * .8).toFixed(5)},uAmp[${i}]*exp(-q*${(.0015 + .018 * k).toFixed(5)}),t,h,g);`).join('\n')}}
float risee(vec2 p,float t){float y=p.y-4.5*t;float f=sin(p.x*.031+1.3*sin(y*.017))*sin(y*.026+1.1*sin(p.x*.021+2.))+.35*sin(p.x*.07+y*.05);return smoothstep(.35,1.,f);}`;
