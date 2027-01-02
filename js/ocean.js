// Mer « Ultra », pour une vraie carte graphique. Trois couches de vagues calculées par transformée de Fourier (FFT) sur la carte
// graphique s'ajoutent à la grande houle du jeu, avec un vrai reflet du bateau, son ombre portée et une écume qui s'accumule.
// Sur téléphone et tablette (mobile = true) : deux couches, grille 128, reflet réduit, rides fines tirées d'une texture, pas d'ombre portée.
import * as T from 'three';
import { GLSL_HOULE, MerVue } from './vagues.js';
import { U, GL_CIEL } from './ciel.js';
import { RT_LARG } from './mer.js';
const G = 9.81, TAU = Math.PI * 2;
// L = côté du motif (m), lmin..lmax = longueurs d'onde (m), part = part de la rugosité totale, rot = rotation qui casse la répétition.
// La première couche n'a que 220 vagues : le même calcul en JS fait flotter le bateau dessus.
const TOUTES = [{ L: 97, lmin: 5, lmax: 19, part: .17, rot: 0, nb: 220 }, { L: 17.3, lmin: .45, lmax: 5, part: .42, rot: .41 }, { L: 2.9, lmin: .04, lmax: .45, part: .36, rot: -.73 }];
const CHOPPY = 1.15;
export const possible = R => !!(R.extensions.get('EXT_color_buffer_float') || R.extensions.get('EXT_color_buffer_half_float'));

