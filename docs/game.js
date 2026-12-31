import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { sculpt, TYPES } from './sculpt.js?v=a5f5ddd9';
import { time, noiseTex, pieceMaterial, envMaterial, makeWorld, Particles } from './world.js?v=a5f5ddd9';
import * as snd from './sound.js?v=a5f5ddd9';
import { FX } from './fx.js?v=a5f5ddd9';
import { Net, encode, decode, cleanCode } from './net.js?v=a5f5ddd9';
const { Chess, think, from, to, promo, spec, sq, uci } = self.WizardEngine;
const $ = id => document.getElementById(id), TAU = Math.PI * 2, R = Math.random, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V3 = THREE.Vector3;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('wizchess.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('wizchess.' + k, JSON.stringify(v)); } catch { } } };
const NAMES = ['', '폰', '나이트', '비숍', '룩', '퀸', '킹'], GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'], KO = c => c ? '흑' : '백';
const josa = (t, a, b) => NAMES[t] + (t === 2 ? b : a), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pause = () => new Promise(r => setTimeout(r, 0));
const progress = (p, t) => { $('bar').style.width = p * 100 + '%'; $('loadText').textContent = t; };

async function boot() {
  const mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 500;
  const opt = Object.assign({ foe: 'ai', side: 'w', level: 1, duel: !calm, mute: false, hq: !mobile }, store.get('opt', {}));
  const cv = $('view'); let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); } catch { progress(0, '이 브라우저에서 3D 그래픽(WebGL)을 켤 수 없어 게임을 시작하지 못했습니다.'); return; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = true;
  const px = { value: 800 }, Q = { low: mobile, reflect: true, px }, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .1, 120), N = noiseTex(mobile ? 256 : 512);
  progress(.08, '용암을 데우는 중'); await pause();
  // 반사용 환경: 아래는 용암, 위는 어둠
  { const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; void main(){ float a=atan(p.x,p.z); float w=smoothstep(.55,.95,sin(a*10.))*smoothstep(.02,.1,p.y)*smoothstep(.45,.3,p.y); vec3 c=mix(vec3(.02,.018,.03),vec3(.5,.12,.03),exp(-max(p.y,0.)*5.)); c+=vec3(4.,1.3,.25)*w; c=mix(c,vec3(1.5,.3,.03),smoothstep(0.,-.2,p.y)); c+=vec3(.5,.6,.9)*smoothstep(.85,1.,p.y); gl_FragColor=vec4(c,1.); }' }))); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, .03).texture; pm.dispose(); }
  const W = makeWorld(scene, N, Q), ART = [null], cell = mobile ? .026 : .021;
  for (let t = 1; t <= 6; t++) { progress(.12 + t * .13, NAMES[t] + ' 석상을 깎는 중'); await pause(); ART.push(sculpt(TYPES[t], cell)); }
  progress(.94, '횃불을 켜는 중'); await pause();
  // 기둥 사이에 선 거대한 석상
  { const gm = envMaterial(N, 0x5a4a40, { scale: .35, lava: 8 }); [6, 5, 2, 3, 6, 5, 2, 3].forEach((t, i) => { const a = (i + .5) / 8 * TAU, g = new THREE.Group(), s = 5.2; g.add(new THREE.Mesh(ART[t].body, gm), new THREE.Mesh(ART[t].arm, gm)); g.scale.setScalar(s); g.position.set(Math.sin(a) * 17, -3.6, Math.cos(a) * 17); g.rotation.y = a + Math.PI; scene.add(g); }); }

  const dust = new Particles(scene, mobile ? 160 : 320, false, px), spark = new Particles(scene, mobile ? 260 : 600, true, px), arcane = new Particles(scene, mobile ? 200 : 420, true, px, true), fx = new FX(scene, N);
  [0, [-.25, 1.3, .25], [-.24, 1.72, .13], [-.25, 1.63, .27], [-.37, 1.3, .28], [-.22, 1.86, .22], [-.3, 2.05, .25]].forEach((p, i) => { if (p) ART[i].tip = new THREE.Vector3(...p); }); // 무기 끝
  const pebG = new THREE.DodecahedronGeometry(1), NPEB = 220, peb = new THREE.InstancedMesh(pebG, new THREE.MeshStandardMaterial({ roughness: .9 }), NPEB), pebs = Array.from({ length: NPEB }, () => ({ s: 0, l: 0, p: new V3, v: new V3, r: new THREE.Euler, w: 0 })); let pebI = 0; peb.frustumCulled = false; peb.castShadow = true; for (let i = 0; i < NPEB; i++) { peb.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); peb.setColorAt(i, new THREE.Color(1, 1, 1)); } scene.add(peb);
  // 칸 표시: 8x8 상태 텍스처 하나로 그림 (1 이동 2 공격 3 선택 4 직전 수 5 체크)
  const mk = new Uint8Array(64 * 4), mt = new THREE.DataTexture(mk, 8, 8); mt.needsUpdate = true;
  const marks = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uM: { value: mt }, uN: { value: N }, uT: time }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D uM,uN; uniform float uT; varying vec2 vU; void main(){ vec4 s=texture2D(uM,vU)*255.; float k=floor(s.r+.5), h=step(.5,s.g); vec2 p=fract(vU*8.)-.5; float r=length(p), a=atan(p.y,p.x); float n=texture2D(uN,vec2(a*.32+uT*.05,r*.9-uT*.22)).a, e=max(abs(p.x),abs(p.y)); vec3 c=vec3(0.);
      float ring=exp(-pow((r-.36+(n-.5)*.07)*24.,2.)), glyph=smoothstep(.5,.62,sin(a*12.+uT*.6)*.5+.5)*smoothstep(.02,.0,abs(r-.29)-.015), sqr=smoothstep(.40,.47,e)*step(e,.485);
      if(k==1.) c=vec3(1.7,.72,.12)*(exp(-pow(r*9.,2.))*1.3+ring*.55*(.5+n)+.05); else if(k==2.) c=vec3(2.6,.2,.05)*(ring*1.5*(.4+1.2*n)+glyph*1.1+.12+smoothstep(.45,.1,r)*n*.35); else if(k==3.) c=vec3(1.9,1.05,.3)*(ring*1.3*(.5+n)+glyph+sqr*.5+.05); else if(k==4.) c=vec3(.75,.27,.05)*(sqr*1.1+.1); else if(k==5.) c=vec3(3.,.1,.04)*(ring*1.5+sqr+.25*n)*(.65+.35*sin(uT*6.));
      c+=h*vec3(1.1,.8,.42)*(sqr*1.2+.07); gl_FragColor=vec4(c,1.); }` })); marks.position.y = .012; marks.renderOrder = 2; scene.add(marks);
  // 충격파
  const shock = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){ u=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float k; varying vec2 u; void main(){ float r=length(u)*2.; float w=exp(-pow((r-k*.95)*16.,2.)); gl_FragColor=vec4(vec3(2.4,.8,.18)*w*(1.-k)*step(r,1.),1.); }' })); shock.scale.setScalar(4.4); shock.position.y = .02; shock.visible = false; shock.renderOrder = 3; scene.add(shock);

  const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: mobile ? 2 : 4 })), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .34, .55, 1.05);
  const fin = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uN: { value: N }, uT: time, uHit: { value: 0 }, uFade: { value: 0 }, uHaze: { value: calm ? 0 : 1 } }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `uniform sampler2D tDiffuse,uN; uniform float uT,uHit,uFade,uHaze; varying vec2 vU; void main(){ vec2 c=vU-.5; float edge=smoothstep(.22,.6,length(c)); vec2 n=texture2D(uN,vU*vec2(1.1,.7)+vec2(0.,-uT*.09)).ar-.5; vec2 u=vU+n*.0045*edge*uHaze; vec2 ab=c*uHit*.018; vec3 k=vec3(texture2D(tDiffuse,u+ab).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-ab).b); float v=1.-.62*pow(length(c*vec2(1.05,1.15))*1.35,2.6); k*=clamp(v,0.,1.); float l=dot(k,vec3(.3,.55,.15)); k=mix(vec3(l),k,1.06); gl_FragColor=vec4(k*uFade*(1.+uHit*.22),1.); }` });
  comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(fin); comp.addPass(new OutputPass());
  const ctl = new OrbitControls(cam, cv); Object.assign(ctl, { enableDamping: true, dampingFactor: .07, enablePan: false, minDistance: 5, maxDistance: 18.5, minPolarAngle: .05, maxPolarAngle: 1.42, rotateSpeed: .6 }); ctl.target.set(0, .2, 0);

  // ---- 화면 크기와 화질
  let res = 1; const home = { d: 12, top: false };
  function size() { const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), as = w / h; renderer.setPixelRatio(Math.min(devicePixelRatio, opt.hq ? 2 : 1.25) * res); renderer.setSize(w, h, false); comp.setPixelRatio(renderer.getPixelRatio()); comp.setSize(w, h); cam.aspect = as; cam.fov = as > 1.25 ? 42 : clamp(42 + (1.25 - as) * 34, 42, 66); const hf = Math.tan(cam.fov * Math.PI / 360) * as; home.d = clamp(5.5 / hf + 3.4, 12.2, 18.2); cam.updateProjectionMatrix(); px.value = h * renderer.getPixelRatio() / Math.tan(cam.fov * Math.PI / 360) / 2; }
  function quality() { if (W.reflect) W.reflect.visible = opt.hq; size(); $('hq').textContent = opt.hq ? '화질 높음' : '화질 보통'; }
  addEventListener('resize', () => { size(); if (mode === 'play' && !cine) homeCam(.3); });
  let camTw = null, cine = null, shake = 0;
  const homePos = () => { const s = view ? -1 : 1, e = home.top ? 1.5 : .84; return new V3(0, Math.sin(e) * home.d, Math.cos(e) * home.d * s); };
  function homeCam(dur = 1.1) { const a = cam.position.clone(), ta = ctl.target.clone(), b = homePos(), tb = new V3(0, 0, home.top ? 0 : (view ? -.35 : .35)); const sa = new THREE.Spherical().setFromVector3(a.sub(ta)), sb = new THREE.Spherical().setFromVector3(b.sub(tb)); let dth = sb.theta - sa.theta; dth = ((dth + Math.PI) % TAU + TAU) % TAU - Math.PI; const th = sa.theta, ph = sa.phi, r = sa.radius; camTw = { t: 0, d: dur, f: k => { ctl.target.lerpVectors(ta, tb, k); cam.position.setFromSphericalCoords(r + (sb.radius - r) * k, ph + (sb.phi - ph) * k, th + dth * k).add(ctl.target); } }; }

  // ---- 움직임
  let tweens = [], slow = 1, slowT = 0; const E = { io: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, in: t => t ** 3, out: t => 1 - (1 - t) ** 3, lin: t => t };
  const tw = (d, f, e = E.io) => new Promise(r => tweens.push({ t: 0, d, f, e, r })), wait = d => tw(d, () => { }, E.lin);
  const xz = s => new V3((s & 7) - 3.5, 0, 3.5 - (s >> 4)), idx = s => (s & 7) + (s >> 4) * 8;
  let G = new Chess(), hist = [], sans = [], men = new Map(), mode = 'menu', busy = false, sel = -1, legal = [], hover = -1, cursor = -1, view = 0, gen = 0, gone = [[], []], result = '', thinking = false, checkSq = -1;
  const all = new Set();
  class Man {
    constructor(t, side, s) { const A = ART[t]; this.t = t; this.side = side; this.mat = pieceMaterial(N, side, A.eye); this.u = this.mat.userData.u; this.g = new THREE.Group(); const b = new THREE.Mesh(A.body, this.mat); this.arm = new THREE.Group(); this.arm.position.copy(A.pivot); const m = new THREE.Mesh(A.arm, this.mat); m.position.copy(A.pivot).negate(); this.arm.add(m); for (const q of [b, m]) q.castShadow = q.receiveShadow = true; this.g.add(b, this.arm); this.yaw = side ? 0 : Math.PI; this.g.rotation.y = this.yaw; this.g.position.copy(xz(s)); this.h = A.h; scene.add(this.g); this.lift = 0; this.holds = 1; all.add(this); }
    kill() { scene.remove(this.g); all.delete(this); }
  }
  function sync() { for (const m of [...all]) m.kill(); men.clear(); for (const d of debris) scene.remove(d.m); debris.length = 0; gone = [[], []]; const g = new Chess(); for (const m of hist) { const c = spec(m) === 2 ? 1 : g.b[to(m)] & 7; if (c) gone[g.t ^ 1].push(c); g.make(m); } for (let s = 0; s < 128; s++) if (!(s & 136) && G.b[s]) men.set(s, new Man(G.b[s] & 7, G.b[s] >> 3, s)); }

  // ---- 파괴
  const debris = [], q1 = new THREE.Quaternion(), v1 = new V3(), v2 = new V3(), v3 = new V3(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
  function shatter(man, dir, { power = 1, mode = 'dir', cold = false, ring = 4.4 } = {}) {
    if (!all.has(man)) return; if (--man.holds > 0) { const p = man.g.position; man.u.uHeat.value = 2; snd.clang(); if (!calm) shake = .12; for (let i = 0; i < 70; i++) (cold ? arcane : spark).emit(p.x, .4 + R() * 1.4, p.z, (R() - .5) * 6, R() * 4, (R() - .5) * 6, .03, .8); return; } // 함께 치는 공격: 마지막 타격에 부서짐
    man.g.updateMatrixWorld(true); man.kill(); const u = man.u; u.uHot.value = 1; u.uHeat.value = .8; u.uGlow.value = 0; const at = man.g.position, age = { t: mode === 'burn' ? 1.4 : 0, u, hot: mode === 'burn' ? 2.2 : 1 }, side = new V3(-dir.z, 0, dir.x), puff = cold ? arcane : spark; const col = new THREE.Color(man.side ? 0x35302c : 0xb5a88f);
    for (const [ci, c] of ART[man.t].chunks.entries()) { if (ci & 1 && debris.length > (mobile ? 70 : 170)) continue; const m = new THREE.Mesh(c.geo, man.mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); const p = c.cen.clone().applyMatrix4(man.g.matrixWorld), hgt = c.cen.y / man.h, out = p.clone().sub(at).setY(0), jit = new V3((R() - .5) * 2.4, .4 + R() * 2.2 * hgt, (R() - .5) * 2.4), v = out.clone();
      if (mode === 'crush') v.setLength(2.6 + R() * 3.2).setY(.3 + R() * 1.4); else if (mode === 'burst') v.multiplyScalar(6 * power).add(jit).setY(1 + R() * 3.4); else if (mode === 'up') v.multiplyScalar(2.2).addScaledVector(dir, .5 + R()).setY(4.2 + R() * 3.4 * (.4 + hgt));
      else if (mode === 'slice') { if (hgt > .5) v.copy(side).multiplyScalar(2.6 + R() * .8).addScaledVector(dir, 1.3).setY(1.9 + R() * .6); else v.copy(jit).multiplyScalar(.35); } else if (mode === 'burn') v.multiplyScalar(1.6).add(jit.multiplyScalar(.3)).setY(0); else v.copy(dir).multiplyScalar((1.1 + 3.3 * hgt * (.5 + R() * .7)) * power).add(jit);
      const rad = c.pts.reduce((a, q) => a + q.length(), 0) / c.pts.length;
      debris.push({ m, c, p, q: man.g.quaternion.clone(), v, w: new V3(R() - .5, R() - .5, R() - .5).multiplyScalar((mode === 'slice' || mode === 'burn' ? 3 : 9) * power), iI: 1 / (.42 * rad * rad), age, still: 0, sleep: false }); }
    for (let i = 0; i < 34; i++) { const b = pebs[pebI = (pebI + 1) % NPEB]; b.p.set(at.x + (R() - .5) * .4, .2 + R() * man.h * .9, at.z + (R() - .5) * .4); b.v.set((R() - .5) * 4, R() * 4, (R() - .5) * 4).addScaledVector(dir, R() * 4); b.s = .012 + R() ** 2 * .035; b.l = 3 + R() * 2.5; b.w = R() * 20; peb.setColorAt(pebI, col); } peb.instanceColor.needsUpdate = true;
    for (let i = 0; i < 46; i++) { const a = R() * TAU, r = R() * .3; dust.emit(at.x + Math.sin(a) * r, R() * man.h, at.z + Math.cos(a) * r, Math.sin(a) * (1 + R() * 2.6) + dir.x * 2, R() * 1.5, Math.cos(a) * (1 + R() * 2.6) + dir.z * 2, .45 + R() * .8, 1 + R() * 1.8); }
    for (let i = 0; i < 110; i++) { const a = R() * TAU, f = 1 + R() * 4; puff.emit(at.x, .3 + R() * man.h * .7, at.z, Math.sin(a) * f + dir.x * 3, 1 + R() * 5, Math.cos(a) * f + dir.z * 3, .02 + R() * .035, .5 + R() * 1.4); }
    W.flash.position.set(at.x, 1, at.z); cold ? W.flash.color.setRGB(.45, .75, 1) : W.flash.color.setRGB(1, .54, .23); W.flash.intensity = 26; fin.uniforms.uHit.value = calm ? 0 : 1; if (!calm) shake = .16 * power; shock.scale.setScalar(ring); shock.position.x = at.x; shock.position.z = at.z; shock.visible = true; tw(.6, k => { shock.material.uniforms.k.value = k; if (k >= 1) shock.visible = false; }, E.out); snd.crash(man.t === 6 ? 1.6 : 1);
  }
  function physics(dt) {
    const n = Math.max(1, Math.ceil(dt / .009)), h = dt / n; for (const d of new Set(debris.map(d => d.age))) { d.t += dt; d.u.uHot.value = d.hot * Math.exp(-d.t * .55); d.u.uHeat.value = .8 * Math.exp(-d.t * .8); d.u.uGone.value = clamp((d.t - 4.2) / 1.7, 0, 1); }
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i]; if (d.age.t > 5.95 || d.p.y < -3.8) { if (d.p.y < -3.8) for (let k = 0; k < 7; k++) spark.emit(d.p.x, -3.3, d.p.z, (R() - .5) * 2, 3 + R() * 4, (R() - .5) * 2, .05 + R() * .06, 1); scene.remove(d.m); debris.splice(i, 1); continue; }
      if (!d.sleep) { for (let s = 0; s < n; s++) {
          d.v.y -= 9.8 * h; d.p.addScaledVector(d.v, h); const wl = d.w.length(); if (wl > 1e-4) d.q.premultiply(q1.setFromAxisAngle(v1.copy(d.w).divideScalar(wl), wl * h)); let deep = 0, hit = false;
          const E1 = 5.52, on = Math.abs(d.p.x) < E1 && Math.abs(d.p.z) < E1; if (on || d.p.y > -.5) for (const q of d.c.pts) { v1.copy(q).applyQuaternion(d.q); const X = d.p.x + v1.x, Y = d.p.y + v1.y, Z = d.p.z + v1.z, mx = Math.max(Math.abs(X), Math.abs(Z)); if (mx > E1) continue; const gy = mx > 4.76 ? -.31 : mx > 4.05 ? .05 : 0; if (Y > gy || Y < gy - .4) continue; hit = true; deep = Math.max(deep, gy - Y);
            v2.crossVectors(d.w, v1).add(d.v); if (v2.y >= 0) continue; const e = v2.y < -1.2 ? .28 : 0, rn = v1.x * v1.x + v1.z * v1.z, j = -(1 + e) * v2.y / (1 + rn * d.iI); const vt = Math.hypot(v2.x, v2.z), jt = Math.min(.55 * j, vt / (1 + d.iI * v1.lengthSq())); v3.set(vt > 1e-5 ? -v2.x / vt * jt : 0, j, vt > 1e-5 ? -v2.z / vt * jt : 0); d.v.add(v3); d.w.addScaledVector(v2.crossVectors(v1, v3), d.iI); }
          if (deep) d.p.y += deep * .5; if (hit) { d.w.multiplyScalar(1 - 1.8 * h); d.v.x *= 1 - 1.2 * h; d.v.z *= 1 - 1.2 * h; }
          if (d.p.y < 1.5) for (const m of men.values()) { const a = d.p.x - m.g.position.x, b = d.p.z - m.g.position.z, r = Math.hypot(a, b), l = .44; if (r < l && r > .01 && m.g.position.y < .3) { d.p.x += a / r * (l - r) * .3; d.p.z += b / r * (l - r) * .3; const vn = (d.v.x * a + d.v.z * b) / r; if (vn < 0) { d.v.x -= 1.35 * vn * a / r; d.v.z -= 1.35 * vn * b / r; } } }
          if (hit && d.v.lengthSq() < .012 && d.w.lengthSq() < .25) d.still += h; else d.still = 0; if (d.still > .25) { d.sleep = true; break; } } }
      d.m.matrix.makeRotationFromQuaternion(d.q).setPosition(d.p).multiply(m2.makeTranslation(-d.c.cen.x, -d.c.cen.y, -d.c.cen.z)); d.m.matrixWorldNeedsUpdate = true;
    }
    let any = false; for (let i = 0; i < NPEB; i++) { const b = pebs[i]; if (b.l <= 0) continue; any = true; b.l -= dt; b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); const on = Math.abs(b.p.x) < 4.7 && Math.abs(b.p.z) < 4.7; if (on && b.p.y < b.s && b.p.y > -.4) { b.p.y = b.s; b.v.y *= -.35; b.v.x *= .7; b.v.z *= .7; b.w *= .6; } b.r.x += b.w * dt; b.r.z += b.w * .7 * dt; const s = b.s * clamp(b.l * 1.5, 0, 1); peb.setMatrixAt(i, m1.compose(b.p, q1.setFromEuler(b.r), v1.set(s, s * .8, s))); } if (any) peb.instanceMatrix.needsUpdate = true;
  }

  // ---- 연출
  const turn = (m, a, d) => { const s = m.g.rotation.y; let k = a - s; k = ((k + Math.PI) % TAU + TAU) % TAU - Math.PI; return Math.abs(k) < .02 ? Promise.resolve() : tw(d, t => { m.g.rotation.y = s + k * t; }); };
  const heat = (m, v, d) => { const a = m.u.uHeat.value, g = m.u.uGlow.value; return tw(d, t => { m.u.uHeat.value = a + (v - a) * t; m.u.uGlow.value = g + (.55 + v * 1.4 - g) * t; }, E.lin); };
  function slide(m, dest, dur, hop = 0) { const a = m.g.position.clone(), L = a.distanceTo(dest); if (L < .01) return Promise.resolve(); if (!hop) snd.grind(dur); let last = 0; return tw(dur, t => { m.g.position.lerpVectors(a, dest, t); m.g.position.y = hop * 4 * t * (1 - t); if (hop) m.g.rotation.x = -.25 * Math.sin(t * TAU); else if (t - last > .09) { last = t; for (let i = 0; i < 2; i++) dust.emit(m.g.position.x + (R() - .5) * .5, .05, m.g.position.z + (R() - .5) * .5, (R() - .5) * .7, .15 + R() * .3, (R() - .5) * .7, .22 + R() * .2, .6 + R() * .6); if (R() < .6) spark.emit(m.g.position.x + (R() - .5) * .6, .04, m.g.position.z + (R() - .5) * .6, R() - .5, 1 + R(), R() - .5, .018, .5); } }, hop ? E.lin : E.io).then(() => { m.g.rotation.x = 0; m.g.position.y = 0; if (hop) { snd.thud(.8); if (!calm) shake = Math.max(shake, .05); for (let i = 0; i < 14; i++) { const q = i / 14 * TAU; dust.emit(dest.x + Math.sin(q) * .3, .05, dest.z + Math.cos(q) * .3, Math.sin(q) * 1.4, .2, Math.cos(q) * 1.4, .3, .9); } } else snd.thud(.25); }); }
  function duelCam(a, b, big, gap = 1, high = 0) { // 두 석상을 옆에서 낮게 잡는 시점
    if (!opt.duel) return; const mid = a.clone().add(b).multiplyScalar(.5), d = b.clone().sub(a).normalize(), side = new V3(-d.z, 0, d.x); const cur = cam.position.clone().sub(mid); if (side.dot(cur) < 0) side.negate(); const port = cam.aspect < 1, dist = ((big ? 4.5 : 3.8) + (gap - 1) * 1.05 + high * 2.4) * (port ? 1.35 : 1), p = mid.clone().addScaledVector(side, dist * .8).addScaledVector(d, -dist * .42); p.y = 2.75 + high; const T = mid.clone().setY(.75 + high).addScaledVector(d, .25);
    cine = { p0: cam.position.clone(), t0: ctl.target.clone(), p, T, t: 0, d: 1 }; ctl.enabled = false; }
  function endCine() { if (!cine) return; cine = null; ctl.target.copy(look); homeCam(1); }
  const look = new V3();
  const PHRASE = ['', '방패로 받아친 뒤', '뛰어올라 짓밟아', '마법탄으로', '땅을 갈라', '번개를 불러', '불타는 대검으로'];
  const armTo = (m, a, d, e) => { const s = m.arm.rotation.x; return tw(d, t => { m.arm.rotation.x = s + (a - s) * t; }, e); };
  const leanTo = (m, a, d, e) => { const s = m.g.rotation.x; return tw(d, t => { m.g.rotation.x = s + (a - s) * t; }, e); };
  const slowmo = (k, t) => { if (opt.duel && !calm) { slow = k; slowT = t; } };
  const tipOf = (m, y) => { const A = ART[m.t]; m.g.updateMatrixWorld(true); return m.arm.localToWorld(new V3(A.tip.x, y ?? A.tip.y, A.tip.z).sub(A.pivot)); };
  const stagger = (v, dir, amt, d) => { const p = v.g.position.clone(); return tw(d, t => { const k = Math.sin(t * Math.PI); v.g.position.copy(p).addScaledVector(dir, amt * k); v.g.rotation.z = Math.sin(t * 20) * .05 * (1 - t); }, E.out); };
  const ATTACK = {
    // 폰: 방패로 후려쳐 금을 내고, 비틀거릴 때 칼로 내려벤다
    async 1({ m, vic, b, dir, yaw, q, ok }) {
      const st = b.clone().addScaledVector(dir, -.86); await slide(m, st, clamp(.24 + m.g.position.distanceTo(st) * .13, .3, 1) * (q + .1)); if (!ok()) return;
      await tw(.26 * q, t => { m.g.rotation.y = yaw + .55 * t; m.g.position.copy(st).addScaledVector(dir, -.12 * t); }, E.out); if (!ok()) return;
      await tw(.1, t => { m.g.rotation.y = yaw + .55 - 1.2 * t; m.g.position.copy(st).addScaledVector(dir, -.12 + .3 * t); }, E.in); if (!ok()) return;
      snd.clang(); vic.u.uHeat.value = .9; if (!calm) shake = .07; const c = st.clone().addScaledVector(dir, .45).setY(.7); for (let i = 0; i < 45; i++) spark.emit(c.x, c.y, c.z, (R() - .5) * 5 + dir.x * 2, R() * 3.5, (R() - .5) * 5 + dir.z * 2, .018, .3 + R() * .5);
      stagger(vic, dir, .13, .5 * q); await wait(.12); await Promise.all([armTo(m, -1.15, .26 * q, E.out), tw(.26 * q, t => { m.g.rotation.y = yaw - .65 + .3 * t; m.g.position.copy(st).addScaledVector(dir, .18 * (1 - t)); })]); if (!ok()) return; snd.swing();
      fx.arc.position.copy(st).addScaledVector(dir, .1).setY(.85); fx.arc.rotation.set(0, yaw - Math.PI / 2, 0); fx.arc.scale.setScalar(.72); fx.arc.material.uniforms.c.value.setRGB(3, 1.5, .5); sweep(.2); await Promise.all([armTo(m, 1.7, .12, E.in), tw(.12, t => { m.g.rotation.y = yaw - .35 + .5 * t; m.g.position.copy(st).addScaledVector(dir, .12 * t); }, E.in)]); if (!ok()) return;
      shatter(vic, dir, { power: 1 }); slowmo(.2, .5);
    },
    // 나이트: 높이 뛰어올라 상대 머리 위로 떨어져 짓밟는다
    async 2({ m, vic, b, dir, yaw, q, ok }) {
      const a = m.g.position.clone(), H = 3; heat(m, 1, .4); await Promise.all([leanTo(m, -.38, .42 * q, E.out), armTo(m, -.8, .42 * q)]); snd.swing(); if (!ok()) return; for (let i = 0; i < 16; i++) dust.emit(a.x, .05, a.z, (R() - .5) * 3 - dir.x * 2, R(), (R() - .5) * 3 - dir.z * 2, .35, 1);
      await tw(.52 * q + .1, t => { m.g.position.lerpVectors(a, b, t * .85); m.g.position.y = H * (1 - (1 - t) ** 2); m.g.rotation.x = -.38 + .3 * t; if (R() < .6) spark.emit(m.g.position.x, m.g.position.y, m.g.position.z, (R() - .5), -1, (R() - .5), .03, .5); }, E.lin); if (!ok()) return; const p = m.g.position.clone(); await wait(.1 * q);
      await tw(.2, t => { m.g.position.lerpVectors(p, b, t); m.g.position.y = H + (.55 - H) * t; m.g.rotation.x = -.08 + .5 * t; m.arm.rotation.x = -.8 + 1.9 * t; }, E.in); if (!ok()) return;
      shatter(vic, dir, { power: 1.25, mode: 'crush', ring: 7.5 }); if (!calm) shake = .26; snd.quake(); for (let i = 0; i < 50; i++) { const w = i / 50 * TAU, f = 3 + R() * 3; dust.emit(b.x + Math.sin(w) * .3, .08, b.z + Math.cos(w) * .3, Math.sin(w) * f, .2 + R() * .5, Math.cos(w) * f, .5 + R() * .5, 1.2 + R()); } slowmo(.18, .5);
      await tw(.22, t => { m.g.position.y = .55 * (1 - t); m.g.rotation.x = .42 * (1 - t); }, E.in); m.g.position.y = 0;
    },
    // 비숍: 멀리서 지팡이에 빛을 모아 마법탄을 쏘고, 상대는 떠오르다 안에서부터 터진다
    async 3({ m, vic, b, dir, q, ok }) {
      const L = m.g.position.distanceTo(b); if (L > 3.1) { await slide(m, b.clone().addScaledVector(dir, -2.8), .4 + (L - 2.8) * .12); if (!ok()) return; } snd.charge(); const O = fx.orb; O.visible = true; fx.rune.visible = true; fx.rune.position.x = m.g.position.x; fx.rune.position.z = m.g.position.z; fx.rune.material.uniforms.c.value.setRGB(.4, 1.4, 2.6);
      armTo(m, -.3, .6 * q); await tw(.8 * q, t => { const p = tipOf(m); O.position.copy(p); O.scale.setScalar(.2 + 1.3 * t); fx.rune.material.uniforms.a.value = t; W.flash.color.setRGB(.35, .8, 1); W.flash.position.copy(p); W.flash.intensity = 9 * t; for (let i = 0; i < 2; i++) { const w = R() * TAU, r = .7; arcane.emit(p.x + Math.sin(w) * r, p.y + (R() - .5) * r + .15, p.z + Math.cos(w) * r, -Math.sin(w) * 2.4, 0, -Math.cos(w) * 2.4, .04, .35); } }, E.lin); if (!ok()) return;
      armTo(m, .85, .13, E.out); snd.zap(); const p0 = O.position.clone(), p1 = b.clone().setY(vic.h * .55); await tw(.16 + L * .035, t => { O.position.lerpVectors(p0, p1, t); O.position.y += Math.sin(t * Math.PI) * .25; for (let i = 0; i < 4; i++) arcane.emit(O.position.x, O.position.y, O.position.z, (R() - .5) * 1.4, R() * 1.4, (R() - .5) * 1.4, .05, .6); W.flash.position.copy(O.position); W.flash.intensity = 12; }, E.in); if (!ok()) return; O.visible = false;
      fx.rune.position.x = b.x; fx.rune.position.z = b.z; vic.u.uHotC.value.setRGB(.05, .45, 1.2); vic.u.uHeat.value = 1.2; vic.u.uGlow.value = 2.4; await tw(.6 * q, t => { vic.g.position.y = .5 * t; vic.g.rotation.y += .03; vic.g.rotation.z = Math.sin(t * 60) * .03 * t; W.flash.position.copy(b).setY(.8); W.flash.intensity = 6 + 10 * t; const w = R() * TAU; arcane.emit(b.x + Math.sin(w) * .5, R() * .3, b.z + Math.cos(w) * .5, Math.cos(w) * 1.5, 2 + R() * 2, -Math.sin(w) * 1.5, .045, .6); }, E.out); if (!ok()) return;
      shatter(vic, dir, { power: 1, mode: 'burst', cold: true }); fade(fx.rune, .7); slowmo(.16, .6);
    },
    // 룩: 망치로 땅을 내리쳐 균열을 보내고, 돌기둥이 상대를 하늘로 날린다
    async 4({ m, vic, b, dir, q, ok }) {
      const L0 = m.g.position.distanceTo(b); if (L0 > 2.9) { await slide(m, b.clone().addScaledVector(dir, -2.5), .4 + (L0 - 2.5) * .13); if (!ok()) return; } await Promise.all([armTo(m, -1.5, .5 * q, E.out), leanTo(m, -.2, .5 * q, E.out)]); await wait(.12 * q); if (!ok()) return; snd.swing();
      await Promise.all([armTo(m, 1.95, .16, E.in), leanTo(m, .26, .16, E.in)]); if (!ok()) return; snd.quake(); if (!calm) shake = .2; const a = m.g.position.clone(), L = a.distanceTo(b), C = fx.crack; fx.aim(C, a.clone().addScaledVector(dir, .45), dir); C.scale.set(1.1, 1, L - .1); const U = C.material.uniforms; U.len.value = L; U.k.value = 0; U.a.value = 1; C.visible = true;
      for (let i = 0; i < 26; i++) { const p = a.clone().addScaledVector(dir, .7); dust.emit(p.x, .1, p.z, (R() - .5) * 4, R() * 1.6, (R() - .5) * 4, .5, 1.1); } const sd = new V3(-dir.z, 0, dir.x), n = fx.spikes.length; let up = 0;
      await tw(.22 + L * .12, t => { U.k.value = t; while (up < 10 && up / 10 < t * 1.02) { const s = fx.spikes[up], d = .75 + (L - 1.15) * up / 10; s.position.copy(a).addScaledVector(dir, d).addScaledVector(sd, (up & 1 ? 1 : -1) * (.12 + R() * .12)); s.position.y = -.02; s.rotation.set((R() - .5) * .5, R() * 6, (R() - .5) * .5); const h = .25 + .35 * up / 10; s.visible = L > 1.2; up++; tw(.12, k => s.scale.set(.8, Math.max(.01, h * k), .8), E.out); for (let i = 0; i < 5; i++) spark.emit(s.position.x, .1, s.position.z, (R() - .5) * 2, 2 + R() * 3, (R() - .5) * 2, .03, .7); } }, E.lin); if (!ok()) return;
      for (let i = 10; i < n; i++) { const s = fx.spikes[i], w = (i - 10) / 6 * TAU; s.position.set(b.x + Math.sin(w) * .2, -.02, b.z + Math.cos(w) * .2); s.rotation.set(Math.cos(w) * .35, w, -Math.sin(w) * .35); s.visible = true; tw(.13, k => s.scale.set(1.2, Math.max(.01, (1 + R() * .05 + (i % 3) * .18) * k), 1.2), E.out); }
      snd.thud(1); shatter(vic, dir, { power: 1.1, mode: 'up' }); slowmo(.18, .6); wait(1.1).then(() => { const h = fx.spikes.map(s => s.scale.y); U.a.value = 1; return tw(.8, t => { U.a.value = 1 - t; fx.spikes.forEach((s, i) => { s.scale.y = Math.max(.01, h[i] * (1 - t)); }); }, E.in); }).then(() => { C.visible = false; fx.spikes.forEach(s => { s.visible = false; }); });
      await wait(.35);
    },
    // 퀸: 떠올라 검을 치켜들고 번개를 세 번 내린 뒤, 회전 베기로 두 동강 낸다
    async 5({ m, vic, b, dir, yaw, q, ok }) {
      const st = b.clone().addScaledVector(dir, -1.15), L = m.g.position.distanceTo(st), a = m.g.position.clone(); tw(.3, t => { m.g.position.y = .28 * t; }); await tw(clamp(.35 + L * .1, .4, 1), t => { m.g.position.lerpVectors(a, st, t); m.g.position.y = .28; arcane.emit(m.g.position.x + (R() - .5) * .5, .1, m.g.position.z + (R() - .5) * .5, 0, .8, 0, .04, .7); }); if (!ok()) return;
      vic.u.uHotC.value.setRGB(.35, .3, 1.3); await armTo(m, -.12, .25 * q, E.out); const top = b.clone().setY(9.5);
      for (let n = 0; n < 3; n++) { if (!ok()) return; const tip = tipOf(m), hit = b.clone().add(new V3((R() - .5) * .2, vic.h * (1 - n * .12), (R() - .5) * .2)); snd.thunder(); if (!calm) shake = .06 + .03 * n; vic.u.uHeat.value = .5 + .5 * n; vic.u.uGlow.value = 2;
        await tw(.17, () => { const pts = fx.bolt(0, top.clone().add(new V3(n - 1, 0, 1 - n)), hit, .9, .028); fx.bolt(1, pts[6], pts[6].clone().add(new V3((R() - .5) * 2.4, -1.8, (R() - .5) * 2.4)), .4, .012); fx.bolt(2, tip, hit, .35, .014); fx.bolt(3, hit, b.clone().add(new V3((R() - .5) * 1.4, .02, (R() - .5) * 1.4)), .3, .01); W.flash.color.setRGB(.6, .7, 1); W.flash.position.copy(b).setY(1.6); W.flash.intensity = 38 * R(); for (let i = 0; i < 4; i++) arcane.emit(hit.x, hit.y, hit.z, (R() - .5) * 5, R() * 3, (R() - .5) * 5, .035, .6); }, E.lin); fx.noBolts(); W.flash.intensity = 0; await wait(.1 * q); }
      if (!ok()) return; await armTo(m, 1.35, .16, E.out); snd.swing(); fx.arc.position.copy(m.g.position).setY(1.12); fx.arc.rotation.set(-Math.PI / 2, 0, yaw - 2.2); fx.arc.scale.setScalar(.95); fx.arc.material.uniforms.c.value.setRGB(1.6, 2, 4.2); sweep(.42); let cut = false;
      await tw(.42, t => { m.g.rotation.y = yaw - 1.4 + (TAU + 1.4) * t; m.g.position.copy(st).addScaledVector(dir, .22 * Math.sin(t * Math.PI)).setY(.28); if (!cut && t > .42) { cut = true; shatter(vic, dir, { power: 1.15, mode: 'slice', cold: true }); slowmo(.2, .55); } }, E.io); m.g.rotation.y = yaw; if (!ok()) return; tw(.3, t => { m.g.position.y = .28 * (1 - t); });
    },
    // 킹: 대검에 불을 붙여 내리꽂으면 불기둥이 솟고, 상대는 숯이 되어 무너진다
    async 6({ m, vic, b, dir, yaw, q, ok }) {
      const st = b.clone().addScaledVector(dir, -1.02); await slide(m, st, .5); if (!ok()) return; snd.inferno(); const burn = () => { for (let i = 0; i < 5; i++) { const p = tipOf(m, 1.35 + R() * .7); spark.emit(p.x, p.y, p.z, (R() - .5) * .8, 1 + R() * 1.6, (R() - .5) * .8, .05 + R() * .05, .25 + R() * .35); } };
      await tw(.75 * q, t => { m.arm.rotation.x = -.95 * t; m.g.rotation.x = -.16 * t; m.u.uHeat.value = 1 + t; burn(); const p = tipOf(m); W.flash.color.setRGB(1, .45, .12); W.flash.position.copy(p); W.flash.intensity = 16 * t; }, E.out); await tw(.22 * q, burn, E.lin); if (!ok()) return; snd.swing();
      await tw(.17, t => { m.arm.rotation.x = -.95 + 2.6 * t; m.g.rotation.x = -.16 + .42 * t; m.g.position.copy(st).addScaledVector(dir, .1 * t); burn(); }, E.in); if (!ok()) return; if (!calm) shake = .22; snd.thud(1); vic.u.uHeat.value = 2.6; vic.u.uGlow.value = 0; const F = fx.fire.material.uniforms.uP; fx.pillar.position.copy(b); fx.pillar.visible = true; fx.rune.material.uniforms.c.value.setRGB(3, .7, .1); fx.rune.position.x = b.x; fx.rune.position.z = b.z; fx.rune.visible = true; fx.rune.material.uniforms.a.value = 1;
      await tw(.85 * q, t => { F.value = .6 * Math.min(1, t * 4); W.flash.position.copy(b).setY(1.3); W.flash.intensity = 26 + R() * 12; vic.g.rotation.z = Math.sin(t * 50) * .025; for (let i = 0; i < 3; i++) { const w = R() * TAU; spark.emit(b.x + Math.sin(w) * .35, R(), b.z + Math.cos(w) * .35, Math.cos(w) * 1.5, 4 + R() * 4, -Math.sin(w) * 1.5, .04, .9); } }, E.lin); if (!ok()) return;
      shatter(vic, dir, { power: .55, mode: 'burn' }); fade(fx.rune, .9); tw(1.1, t => { F.value = .6 * (1 - t); }).then(() => { fx.pillar.visible = false; }); await wait(.45);
    }
  };
  const fade = (o, d) => tw(d, t => { o.material.uniforms.a.value = 1 - t; }, E.lin).then(() => { o.visible = false; });
  const sweep = d => { const u = fx.arc.material.uniforms; u.a.value = 1; fx.arc.visible = true; tw(d, t => { u.k.value = 1.6 * t; u.a.value = 1 - Math.max(0, t - .6) * 2.5; }, E.lin).then(() => { fx.arc.visible = false; }); };
  async function capture(m, vic, dest, token) {
    const a = m.g.position.clone(), b = vic.g.position.clone(), dir = b.clone().sub(a).setY(0).normalize(), yaw = Math.atan2(dir.x, dir.z), q = opt.duel ? 1 : .6, ok = () => token === gen, L = a.distanceTo(b), gap = m.t === 3 ? Math.min(L, 2.8) : m.t === 4 ? Math.min(L, 2.5) : m.t === 2 ? L * .8 : 1;
    duelCam(b.clone().addScaledVector(dir, -gap), b, m.t > 4 || vic.t > 4, gap, m.t === 2 ? .7 : 0); heat(m, 1, .5 * q); await Promise.all([turn(m, yaw, .42 * q), turn(vic, yaw + Math.PI, .5 * q), opt.duel ? wait(.7) : 0]); if (!ok()) return;
    vic.u.uGlow.value = 1.5; await ATTACK[m.t]({ m, vic, a, b, dir, yaw, q, ok }); if (!ok()) return; await wait(opt.duel ? .45 : .15); if (!ok()) return;
    heat(m, 0, .8); await Promise.all([armTo(m, 0, .42 * q), leanTo(m, 0, .42 * q)]); if (!ok()) return; m.g.position.y = 0; await slide(m, dest, clamp(.2 + m.g.position.distanceTo(dest) * .28, .3, 1)); if (!ok()) return; endCine(); await turn(m, m.yaw, .35 * q);
  }
  async function play(m) {
    if (busy) return; busy = true; const token = gen, f = from(m), q = to(m), sp = spec(m), man = men.get(f), side = G.t, vs = sp === 2 ? q + (side ? 16 : -16) : q, vic = men.get(vs); pick(-1); checkSq = -1; sans.push(G.san(m)); hist.push(m); G.make(m); save();
    if (vic) men.delete(vs); men.delete(f); const dest = xz(q); hud(); paint();
    if (vic) { gone[side ^ 1].push(vic.t); men.set(q, man); await capture(man, vic, dest, token); }
    else { men.set(q, man); const L = man.g.position.distanceTo(dest); if (sp === 3) { const a = q > f ? q + 1 : q - 2, z = q > f ? q - 1 : q + 1, r = men.get(a); men.delete(a); men.set(z, r); await Promise.all([slide(man, dest, .8), wait(.25).then(() => slide(r, xz(z), .7, 1))]); } else if (man.t === 2) { const d = dest.clone().sub(man.g.position), y = Math.atan2(d.x, d.z); await turn(man, y, .25); await slide(man, dest, .6, 1.1); await turn(man, man.yaw, .25); } else await slide(man, dest, clamp(.3 + L * .11, .4, 1.1)); }
    if (token !== gen) return;
    if (promo(m)) { snd.bell(); for (let i = 0; i < 90; i++) { const a = R() * TAU; spark.emit(dest.x + Math.sin(a) * .3, R() * .3, dest.z + Math.cos(a) * .3, Math.sin(a) * .6, 3 + R() * 5, Math.cos(a) * .6, .03, 1.2); } W.flash.position.set(dest.x, 1.2, dest.z); W.flash.intensity = 60; man.kill(); const n = new Man(promo(m), side, q); men.set(q, n); n.u.uHeat.value = 1.5; heat(n, 0, 1.6); await tw(.5, t => { n.g.scale.setScalar(.4 + .6 * t); }, E.out); if (token !== gen) return; }
    const st = G.status(); if (G.inCheck()) { checkSq = G.k[G.t]; if (st !== 'mate') snd.bell(); }
    busy = false; if (st && st !== 'check') finish(st, token); else { hud(); paint(); next(); }
    if (vic && !(st && st !== 'check')) say(`${KO(side)} ${josa(man.t, '이', '가')} ${PHRASE[man.t]} ${KO(side ^ 1)} ${josa(vic.t, '을', '를')} 부쉈습니다`);
  }
  // 체크메이트: 체크를 건 말들이 함께 킹을 부수고, 나머지가 남은 적을 연달아 부순다
  async function finale(st, lose, k, token) {
    const ok = () => token === gen, ks = G.k[lose], b = k.g.position.clone(), g = new Chess(G.fen()); g.t = lose ^ 1; g.ep = -1; const by = st === 'mate' ? [...new Set(g.pseudo(true).filter(m => to(m) === ks).map(from))].map(q => men.get(q)).filter(Boolean) : []; men.delete(ks);
    if (by.length) {
      k.holds = by.length; const far = by.map(m => m.g.position.distanceTo(b)), gap = Math.min(2.8, Math.max(...far)), d0 = b.clone().sub(by[0].g.position).setY(0).normalize(); duelCam(b.clone().addScaledVector(d0, -gap), b, true, gap + (by.length - 1) * .8, by.some(m => m.t === 2) ? .7 : .2); snd.bell(); k.u.uGlow.value = 2.4; tw(1, t => { if (!calm) k.g.rotation.z = Math.sin(t * 80) * .012; });
      await Promise.all(by.map(async m => { const dir = b.clone().sub(m.g.position).setY(0).normalize(), yaw = Math.atan2(dir.x, dir.z); heat(m, 1.4, .6); await Promise.all([turn(m, yaw, .5), wait(opt.duel ? .9 : .5)]); if (by.length > 1 && m.t === 2) await wait(.9); if (!ok()) return; await ATTACK[m.t]({ m, vic: k, a: m.g.position.clone(), b, dir, yaw, q: opt.duel ? 1 : .7, ok }); if (ok()) { armTo(m, 0, .5); leanTo(m, 0, .5); } })); if (!ok()) return;
    } else {
      const p = b; snd.grind(1.7); await tw(1.9, t => { k.u.uHeat.value = 2.4 * t; k.u.uGlow.value = .5 + 2 * t; if (!calm) { k.g.rotation.z = Math.sin(t * 90) * .02 * t; k.g.rotation.x = .1 * t; } if (R() < .5) spark.emit(p.x + (R() - .5) * .4, R() * 2, p.z + (R() - .5) * .4, (R() - .5) * 2, R() * 3, (R() - .5) * 2, .025, .8); }, E.in); if (!ok()) return; slowmo(.18, 1.1); shatter(k, new V3(), { power: 1.2, mode: 'burst', ring: 7 });
    }
    k.holds = 1; shatter(k, new V3(0, 0, 1), { mode: 'burst', ring: 8 }); snd.crash(1.5); await wait(.9); if (!ok()) return; endCine(); await wait(.75); if (!ok()) return;
    const foes = [...men].filter(([, m]) => m.side === lose).sort((x, y) => x[1].g.position.distanceTo(b) - y[1].g.position.distanceTo(b)), us = [...men.values()].filter(m => m.side !== lose), jobs = new Map(us.map(m => [m, []])), at = new Map(us.map(m => [m, m.g.position.clone()]));
    for (const [q, v] of foes) { let best = null, bs = 1e9; for (const m of us) { const c = at.get(m).distanceTo(v.g.position) + jobs.get(m).length * 3.5 + (by.includes(m) ? 4 : 0) + (m.t === 6 ? 2 : 0); if (c < bs) { bs = c; best = m; } } jobs.get(best).push([q, v]); at.set(best, v.g.position.clone()); }
    let n = 0; const T0 = time.value, slot = () => { const w = n++ * .2 - (time.value - T0); return wait(Math.max(.01, w)); };
    for (const m of us) if (jobs.get(m).length) heat(m, 1, .4); if (foes.length) snd.fanfare();
    const rounds = Math.max(0, ...[...jobs.values()].map(j => j.length)), order = []; for (let i = 0; i < rounds; i++) for (const m of us) if (jobs.get(m)[i]) order.push([m, ...jobs.get(m)[i]]); const free = new Map();
    await Promise.all(order.map(([m, q, v]) => { const run = async () => { if (ok()) await blitz(m, q, v, ok); }, prev = free.get(m), p = Promise.all([slot(), prev]).then(run); free.set(m, p); return p; })); if (!ok()) return;
    await wait(.5); if (!ok()) return; for (const m of us) { m.g.position.y = 0; turn(m, m.yaw, .5); heat(m, .35, .8); tw(.7, t => { m.arm.rotation.x = -.3 * t; }); } if (!foes.length) snd.fanfare(); await wait(1.1);
  }
  // 마무리용 짧은 공격: 기물마다 방식은 유지하고 한 번에 끝냄
  async function blitz(m, q, v, ok) {
    const a = m.g.position.clone().setY(0), b = v.g.position.clone().setY(0), dir = b.clone().sub(a).normalize(), yaw = Math.atan2(dir.x, dir.z), dist = a.distanceTo(b); turn(m, yaw, .14); v.u.uHeat.value = 1.4; v.u.uGlow.value = 2; const S = [0, { mode: 'dir' }, { mode: 'crush', ring: 5.5 }, { mode: 'burst', cold: true }, { mode: 'up' }, { mode: 'slice', cold: true }, { mode: 'burn', power: .8 }][m.t];
    if (S.cold) v.u.uHotC.value.setRGB(.1, .4, 1.2); const hit = () => { men.delete(q); shatter(v, dir, S); if (!calm) shake = Math.min(.14, shake); };
    if (m.t === 3) { armTo(m, -.4, .14); await wait(.16); if (!ok()) return; snd.zap(); armTo(m, .8, .1); const p0 = tipOf(m), p1 = b.clone().setY(v.h * .5), p = new V3(); await tw(.2 + dist * .02, t => { p.lerpVectors(p0, p1, t); for (let i = 0; i < 5; i++) arcane.emit(p.x, p.y, p.z, R() - .5, R() - .5, R() - .5, .09, .4); }, E.lin); if (!ok()) return; hit(); await armTo(m, 0, .25); return; }
    if (m.t === 5) { armTo(m, -.2, .12); await wait(.12); if (!ok()) return; snd.thunder(); await tw(.13, () => { fx.bolt(0, b.clone().setY(9), b.clone().setY(v.h * .6), .9, .03); fx.bolt(1, tipOf(m), b.clone().setY(v.h * .7), .4, .015); }, E.lin); fx.noBolts(); if (!ok()) return; hit(); await armTo(m, 0, .25); return; }
    const H = .5 + dist * .22 + (m.t === 2 ? .7 : 0); armTo(m, -1, .22); await tw(.3 + dist * .035, t => { m.g.position.lerpVectors(a, b, t * .88); m.g.position.y = H * 4 * t * (1 - t); m.g.rotation.x = .35 * (t - .5); }, E.lin); if (!ok()) return; if (m.t === 6 || m.t === 4) snd.thud(1); snd.swing(); armTo(m, 1.7, .09, E.in); await wait(.06); if (!ok()) return; hit();
    if (m.t === 6) for (let i = 0; i < 40; i++) { const w = R() * TAU; spark.emit(b.x + Math.sin(w) * .3, R() * .5, b.z + Math.cos(w) * .3, Math.sin(w), 4 + R() * 5, Math.cos(w), .07, .9); } const p = m.g.position.clone(); await tw(.24, t => { m.g.position.lerpVectors(p, b, t); m.g.position.y = p.y * (1 - t); m.g.rotation.x = .17 * (1 - t); m.arm.rotation.x = 1.7 * (1 - t); });
  }
  async function finish(st, token, lose = G.t) {
    busy = true; result = st; hud(); paint(); const fell = st === 'mate' || st === 'resign';
    if (fell) {
      const k = men.get(G.k[lose]), p = k.g.position; await wait(.7); if (token !== gen) return; const c = cam.position.clone().sub(p).setY(0).normalize(); if (opt.duel && st === 'resign') { cine = { p0: cam.position.clone(), t0: ctl.target.clone(), p: p.clone().addScaledVector(c, cam.aspect < 1 ? 6.4 : 4.6).setY(3), T: p.clone().setY(.95), t: 0, d: 1.3 }; ctl.enabled = false; }
      for (const m of men.values()) if (m.side !== lose) heat(m, .5, 1);
      await finale(st, lose, k, token); if (token !== gen) return;
    } else await wait(.8);
    if (token !== gen) return; const T = { resign: `기권, ${KO(lose ^ 1)}의 승리`, mate: `체크메이트, ${KO(lose ^ 1)}의 승리`, stalemate: '스테일메이트, 무승부', material: '기물 부족, 무승부', fifty: '50수 규칙, 무승부', repeat: '같은 국면 3회 반복, 무승부' };
    $('endTitle').textContent = T[st]; $('endText').textContent = fell ? `${Math.ceil(hist.length / 2)}수 만에 ${KO(lose)}의 킹이 산산이 부서졌습니다.` : `${Math.ceil(hist.length / 2)}수까지 두었습니다.`; $('again').textContent = online() ? '한 판 더' : '다시 두기'; $('again').disabled = online() && seat() < 0; $('end').hidden = false; $('again').focus();
  }

  // ---- 상대
  let worker, wid = 0, wcb = null; const LV = [{ depth: 2, noise: 170 }, { ms: 500, depth: 5 }, { ms: 2200 }];
  try { worker = new Worker(new URL('engine.js', import.meta.url)); worker.onmessage = e => { if (wcb && e.data.id === wid) { const c = wcb; wcb = null; c(e.data.move); } }; worker.onerror = () => { worker = null; if (wcb) { const c = wcb; wcb = null; c(local()); } }; } catch { worker = null; }
  const local = () => { const g = new Chess(); for (const m of hist) g.make(m); return think(g, { ...LV[opt.level], ms: Math.min(LV[opt.level].ms || 800, 900) }).move; };
  const net = new Net({ change: () => netTick(), lost: c => { netSay(`방 연결이 끊겼습니다. 페이지를 새로 고침해 주십시오. (오류: ${c})`); } }), online = () => opt.foe === 'net' && !!net.rec, seat = () => !online() || net.role === 'watch' ? -1 : net.sideOf(net.rec.host);
  const human = () => online() ? G.t === seat() : opt.foe === 'two' || G.t === (opt.side === 'b' ? 1 : 0);
  async function next() { if (mode !== 'play' || result) return; if (human()) { if (opt.foe === 'two' && opt.flip && view !== G.t) { view = G.t; homeCam(1.4); } return; } if (online()) { netTick(); return; } thinking = true; hud(); const token = gen, id = ++wid; const [m] = await Promise.all([new Promise(r => { if (!worker) { setTimeout(() => r(local()), 60); return; } wcb = r; worker.postMessage({ id, moves: hist, opt: { ms: 1500, ...LV[opt.level] } }); }), new Promise(r => setTimeout(r, 450))]); if (token !== gen) return; thinking = false; play(m); }

  // ---- 입력
  const ray = new THREE.Raycaster(), mp = new THREE.Vector2(), tmp = new V3(), plane = new THREE.Plane(new V3(0, 1, 0), 0);
  function squares(e) { const r = cv.getBoundingClientRect(); mp.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(mp, cam); const o = ray.ray.origin, d = ray.ray.direction; let best = -1, bt = 1e9; for (const [s, m] of men) { const p = m.g.position, x = o.x - p.x, z = o.z - p.z, a = d.x * d.x + d.z * d.z, b = x * d.x + z * d.z, c = x * x + z * z - .1, D = b * b - a * c; if (D < 0) continue; for (const t of [(-b - Math.sqrt(D)) / a, (-b + Math.sqrt(D)) / a]) { const y = o.y + d.y * t; if (t > 0 && y > -.05 && y < m.h && t < bt) { bt = t; best = s; } } const tt = (m.h - o.y) / d.y; if (tt > 0 && tt < bt && Math.hypot(x + d.x * tt, z + d.z * tt) < .3) { bt = tt; best = s; } } let fl = -1; if (ray.ray.intersectPlane(plane, tmp)) { const f = Math.floor(tmp.x + 4), k = Math.floor(4 - tmp.z); if (f >= 0 && f < 8 && k >= 0 && k < 8) fl = f + k * 16; } return [best, fl]; }
  const can = () => mode === 'play' && !busy && !thinking && !result && $('promo').hidden && human();
  const resolve = c => { if (sel >= 0) for (const s of c) if (s >= 0 && legal.some(m => to(m) === s)) return s; for (const s of c) if (s >= 0 && G.b[s] && G.b[s] >> 3 === G.t) return s; return c[1] >= 0 ? c[1] : c[0]; };
  function pick(s) { const old = men.get(sel); if (old && s !== sel) { heat(old, 0, .25); old.up = 0; } sel = s; legal = s < 0 ? [] : G.legal().filter(m => from(m) === s); const m = men.get(s); if (m) { heat(m, .55, .25); m.up = 1; snd.tick(); } paint(); }
  function click(s) { if (!can() || s < 0) return; const c = legal.filter(m => to(m) === s); if (sel >= 0 && c.length) { if (c.length > 1) { ask(c); return; } play(c[0]); } else if (G.b[s] && G.b[s] >> 3 === G.t && s !== sel) pick(s); else pick(-1); }
  function ask(c) { $('promoRow').replaceChildren(...[5, 4, 3, 2].map(t => { const b = document.createElement('button'); b.innerHTML = `<i>${GLYPH[t]}\uFE0E</i>${NAMES[t]}`; b.onclick = () => { $('promo').hidden = true; play(c.find(m => promo(m) === t)); }; return b; })); $('promo').hidden = false; $('promoRow').firstChild.focus(); }
  let dn = null; cv.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY]; camTw = null; }); cv.addEventListener('pointerup', e => { if (dn && Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) < 9) click(resolve(squares(e))); dn = null; });
  cv.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const s = can() ? resolve(squares(e)) : -1; if (s !== hover) { hover = s; paint(); } cv.style.cursor = s >= 0 && (legal.some(m => to(m) === s) || (G.b[s] && G.b[s] >> 3 === G.t)) ? 'pointer' : 'grab'; }); cv.addEventListener('pointerleave', () => { hover = -1; paint(); });
  addEventListener('keydown', e => { if (mode !== 'play' || e.target.closest('button,input,dialog,.sheet')) return; const d = { ArrowUp: 16, ArrowDown: -16, ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); if (cursor < 0) cursor = view ? 100 : 20; else { const n = cursor + (view ? -d : d); if (!(n & 136)) cursor = n; } hover = cursor; paint(); say('abcdefgh'[cursor & 7] + ((cursor >> 4) + 1) + (G.b[cursor] ? ` ${KO(G.b[cursor] >> 3)} ${NAMES[G.b[cursor] & 7]}` : ''), true); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); click(cursor); } else if (e.key === 'Escape') pick(-1); });
  function paint() { mk.fill(0); const L = hist[hist.length - 1]; if (L) { mk[idx(from(L)) * 4] = 4; mk[idx(to(L)) * 4] = 4; } if (checkSq >= 0) mk[idx(checkSq) * 4] = 5; if (sel >= 0) mk[idx(sel) * 4] = 3; for (const m of legal) mk[idx(to(m)) * 4] = G.b[to(m)] || spec(m) === 2 ? 2 : 1; if (hover >= 0) mk[idx(hover) * 4 + 1] = 1; mt.needsUpdate = true; }

  // ---- 화면 글자
  let sayT; function say(t, quiet) { if (quiet) { $('live').textContent = t; return; } $('msg').textContent = t; clearTimeout(sayT); sayT = setTimeout(() => { $('msg').textContent = ''; }, 3600); }
  function hud() {
    const who = online() && seat() < 0 ? `관전 중, ${KO(G.t)} 차례` : opt.foe === 'two' ? `${KO(G.t)} 차례` : human() ? '당신의 차례' : thinking ? '상대가 수를 읽는 중' : '상대의 차례'; $('turn').textContent = result ? '대국 종료' : busy ? '돌이 움직입니다' : checkSq >= 0 ? `체크! ${who}` : who; $('turn').dataset.c = G.t; $('turn').classList.toggle('chk', checkSq >= 0 && !result && !busy);
    for (const c of [0, 1]) { const l = [...gone[c]].sort((a, b) => b - a); $('g' + c).textContent = l.map(t => GLYPH[t] + '\uFE0E').join(''); $('gl' + c).hidden = !l.length; }
    const rows = []; for (let i = 0; i < sans.length; i += 2) rows.push(`<li><b>${i / 2 + 1}</b><span>${sans[i]}</span><span>${sans[i + 1] || ''}</span></li>`); $('moves').innerHTML = rows.join('') || '<li class="none">아직 둔 수가 없습니다.</li>'; $('moves').scrollTop = 1e6;
    $('undo').disabled = !hist.length || busy && !result || (opt.foe === 'ai' && opt.side === 'b' && hist.length < 2);
  }
  const save = () => { if (online()) { if (seat() >= 0) { net.rec.m = encode(hist); net.push(); } return; } store.set('game', { moves: hist, foe: opt.foe, side: opt.side, level: opt.level }); };
  function reset(moves) { gen++; wcb = null; tweens = []; cine = null; slow = 1; fx.clear(); W.flash.intensity = 0; busy = thinking = false; result = ''; sel = -1; legal = []; checkSq = -1; hist = []; sans = []; G = new Chess(); for (const m of moves) { if (!G.legal().includes(m)) break; sans.push(G.san(m)); G.make(m); hist.push(m); } $('end').hidden = $('promo').hidden = true; sync(); if (G.inCheck()) checkSq = G.k[G.t]; }
  function begin(moves = []) { snd.start(); reset(moves); mode = 'play'; view = online() ? Math.max(0, seat()) : opt.foe === 'ai' && opt.side === 'b' ? 1 : 0; for (const [i, h] of [['undo', online()], ['resign', !online() || seat() < 0], ['netline', !online()]]) $(i).hidden = h; $('wait').hidden = true; document.body.dataset.mode = 'play'; ctl.enabled = true; homeCam(calm ? .01 : 2.4); save(); hud(); paint(); snd.thud(.7); const st = G.status(); if (st && st !== 'check') finish(st, gen); else next(); cv.focus(); }

  // ---- 온라인
  const WEB = !!window.wizRoom, LINK = WEB ? location.href.split('#')[0] : 'https://claude.ai/artifact/33vk5kSbFGmkEjEEnoqZCs'; let netG = -1, foeBy, foeName = '', foeSeen = 0;
  const netSay = t => { $('netMsg').textContent = t; $('netline').textContent = t; };
  function netTick() { // 상대 상태를 읽어 내 판에 반영. 움직이는 중이면 다음 차례에 처리
    const r = net.rec; if (!r || opt.foe !== 'net' || !$('waitCode').textContent) return; const role = net.role;
    if (role === 'wait') { $('waitText').textContent = Date.now() - net.since > 9000 ? '방장을 찾지 못했습니다. 숫자가 맞는지 확인하고, 방장에게 게임 화면을 켜 둔 채 기다려 달라고 하십시오. 방장이 돌아오면 자동으로 들어갑니다.' : '방장을 찾는 중입니다.'; if (WEB) $('waitText').textContent += ` (${window.wizRoom.via()})`; return; }
    if (role === 'host' && !r.opp) { $('waitText').textContent = '친구가 들어오면 바로 시작합니다.'; return; }
    const f = role === 'watch' ? net.peer(true) || net.peer(false) : net.foe, by = f?.by; if (f) foeSeen = Date.now(); if (by && by !== foeBy) { foeBy = by; net.name(by).then(n => { foeName = n; netTick(); }); }
    const nm = foeName || '상대'; $('netline').textContent = `방 ${r.code}, ` + (role === 'watch' ? '관전 중' : !net.live ? '내 연결이 끊겼습니다. 다시 잇는 중' : f ? `${nm} 접속 중` : Date.now() - foeSeen > 2500 ? `${nm} 연결 끊김, 돌아오길 기다리는 중` : `${nm}`);
    if (role === 'watch') { // 두 사람 중 더 긴 기보를 따라감
      const h = net.peer(true)?.presence, o = net.peer(false)?.presence, g = Math.max(h?.g | 0, o?.g | 0), c = [h, o].filter(p => p && (p.g | 0) === g).sort((a, b) => String(b.m).length - String(a.m).length)[0]; if (!c) return; if (netG !== g || mode !== 'play') { r.g = g; netG = g; begin(decode(c.m)); return; } if (!busy && !result) follow(decode(c.m)); if (!busy && !result) for (const [p, host] of [[h, true], [o, false]]) if (p?.x === g) finish('resign', gen, net.sideOf(host)); return; }
    if (netG !== r.g || mode !== 'play') { netG = r.g; let ms = decode(r.m); if (f && (f.presence.g | 0) === r.g) { const o = decode(f.presence.m); if (o.length > ms.length) ms = o; } delete r.fresh; begin(ms); return; }
    if (!f) return; const p = f.presence;
    if (r.n === r.g + 1 && (p.n === r.n || p.g === r.n)) { Object.assign(r, { g: r.n, m: '', x: -1 }); netG = r.g; begin(); return; }
    if (result) { if (p.n === r.g + 1 && r.n <= r.g) $('endText').textContent = `${nm} 님이 한 판 더 두자고 합니다.`; return; }
    if (busy || (p.g | 0) !== r.g) return; follow(decode(p.m)); if (!busy) { if (p.x === r.g) finish('resign', gen, seat() ^ 1); else if (r.x === r.g) finish('resign', gen, seat()); }
  }
  function follow(ms) { const same = Math.min(ms.length, hist.length); for (let i = 0; i < same; i++) if (ms[i] !== hist[i]) { if (seat() < 0 || !net.rec.host) begin(ms); return; } const d = ms.length - hist.length; if (d === 1 && (seat() < 0 || G.t !== seat())) play(ms[ms.length - 1]); else if (d > 1 && seat() < 0) begin(ms); }
  const WHY = { timeout: '서버가 20초 동안 응답하지 않았습니다.', not_connected: '실시간 연결이 열리지 않았습니다.' };
  let lastTry = null, tries = 0;
  async function enter(f, host) { // 누르자마자 창을 띄우고, 실패하면 이유를 그 자리에 보여줌
    snd.start(); lastTry = () => enter(f, host); const my = ++tries; opt.foe = 'net'; netG = -1; foeBy = null; foeName = ''; seg(); netSay(''); $('wait').hidden = false; $('waitCode').textContent = ''; $('waitTitle').textContent = host ? '방을 만드는 중' : '방에 들어가는 중'; $('waitText').textContent = '서버에 연결하고 있습니다. 최대 20초쯤 걸릴 수 있습니다.'; for (const i of ['copyLink', 'copyCode', 'retry']) $(i).hidden = true;
    try { await f(); if (my !== tries) return; $('waitCode').textContent = net.rec.code; $('waitTitle').textContent = net.rec.host ? '방을 만들었습니다' : '방에 들어가는 중'; $('copyLink').hidden = $('copyCode').hidden = !net.rec.host; netTick(); }
    catch (e) { if (my !== tries || e?.code === 'cancelled') return; const c = e?.code || 'unknown'; $('waitTitle').textContent = '온라인에 연결하지 못했습니다'; $('waitText').textContent = WEB ? `${WHY[c] || '연결 서버에 닿지 못했습니다.'} 회사나 학교 와이파이라면 막혔을 수 있으니 휴대폰 데이터로 바꿔 다시 시도해 주십시오. (오류: ${c})` : `${WHY[c] || '지금 접속한 방식으로는 온라인 방을 쓸 수 없습니다.'} 공개 링크로 들어오면 온라인 방이 연결되지 않습니다. Claude에 로그인한 뒤, 게임 주인에게 이메일로 초대받은 계정으로 열어 주십시오. (오류: ${c})`; $('retry').hidden = false; }
  }
  $('retry').onclick = () => { if (net.lobby) lastTry?.(); else location.reload(); };
  $('mkRoom').onclick = () => enter(() => net.create(opt.side === 'r' ? (R() < .5 ? 'w' : 'b') : opt.side), true); $('goRoom').onclick = () => { const c = cleanCode($('code').value); if (c.length !== 6) { netSay('방 코드는 숫자 6자리입니다.'); return; } enter(() => net.join(c)); }; $('code').onkeydown = e => { if (e.key === 'Enter') $('goRoom').click(); };
  const copy = (b, t) => { navigator.clipboard.writeText(t()).then(() => { const o = b.dataset.t ||= b.textContent; b.textContent = '복사했습니다'; setTimeout(() => { b.textContent = o; }, 1600); }, () => { $('waitText').textContent = '복사하지 못했습니다. 직접 옮겨 주십시오: ' + t(); }); }; $('copyLink').onclick = e => copy(e.currentTarget, () => `${LINK}#room-${net.rec.code}`); $('copyCode').onclick = e => copy(e.currentTarget, () => net.rec.code); $('leaveRoom').onclick = () => { tries++; net.leave(); $('wait').hidden = true; netSay(''); };
  let sure = 0; $('resign').onclick = () => { if (busy || result) return; if (Date.now() - sure > 3000) { sure = Date.now(); $('resign').textContent = '정말 기권'; setTimeout(() => { $('resign').textContent = '기권'; }, 3000); return; } sure = 0; $('resign').textContent = '기권'; net.rec.x = net.rec.g; net.push(); finish('resign', gen, seat()); };
  setInterval(() => { if (net.rec) net.sync(); }, 500);
  const hashRoom = () => { const c = /^#room-([0-9]{6})$/i.exec(location.hash)?.[1]; if (c && net.rec?.code !== c.toLowerCase()) enter(() => net.join(c.toLowerCase())); return !!c; }; addEventListener('hashchange', hashRoom);
  function menu() { if (net.rec) net.leave(); $('wait').hidden = true; netSay(''); fx.clear(); gen++; wcb = null; busy = thinking = false; mode = 'menu'; document.body.dataset.mode = 'menu'; $('end').hidden = true; const s = store.get('game'); $('resume').hidden = !(s && s.moves.length) || opt.foe === 'net'; if (s) $('resume').textContent = `이어하기 (${Math.ceil(s.moves.length / 2)}수째)`; pick(-1); }
  const seg = () => { for (const b of document.querySelectorAll('[data-k]')) b.setAttribute('aria-pressed', String(opt[b.dataset.k]) === b.dataset.v); $('aiOnly').hidden = opt.foe === 'two'; $('lvBox').hidden = opt.foe !== 'ai'; $('netBox').hidden = opt.foe !== 'net'; if (mode === 'menu') { const g = store.get('game'); $('resume').hidden = !g?.moves?.length || opt.foe === 'net'; } $('start').hidden = opt.foe === 'net'; $('flipRow').hidden = opt.foe !== 'two'; $('duel').textContent = opt.duel ? '결투 시점 켜짐' : '결투 시점 꺼짐'; $('mute').textContent = opt.mute ? '소리 꺼짐' : '소리 켜짐'; for (const [i, v] of [['duel', opt.duel], ['mute', !opt.mute], ['hq', opt.hq]]) $(i).setAttribute('aria-pressed', v); store.set('opt', opt); };
  for (const b of document.querySelectorAll('[data-k]')) b.onclick = () => { const v = b.dataset.v; opt[b.dataset.k] = b.dataset.k === 'level' ? +v : v === 'true' ? true : v === 'false' ? false : v; seg(); };
  $('start').onclick = () => { if (opt.side === 'r') { opt.side = R() < .5 ? 'w' : 'b'; } begin(); seg(); };
  $('resume').onclick = () => { const s = store.get('game'); Object.assign(opt, { foe: s.foe, side: s.side, level: s.level }); seg(); begin(s.moves); };
  $('again').onclick = () => { if (online()) { net.rec.n = net.rec.g + 1; net.push(); $('again').disabled = true; $('endText').textContent = '상대의 대답을 기다리는 중입니다.'; netTick(); } else begin(); }; $('toMenu').onclick = $('menuBtn').onclick = () => { if (result && !online()) store.set('game', null); menu(); }; $('look').onclick = () => { $('end').hidden = true; };
  $('undo').onclick = () => { const n = opt.foe === 'ai' ? (human() && !thinking ? 2 : 1) : 1; begin2(hist.slice(0, Math.max(0, hist.length - n))); }; function begin2(m) { reset(m); ctl.enabled = true; save(); hud(); paint(); homeCam(.6); next(); }
  $('cam').onclick = () => { home.top = !home.top; $('cam').textContent = home.top ? '비스듬히 보기' : '위에서 보기'; homeCam(); }; $('logBtn').onclick = () => { const h = $('log').hidden = !$('log').hidden; $('logBtn').setAttribute('aria-expanded', !h); };
  $('setBtn').onclick = () => { const h = $('set').hidden = !$('set').hidden; $('setBtn').setAttribute('aria-expanded', !h); };
  $('duel').onclick = () => { opt.duel = !opt.duel; seg(); }; $('mute').onclick = () => { opt.mute = !opt.mute; snd.mute(opt.mute); seg(); }; $('hq').onclick = () => { opt.hq = !opt.hq; auto = false; res = 1; quality(); seg(); };

  // ---- 매 프레임
  let last = performance.now(), auto = true, fa = 0, fn = 0, menuA = .5, held = false;
  function frame(now) {
    requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; const rd = Math.min(raw, .1);
    if (raw < .5) { fa += raw; fn++; } if (fa > 2.5) { const fps = fn / fa; fa = fn = 0; if (auto && fps < 26 && res > .55) { if (W.reflect?.visible) W.reflect.visible = false; else res = Math.max(.55, res * .8); size(); } } // 느리면 스스로 화질을 낮춤
    if (held) return; update(rd); draw(rd);
  }
  function update(rd) {
    if (slowT > 0 && (slowT -= rd) <= 0) slow = 1; const dt = rd * slow; time.value += dt;
    const T = tweens; tweens = []; for (const t of T) { t.t += dt; const k = Math.min(1, t.t / t.d); t.f(t.e(k)); if (k < 1) tweens.push(t); else t.r(); }
    for (const [s, m] of men) { const g = m.up || 0; m.lift += (g - m.lift) * Math.min(1, dt * 9); if (m.lift > .002 && !busy) m.g.position.y = m.lift * (.07 + .02 * Math.sin(time.value * 3)); else if (!busy && m.g.position.y) m.g.position.y = 0; }
    physics(dt); dust.update(dt); spark.update(dt); arcane.update(dt); fx.face(cam); W.update(time.value); W.candles.visible = cam.position.y < 5.2; W.flash.intensity *= Math.exp(-dt * 5); fin.uniforms.uHit.value *= Math.exp(-rd * 6); fin.uniforms.uFade.value = Math.min(1, fin.uniforms.uFade.value + rd * .9);
    if (mode === 'menu') { menuA += calm ? 0 : rd * .05; const p = cam.aspect < 1, d = p ? 13 : 9.6; cam.position.set(Math.sin(menuA) * d, p ? 4.6 : 3.1, Math.cos(menuA) * d); look.set(0, p ? -1.2 : .9, 0); if (!p) { look.x = -Math.cos(menuA) * 2.2; look.z = Math.sin(menuA) * 2.2; } cam.lookAt(look); ctl.target.set(0, .2, 0); }
    else if (cine) { cine.t = Math.min(1, cine.t + rd / cine.d); const k = E.io(cine.t); cam.position.lerpVectors(cine.p0, cine.p, k); look.lerpVectors(cine.t0, cine.T, k); cam.lookAt(look); }
    else if (camTw) { camTw.t += rd; const k = Math.min(1, camTw.t / camTw.d); camTw.f(E.io(k)); cam.lookAt(ctl.target); if (k >= 1) { camTw = null; ctl.enabled = true; } }
    else ctl.update();
  }
  function draw(rd) {
    const sx = shake > .002; if (sx) { v1.copy(cam.position); cam.position.x += (R() - .5) * shake; cam.position.y += (R() - .5) * shake; cam.position.z += (R() - .5) * shake; shake *= Math.exp(-rd * 6); } comp.render(rd); if (sx) cam.position.copy(v1);
  }
  snd.mute(opt.mute); seg(); quality(); sync(); paint(); hud(); menu(); progress(1, ''); renderer.compile(scene, cam); document.body.classList.add('ready'); requestAnimationFrame(t => { last = t; frame(t); });
  const hot = window.claude?.hot; hot?.snapshot?.(() => ({ playing: mode === 'play', moves: hist, opt })); const back = d => { if (d?.playing && mode === 'menu' && d.opt?.foe !== 'net') { Object.assign(opt, d.opt); seg(); begin(d.moves); } }; hot?.ready ? hot.ready(back) : back(hot?.data);
  const mine = Net.saved(); if (mine) enter(() => net.enter(mine), mine.host); else hashRoom();
  window.wizardChess = { finish: () => finish(G.status(), gen), net, encode, decode, begin, menu, click, opt, seg, get state() { return { busy, thinking, mode, result, fen: G.fen(), n: hist.length, debris: debris.length, time: time.value, tris: renderer.info.render.triangles }; }, cam, ctl, async step(s) { held = true; for (let t = 0; t < s; t += 1 / 60) { update(1 / 60); await null; await null; await null; if (!(t * 60 % 20 | 0)) await pause(); } draw(0); }, play: s => play(G.legal().find(m => uci(m) === s)), load: f => { reset([]); G = new Chess(f); sync(); hud(); paint(); } };
}
boot().catch(e => { console.error(e); progress(0, '게임을 불러오지 못했습니다. 새로 고침해 주십시오. (' + e.message + ')'); });
