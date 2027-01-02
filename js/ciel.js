// Ciel : atmosphère + nuages, calculés dans une image panoramique mise à jour par bandes (une bande par image affichée).
// Le dôme, la mer et les reflets du bateau lisent tous cette même image : les reflets correspondent donc au vrai ciel.
import * as T from 'three';
const V = (x, y, z) => new T.Vector3(x, y, z), C = (r, g, b) => V(r, g, b);
// zenith, horizon, soleil (couleur), force du soleil, couverture nuageuse, noirceur, brume (1/m), pluie, eau profonde, eau éclairée
export const AMBIANCES = {
  petit: { dir: V(-.70, .20, -.58), zen: C(.10, .20, .40), hz: C(.86, .60, .42), sol: C(1, .60, .30), f: 1.05, couv: .40, noir: 0, brume: 1 / 1500, pluie: 0, eau: C(.006, .035, .060), eau2: C(.03, .15, .16) },
  brise: { dir: V(-.62, .46, -.52), zen: C(.035, .15, .42), hz: C(.46, .66, .86), sol: C(1, .87, .70), f: 1, couv: .37, noir: 0, brume: 1 / 2400, pluie: 0, eau: C(.003, .038, .078), eau2: C(.015, .19, .22) },
  grains: { dir: V(-.55, .40, -.60), zen: C(.06, .17, .37), hz: C(.55, .66, .76), sol: C(1, .86, .68), f: .85, couv: .60, noir: .15, brume: 1 / 1400, pluie: 0, eau: C(.005, .040, .066), eau2: C(.025, .17, .19) },
  gros: { dir: V(-.60, .36, -.58), zen: C(.17, .23, .31), hz: C(.50, .56, .61), sol: C(.95, .88, .78), f: .45, couv: .74, noir: .38, brume: 1 / 750, pluie: .18, eau: C(.008, .036, .050), eau2: C(.045, .17, .175) },
  brume: { dir: V(-.60, .34, -.58), zen: C(.45, .53, .60), hz: C(.70, .74, .76), sol: C(1, .93, .82), f: .35, couv: .52, noir: .05, brume: 1 / 120, pluie: 0, eau: C(.018, .055, .070), eau2: C(.07, .18, .19) } };
const GRAIN = { zen: C(.10, .14, .19), hz: C(.33, .39, .43), sol: C(.8, .8, .78), f: .10, couv: .96, noir: .72, brume: 1 / 230, pluie: 1, eau: C(.010, .034, .042), eau2: C(.045, .13, .13) };
for (const k in AMBIANCES) AMBIANCES[k].dir.normalize();

export const U = { uSun: { value: V(0, 1, 0) }, uZen: { value: V(0, 0, 0) }, uHz: { value: V(0, 0, 0) }, uSol: { value: V(0, 0, 0) }, uF: { value: 1 }, uCouv: { value: .4 }, uNoir: { value: 0 }, uBrume: { value: .001 }, uPluie: { value: 0 }, uEau: { value: V(0, 0, 0) }, uEau2: { value: V(0, 0, 0) },
  uDer: { value: new T.Vector2() }, uT: { value: 0 }, uB: { value: V(0, 0, 0) }, uCiel: { value: null }, uMiroir: { value: 0 } };
export const GL_CIEL = `uniform sampler2D uCiel;uniform vec3 uSun,uSol,uHz;uniform float uF,uBrume;
vec4 ciel(vec3 d){return texture2D(uCiel,vec2(atan(d.z,d.x)*.15915494+.5,sqrt(clamp(d.y,.0004,1.))));}
float voile(float D){return 1.-exp(-pow(D*uBrume,1.35));}`;

