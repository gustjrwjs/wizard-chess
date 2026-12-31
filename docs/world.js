// 무대: 용암 위 지하 대전당, 돌 재질, 불꽃, 불씨, 먼지
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
export const time = { value: 0 };
const TAU = Math.PI * 2, R = Math.random, LAVA_Y = -3.4;

// 이음매 없는 잡음 텍스처: r=굵은 얼룩 g=잔결 b=균열 a=불꽃용
export function noiseTex(n = 512) {
  const out = new Uint8Array(n * n * 4), h = (x, y, s) => { let v = Math.imul(x * 374761393 + y * 668265263 + s * 2147483629 | 0, 1274126177); v ^= v >>> 13; v = Math.imul(v, 1103515245); return ((v ^ v >>> 16) >>> 0) / 4294967296; };
  const vn = (u, v, p, s) => { const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const g = (q, w) => h((q + p) % p, (w + p) % p, s); return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  const fbm = (u, v, p, s, o) => { let r = 0, w = .5, t = 0; for (let i = 0; i < o; i++) { r += vn(u, v, p, s + i) * w; t += w; w *= .5; p *= 2; } return r / t; };
  const crack = (u, v, p, s) => { u += (fbm(u, v, 8, 91, 3) - .5) * .09; v += (fbm(u, v, 8, 57, 3) - .5) * .09; const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let w = -1; w < 2; w++) { const I = (i + q + p) % p, J = (j + w + p) % p, d = Math.hypot(i + q + h(I, J, s) - x, j + w + h(I, J, s + 5) - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, i = (x + y * n) * 4; out[i] = fbm(u, v, 4, 1, 5) * 255; out[i + 1] = fbm(u, v, 32, 20, 4) * 255; out[i + 2] = Math.min(1, crack(u, v, 7, 40) * 2.2) * 255; out[i + 3] = fbm(u, v, 8, 70, 4) * 255; }
  const t = new THREE.DataTexture(out, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const TRI = `uniform sampler2D uN; uniform float uT; varying vec3 vP; varying vec3 vO;
vec4 tri(vec3 p, vec3 n){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(uN,p.zy)*w.x+texture2D(uN,p.xz)*w.y+texture2D(uN,p.xy)*w.z; }
vec3 bumpN(vec3 vp, vec3 n, float h, float fd){ vec3 sx=dFdx(vp), sy=dFdy(vp); vec3 a=cross(sy,n), b=cross(n,sx); float det=dot(sx,a)*fd; vec3 g=sign(det)*(dFdx(h)*a+dFdy(h)*b); return normalize(abs(det)*n-g); }`;

// 기물 돌. aux = (차폐, 모서리 마모, 부서진 속살)
export function pieceMaterial(N, black, eye) {
  const m = new THREE.MeshStandardMaterial({ color: black ? 0x2b2826 : 0xcfc3ad, roughness: black ? .42 : .62, metalness: 0, envMapIntensity: black ? 1.1 : .55 });
  m.userData.u = { uN: { value: N }, uT: time, uEye: { value: eye }, uEyeC: { value: new THREE.Color(black ? 0xff3a08 : 0x6fc4ff) }, uGlow: { value: .55 }, uHeat: { value: 0 }, uHot: { value: 0 }, uBlack: { value: black ? 1 : 0 }, uGone: { value: 0 }, uHotC: { value: new THREE.Color(1, .115, .008) } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aux; varying vec3 vP; varying vec3 vO; varying vec3 vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vO=normal; vA=aux;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + TRI + 'varying vec3 vA; uniform vec3 uEye,uEyeC,uHotC; uniform float uGlow,uHeat,uHot,uBlack,uGone; float cr_,gr_;')
      .replace('#include <color_fragment>', `vec3 on=normalize(vO); vec4 t1=tri(vP*.9+.37,on), t2=tri(vP*3.1,on); cr_=smoothstep(.0,.13,t1.b); gr_=t2.g;
        if(uGone>0. && t2.a < uGone*1.1) discard;
        float vein=smoothstep(.46,.5,t1.r)*smoothstep(.55,.5,t1.r);
        diffuseColor.rgb*=mix(.62,1.28,t1.r)*mix(.82,1.12,gr_)*mix(.45,1.,cr_);
        diffuseColor.rgb=mix(diffuseColor.rgb, uBlack>.5?vec3(.30,.24,.19):vec3(.36,.30,.25), vein*.4);
        diffuseColor.rgb*=1.+vA.y*(uBlack>.5?1.3:.28); diffuseColor.rgb*=mix(1.,.72,smoothstep(.5,.05,vP.y));
        diffuseColor.rgb=mix(diffuseColor.rgb, diffuseColor.rgb*(uBlack>.5?1.9:.8), vA.z); diffuseColor.rgb*=mix(.28,1.,vA.x);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness*mix(.75,1.3,gr_)+vA.z*.3,.05,1.);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n{ vec3 dn_=max(abs(dFdx(normal)),abs(dFdy(normal))); material.roughness=min(1.,material.roughness+min(.55,max(max(dn_.x,dn_.y),dn_.z)*.75)); }')
      .replace('#include <normal_fragment_maps>', `float h_=(t1.r*.02+gr_*.002+cr_*.007+t2.r*.005)*(1.+vA.z*1.6); normal=bumpN(-vViewPosition,normal,h_,faceDirection);`)
      .replace('#include <emissivemap_fragment>', `{ vec3 q=vec3(abs(vP.x),vP.yz); float e=smoothstep(.034,.008,length((q-uEye)*vec3(1.,1.4,.7))); totalEmissiveRadiance+=uEyeC*e*uGlow*(uBlack>.5?7.:4.);
        float c=1.-smoothstep(.0,.16,t1.b+t2.b*.05); float pulse=.75+.25*sin(uT*5.+vP.y*9.); totalEmissiveRadiance+=vec3(1.,.27,.03)*c*uHeat*pulse*3.2;
        totalEmissiveRadiance+=uHotC*vA.z*uHot*(.12+3.4*pow(t2.a,3.)+c*1.6)*1.7; if(uGone>0.) totalEmissiveRadiance+=vec3(1.,.3,.04)*smoothstep(.09,.0,t2.a-uGone*1.1)*6.; }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vA.x; reflectedLight.indirectSpecular*=vA.x*vA.x; reflectedLight.directSpecular*=mix(.4,1.,vA.x);');
  };
  m.customProgramCacheKey = () => 'piece'; return m;
}
// 전당의 돌: 월드 좌표 무늬 + 아래에서 올라오는 용암빛
export function envMaterial(N, color, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? .9, envMapIntensity: o.env ?? .4 }), sc = (o.scale ?? .22).toFixed(3), mode = o.mode || 0;
  m.onBeforeCompile = s => {
    s.uniforms.uN = { value: N }; s.uniforms.uT = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vO; varying vec3 vC;' + (mode === 1 ? 'attribute vec3 tint;' : '')).replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp_=vec4(position,1.); mat3 nm_=mat3(modelMatrix);
      #ifdef USE_INSTANCING
      wp_=instanceMatrix*wp_; nm_=nm_*mat3(instanceMatrix);
      #endif
      vP=(modelMatrix*wp_).xyz; vO=normalize(nm_*normal); vC=${mode === 1 ? 'tint' : 'vec3(1.)'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + TRI + 'varying vec3 vC; float g_;')
      .replace('#include <color_fragment>', `vec3 on=normalize(vO); vec3 pp=vP*${sc}${mode === 1 ? '+vC.yzx*7.' : ''}; vec4 t1=tri(pp,on), t2=tri(pp*4.3,on); g_=t2.g; float cr=smoothstep(.0,.1,t1.b);
        ${mode === 1 ? `float v1=smoothstep(.06,.0,abs(t1.r-.5)), v2=smoothstep(.035,.0,abs(t1.a-.52)); bool dk=vC.x<.5; diffuseColor.rgb=dk?vec3(.022,.019,.02)*(.7+t1.r):vec3(.58,.5,.39)*(.62+.6*t1.r); diffuseColor.rgb=mix(diffuseColor.rgb,dk?vec3(.25,.16,.1):vec3(.28,.22,.17),v1*.35+v2*.35); diffuseColor.rgb*=mix(.35,1.,cr)*(.85+.3*g_);`
          : `diffuseColor.rgb*=mix(.5,1.4,t1.r)*mix(.7,1.2,g_)*mix(.35,1.,cr);`}`)
      .replace('#include <roughnessmap_fragment>', mode === 1 ? 'float roughnessFactor=clamp((vC.x<.5?.2:.34)+t1.r*.22+(1.-cr)*.4,.05,1.);' : 'float roughnessFactor=roughness;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n{ vec3 dn_=max(abs(dFdx(normal)),abs(dFdy(normal))); material.roughness=min(1.,material.roughness+min(.55,max(max(dn_.x,dn_.y),dn_.z)*.75)); }')
      .replace('#include <normal_fragment_maps>', `normal=bumpN(-vViewPosition,normal,(t1.r*${mode === 1 ? '.01' : '.5'}+g_*${mode === 1 ? '.0011' : '.028'}+cr*${mode === 1 ? '.012' : '.14'}),faceDirection);`)
      .replace('#include <emissivemap_fragment>', `{ float y=vP.y-(${LAVA_Y.toFixed(1)}); float f=exp(-max(y,0.)*${mode === 1 ? '9.' : '.33'}); float fl=.8+.2*sin(uT*1.7+vP.x*.7+vP.z*.5); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.27,.05)*f*fl*(.75-on.y*.6)*${(o.lava ?? 7).toFixed(1)}; ${mode === 2 ? `float c=1.-smoothstep(.0,.09,t1.b); totalEmissiveRadiance+=vec3(1.,.22,.02)*c*exp(-max(y-.2,0.)*.9)*3.*fl;` : ''} }`);
  };
  m.customProgramCacheKey = () => 'env' + mode + sc + (o.lava ?? 7); return m;
}
const NOI = `uniform sampler2D uN; uniform float uT;`;
export const makeFlames = (N, list, op = 1) => { // list: [x,y,z,너비,높이]
  const q = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, .5, 0), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(l => [l[0], l[1], l[2], R() * 40])), 4)); g.setAttribute('sz', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(l => [l[3], l[4]])), 2)); g.instanceCount = list.length;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uN: { value: N }, uT: time, uP: { value: op } },
    vertexShader: `attribute vec4 at; attribute vec2 sz; varying vec2 vU; varying float vS; varying float vN; void main(){ vU=uv; vS=at.w; vN=smoothstep(3.,8.,distance(cameraPosition,(modelMatrix*vec4(at.xyz,1.)).xyz)); vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); vec3 p=(modelMatrix*vec4(at.xyz,1.)).xyz+r*position.x*sz.x+normalize(vec3(0.,1.,0.)+.55*vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]))*position.y*sz.y; p+=normalize(cameraPosition-p)*sz.x*.45; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: NOI + `uniform float uP; varying vec2 vU; varying float vS; varying float vN; void main(){ vec2 u=vU; float t=uT*.62+vS; float n=texture2D(uN,vec2(u.x*.22+vS*.37,u.y*.2-t*.36)).a; float n2=texture2D(uN,vec2(u.x*.5+vS*.71,u.y*.42-t*.8)).a; float w=(n-.5)*1.1*u.y+(n2-.5)*.35*u.y; float x=abs(u.x-.5+w*.55)*2.; float body=1.-smoothstep(.0,.85*pow(1.-u.y,.62)*(.55+.9*smoothstep(0.,.22,u.y))+.03,x); float cut=smoothstep(.12,.62,body+(n2-.5)*1.-u.y*.42+.12); float f=body*cut*smoothstep(1.,.72,u.y)*smoothstep(0.,.05,u.y);
      f*=smoothstep(.3,.62,n2+body*.42); vec3 c=mix(vec3(.6,.045,.003),vec3(1.15,.27,.025),smoothstep(.1,.55,f)); c=mix(c,vec3(1.75,.82,.2),smoothstep(.55,1.,f*(1.12-u.y*.7))); gl_FragColor=vec4(c*f*uP*mix(.12,1.,vN),1.); }` });
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 5; return me;
};
export function makeWorld(scene, N, Q) {
  const W = { fires: [] };
  scene.fog = new THREE.FogExp2(0x180704, .017); scene.background = new THREE.Color(0x0b0302);
  // 용암 호수
  const lava = new THREE.Mesh(new THREE.PlaneGeometry(130, 130).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uN: { value: N }, uT: time }, vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: NOI + `varying vec3 vW; void main(){ vec2 p=vW.xz*.045; float t=uT*.012; vec2 f=vec2(texture2D(uN,p*.6+t).a,texture2D(uN,p*.6-t+.4).a)-.5; vec4 a=texture2D(uN,p+f*.26+vec2(t,.3*t)), b=texture2D(uN,p*2.3-f*.35-vec2(.6*t,t)); float crust=smoothstep(.05,.55,a.b*.7+b.b*.3)*smoothstep(.34,.62,a.r*.65+b.r*.45); float heat=pow(1.-crust,1.6); float pu=.8+.2*sin(uT*.9+a.r*12.);
      vec3 c=mix(vec3(.035,.012,.008),vec3(.75,.075,.006),smoothstep(.04,.45,heat)); c=mix(c,vec3(1.9,.46,.045),smoothstep(.42,.8,heat*pu)); c=mix(c,vec3(2.7,1.35,.3),smoothstep(.86,1.05,heat*pu)); c*=.75+.5*b.g; float d=length(vW-cameraPosition); c=mix(vec3(.2,.045,.012),c,exp(-d*d*.00055)); gl_FragColor=vec4(c,1.); }` })); lava.position.y = LAVA_Y; scene.add(lava);
  // 외벽: 고딕 창 너머로 타오르는 불
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 34, 72, 1, true), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uN: { value: N }, uT: time }, vertexShader: `varying vec2 vU; varying float vY; void main(){ vU=uv; vY=position.y+13.6; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: NOI + `varying vec2 vU; varying float vY; void main(){ float seg=20.; float X=(fract(vU.x*seg)-.5)*10.68, id=floor(vU.x*seg); vec2 b=vec2(vU.x*213.6,vY); float row=floor(b.y/.9); float bx=fract(b.x/2.1+.5*mod(row,2.)), by=fract(b.y/.9); float mort=smoothstep(.0,.05,min(bx,1.-bx)*2.)*smoothstep(0.,.1,min(by,1.-by)*2.); float n=texture2D(uN,vec2(vU.x*18.,vY*.09)).r, n2=texture2D(uN,vec2(vU.x*60.,vY*.3)).g;
      vec3 c=vec3(.085,.05,.038)*(.35+n)*(.6+.7*n2)*mix(.35,1.,mort); float glow=exp(-max(vY+3.4,0.)*.17); c*=.38+vec3(6.5,1.5,.3)*glow; float ax=abs(X), y=vY-3.; float arch=y<8.?ax-2.:length(vec2(ax+2.3,y-8.))-4.3; float win=smoothstep(.05,-.05,max(arch,-y)); float fr=smoothstep(.55,.0,abs(max(arch,-y)));
      float bars=min(min(abs(ax-.0),abs(ax-1.)),abs(mod(y+1.,2.6)-1.3)); float ro=abs(length(vec2(ax,y-9.4))-.85); bars=min(bars,y>8.?ro:9.); float lit=smoothstep(.05,.13,bars); float f=texture2D(uN,vec2(X*.05+id*.3,vY*.05-uT*.1)).a*texture2D(uN,vec2(X*.11+id*.7,vY*.09-uT*.19)).a; f=smoothstep(.12,.55,f); vec3 fire=mix(vec3(.28,.03,.004),vec3(1.7,.5,.07),f*(1.25-y*.07)); c+=vec3(.2,.06,.02)*fr*.5; c=mix(c,fire*lit+.01,win); c=mix(c,vec3(.02,.006,.004),smoothstep(9.,19.,vY)); gl_FragColor=vec4(c,1.); }` })); wall.position.y = 13.6 - .0; scene.add(wall);
  // 기둥과 첨두아치
  const stone = envMaterial(N, 0x6a564a, { scale: .13, lava: 9 }), NP = 14, RP = 21, prof = [[1.55, -4], [1.55, -1.2], [1.35, -1], [1.35, -.5], [1.05, -.2], [.92, .1], [.92, 9], [1.05, 9.2], [1.05, 9.5], [1.45, 10.2], [1.5, 10.8], [1.5, 11.2], [.9, 11.3], [.9, 20]].map(a => new THREE.Vector2(...a));
  const parts = [new THREE.LatheGeometry(prof, 14).toNonIndexed()]; for (let i = 0; i < 8; i++) parts.push(new THREE.CylinderGeometry(.24, .24, 9.4, 8).translate(Math.cos(i / 8 * TAU) * .95, 4.6, Math.sin(i / 8 * TAU) * .95).toNonIndexed()); parts.forEach(g => g.deleteAttribute('uv'));
  const pil = new THREE.InstancedMesh(mergeGeometries(parts), stone, NP), M = new THREE.Matrix4(); for (let i = 0; i < NP; i++) { const a = (i + .5) / NP * TAU; pil.setMatrixAt(i, M.makeTranslation(Math.sin(a) * RP, 0, Math.cos(a) * RP)); } pil.frustumCulled = false; scene.add(pil);
  const span = 2 * RP * Math.sin(Math.PI / NP), h = span / 2, pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * 1.05; pts.push(new THREE.Vector3(-h + (1 - Math.cos(a)) * span, 10.6 + Math.sin(a) * span * .92, 0)); } const mir = pts.slice(0, -1).reverse().map(p => new THREE.Vector3(-p.x, p.y, 0));
  const curve = new THREE.CatmullRomCurve3([...pts, ...mir]); const ag = mergeGeometries([new THREE.TubeGeometry(curve, 36, .5, 7), new THREE.TubeGeometry(curve, 36, .28, 6).translate(0, -.5, .35), new THREE.TubeGeometry(curve, 36, .28, 6).translate(0, -.5, -.35)]), arch = new THREE.InstancedMesh(ag, stone, NP); for (let i = 0; i < NP; i++) { const a = i / NP * TAU, r = RP * Math.cos(Math.PI / NP); arch.setMatrixAt(i, M.makeRotationY(a).setPosition(Math.sin(a) * r, 0, Math.cos(a) * r)); } arch.frustumCulled = false; scene.add(arch);
  // 체스판을 떠받친 바위섬
  const rock = new THREE.CylinderGeometry(6.6, 9.4, 3.6, 64, 14); { const p = rock.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), r = Math.hypot(x, z), sq = Math.min(1.36, 1 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a)))), t = (y + 1.8) / 3.6; if (r < .01) continue; const k = (1 + (sq - 1) * t * .8) * (1 + (1 - t * t) * .1 * (Math.sin(a * 9 + y * 2) + .7 * Math.sin(a * 23 - y * 5) + .5 * Math.sin(a * 41 + y * 9)) * .7) * (t > .98 ? .82 : 1); p.setXYZ(i, x * k, y - .0, z * k); } rock.computeVertexNormals(); }
  const isl = new THREE.Mesh(rock, envMaterial(N, 0x4a3a32, { scale: .17, lava: 6, mode: 2 })); isl.position.y = -2.35; scene.add(isl);
  // 떠다니는 바위와 용암 속 잔해
  const rg = new THREE.IcosahedronGeometry(1, 2), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(rp, i), k = .82 + .22 * Math.sin(v.x * 5 + v.y * 3) * Math.cos(v.z * 4 + v.x * 2); rp.setXYZ(i, v.x * k, v.y * k * .8, v.z * k); } rg.computeVertexNormals(); const rk = new THREE.InstancedMesh(rg, envMaterial(N, 0x4a3a32, { scale: .3, lava: 6, mode: 2 }), 44), qx = new THREE.Quaternion(), eu = new THREE.Euler(); for (let i = 0; i < 44; i++) { const a = R() * TAU, r = 11.5 + R() * 15, s = .3 + R() ** 2 * 1.9; rk.setMatrixAt(i, M.compose(new THREE.Vector3(Math.sin(a) * r, LAVA_Y + s * .1, Math.cos(a) * r), qx.setFromEuler(eu.set(R() * 6, R() * 6, R() * 6)), new THREE.Vector3(s, s, s))); } scene.add(rk);
  // 판: 칸마다 두께와 결이 조금씩 다른 돌
  const bev = new THREE.ExtrudeGeometry(new THREE.Shape([[-.477, -.477], [.477, -.477], [.477, .477], [-.477, .477]].map(p => new THREE.Vector2(...p))), { depth: .3, bevelSize: .018, bevelThickness: .018, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, -.318, 0); const tint = new Float32Array(64 * 3), tiles = new THREE.InstancedMesh(bev, envMaterial(N, 0xffffff, { scale: .42, mode: 1, env: 1.2, lava: 5 }), 64);
  for (let i = 0; i < 64; i++) { const f = i & 7, r = i >> 3; tiles.setMatrixAt(i, M.makeTranslation(f - 3.5, -R() * .012, 3.5 - r)); tint.set([(f + r) & 1 ? 1 : 0, R(), R()], i * 3); } bev.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3)); tiles.receiveShadow = true; scene.add(tiles);
  const under = new THREE.Mesh(new THREE.BoxGeometry(8.02, .2, 8.02).translate(0, -.16, 0), new THREE.MeshBasicMaterial({ color: 0x9a1f03 })); under.material.color.multiplyScalar(1.2); scene.add(under); W.grout = under.material;
  const frameM = envMaterial(N, 0x54443a, { scale: .4, lava: 5, env: .6 }), fr = []; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; fr.push(new THREE.BoxGeometry(9.5, .5, .72).translate(0, -.2, 4.4).rotateY(a), new THREE.BoxGeometry(9.7, .14, .1).translate(0, .02, 4.77).rotateY(a), new THREE.BoxGeometry(10.6, .5, 1.3).translate(0, -.56, 4.9).rotateY(a), new THREE.CylinderGeometry(.62, .72, .62, 8).translate(4.62, -.12, 4.62).rotateY(a)); }
  const frame = new THREE.Mesh(mergeGeometries(fr), frameM); frame.receiveShadow = frame.castShadow = true; scene.add(frame);
  // 좌표
  const cv = document.createElement('canvas'); cv.width = cv.height = 1520; const g = cv.getContext('2d'); g.font = '700 50px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; const put = (t, x, z, a) => { g.save(); g.translate((x + 4.75) * 160, (z + 4.75) * 160); g.rotate(a); g.fillText(t, 0, 0); g.restore(); }; for (let i = 0; i < 8; i++) { const c = 'ABCDEFGH'[i], n = i + 1 + ''; put(c, i - 3.5, 4.36, 0); put(c, i - 3.5, -4.36, Math.PI); put(n, -4.36, 3.5 - i, 0); put(n, 4.36, 3.5 - i, Math.PI); }
  const lt = new THREE.CanvasTexture(cv); lt.anisotropy = 8; const lab = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 9.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: lt, color: new THREE.Color(1.5, .62, .16), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); lab.position.y = .056; scene.add(lab);
  // 화로 4개
  const bz = new THREE.LatheGeometry([[.3, 0], [.34, .06], [.16, .16], [.11, .4], [.16, .55], [.42, .72], [.5, .92], [.44, .92], [.36, .78], [0, .74]].map(a => new THREE.Vector2(...a)), 20), iron = new THREE.MeshStandardMaterial({ color: 0x2c211b, roughness: .45, metalness: .7 }), br = new THREE.InstancedMesh(bz, iron, 4), fl = []; W.lights = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, z], i) => { x *= 4.62; z *= 4.62; br.setMatrixAt(i, M.makeTranslation(x, .19, z)); for (let k = 0; k < 4; k++) fl.push([x + (R() - .5) * .3, .92, z + (R() - .5) * .3, .85 + R() * .3, 1.35 + R() * .7]); const l = new THREE.PointLight(0xff8436, 13, 13, 1.8); l.position.set(x * 1.0, 2.1, z * 1.0); l.userData = { b: 13, s: R() * 99 }; scene.add(l); W.lights.push(l); }); br.castShadow = true; scene.add(br);
  // 섬 둘레와 호수의 불길
  const nR = Q.low ? 34 : 64; for (let i = 0; i < nR; i++) { const s = i % 4, t = (R() - .5) * 11.5, e = 5.95 + R() * .45, H = .45 + R() * .6; const [x, z] = s === 0 ? [t, e] : s === 1 ? [e, t] : s === 2 ? [t, -e] : [-e, t]; fl.push([x, -.6, z, .4 + R() * .35, H]); }
  for (let i = 0; i < (Q.low ? 22 : 46); i++) { const a = R() * TAU, r = 12 + R() * 15, s = 1.6 + R() * 2.6; fl.push([Math.sin(a) * r, LAVA_Y - .1, Math.cos(a) * r, s, s * (1.3 + R())]); } scene.add(makeFlames(N, fl));
  // 떠 있는 촛불
  const nc = Q.low ? 40 : 90, cm = new THREE.InstancedMesh(new THREE.CylinderGeometry(.06, .065, .55, 8), new THREE.MeshStandardMaterial({ color: 0xe8d6b0, roughness: .6, emissive: 0xff8a30, emissiveIntensity: .28 }), nc), cf = []; for (let i = 0; i < nc; i++) { const a = R() * TAU, r = 7 + R() * 11, y = 5.2 + R() * 5.5; cm.setMatrixAt(i, M.makeTranslation(Math.sin(a) * r, y, Math.cos(a) * r)); cf.push([Math.sin(a) * r, y + .26, Math.cos(a) * r, .26, .5]); } const candles = new THREE.Group(); candles.add(cm, makeFlames(N, cf, 1.5)); cm.frustumCulled = false; scene.add(candles); W.candles = candles;
  // 불씨
  const ne = Q.low ? 260 : 700, ep = new Float32Array(ne * 3), es = new Float32Array(ne); for (let i = 0; i < ne; i++) { ep.set([(R() - .5) * 46, R() * 16, (R() - .5) * 46], i * 3); es[i] = R(); } const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('s', new THREE.BufferAttribute(es, 1));
  const em = new THREE.Points(eg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: time, uPx: Q.px }, vertexShader: `attribute float s; uniform float uT,uPx; varying float a; void main(){ vec3 p=position; float y=mod(p.y+uT*(.35+s*.9),16.); p.y=y-3.4; p.x+=sin(uT*.6+s*40.+y*.5)*.9; p.z+=cos(uT*.5+s*70.+y*.4)*.9; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; a=smoothstep(16.,6.,y)*(.55+.45*sin(uT*7.*(.4+s)+s*90.)); gl_PointSize=uPx*(.028+.05*s*s)/-v.z; }`, fragmentShader: `varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(2.4,.75,.12)*smoothstep(.5,.05,d)*a,1.); }` })); em.frustumCulled = false; scene.add(em);
  // 조명
  scene.add(new THREE.HemisphereLight(0x7f93c4, 0xff5a1a, .5)); const key = new THREE.DirectionalLight(0xffeed8, 3.1); key.position.set(-6, 11, 4.5); key.castShadow = true; key.shadow.mapSize.setScalar(Q.low ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 26 }); key.shadow.bias = -.0004; key.shadow.normalBias = .02; key.shadow.radius = 3; scene.add(key);
  const rim = new THREE.DirectionalLight(0xff6a30, .7); rim.position.set(5, 3, -9); scene.add(rim); const cool = new THREE.DirectionalLight(0x86a8ff, 1.05); cool.position.set(8, 8, 7); scene.add(cool); W.flash = new THREE.PointLight(0xff8a3a, 0, 9, 1.6); scene.add(W.flash);
  // 판 위 반사
  if (Q.reflect) { const rf = new Reflector(new THREE.PlaneGeometry(8, 8), { textureWidth: 1024, textureHeight: 1024, clipBias: .002, multisample: 0, shader: { name: 'BoardGloss', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uN: { value: N } }, vertexShader: `uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vW; void main(){ vU=textureMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tDiffuse,uN; varying vec4 vU; varying vec3 vW; void main(){ vec2 c=vW.xz+4.; vec2 f=abs(fract(c)-.5); vec4 n=texture2D(uN,vW.xz*.42), m=texture2D(uN,vW.xz*1.7); vec2 u=vU.xy/vU.w+(vec2(n.r,m.g)-.5)*.022; float b=.0025+.004*m.r; vec3 r=(texture2D(tDiffuse,u+vec2(b,b)).rgb+texture2D(tDiffuse,u+vec2(-b,b)).rgb+texture2D(tDiffuse,u+vec2(b,-b)).rgb+texture2D(tDiffuse,u-b).rgb)*.25; r=min(r,vec3(3.)); vec3 v=normalize(cameraPosition-vW); float F=.1+.75*pow(1.-max(v.y,0.),3.); float dk=mod(floor(c.x)+floor(c.y),2.); F*=mix(.6,1.25,dk)*smoothstep(.0,.2,n.b)*step(max(f.x,f.y),.482); gl_FragColor=vec4(r*F,1.); }` } });
    rf.material.transparent = true; rf.material.blending = THREE.AdditiveBlending; rf.material.depthWrite = false; rf.rotation.x = -Math.PI / 2; rf.position.y = .004; rf.renderOrder = 1; scene.add(rf); W.reflect = rf; }
  W.update = t => { for (const l of W.lights) l.intensity = l.userData.b * (.82 + .13 * Math.sin(t * 11 + l.userData.s) + .1 * Math.sin(t * 23.7 + l.userData.s * 3)); candles.position.y = Math.sin(t * .5) * .16; W.grout.color.setRGB(1.1 + .35 * Math.sin(t * 1.3), .16 + .05 * Math.sin(t * 1.3), .012); };
  return W;
}
// 먼지·불꽃 입자 묶음
export class Particles {
  constructor(scene, n, add, px, cold) {
    this.n = n; this.i = 0; this.add = add; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.a = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.sz = new Float32Array(n);
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('a', new THREE.BufferAttribute(this.a, 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uPx: px, uB: { value: 0 } }, vertexShader: `attribute vec3 a; uniform float uPx; varying vec3 vA; void main(){ vA=a; vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=min(uPx*a.y/-v.z,400.); }`,
      fragmentShader: add ? 'varying vec3 vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(mix(' + (cold ? 'vec3(.1,.3,1.8),vec3(1.2,3.2,5.)' : 'vec3(1.6,.2,.02),vec3(4.,2.,.6)') + ',vA.x)*smoothstep(.5,.1,d)*vA.x,1.); }' : `varying vec3 vA; void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)+.06*sin(atan(q.y,q.x)*3.+vA.z*20.); float f=smoothstep(.5,.0,d); gl_FragColor=vec4(mix(vec3(.2,.13,.1),vec3(.52,.36,.26),f*.6+q.y*-.6+.2),f*f*vA.x); }` });
    this.m = new THREE.Points(g, m); this.m.frustumCulled = false; this.m.renderOrder = add ? 7 : 6; scene.add(this.m);
  }
  emit(x, y, z, vx, vy, vz, size, life) { const i = this.i = (this.i + 1) % this.n; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.sz[i] = size; this.life[i] = this.max[i] = life; this.a[i * 3 + 2] = R(); }
  update(dt) {
    let any = false; for (let i = 0; i < this.n; i++) { const k = i * 3; if (this.life[i] <= 0) { this.a[k] = 0; this.a[k + 1] = 0; continue; } any = true; this.life[i] -= dt; const t = Math.max(0, this.life[i] / this.max[i]), dr = Math.exp(-dt * (this.add ? .7 : 2.6)); for (let q = 0; q < 3; q++) { this.v[k + q] *= dr; this.p[k + q] += this.v[k + q] * dt; }
      if (this.add) { this.v[k + 1] -= 7 * dt; if (this.p[k + 1] < .02 && Math.abs(this.p[k]) < 4.7 && Math.abs(this.p[k + 2]) < 4.7) { this.p[k + 1] = .02; this.v[k + 1] *= -.45; } this.a[k] = t; this.a[k + 1] = this.sz[i]; } else { this.a[k] = Math.min(1, t * 1.4) * Math.min(1, (1 - t) * 12) * .42; this.a[k + 1] = this.sz[i] * (1.6 - t); } }
    this.m.visible = any || this.any; this.any = any; if (this.m.visible) this.g.attributes.position.needsUpdate = this.g.attributes.a.needsUpdate = true;
  }
}