// Spectre de départ : amplitude en k^-4 dans la bande, vagues étalées autour du lit du vent, pente totale imposée (mesures de Cox et Munk).
function spectre(c, mss, graine, N) {
  let s = graine; const al = () => (s = (s * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(al() + 1e-9)) * Math.cos(TAU * al());
  const D = new Float32Array(N * N * 4), n0 = c.L / c.lmax, n1 = c.L / c.lmin, L = [], m = Math.ceil(n1);
  for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const q = Math.hypot(i, j); if (q < n0 || q > n1) continue; const a = Math.cos(Math.atan2(i, j)), d = c.nb ? Math.pow(Math.max(0, a), 3) : .06 + Math.pow(Math.max(0, a), 2) + .10 * Math.max(0, -a); if (d > .004) L.push({ i, j, k: q * TAU / c.L, d }); }
  let M = L; if (c.nb) { M = []; const pool = L.map(w => ({ w, r: Math.pow(al(), 1 / (w.d / (w.k * w.k))) })).sort((a, b) => b.r - a.r); M = pool.slice(0, c.nb).map(p => p.w); for (const w of M) w.p = 1; }
  let v = 0; for (const w of M) { const A = w.p ? 1 / w.k : Math.sqrt(w.d) / (w.k * w.k), g1 = w.p ? Math.sqrt(-Math.log(al() + 1e-6)) * .75 + .3 : 0, f = TAU * al(); w.re = w.p ? A * g1 * Math.cos(f) : A * gauss(); w.im = w.p ? A * g1 * Math.sin(f) : A * gauss(); v += 2 * (w.re * w.re + w.im * w.im) * w.k * w.k; }
  const e = Math.sqrt(mss / v), id = (i, j) => (((j + N) % N) * N + (i + N) % N) * 4;
  for (const w of M) { w.re *= e; w.im *= e; w.o = Math.sqrt(G * w.k * (1 + w.k * w.k / 133000 * .98)) * .9; w.kx = w.i * TAU / c.L; w.kz = w.j * TAU / c.L; const a = id(w.i, w.j), b = id(-w.i, -w.j); D[a] = w.re; D[a + 1] = w.im; D[b + 2] = w.re; D[b + 3] = -w.im; }
  return { D, M };
}
const VS = `out vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const FS_ONDE = N => `precision highp float;precision highp sampler2D;uniform sampler2D s;uniform float uT,uL,uE;layout(location=0) out vec4 a;layout(location=1) out vec4 b;
vec2 cm(vec2 x,vec2 y){return vec2(x.x*y.x-x.y*y.y,x.x*y.y+x.y*y.x);}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 h=texelFetch(s,p,0)*uE;vec2 n=vec2(p)-step(${N / 2}.,vec2(p))*${N}.;vec2 k=n*6.2831853/uL;float q=max(length(k),1e-5),w=sqrt(9.81*q*(1.+q*q/133000.*.98))*.9,t=mod(w*uT,6.2831853);vec2 e=vec2(cos(t),sin(t));
 vec2 H=cm(h.xy,vec2(e.x,-e.y))+cm(h.zw,e),I=vec2(-H.y,H.x);vec2 dx=I*k.x/q,dz=I*k.y/q,sx=I*k.x,sz=I*k.y,xx=-H*k.x*k.x/q,zz=-H*k.y*k.y/q,xz=-H*k.x*k.y/q;
 #define DEUX(A,B) (A+vec2(-B.y,B.x))
 a=vec4(DEUX(H,dx),DEUX(dz,sx));b=vec4(DEUX(sz,xx),DEUX(zz,xz));}`;
const FS_FFT = N => `precision highp float;precision highp sampler2D;uniform sampler2D s0,s1;uniform float sub;uniform bool hor;layout(location=0) out vec4 a;layout(location=1) out vec4 b;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);float i=float(hor?p.x:p.y),d=sub*.5,e=floor(i/sub)*d+mod(i,d);int u=int(e),v=u+${N / 2};ivec2 P=hor?ivec2(u,p.y):ivec2(p.x,u),Q=hor?ivec2(v,p.y):ivec2(p.x,v);
 float t=6.2831853*i/sub,c=cos(t),s=sin(t);vec4 o=texelFetch(s0,Q,0),r=texelFetch(s1,Q,0);
 a=texelFetch(s0,P,0)+vec4(c*o.x-s*o.y,c*o.y+s*o.x,c*o.z-s*o.w,c*o.w+s*o.z);b=texelFetch(s1,P,0)+vec4(c*r.x-s*r.y,c*r.y+s*r.x,c*r.z-s*r.w,c*r.w+s*r.z);}`;
// Écume : naît où la surface se replie sur elle-même, puis s'efface lentement.
const FS_ECUME = N => `precision highp float;precision highp sampler2D;in vec2 v;uniform sampler2D s1,av;uniform float dt,seuil;out vec4 a;
void main(){vec4 d=texture(s1,v)*${CHOPPY};float J=(1.+d.g)*(1.+d.b)-d.a*d.a;float p=(texture(av,v).r*2.+texture(av,v+vec2(0.,1./${N}.)).r+texture(av,v-vec2(0.,1./${N}.)).r)*.25;a=vec4(max(p*exp(-dt*.55)-dt*.02,clamp((seuil-J)*3.2,0.,1.)),J,0.,1.);}`;

export function creeOcean(R, normale, mobile = false) {
  const N = mobile ? 128 : 256, COUCHES = mobile ? TOUTES.slice(0, 2) : TOUTES, NC = COUCHES.length;
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), sc = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; sc.add(quad);
  const M = (fragmentShader, uniforms) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const u = v => ({ value: v }), mO = M(FS_ONDE(N), { s: u(null), uT: u(0), uL: u(1), uE: u(1) }), mF = M(FS_FFT(N), { s0: u(null), s1: u(null), sub: u(2), hor: u(true) }), mE = M(FS_ECUME(N), { s1: u(null), av: u(null), dt: u(0), seuil: u(.5) });
  const calc = { type: R.extensions.get('EXT_color_buffer_float') ? T.FloatType : T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false, count: 2 }, lisse = { type: T.HalfFloatType, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, anisotropy: mobile ? 4 : 8, depthBuffer: false };
  const ping = [0, 1].map(() => new T.WebGLRenderTarget(N, N, calc)), C = COUCHES.map((c, i) => ({ ...c, sortie: new T.WebGLRenderTarget(N, N, { ...lisse, count: 2 }), ecume: i < 2 ? [0, 1].map(() => new T.WebGLRenderTarget(N, N, lisse)) : null, h0: null }));
  const passe = (m, rt) => { quad.material = m; R.setRenderTarget(rt); R.render(sc, cam); };
  const X = { uMss: u(new T.Vector3()), uA: u(C.map(c => c.sortie.textures[0])), uBb: u(C.map(c => c.sortie.textures[1])), uEc: u([null, null]), uMir: u(null), uMirM: u(new T.Matrix4()), uPlan: u(0), uOmb: u(null), uOmbM: u(new T.Matrix4()), uOmbre: u(0), uAmpV: u(0) };
  const rotG = COUCHES.map(c => `mat2(${[Math.cos(c.rot), Math.sin(c.rot), -Math.sin(c.rot), Math.cos(c.rot)].map(v => v.toFixed(6)).join(',')})`);
  const COM = `uniform sampler2D uA[${NC}],uBb[${NC}],uEc[2];uniform float uT;uniform vec3 uB;const mat2 R1=${rotG[1]};${mobile ? '' : `const mat2 R2=${rotG[2]};`}const float DT=${(.5 / N).toFixed(7)};
   vec2 u0(vec2 p){return p/${C[0].L.toFixed(2)}+DT;}vec2 u1(vec2 p){return (p*R1)/${C[1].L.toFixed(2)}+DT;}${mobile ? '' : `vec2 u2(vec2 p){return (p*R2)/${C[2].L.toFixed(2)}+DT;}`}`; // p*R = rotation inverse
  const mat = new T.ShaderMaterial({ uniforms: { ...U, ...X }, vertexShader: GLSL_HOULE + COM + `varying vec3 P;varying vec2 X;varying float vh;
   void main(){float D=length(position.xz);vec2 x=position.xz+uB.xz;float h;vec2 g;houle(x,uT,D,h,g);float pas=max(D*.022,.05);
    float f0=exp(-max(D-60.,0.)*.006);vec3 d=textureLod(uA[0],u0(x),max(0.,log2(pas/${(C[0].L / N).toFixed(4)}))).rgb*f0;
    float f1=smoothstep(70.,15.,D);if(f1>0.){vec3 e=textureLod(uA[1],u1(x),max(0.,log2(pas/${(C[1].L / N).toFixed(4)}))).rgb*f1;e.gb=R1*e.gb;d+=e;}
    h+=d.r;vh=h;X=x;P=vec3(x.x+d.g*${CHOPPY},h,x.y+d.b*${CHOPPY});gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
    fragmentShader: GL_CIEL + GLSL_HOULE + COM + `
   uniform float uVent,uH,uPluie,uPh,uPlan,uOmbre;uniform vec3 uEau,uEau2,uMss;uniform sampler2D uDet,uSil,uFond,uMir;uniform mat4 uMirM;${mobile ? 'uniform vec4 uSp;' : 'uniform mat4 uOmbM;uniform highp sampler2DShadow uOmb;'}varying vec3 P;varying vec2 X;varying float vh;
${mobile ? `   float ombre(vec3 p){vec3 y=vec3(1.,.55,1.),q=(p-uSp.xyz)*y,e=normalize(uSun*y);float b=dot(q,e);return b<0.?1.-.6*smoothstep(uSp.w,uSp.w*.6,length(q-e*b)):1.;}` : `   float ombre(vec3 p){vec4 q=uOmbM*vec4(p,1.);q.xyz/=q.w;if(uOmbre<.5||any(lessThan(q.xyz,vec3(.01)))||any(greaterThan(q.xyz,vec3(.99))))return 1.;float s=0.;for(int i=0;i<4;i++){vec2 o=vec2(float(i&1),float(i>>1))-.5;s+=texture(uOmb,vec3(q.xy+o*.0016,q.z-.0008));}return s*.25;}`}
   void main(){
    vec2 b=P.xz-uB.xz;float ch=cos(uH),sh=sin(uH);vec2 l=vec2(dot(b,vec2(ch,sh)),-dot(b,vec2(sh,-ch)));
    float hb=1.62*sqrt(clamp((l.y+5.1)/6.,0.,1.));if(abs(l.x)<hb*.72-.12&&l.y<4.8)discard;
    vec3 I=P-cameraPosition;float D=length(I);I/=D;float h;vec2 g;houle(X,uT,D*.55,h,g);
    float ri=risee(X,uT),fp=max(length(dFdx(X)),length(dFdy(X)))+1e-4;
    vec4 gr=texture2D(uDet,X/83.+vec2(.3,-uT*.008));float mod1=(.80+.55*gr.b)*(.88+.55*ri);
    // pentes des trois couches ; ce qui devient plus petit qu'un pixel passe en rugosité
    vec4 A0=texture2D(uA[0],u0(X)),B0=texture2D(uBb[0],u0(X)),A1=texture2D(uA[1],u1(X)),B1=texture2D(uBb[1],u1(X));
    g+=vec2(A0.a,B0.r)/max(vec2(.35),1.+${CHOPPY}*B0.gb);g+=R1*(vec2(A1.a,B1.r)/max(vec2(.35),1.+${CHOPPY}*B1.gb))*mod1;${mobile ? `{vec2 q=texture2D(uDet,mat2(.6,-.8,.8,.6)*X/2.9+vec2(uT*.07,-uT*.19)).xy+texture2D(uDet,X/1.27+vec2(-uT*.05,-uT*.23)).xy-1.;g+=q*sqrt(uMss.z)*4.2*mod1;}` : `vec4 A2=texture2D(uA[2],u2(X)),B2=texture2D(uBb[2],u2(X));g+=R2*vec2(A2.a,B2.r)*mod1;`}
    vec3 lod=clamp(log2(fp*${N}./vec3(${TOUTES.map(c => c.L.toFixed(2)).join(',')}))/vec3(4.5,6.5,5.5),0.,1.);float s2=.0007+dot(uMss*vec3(1.,mod1*mod1,mod1*mod1),lod);
    if(uPluie>.02){vec4 r=texture2D(uDet,X/1.3+vec2(uT*3.1,uT*2.7));g+=(r.xy-.5)*.7*uPluie*exp(-D*.03);s2+=.01*uPluie;}
    vec4 si=vec4(0.);vec2 su=b/${RT_LARG.toFixed(1)}+.5;if(all(greaterThan(su,vec2(.01)))&&all(lessThan(su,vec2(.99)))){si=texture2D(uSil,su);g+=(si.gb-.5)*.55;s2+=si.r*.01;}
    vec3 N=normalize(vec3(-g.x,1.,-g.y));N=normalize(N-I*max(0.,.03-dot(-I,N)));float nv=max(dot(-I,N),.0),sg=sqrt(s2);
    float F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
    // ciel reflété, puis le vrai reflet du bateau, des bouées et des côtes
    vec3 Rf=reflect(I,N);Rf.y=sqrt(Rf.y*Rf.y+.0025+1.6*s2);Rf=normalize(Rf);vec4 k=ciel(Rf)*.5+ciel(normalize(Rf+vec3(0.,sg*.9,0.)))*.25+ciel(normalize(Rf+vec3(sg*.5,sg*.4,-sg*.5)))*.25;vec3 r=k.rgb;
    float kk=min(9.,1.2+D*.16);vec4 m=uMirM*vec4(P.x+N.x*kk,uPlan,P.z+N.z*kk,1.);vec2 mu=m.xy/m.w;if(m.w>0.&&mu.x>.002&&mu.x<.998&&mu.y>.002&&mu.y<.998){vec4 q=texture2D(uMir,mu,sg*9.);r=r*(1.-clamp(q.a,0.,1.))+q.rgb;}
    // corps de l'eau
    float ht=uAmp[0]+uAmp[1]+uAmp[2]+.35,cr=clamp(vh/ht*.75+.35,0.,1.),om=ombre(P+vec3(N.x*.25,.05,N.z*.25)),so=mix(.58,1.,om);
    vec3 corps=mix(uEau,uEau2,cr*.55+.06);float dos=pow(max(dot(I,normalize(vec3(uSun.x,-.1,uSun.z))),0.),2.);corps+=uEau2*vec3(.55,1.05,.85)*uF*so*(dos*cr*(.35+.65*(1.-nv))*1.25+.22*max(0.,dot(N,vec3(-uSun.x,.15,-uSun.z)))*cr);
    corps*=(.52+.60*uF*so)*(1.-.16*ri);
    float pf=texture2D(uFond,P.xz/6600.+.5).r;if(max(abs(P.x),abs(P.z))>3280.)pf=30.;corps=mix(corps,vec3(.045,.27,.26)*(.35+.75*uF*so),smoothstep(11.,1.,pf)*.72);corps+=uEau2*si.r*.45;
    vec3 col=mix(corps,r,F);
    // soleil : éclats nés des micro-vagues, physiquement répartis selon la rugosité
    vec3 Hv=normalize(uSun-I);float c=max(dot(N,Hv),.001),a2=2.*s2+.0009,t2=(1.-c*c)/(c*c),dd=exp(-t2/a2)/(3.14159*a2*c*c*c*c),fh=.02+.98*pow(1.-max(dot(-I,Hv),0.),5.);
    col+=uSol*uF*min(dd*fh/(4.*max(nv,.14)),22.)*2.1*(1.-ciel(uSun).a*.92)*om;
    // écume
    vec4 da=texture2D(uDet,X/9.7+vec2(0.,-uT*.02)),de=texture2D(uDet,mat2(.6,-.8,.8,.6)*X/2.7+vec2(uT*.01,-uT*.03)),df=texture2D(uDet,X/.83);float dl=da.a*.46+de.a*.36+df.a*.18;
    float W=uVent*(1.+.30*ri),se=mix(1.12,.44,smoothstep(9.,32.,W)),co=vh/(.85*ht)+(gr.b-.5)*.55+(da.b-.5)*.20,e0=texture2D(uEc[0],u0(X)).r,e1=texture2D(uEc[1],u1(X)).r;
    float am=smoothstep(se,se+.50,co)*.95+e0*.55*smoothstep(8.,20.,W)+e1*(.16+.42*smoothstep(se-.35,se+.1,co))*smoothstep(7.,16.,W);
    float tr=texture2D(uDet,vec2(X.x/6.5,(X.y-uT*.8)/46.)).a;am+=smoothstep(17.,30.,W)*smoothstep(.42,.75,tr*.7+gr.b*.2)*.34;
    float dh=abs(l.x)-hb;if(l.y>-5.3&&l.y<5.5){float v=clamp(uPh,0.,1.3);am+=smoothstep(.22+.10*(l.y+5.)*v+.35*v,0.,dh)*(.42+.55*v)*smoothstep(5.4,2.6,l.y);}
    am+=si.r*1.25+smoothstep(2.6,.2,pf+.9*sin(uT*.7+pf*2.2)*da.b)*.85;am=clamp(am,0.,1.08);
    float fo=smoothstep(1.03-am*.93,1.38-am*.76,dl+.12+(df.b-.5)*.16)*smoothstep(.0,.15,am);fo*=mix(1.,.6,smoothstep(60.,900.,D));
    vec3 Nf=normalize(N+vec3((df.xy-.5)*.9+(de.xy-.5)*.6,0.).xzy*vec3(1.,0.,1.));vec3 blanc=vec3(.82,.87,.90)*(uHz*.60+uSol*uF*.95*max(dot(Nf,uSun),0.)*om+.05)*(.80+.28*dl);
    col=mix(col,mix(corps*1.9+uEau2*.25,blanc,smoothstep(.15,.7,fo)),clamp(fo*1.15,0.,.94));
    col=mix(col,ciel(normalize(vec3(I.x,.012,I.z))).rgb,voile(D));gl_FragColor=vec4(max(col,0.),1.);}` });

  // --- spectre selon la météo, et copie JS de la première couche pour la flottaison
  let cle = '', E = 1, tps = 0, kx, kz, om, re, im, nW = 0, q = 0;
  function meteo(nom, noeuds) { if (nom === cle) return; cle = nom; const mss = .003 + .00512 * noeuds * .5144; C.forEach((c, i) => { const s = spectre(c, mss * c.part, 97 + i * 1311, N); c.h0?.dispose(); c.h0 = new T.DataTexture(s.D, N, N, T.RGBAFormat, T.FloatType); c.h0.needsUpdate = true; X.uMss.value.setComponent(i, mss * c.part / 2); X.uMss.value.z = mss * TOUTES[2].part / 2; if (!i) { nW = s.M.length; [kx, kz, om, re, im] = ['kx', 'kz', 'o', 're', 'im'].map(p => Float64Array.from(s.M, w => w[p])); } }); for (const c of C) for (const e of c.ecume || []) { R.setRenderTarget(e); R.clear(); } R.setRenderTarget(null); }
  const plus = (x, z) => { let px = x, pz = z, h = 0; for (let n = 0; n < 2; n++) { let dx = 0, dz = 0; h = 0; for (let i = 0; i < nW; i++) { const a = kx[i] * px + kz[i] * pz - om[i] * tps, c = Math.cos(a), s = Math.sin(a), k = Math.hypot(kx[i], kz[i]), v = re[i] * s + im[i] * c; h += re[i] * c - im[i] * s; if (!n) { dx -= kx[i] / k * v; dz -= kz[i] / k * v; } } if (!n) { px = x - 2 * E * dx * CHOPPY; pz = z - 2 * E * dz * CHOPPY; } } return 2 * E * h; };
  const POIDS = [.88, .88, .85, 0, 0, 0];
  function maj(e, nom, noeuds, dt) { // à appeler avant de placer le bateau
    meteo(nom, noeuds); tps = e.t; E = 1 + .35 * (e.grain || 0); MerVue.amp = e.amp.map((a, i) => a * POIDS[i]); U.uAmp.value = MerVue.amp;
    const auto = R.autoClear; R.autoClear = false;
    C.forEach((c, i) => { mO.uniforms.s.value = c.h0; mO.uniforms.uT.value = e.t; mO.uniforms.uL.value = c.L; mO.uniforms.uE.value = E; passe(mO, ping[0]); let a = 0; const np = Math.log2(N);
      for (let p = 0; p < 2 * np; p++) { mF.uniforms.s0.value = ping[a].textures[0]; mF.uniforms.s1.value = ping[a].textures[1]; mF.uniforms.hor.value = p < np; mF.uniforms.sub.value = 2 ** (p % np + 1); passe(mF, p === 2 * np - 1 ? c.sortie : ping[1 - a]); a = 1 - a; }
      if (c.ecume) { mE.uniforms.s1.value = c.sortie.textures[1]; mE.uniforms.av.value = c.ecume[q].texture; mE.uniforms.dt.value = dt; mE.uniforms.seuil.value = T.MathUtils.lerp(.50, .80, T.MathUtils.smoothstep(noeuds, 7, 26)) - (i ? .06 : 0); passe(mE, c.ecume[1 - q]); X.uEc.value[i] = c.ecume[1 - q].texture; } });
    q = 1 - q; R.autoClear = auto; R.setRenderTarget(null);
  }

  // --- reflet : la scène vue depuis une caméra symétrique par rapport à l'eau
  const mc = new T.PerspectiveCamera(), plan = new T.Plane(new T.Vector3(0, 1, 0), 0), p = new T.Vector3(), q0 = new T.Vector3(), haut = new T.Vector3(), qt = new T.Quaternion(), biais = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); let rm = null;
  function miroir(scene, c, y, caches, sun) {
    const vus = caches.map(o => o.visible); caches.forEach(o => { o.visible = false; }); c.getWorldPosition(p); qt.setFromRotationMatrix(c.matrixWorld); q0.set(0, 0, -1).applyQuaternion(qt).add(p); haut.set(0, 1, 0).applyQuaternion(qt);
    mc.position.set(p.x, 2 * y - p.y, p.z); mc.up.set(haut.x, -haut.y, haut.z); q0.y = 2 * y - q0.y; mc.lookAt(q0); mc.near = c.near; mc.far = c.far; mc.updateMatrixWorld(); mc.projectionMatrix.copy(c.projectionMatrix); mc.projectionMatrixInverse.copy(c.projectionMatrixInverse);
    X.uMirM.value.copy(biais).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse); X.uPlan.value = y; U.uMiroir.value = 1; plan.constant = -(y - .12); const cp = R.clippingPlanes, al = R.getClearAlpha(), cc = R.getClearColor(new T.Color()); R.clippingPlanes = [plan]; R.setClearColor(0, 0);
    R.setRenderTarget(rm); R.clear(); R.render(scene, mc); R.setRenderTarget(null); R.clippingPlanes = cp; R.setClearColor(cc, al); U.uMiroir.value = 0; caches.forEach((o, i) => { o.visible = vus[i]; });
    const m = !mobile && sun.castShadow && sun.shadow.map; X.uOmbre.value = m ? 1 : 0; if (m) { X.uOmb.value = m.depthTexture; X.uOmbM.value.copy(sun.shadow.matrix); }
  }
  return { mat, maj, miroir, taille(w, h) { rm?.dispose(); rm = new T.WebGLRenderTarget(Math.ceil(w * (mobile ? .4 : .6)), Math.ceil(h * (mobile ? .4 : .6)), { type: T.HalfFloatType, samples: mobile ? 0 : 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); X.uMir.value = rm.texture; },
    active(mesh, oui) { mesh.material = oui ? mat : normale; MerVue.plus = oui ? plus : null; }, test: { spectre, COUCHES, plus: () => plus, sortie: C } };
}
