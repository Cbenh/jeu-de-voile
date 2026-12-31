// Mer : grille polaire centrée sur le bateau, détail de surface et dentelle d'écume dans une texture calculée au départ.
import * as T from 'three';
import { GLSL_HOULE, amplitudes } from './vagues.js';
import { U, GL_CIEL } from './ciel.js';
export const RT_LARG = 110;
Object.assign(U, { uAmp: { value: amplitudes(1) }, uVent: { value: 12 }, uDet: { value: null }, uSil: { value: null }, uFond: { value: null }, uH: { value: 0 }, uSp: { value: new T.Vector4(0, 6, 0, 3) }, uTr: { value: new T.Vector4() }, uPh: { value: 0 } });

// Texture répétable : R,G = pentes (clapot), B = hauteur, A = dentelle d'écume.
function detail(N) {
  const F = new Float32Array(N * N * 3), rnd = (s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296))(7), W = 2 * Math.PI / N;
  for (let n = 0; n < 72; n++) { const k = 2 + Math.pow(n / 72, 1.7) * 62, a = (rnd() - .5) * 2.5, kx = Math.round(Math.sin(a) * k), kz = Math.round(Math.cos(a) * k) || 1, K = Math.hypot(kx, kz), A = Math.pow(K, -1.35), ph = rnd() * 6.28;
    const cx = new Float32Array(N), sx = new Float32Array(N); for (let i = 0; i < N; i++) { cx[i] = Math.cos(i * kx * W); sx[i] = Math.sin(i * kx * W); }
    for (let j = 0, o = 0; j < N; j++) { const cz = Math.cos(j * kz * W + ph), sz = Math.sin(j * kz * W + ph); for (let i = 0; i < N; i++, o += 3) { const c = cx[i] * cz - sx[i] * sz, s = sx[i] * cz + cx[i] * sz; F[o] += A * kx * c; F[o + 1] += A * kz * c; F[o + 2] += A * s; } } }
  const foam = new Float32Array(N * N);
  for (const [G, p] of [[14, .5], [34, .32], [70, .18]]) { const P = new Float32Array(G * G * 2).map(() => rnd()), c = N / G;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / c, z = j / c, X = x | 0, Z = z | 0; let a = 9, b = 9;
      for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const q = (((Z + v + G) % G) * G + (X + u + G) % G) * 2, dx = X + u + P[q] - x, dz = Z + v + P[q + 1] - z, d = dx * dx + dz * dz; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      foam[j * N + i] += p * Math.max(0, 1 - (Math.sqrt(b) - Math.sqrt(a)) * 2.4); } }
  let v = 0, w = 0; for (let i = 0; i < F.length; i += 3) { v += F[i] ** 2 + F[i + 1] ** 2; w += F[i + 2] ** 2; } v = Math.sqrt(v / (N * N * 2)); w = Math.sqrt(w / (N * N));
  const D = new Uint8Array(N * N * 4), b8 = x => Math.max(0, Math.min(255, x * 255)); for (let i = 0; i < N * N; i++) { D[i * 4] = b8(.5 + F[i * 3] / v / 7); D[i * 4 + 1] = b8(.5 + F[i * 3 + 1] / v / 7); D[i * 4 + 2] = b8(.5 + F[i * 3 + 2] / w / 6); D[i * 4 + 3] = b8(foam[i] * 1.15); }
  const t = new T.DataTexture(D, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export function creeMer(scene, R, tactile) {
  U.uDet.value = detail(512);
  const mat = new T.ShaderMaterial({ uniforms: U, vertexShader: `uniform float uT;uniform vec3 uB;varying vec3 P;varying float vh;${GLSL_HOULE}
    void main(){vec3 q=position+vec3(uB.x,0.,uB.z);float h;vec2 g;houle(q.xz,uT,length(position.xz),h,g);q.y=h;vh=h;P=q;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
    fragmentShader: GL_CIEL + GLSL_HOULE + `
    uniform float uT,uVent,uH,uPluie,uPh;uniform vec3 uB,uEau,uEau2;uniform sampler2D uDet,uSil,uFond;uniform vec4 uSp,uTr;varying vec3 P;varying float vh;
    float boule(vec3 o,vec3 d,vec4 s,float ys){vec3 q=(o-s.xyz)*vec3(1.,ys,1.),e=normalize(d*vec3(1.,ys,1.));float b=dot(q,e);return b<0.?smoothstep(s.w,s.w*.6,length(q-e*b)):0.;}
    void main(){
     vec2 b=P.xz-uB.xz;float ch=cos(uH),sh=sin(uH);vec2 l=vec2(dot(b,vec2(ch,sh)),-dot(b,vec2(sh,-ch)));
     float hb=1.62*sqrt(clamp((l.y+5.1)/6.,0.,1.));if(abs(l.x)<hb*.72-.12&&l.y<4.8)discard; // pas d'eau dans le cockpit
     vec3 I=P-cameraPosition;float D=length(I);I/=D;float h;vec2 g;houle(P.xz,uT,D*.55,h,g);
     float ri=risee(P.xz,uT),w=clamp(uVent/14.,.35,1.7)*(1.+.75*ri);
     // clapot : trois échelles qui glissent sous le vent
     vec4 a=texture2D(uDet,P.xz/31.+vec2(uT*.012,-uT*.055)),c=texture2D(uDet,mat2(.8,.6,-.6,.8)*P.xz/9.7+vec2(-uT*.03,-uT*.11)),e=texture2D(uDet,mat2(.6,-.8,.8,.6)*P.xz/2.9+vec2(uT*.07,-uT*.19));
     vec2 s=(a.xy-.5)*.55+(c.xy-.5)*.62*exp(-D*.0035)+(e.xy-.5)*.50*exp(-D*.018);g+=s*w;
     if(uPluie>.02){vec4 r=texture2D(uDet,P.xz/1.3+vec2(uT*3.1,uT*2.7));g+=(r.xy-.5)*.5*uPluie*exp(-D*.03);}
     vec4 si=vec4(0.);vec2 su=b/${RT_LARG.toFixed(1)}+.5;if(all(greaterThan(su,vec2(.01)))&&all(lessThan(su,vec2(.99)))){si=texture2D(uSil,su);g+=(si.gb-.5)*.55;}
     float lo=1.-exp(-D*.012);vec3 N=normalize(vec3(-g.x,1.,-g.y));N=normalize(N-I*max(0.,.07-dot(-I,N)));float nv=max(dot(-I,N),0.);
     vec3 Rf=reflect(I,N);Rf.y=sqrt(Rf.y*Rf.y+.010+.035*lo);Rf=normalize(Rf); // une mer ridée reflète le ciel au-dessus de l'horizon
     float F=.02+.98*pow(1.-nv,5.)/(1.+1.5*w);
     vec4 k=ciel(Rf);float ouv=1.-k.a*.9;
     float sp=boule(P,Rf,uSp,.55);vec3 r=mix(k.rgb,uTr.rgb,sp*.7*uTr.a);
     // corps de l'eau : profond dans les creux, vert et lumineux à travers les crêtes à contre-jour
     float cr=clamp(vh/(uAmp[0]+uAmp[1]+uAmp[2]+.15)*.75+.35,0.,1.);vec3 corps=mix(uEau,uEau2,cr*.62+(a.b-.5)*.25);
     float sss=pow(max(dot(I,normalize(vec3(uSun.x,-.1,uSun.z))),0.),2.)*cr*(.35+.65*(1.-nv));corps+=uEau2*vec3(.6,1.05,.85)*sss*1.25*uF;
     corps*=.40+.60*uF+.12;corps*=1.-.20*ri;
     float om=boule(P+vec3(0.,.1,0.),uSun,uSp,.55)*.45*uF;corps*=1.-om; // ombre des voiles
     vec3 col=mix(corps,r,F);
     // petits fonds : l'eau s'éclaircit sur le sable
     float pf=texture2D(uFond,P.xz/6600.+.5).r;if(max(abs(P.x),abs(P.z))>3280.)pf=30.;corps=mix(corps,vec3(.045,.27,.26)*(.35+.75*uF)*(1.-om),smoothstep(11.,1.,pf)*.72);col=mix(corps,r,F);
     // soleil dans l'eau : éclats fins près, nappe douce au loin
     float ex=mix(900.,90.,lo),sc=pow(max(dot(Rf,uSun),0.),ex)*mix(5.,.55,lo);col+=uSol*uF*uF*sc*ouv*(1.-om*1.8)*(1.-sp);
     // écume : crêtes qui déferlent, traînées dans le lit du vent, coque, sillage
     float som=.85*(uAmp[0]+uAmp[1]+uAmp[2]+uAmp[3]+uAmp[4]+uAmp[5]),W=uVent*(1.+.30*ri),se=mix(1.12,.40,smoothstep(9.,32.,W));
     float gr=texture2D(uDet,P.xz/67.+vec2(.3,-uT*.01)).b,co=vh/som+(gr-.5)*.55+(c.b-.5)*.22;
     float dl=c.a*.55+e.a*.45,fo=smoothstep(se,se+.30,co)*smoothstep(.34,.66,dl+smoothstep(se+.1,se+.5,co)*.45);
     float tr=texture2D(uDet,vec2(P.x/6.5,(P.z-uT*.8)/46.)).a;fo+=smoothstep(17.,30.,W)*smoothstep(.42,.75,tr*.7+a.b*.35)*.42*smoothstep(.2,.6,dl);
     float dh=abs(l.x)-hb;if(l.y>-5.3&&l.y<5.5){float v=clamp(uPh,0.,1.3);fo+=smoothstep(.22+.10*(l.y+5.)*v+.35*v,0.,dh)*smoothstep(.30,.62,dl+.25*v)*(.35+.75*v)*smoothstep(5.4,2.6,l.y);}
     float sl=si.r;fo+=smoothstep(.05,.9,sl)*smoothstep(.62-sl*.55,.92-sl*.45,dl+.12);
     fo+=smoothstep(2.6,.2,pf+.9*sin(uT*.7+pf*2.2)*(c.b))*smoothstep(.30,.62,dl+.2)*.95; // ressac
     fo=clamp(fo,0.,1.)*mix(1.,.55,smoothstep(60.,700.,D));
     col+=uEau2*si.r*.35; // bulles sous la surface
     vec3 blanc=vec3(.80,.86,.89)*(uHz*.62+uSol*uF*.62*max(dot(normalize(N+vec3(0.,.3,0.)),uSun),0.)*(1.-om)+.06);col=mix(col,blanc,fo*.90);
     vec3 fond=ciel(normalize(vec3(I.x,.012,I.z))).rgb;col=mix(col,fond,voile(D));
     gl_FragColor=vec4(col,1.);}` });
  const mesh = new T.Mesh(new T.BufferGeometry(), mat); mesh.frustumCulled = false; mesh.renderOrder = -2; scene.add(mesh);
  function densite(NR, NA) {
    const g = new T.BufferGeometry(), p = [], ix = [];
    for (let i = 0; i <= NR; i++) { const r = .3 + Math.pow(i / NR, 3.2) * 6500; for (let j = 0; j < NA; j++) { const a = (j + (i % 2) * .5) / NA * 2 * Math.PI; p.push(r * Math.cos(a), 0, r * Math.sin(a)); } }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const k = (j + 1) % NA, a = i * NA + j, a1 = i * NA + k, b = a + NA, b1 = (i + 1) * NA + k; if (i % 2) ix.push(a, a1, b1, a, b1, b); else ix.push(a, a1, b, b, a1, b1); }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); mesh.geometry.dispose(); mesh.geometry = g;
  }
  // --- sillage : un ruban réutilisé, dessiné vu de dessus dans une petite image que la mer relit (il suit donc les vagues)
  const NW = 72, rt = new T.WebGLRenderTarget(512, 512, { depthBuffer: false }); U.uSil.value = rt.texture; const pts = [], g = new T.BufferGeometry(), sc = new T.Scene(), cam = new T.Camera();
  { const ix = []; for (let i = 0; i < NW - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(NW * 6), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('d', new T.BufferAttribute(new Float32Array(NW * 8), 4).setUsage(T.DynamicDrawUsage)); g.setIndex(ix);
    const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, side: T.DoubleSide, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true,
      vertexShader: `uniform vec3 uB;attribute vec4 d;varying vec4 v;void main(){v=d;gl_Position=vec4((position.xz-uB.xz)*${(2 / RT_LARG).toFixed(6)},0.,1.);}`,
      fragmentShader: `varying vec4 v;void main(){float s=abs(v.x),a=v.y,bord=smoothstep(.50,.80,s)*smoothstep(1.,.86,s),c=smoothstep(.55,.0,s);float q=(smoothstep(.45,.75,s)*smoothstep(1.,.80,s))*a*sign(v.x);vec2 n=normalize(v.zw);gl_FragColor=vec4(a*(bord*.75+c*.80),.5+n*q*.5,1.);}` })); m.frustumCulled = false; sc.add(m); }
  const fondS = new T.Color(0, .5, .5), sv = new T.Color();
  function sillage(e) {
    const s = Math.sin(e.h), c = Math.cos(e.h), x = e.x - s * 3.4, z = e.z + c * 3.4;
    if (!pts.length || e.t - pts[0].t > .24) { pts.unshift({ x, z, t: e.t }); if (pts.length > NW) pts.pop(); }
    Object.assign(pts[0], { x, z, cx: c, cz: s, f: Math.max(0, Math.min(1.2, e.u / 3.6)) }); if (pts[1] && pts[1].cx === undefined) Object.assign(pts[1], pts[0]);
    const P = g.attributes.position.array, D = g.attributes.d.array;
    for (let i = 0; i < NW; i++) { const p = pts[Math.min(i, pts.length - 1)], a = Math.min(1, (e.t - p.t) / 16), w = 1.05 + Math.min(1, a * 9) * .55 + a * 5.4 * p.f, al = i >= pts.length - 1 ? 0 : (i ? 1 : .4) * Math.min(1, p.f) * .9 * Math.pow(1 - a, 1.6);
      for (let j = 0; j < 2; j++) { const k = i * 2 + j, q = j * 2 - 1; P[k * 3] = p.x + p.cx * w * q; P[k * 3 + 2] = p.z + p.cz * w * q; D[k * 4] = q; D[k * 4 + 1] = al; D[k * 4 + 2] = p.cx; D[k * 4 + 3] = p.cz; } }
    g.attributes.position.needsUpdate = g.attributes.d.needsUpdate = true;
    const av = R.getRenderTarget(), al = R.getClearAlpha(); R.getClearColor(sv); R.setClearColor(fondS, 1); R.setRenderTarget(rt); R.clear(); R.render(sc, cam); R.setRenderTarget(av); R.setClearColor(sv, al);
  }
  return { mesh, densite, sillage, vide: () => { pts.length = 0; } };
}
