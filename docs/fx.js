// 기물별 공격에 쓰는 특수효과: 번개, 마법 구체, 균열과 돌기둥, 불기둥, 검광
import * as THREE from 'three';
import { time, makeFlames, envMaterial } from './world.js?v=a5f5ddd9';
const R = Math.random, V3 = THREE.Vector3, UP = new V3(0, 1, 0);
const glow = (c, extra = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, ...extra });
const shader = (N, frag, u = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uN: { value: N }, uT: time, k: { value: 0 }, a: { value: 1 }, ...u }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform sampler2D uN; uniform float uT,k,a; varying vec2 vU;' + frag });
export class FX {
  constructor(scene, N) {
    const add = m => { m.visible = false; m.frustumCulled = false; m.renderOrder = 8; scene.add(m); return m; };
    this.bolts = Array.from({ length: 5 }, () => add(new THREE.Mesh(new THREE.BufferGeometry(), glow([2.2, 2.6, 5]))));
    this.orb = add(new THREE.Group()); this.orb.add(new THREE.Mesh(new THREE.SphereGeometry(.075, 20, 14), glow([2.5, 4.5, 6])));
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shader(N, 'void main(){ vec2 p=vU-.5; float r=length(p)*2.,t=atan(p.y,p.x); float n=texture2D(uN,vec2(t*.32+uT*.3,r*.5-uT*.5)).a; float f=pow(max(0.,1.-r),2.2)*(.5+n*1.3)+smoothstep(.05,0.,abs(r-.62-.06*sin(uT*9.)))*.35*step(.5,fract(t*1.91+uT*.8)); gl_FragColor=vec4(vec3(.35,1.3,2.6)*f*a,1.); }')); this.orb.add(this.halo);
    this.rune = add(new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), shader(N, 'uniform vec3 c; void main(){ vec2 p=vU-.5; float r=length(p)*2.,t=atan(p.y,p.x)+uT*1.2; float f=smoothstep(.03,0.,abs(r-.92))+smoothstep(.02,0.,abs(r-.66)); f+=smoothstep(.72,.74,r)*smoothstep(.88,.86,r)*step(.35,fract(t*3.82))*step(.4,fract(sin(floor(t*3.82)*7.)*43.7)+.3); vec2 q=mat2(cos(-uT),sin(-uT),-sin(-uT),cos(-uT))*p; for(int i=0;i<3;i++){ float g=float(i)*2.0944; f+=smoothstep(.012,0.,abs(dot(q,vec2(cos(g),sin(g)))-.165))*step(r,.66); } gl_FragColor=vec4(c*(f+.12*smoothstep(1.,.2,r))*step(r,.96)*a,1.); }', { c: { value: new THREE.Color(.4, 1.4, 2.6) } }))); this.rune.position.y = .03;
    this.crack = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5), shader(N, 'uniform float len; void main(){ float d=1.-vU.y; float y=d*len; float w=(texture2D(uN,vec2(y*.23,.31)).a-.5)*.75+(texture2D(uN,vec2(y*.9,.7)).a-.5)*.25; float x=abs(vU.x-.5+w*.55); float br=abs(vU.x-.5+w*.55+(fract(y*1.7)-.5)*.5*sign(sin(y*5.3)))+.02; float on=smoothstep(k+.01,k-.03,d); float f=smoothstep(.055,.0,x)*2.2+smoothstep(.2,0.,x)*.4+smoothstep(.022,0.,br)*smoothstep(.45,.1,x)*1.2; gl_FragColor=vec4(vec3(2.6,.55,.05)*f*on*a*(.8+.2*sin(uT*20.+y*4.)),1.); }', { len: { value: 1 } }))); this.crack.position.y = .02;
    const sg = new THREE.ConeGeometry(.13, 1, 5, 3).translate(0, .5, 0), p = sg.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.sin(p.getY(i) * 7) * .025); sg.computeVertexNormals(); const sm = envMaterial(N, 0x6a5548, { scale: .6, lava: 5 }); this.spikes = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(sg, sm); m.castShadow = true; m.visible = false; scene.add(m); return m; });
    this.pillar = add(new THREE.Group()); this.pillar.add(this.fire = makeFlames(N, Array.from({ length: 11 }, (_, i) => { const a = i / 11 * 6.28, r = i ? .1 + R() * .25 : 0; return [Math.sin(a) * r, 0, Math.cos(a) * r, .8 + R() * .5, 2 + R() * 1.5]; }), 0));
    this.arc = add(new THREE.Mesh(new THREE.RingGeometry(.45, 1.5, 48, 1, 0, Math.PI * 2), shader(N, 'uniform vec3 c; void main(){ vec2 p=(vU-.5)*2.; float r=length(p),t=atan(p.y,p.x)/6.2832+.5; float s=k*.62; float tail=smoothstep(s-.34,s,t)*step(t,s); float f=tail*smoothstep(.55,.93,r)*smoothstep(1.,.95,r); gl_FragColor=vec4(c*f*a*(.7+.6*texture2D(uN,vec2(t*3.,r)).a),1.); }', { c: { value: new THREE.Color(1.6, 2, 4) } })));
  }
  bolt(i, a, b, rough = .28, w = .022) { // 들쭉날쭉한 번개 한 줄기
    const m = this.bolts[i], n = 14, d = b.clone().sub(a), pts = []; for (let j = 0; j <= n; j++) { const t = j / n, e = Math.sin(t * Math.PI) ** .5 * rough; pts.push(a.clone().addScaledVector(d, t).add(new V3((R() - .5) * e, (R() - .5) * e * .5, (R() - .5) * e))); }
    const path = new THREE.CurvePath(); for (let j = 0; j < n; j++) path.add(new THREE.LineCurve3(pts[j], pts[j + 1])); m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(path, n * 2, w, 5); m.visible = true; return pts;
  }
  noBolts() { for (const b of this.bolts) b.visible = false; }
  aim(m, from, dir) { m.position.x = from.x; m.position.z = from.z; m.rotation.y = Math.atan2(dir.x, dir.z); }
  face(cam) { if (this.orb.visible) this.halo.quaternion.copy(cam.quaternion); }
  clear() { this.noBolts(); for (const m of [this.orb, this.rune, this.crack, this.pillar, this.arc, ...this.spikes]) m.visible = false; }
}
