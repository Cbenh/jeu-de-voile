// Particules calculées sur la carte graphique (embruns, pluie, rubans de vent) et image finale.
import * as T from 'three';
import { U, GL_CIEL } from './ciel.js';
const LUM = `uniform vec3 uHz,uSol;uniform float uF;`;
const alea = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// --- embruns : chaque goutte garde position, vitesse et heure de départ ; la trajectoire est calculée dans le shader
export function creeEmbruns(scene, N = 1600) {
  const g = new T.BufferGeometry(), a = [['position', 3], ['v', 3], ['d', 3]].map(([n, k]) => { const b = new T.BufferAttribute(new Float32Array(N * k), k).setUsage(T.DynamicDrawUsage); g.setAttribute(n, b); return b; }); a[2].array.fill(-99);
  const u = { ...U, uW: { value: new T.Vector3() }, uPx: { value: 600 } };
  const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute vec3 v,d;uniform float uT,uPx;uniform vec3 uW;varying float a,s;void main(){float t=uT-d.x,L=max(d.y,.01);
    if(t<0.||t>L){gl_Position=vec4(0.,0.,-9.,1.);gl_PointSize=0.;return;}float k=1.5,q=(1.-exp(-k*t))/k;vec3 p=position+uW*(t-q)*.85+v*q;p.y-=3.6*t*t;float f=t/L;a=(1.-f)*smoothstep(0.,.06,f+.03);s=fract(d.x*7.3);
    vec4 e=viewMatrix*vec4(p,1.);gl_PointSize=min(d.z*(1.+2.2*f)*uPx/-e.z,160.);gl_Position=projectionMatrix*e;}`,
    fragmentShader: LUM + `varying float a,s;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+s*43.)*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec2 c=gl_PointCoord-.5;float r=length(c)*2.,n=vn(gl_PointCoord*5.+s*20.)*.6+vn(gl_PointCoord*13.)*.4;float q=smoothstep(1.,.15,r)*smoothstep(.30,.72,n);gl_FragColor=vec4(uHz*.75+uSol*uF*.55,a*q*.8);}` }));
  m.frustumCulled = false; m.renderOrder = 5; scene.add(m); let i = 0, max = N;
  return { u, limite(n) { max = Math.min(N, n); i = 0; a[2].array.fill(-99); a[2].needsUpdate = true; },
    lance(t, x, y, z, vx, vy, vz, vie, taille) { a[0].setXYZ(i, x, y, z); a[1].setXYZ(i, vx, vy, vz); a[2].setXYZ(i, t, vie, taille); for (const b of a) { b.addUpdateRange(i * 3, 3); b.needsUpdate = true; } i = (i + 1) % max; } };
}
// --- pluie : traits qui tombent dans une boîte autour de la caméra
export function creePluie(scene, N = 2600) {
  const p = new Float32Array(N * 6), b = new Float32Array(N * 2); for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { for (let k = 0; k < 3; k++) p[(i * 2 + j) * 3 + k] = alea(i * 3 + k); b[i * 2 + j] = j; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('b', new T.BufferAttribute(b, 1)); const u = { ...U, uW: { value: new T.Vector3() } };
  const m = new T.LineSegments(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute float b;uniform float uT;uniform vec3 uW;varying float a;void main(){vec3 V=vec3(uW.x*.8,-9.5,uW.z*.8),L=vec3(34.,20.,34.);vec3 p=mod(position*L+V*uT-cameraPosition,L)-L*.5+cameraPosition;p-=V*b*.05;vec4 e=viewMatrix*vec4(p,1.);a=smoothstep(1.,4.,-e.z)*smoothstep(18.,8.,-e.z);gl_Position=projectionMatrix*e;}`,
    fragmentShader: LUM + `uniform float uPluie;varying float a;void main(){gl_FragColor=vec4(uHz*1.25+.08,a*.34*min(uPluie*1.2,1.));}` })); m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return { m, u, N };
}
// --- rubans de vent : ils suivent le vent apparent et contournent les voiles
export function creeRubans(scene, N = 200, S = 14) {
  const p = [], q = [], ix = []; for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { for (const c of [-1, 1]) { p.push(alea(i), alea(i + 400), alea(i + 900)); q.push(j, c); } if (j < S - 1) { const a = (i * S + j) * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('q', new T.Float32BufferAttribute(q, 2)); g.setIndex(ix);
  const u = { ...U, uDir: { value: new T.Vector2(0, 1) }, uDep: { value: new T.Vector2() }, uL: { value: .34 }, uO: { value: .5 } };
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: u, vertexShader: `attribute vec2 q;uniform vec3 uB;uniform vec2 uDir,uDep;uniform float uL,uT;uniform vec4 uSp;varying float a;
    vec3 tete;vec3 pt(float j){vec3 D=vec3(uDir.x,0.,uDir.y),p=tete-D*j*uL;float s=dot(p.xz,uDir)+position.x*60.;p.x+=.35*sin(s*.35+position.y*40.+uT*.4);p.y+=.3*sin(s*.3+position.z*50.);
     vec3 d=p-(uSp.xyz-vec3(uB.x,0.,uB.z));float al=dot(d,D);vec3 e=d-D*al;e.y*=.62;float r=length(e)+.001,R=uSp.w,n=pow(r*r*r+R*R*R*exp(-al*al/(R*R*2.2)),.33333)/r;p+=e*(n-1.)*vec3(1.,1./.62,1.);p.y=max(p.y,.8);return p+vec3(uB.x,0.,uB.z);}
    void main(){const float L=52.;vec2 b=mod(position.xz*L+uDep,L)-L*.5;tete=vec3(b.x,1.+pow(position.y,.9)*16.,b.y);vec3 c=pt(q.x),c2=pt(q.x+1.),w=cameraPosition-c;float ds=length(w);vec3 s=normalize(cross(c-c2,w))*(.018+ds*.0007);float f=1.-q.x/${(S - 1).toFixed(1)};
     a=f*f*smoothstep(L*.5,L*.5-9.,max(abs(b.x),abs(b.y)))*smoothstep(8.,18.,ds);gl_Position=projectionMatrix*viewMatrix*vec4(c+s*q.y,1.);}`,
    fragmentShader: `uniform float uO;varying float a;void main(){gl_FragColor=vec4(vec3(.75,.90,1.)*a*uO,1.);}` })); m.frustumCulled = false; m.renderOrder = 7; scene.add(m);
  return { m, u, montre: n => g.setDrawRange(0, Math.floor(n) * (S - 1) * 6) };
}
// --- côte lointaine : un repère fixe à l'horizon, noyé dans la brume
export function creeCote(scene) {
  const g = new T.BufferGeometry(), p = [], c = [], ix = []; let base = 0; const bruit = (x, s) => Math.sin(x * 3.1 + s) * .5 + Math.sin(x * 7.7 + s * 2.3) * .27 + Math.sin(x * 17.3 + s * 4.1) * .14 + Math.sin(x * 41 + s) * .08 + Math.sin(x * 89 + s * 3) * .04;
  for (const [a0, a1, r, ht, s] of [[-2.35, -1.75, 1500, 95, 1], [-1.15, -.62, 1900, 150, 4], [.15, .75, 1650, 80, 8], [2.3, 2.9, 1800, 120, 13]]) { const NX = 150, NY = 12;
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const u = i / NX, v = j / NY, a = a0 + (a1 - a0) * u, prof = Math.pow(Math.sin(Math.PI * u), .55) * (.62 + .5 * bruit(u * 2.4, s)), H = Math.max(0, prof) * ht, R = r + v * 260 + 26 * bruit(u * 9 + v * 3, s + 2) * (1 - v), y = -4 + H * Math.pow(v, .62) * (1 + .13 * bruit(u * 14 + v * 5, s + 9)); p.push(R * Math.cos(a), y, R * Math.sin(a));
      const roche = y < 13 + 8 * bruit(u * 30, s), k = .8 + .35 * alea(base + j * 151 + i); c.push(...(roche ? [.36 * k, .30 * k, .24 * k] : [.075 * k, .125 * k, .055 * k])); }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = base + j * (NX + 1) + i, b = a + NX + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); } base += (NX + 1) * (NY + 1); }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals();
  const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, side: T.DoubleSide, vertexColors: true, vertexShader: `varying vec3 P,N,C;void main(){P=position;N=normal;C=color;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: GL_CIEL + `varying vec3 P,N,C;void main(){vec3 I=P-cameraPosition;float D=length(I);I/=D;vec3 n=normalize(N);if(dot(n,I)>0.)n=-n;vec3 c=C*(uHz*.7+uSol*uF*1.6*max(dot(n,uSun),0.));gl_FragColor=vec4(mix(c,ciel(normalize(vec3(I.x,.012,I.z))).rgb,min(1.,voile(D)*1.08+.12)),1.);}` })); m.frustumCulled = false; m.renderOrder = -2.5; scene.add(m); return m;
}
// --- image finale : halo, rayons, contraste filmique
export function creePost(R) {
  let rt, r2, r3, W = 1, H = 1, ms = 4, fx = true; const sc = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), q = new T.Mesh(new T.PlaneGeometry(2, 2)); q.frustumCulled = false; sc.add(q);
  const VQ = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`, M = (uniforms, fragmentShader) => new T.ShaderMaterial({ uniforms, vertexShader: VQ, fragmentShader, depthTest: false, depthWrite: false }), S = () => ({ value: null });
  const m1 = M({ s: S() }, `varying vec2 v;uniform sampler2D s;void main(){vec3 c=min(texture2D(s,v).rgb,vec3(5.));float l=dot(c,vec3(.3,.6,.1));gl_FragColor=vec4(c*smoothstep(.95,2.,l),1.);}`);
  const m2 = M({ s: S(), c: { value: new T.Vector2() }, k: { value: 1 }, p: { value: new T.Vector2() } }, `varying vec2 v;uniform sampler2D s;uniform vec2 c,p;uniform float k;void main(){vec3 a=vec3(0.),b=vec3(0.);float w=1.,t=0.;if(k>.01){vec2 d=(c-v)/20.*.8,x=v+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);for(int i=0;i<20;i++){a+=texture2D(s,x).rgb*w;x+=d;w*=.93;}a*=k*.030;}for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){float g=exp(-float(x*x+y*y)*.3);b+=texture2D(s,v+vec2(x,y)*p*2.2).rgb*g;t+=g;}gl_FragColor=vec4(a+b/t*.34,1.);}`);
  const m3 = M({ s: S(), b: S(), k: { value: 1 }, t: { value: 0 }, e: { value: 1 } }, `varying vec2 v;uniform sampler2D s,b;uniform float k,t,e;vec3 A(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}void main(){vec3 c=texture2D(s,v).rgb;if(k>0.)c+=texture2D(b,v).rgb;c=A(c*e);c=pow(c,vec3(1./2.2));float g=dot(c,vec3(.3,.6,.1));c=mix(vec3(g),c,1.08);c=mix(c,c*c*(3.-2.*c),.20);c*=1.-.26*dot(v-.5,v-.5)*2.;c+=(fract(sin(dot(gl_FragCoord.xy+t*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.016;gl_FragColor=vec4(c,1.);}`);
  const cree = () => { rt?.dispose(); r2?.dispose(); r3?.dispose(); rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: ms }); const o = { type: T.HalfFloatType, depthBuffer: false }; r2 = new T.WebGLRenderTarget(Math.ceil(W / 4), Math.ceil(H / 4), o); r3 = r2.clone(); m1.uniforms.s.value = m3.uniforms.s.value = rt.texture; m2.uniforms.s.value = r2.texture; m2.uniforms.p.value.set(4 / W, 4 / H); m3.uniforms.b.value = r3.texture; };
  const passe = (m, c) => { q.material = m; R.setRenderTarget(c); R.render(sc, cam); }, v = new T.Vector3(), d = new T.Vector3();
  return { regle(w, h, m, f) { W = Math.max(1, w); H = Math.max(1, h); ms = m; fx = f; m3.uniforms.k.value = f ? 1 : 0; cree(); },
    rend(scene, camera, t, expo) { R.setRenderTarget(rt); R.render(scene, camera); const n = { a: R.info.render.calls, t: R.info.render.triangles };
      if (fx) { v.copy(camera.position).addScaledVector(U.uSun.value, 300).project(camera); const f = T.MathUtils.smoothstep(camera.getWorldDirection(d).dot(U.uSun.value), .1, .6); m2.uniforms.c.value.set(v.x * .5 + .5, v.y * .5 + .5); m2.uniforms.k.value = f * U.uF.value; passe(m1, r2); passe(m2, r3); }
      m3.uniforms.t.value = t % 10; m3.uniforms.e.value = expo; passe(m3, null); return n; } };
}