export function creeCiel(scene, R, larg, haut) {
  const rt = new T.WebGLRenderTarget(larg, haut, { type: T.HalfFloatType, depthBuffer: false }); rt.texture.wrapS = T.RepeatWrapping; U.uCiel.value = rt.texture;
  const m = new T.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: `
  varying vec2 v;uniform vec3 uSun,uZen,uHz,uSol;uniform float uF,uCouv,uNoir,uBrume;uniform vec2 uDer;
  float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  const mat2 M=mat2(.8,.6,-.6,.8);
  float fbm(vec2 p,int n){float a=.5,s=0.,w=0.;for(int i=0;i<8;i++){if(i>=n)break;s+=a*vn(p);w+=a;p=M*p*2.07+3.1;a*=.52;}return s/w;}
  float dens(vec2 p,int n){vec2 q=vec2(fbm(p*.6+7.,3),fbm(p*.6+19.,3))-.5;return fbm(p+q*1.5,n)*.72+fbm(p*.33+31.,3)*.28;}
  void main(){float y=v.y*v.y,r=sqrt(max(0.,1.-y*y)),a=(v.x-.5)*6.2831853;vec3 d=vec3(cos(a)*r,y,sin(a)*r);
   float s=max(dot(d,uSun),0.);vec3 c=mix(uHz,uZen,pow(y,.42));c+=uSol*(pow(s,5.)*.20+pow(s,40.)*.45)*uF;
   vec2 p=d.xz/(y+.16)*1.25+uDer;
   // cirrus fins, puis cumulus éclairés vers le soleil
   float ci=smoothstep(.52,.85,fbm(vec2(p.x*.5+p.y*.25,p.y*1.6-p.x*.3)*.9+50.,5))*smoothstep(.05,.4,y);c=mix(c,uHz*.55+uSol*.55*uF,ci*.35*(1.-uNoir));
   float th=mix(.68,.20,uCouv),n=dens(p,8),m=smoothstep(th,th+.13,n);
   vec2 L=normalize(uSun.xz)*.16;float n1=dens(p+L,5),n2=dens(p+L*2.6,4);
   float om=clamp((n-th)*1.5+(n1-th)*2.3+(n2-th)*1.6,0.,1.);
   vec3 cl=uSol*1.12*uF+uHz*.42,so=mix(uHz,uZen,.45)*.62;vec3 nu=mix(cl,so,om)*mix(1.,.50,uNoir*smoothstep(0.,.35,n-th));nu+=uSol*uF*pow(s,10.)*(1.-om)*.8;
   m*=smoothstep(.0,.09,y);c=mix(c,nu,m*.97);
   float hz=exp(-y*mix(15.,1.2,smoothstep(.0012,.007,uBrume)));c=mix(c,uHz*(1.+.35*pow(s,4.)*uF),hz*.85);
   gl_FragColor=vec4(c,clamp(m*(.55+om)+hz*smoothstep(.002,.007,uBrume)*.8,0.,1.));}` });
  const sc = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); { const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q); }
  const NB = 96; let b = 0;
  const peint = tout => { const p = R.getRenderTarget(), auto = R.autoClear; R.autoClear = false; rt.scissorTest = !tout; if (!tout) { const x0 = Math.floor(b * larg / NB), x1 = Math.floor((b + 1) * larg / NB); rt.scissor.set(x0, 0, x1 - x0, haut); b = (b + 1) % NB; } R.setRenderTarget(rt); R.render(sc, cam); rt.scissorTest = false; R.setRenderTarget(p); R.autoClear = auto; };

  const vs = `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const dome = new T.Mesh(new T.SphereGeometry(7000, 32, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: U, vertexShader: vs, fragmentShader: GL_CIEL + `varying vec3 d;void main(){vec3 n=normalize(d);vec4 c=ciel(n);float s=dot(n,uSun);gl_FragColor=vec4(c.rgb+uSol*uF*(9.*smoothstep(.99955,.99985,s)+.9*pow(max(s,0.),900.))*(1.-c.a),1.);}` }));
  dome.renderOrder = -3; dome.frustumCulled = false; scene.add(dome);
  // environnement pour les matériaux du bateau : même ciel, avec la mer dessous
  const envS = new T.Scene(), envM = new T.Mesh(new T.SphereGeometry(50, 32, 24), new T.ShaderMaterial({ side: T.BackSide, uniforms: U, vertexShader: vs, fragmentShader: GL_CIEL + `uniform vec3 uEau2;varying vec3 d;void main(){vec3 n=normalize(d);vec4 c=ciel(n);vec3 k=c.rgb+uSol*uF*3.*smoothstep(.985,.997,dot(n,uSun))*(1.-c.a);if(n.y<0.)k=mix(uHz*.55,uEau2*.55,smoothstep(0.,-.35,n.y));gl_FragColor=vec4(k,1.);}` })); envS.add(envM);
  const pm = new T.PMREMGenerator(R); let env = null;
  const majEnv = () => { const n = pm.fromScene(envS, 0, .1, 100); scene.environment = n.texture; env?.dispose(); env = n; };

  const L = (a, b, k) => a + (b - a) * k; let vu = -1;
  const api = {
    dome, ambiance(k, g, dt, vent) { // k = météo, g = 0..1 grain
      const A = AMBIANCES[k]; U.uSun.value.copy(A.dir);
      for (const [u, n] of [['uZen', 'zen'], ['uHz', 'hz'], ['uSol', 'sol'], ['uEau', 'eau'], ['uEau2', 'eau2']]) U[u].value.lerpVectors(A[n], GRAIN[n], g);
      for (const [u, n] of [['uF', 'f'], ['uCouv', 'couv'], ['uNoir', 'noir'], ['uBrume', 'brume'], ['uPluie', 'pluie']]) U[u].value = L(A[n], GRAIN[n], g);
      U.uPluie.value *= g > .01 && g < .5 ? g * 2 : 1; U.uDer.value.y -= dt * vent * .0011;
      if (Math.abs(g - vu) > .2 || (g < .02 && vu > .05)) { vu = g; majEnv(); }
    },
    maj() { peint(false); }, tout(g = 0) { peint(true); vu = g; majEnv(); } };
  return api;
}
