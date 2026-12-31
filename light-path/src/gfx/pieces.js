/** Modelos de las piezas: latón, piedra oscura y cristal con reflejos y refracción del cielo del propio nivel. */
import * as THREE from 'three';
import { U, patch, pick, SKY, SKY_KEYS, NOISE, WAKE_GLSL, BEAM_Y, rng } from './shared.js';
import { lathe, at, merge, petalGeo, leafGeo, shardGeo, rockGeo } from './geo.js';
import { lightColor } from './worlds.js';
import { mats, lanternGeo, iceGeo } from './island.js';

const TAU = Math.PI * 2; const Y = BEAM_Y;
const VS = 'varying vec3 vN,vWP,vL; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }';

/** cristal: dispersión por canal, Fresnel y brillo interior cuando lo cruza la luz */
export function glass(o = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: o.depthWrite ?? false, side: o.side ?? THREE.DoubleSide,
    uniforms: { ...pick(...SKY_KEYS), uTint: { value: new THREE.Color(o.tint ?? '#dff4ff') }, uGlow: { value: new THREE.Color(0, 0, 0) }, uBase: { value: o.alpha ?? 0.3 }, uIri: { value: o.iri ?? 0.25 } },
    vertexShader: VS,
    fragmentShader: `varying vec3 vN,vWP,vL; uniform vec3 uTint,uGlow; uniform float uBase,uIri; ${NOISE} ${SKY}
    void main(){ vec3 V=normalize(cameraPosition-vWP); vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float nv=max(dot(n,V),0.); float F=.04+.96*pow(1.-nv,4.);
      vec3 rf=skyBase(reflect(-V,n)); vec3 rr; rr.r=skyBase(refract(-V,n,.72)).r; rr.g=skyBase(refract(-V,n,.69)).g; rr.b=skyBase(refract(-V,n,.655)).b; vec3 r2=skyBase(reflect(refract(-V,n,.69),vec3(0.,1.,0.)));
      vec3 iri=.5+.5*cos(6.283*(nv*1.3+vL.y*.6+vec3(0.,.33,.67))); vec3 c=(rr*.55+r2*.55)*uTint+rf*F*1.5+iri*uIri*(F*(.4+dot(rf,vec3(.33)))+.07);
      vec3 H=normalize(V+uSunDir); c+=uSunCol*pow(max(dot(n,H),0.),90.)*1.6; c+=uGlow*(.35+1.4*F+.4*nv);
      float a=clamp(uBase+F*.8+dot(uGlow,vec3(.12)),0.,.97); gl_FragColor=vec4(fogMix(c,vWP),a); }`,
  });
}
/** espejo: refleja el cielo con una ligera ondulación, y se enciende donde le da el rayo */
function mirrorMat() {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...pick(...SKY_KEYS), uGlow: { value: new THREE.Color(0, 0, 0) } }, vertexShader: VS,
    fragmentShader: `varying vec3 vN,vWP,vL; uniform vec3 uGlow; ${NOISE} ${SKY}
    void main(){ vec3 V=normalize(cameraPosition-vWP); vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; vec2 q=vL.xy; n=normalize(n+vec3(q.x*.5,q.y*.7,0.)*.55); vec3 R=reflect(-V,n); if(R.y<.0) R.y=abs(R.y)*.6;
      vec3 c=(skyBase(R)+aurora(R)*.7)*vec3(.98,1.,1.04)*1.35+.05; float r=length(q); c*=mix(1.,.62,smoothstep(.27,.33,r)); float band=smoothstep(.03,.0,abs(q.x*.6+q.y*.8-.09))+.6*smoothstep(.012,.0,abs(q.x*.6+q.y*.8-.15)); c+=band*(uSkyHor+uSkyMid)*.4;
      c+=uGlow*(exp(-r*r*130.)*5.+exp(-r*r*16.)*.6); gl_FragColor=vec4(fogMix(c,vWP),1.); }` });
}
const sunMat = () => new THREE.ShaderMaterial({ uniforms: { ...pick('uTime'), uCol: { value: new THREE.Color() }, uK: { value: 1 } }, vertexShader: VS,
  fragmentShader: `varying vec3 vN,vWP,vL; uniform vec3 uCol; uniform float uTime,uK; ${NOISE}
  void main(){ vec3 V=normalize(cameraPosition-vWP); float nv=max(dot(normalize(vN),V),0.); float n=vn3(vL*16.+vec3(0.,uTime*.7,uTime*.3))*.6+vn3(vL*34.-uTime*.5)*.4; vec3 c=mix(uCol*2.,vec3(1.,.97,.9)*5.,smoothstep(.25,.85,n*.6+nv*.5)); gl_FragColor=vec4(c*uK,1.); }` });
/** halo en el suelo que invita a tocar */
function haloMat() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...pick('uTime'), uA: { value: 0.5 }, uCol: { value: new THREE.Color(1, 0.72, 0.32) } }, vertexShader: 'varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 q; uniform float uTime,uA; uniform vec3 uCol; void main(){ float r=length(q); float k=exp(-pow((r-.72)*16.,2.))+.32*exp(-pow((r-.72)*4.5,2.)); float w=fract(uTime*.28); k+=.35*exp(-pow((r-.72-w*.26)*22.,2.))*(1.-w); gl_FragColor=vec4(uCol*k*uA*smoothstep(1.,.93,r),1.); }' });
}

const M = {};
function pm() {
  if (M.brass) return M;
  const std = (o, p = {}) => patch(new THREE.MeshStandardMaterial(o), p);
  M.brass = std({ color: '#e0ad62', metalness: 1, roughness: 0.27 }, { metalBeam: true });
  M.brassDark = std({ color: '#9b7440', metalness: 1, roughness: 0.42 }, { metalBeam: true });
  M.silver = std({ color: '#cfd8e4', metalness: 1, roughness: 0.2 }, { metalBeam: true });
  M.basalt = std({ color: '#5d5c68', roughness: 0.5, metalness: 0.08 });
  M.pale = std({ color: '#cbbfae', roughness: 0.8 }, { moss: 0.2 });
  M.pad = std({ color: '#3f7a4c', roughness: 0.55, side: THREE.DoubleSide });
  return M;
}
const G = {};
function geos() {
  if (G.base) return G;
  G.base = lathe([[0.0001, 0.13], [0.24, 0.13], [0.3, 0.125], [0.335, 0.1], [0.35, 0.05], [0.37, -0.06]], 48);
  G.inlay = at(new THREE.TorusGeometry(0.275, 0.011, 10, 64), 0, 0.13, 0, Math.PI / 2);
  G.notches = merge(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU; return at(new THREE.BoxGeometry(i % 2 ? 0.022 : 0.045, 0.008, 0.011), Math.cos(a) * 0.235, 0.132, Math.sin(a) * 0.235, 0, -a, 0); }));
  G.turn = merge([lathe([[0.0001, 0.175], [0.13, 0.175], [0.16, 0.165], [0.17, 0.135], [0.17, 0.12]], 40), lathe([[0.03, 0.17], [0.024, 0.2], [0.04, 0.215], [0.022, 0.235], [0.02, 0.27]], 20), at(new THREE.ConeGeometry(0.03, 0.075, 4), 0.2, 0.15, 0, 0, 0, -Math.PI / 2), at(new THREE.ConeGeometry(0.03, 0.075, 4), -0.2, 0.15, 0, 0, 0, Math.PI / 2)]);
  const arc = new THREE.TorusGeometry(0.385, 0.016, 12, 60, Math.PI); // horquilla
  G.fork = merge([at(arc, 0, Y, 0, 0, 0, Math.PI), at(new THREE.SphereGeometry(0.03, 16, 12), 0.385, Y, 0), at(new THREE.SphereGeometry(0.03, 16, 12), -0.385, Y, 0), at(new THREE.CylinderGeometry(0.01, 0.01, 0.07, 10), 0.36, Y, 0, 0, 0, Math.PI / 2), at(new THREE.CylinderGeometry(0.01, 0.01, 0.07, 10), -0.36, Y, 0, 0, 0, Math.PI / 2)]);
  G.ring = merge([at(new THREE.TorusGeometry(0.325, 0.02, 14, 72), 0, Y, 0), at(new THREE.TorusGeometry(0.325, 0.009, 8, 72), 0, Y, 0.022), at(new THREE.TorusGeometry(0.325, 0.009, 8, 72), 0, Y, -0.022)].concat(Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return at(new THREE.SphereGeometry(0.0075, 6, 5), Math.cos(a) * 0.346, Y + Math.sin(a) * 0.346, 0); })));
  G.disc = at(new THREE.CylinderGeometry(0.315, 0.315, 0.012, 64), 0, 0, 0, Math.PI / 2);
  G.pane = at(new THREE.CylinderGeometry(0.31, 0.31, 0.03, 8, 1).toNonIndexed(), 0, 0, 0, Math.PI / 2, 0, 0); G.pane.computeVertexNormals();
  G.frame8 = merge([at(new THREE.TorusGeometry(0.325, 0.018, 4, 8), 0, Y, 0, 0, 0, Math.PI / 8)]);
  { const s = new THREE.Shape(); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.27, Math.sin(a) * 0.27); } s.closePath(); G.prism = new THREE.ExtrudeGeometry(s, { depth: 0.62, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 1 }); G.prism.translate(0, 0, -0.31).rotateX(-Math.PI / 2); G.prism = G.prism.toNonIndexed(); G.prism.computeVertexNormals(); }
  G.halo = at(new THREE.PlaneGeometry(1.22, 1.22), 0, 0.045, 0, -Math.PI / 2);
  G.petal = [petalGeo(0.34, 0.12, 0.5), petalGeo(0.3, 0.11, 0.35), petalGeo(0.22, 0.09, 0.2)];
  G.pads = merge([0, 1, 2, 3, 4].map((i) => at(new THREE.CircleGeometry(0.13, 20, 0.3, TAU - 0.6), Math.cos(i * 1.256) * 0.27, 0.135 + (i % 2) * 0.012, Math.sin(i * 1.256) * 0.27, -Math.PI / 2 + 0.12, 0, i * 1.256)));
  G.bowl = lathe([[0.0001, 0.11], [0.2, 0.11], [0.23, 0.17], [0.27, 0.2], [0.31, 0.19], [0.34, 0.12], [0.3, 0.03], [0.33, -0.05]], 48);
  G.lantern = lanternGeo();
  return G;
}

class Piece {
  constructor(p) { this.p = p; this.group = new THREE.Group(); this.lit = 0; this.target = 0; this.mask = 7; this.own = []; this.glows = []; this.angle = 0; this.hover = 0; this.hoverT = 0; }
  add(geo, mat, shadow = true, parent = this.group) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m; }
  keep(x) { this.own.push(x); return x; }
  light(on, mask) { this.target = on ? 1 : 0; if (on && mask) this.mask = mask; }
  update(dt, t) { this.lit += (this.target - this.lit) * Math.min(1, dt * 7); this.hover += (this.hoverT - this.hover) * Math.min(1, dt * 12); this.tick?.(dt, t); }
  dispose() { this.own.forEach((o) => o.dispose()); this.group.removeFromParent(); }
}

function stand(P, turnable) {
  const m = pm(); const g = geos(); P.add(g.base, m.basalt);
  if (turnable) {
    P.add(g.inlay, m.brass, false); P.add(g.notches, m.brass, false);
    P.halo = P.add(g.halo, P.keep(haloMat()), false); P.halo.receiveShadow = false; P.halo.renderOrder = 5;
  }
  P.rotor = new THREE.Group(); P.group.add(P.rotor);
}
const pulse = (P, dt, t, idle = 0.24) => { if (P.halo) { P.attn = Math.max(0, (P.attn ?? 0) - dt * 0.4); P.halo.material.uniforms.uA.value = idle + 0.09 * Math.sin(t * 1.7 + P.i) + P.hover * 0.75 + (P.guide ? 0.7 + 0.45 * Math.sin(t * 4) : 0); } };

const BUILD = {
  mirror(P) {
    const m = pm(); const g = geos(); stand(P, !P.p.fix); const br = P.p.fix ? m.brassDark : m.brass;
    P.add(g.turn, br, true, P.rotor); P.add(g.fork, br, true, P.rotor); P.add(g.ring, br, true, P.rotor);
    const face = P.add(g.disc, P.keep(mirrorMat()), true, P.rotor); face.position.y = Y;
    P.tick = (dt, t) => { P.rotor.rotation.y = -P.angle; face.material.uniforms.uGlow.value.copy(lightColor(P.mask)).multiplyScalar(P.lit); pulse(P, dt, t); };
  },
  split(P) {
    const m = pm(); const g = geos(); stand(P, !P.p.fix); P.add(g.turn, m.silver, true, P.rotor); P.add(g.fork, m.silver, true, P.rotor); P.add(g.frame8, m.silver, true, P.rotor);
    const pane = P.add(g.pane, P.keep(glass({ tint: '#bfe6ff', alpha: 0.5, iri: 1.1 })), false, P.rotor); pane.position.y = Y; pane.rotation.z = 0; pane.renderOrder = 8;
    const facet = P.add(g.pane, P.keep(glass({ tint: '#e8f6ff', alpha: 0.2, iri: 1.6 })), false, P.rotor); facet.position.y = Y; facet.scale.set(0.55, 0.55, 1.5); facet.renderOrder = 9;
    P.tick = (dt, t) => { P.rotor.rotation.y = -P.angle; const c = lightColor(P.mask).multiplyScalar(P.lit); pane.material.uniforms.uGlow.value.copy(c).multiplyScalar(0.3); facet.material.uniforms.uGlow.value.copy(c).multiplyScalar(0.8); pulse(P, dt, t); };
  },
  prism(P) {
    const m = pm(); const g = geos(); stand(P, false); P.add(g.inlay, m.silver, false);
    const claw = merge([0, 1, 2].map((i) => { const a = (i / 3) * TAU + Math.PI / 2; return at(shardGeo(0.17, 0.03, 4), Math.cos(a) * 0.2, 0.12, -Math.sin(a) * 0.2, -Math.sin(a) * 0.0, 0, 0); })); P.keep(claw); P.add(claw, m.silver, true, P.rotor);
    const mk = (s, a, iri) => { const x = P.add(g.prism, P.keep(glass({ tint: '#f2f8ff', alpha: a, iri })), false, P.rotor); x.position.y = Y; x.scale.setScalar(s); return x; };
    const body = mk(1, 0.46, 1.5); body.castShadow = true;
    // aristas de plata: que el prisma se lea siempre, también cuando arde de luz
    const ed = []; const c3 = [0, 1, 2].map((i) => { const a = (i / 3) * TAU + Math.PI / 2; return [Math.cos(a) * 0.288, -Math.sin(a) * 0.288]; }); c3.forEach(([x, z], i) => { const [x2, z2] = c3[(i + 1) % 3]; ed.push(at(new THREE.CylinderGeometry(0.0085, 0.0085, 0.65, 8), x, 0, z)); for (const y of [-0.325, 0.325]) { ed.push(at(new THREE.CylinderGeometry(0.0085, 0.0085, Math.hypot(x2 - x, z2 - z), 8).rotateX(Math.PI / 2), (x + x2) / 2, y, (z + z2) / 2, 0, Math.atan2(x2 - x, z2 - z), 0), at(new THREE.SphereGeometry(0.016, 10, 8), x, y, z)); } });
    const cage = P.add(P.keep(merge(ed)), m.silver, true, P.rotor); P.cage = cage; body.renderOrder = 8; const core = mk(0.55, 0.12, 2.4); core.renderOrder = 7;
    P.tick = (dt, t) => { const b = Math.sin(t * 0.9 + P.p.x) * 0.018; body.position.y = core.position.y = cage.position.y = Y + 0.02 + b; core.rotation.y = t * 0.35; body.material.uniforms.uGlow.value.setRGB(0.5, 0.5, 0.6).multiplyScalar(P.lit * 0.5); core.material.uniforms.uGlow.value.setHSL((t * 0.12) % 1, 0.8, 0.55).multiplyScalar(P.lit * 1.6); };
  },
  filter(P) {
    const m = pm(); const g = geos(); stand(P, false); const c = lightColor(P.p.c); P.add(g.turn, m.brassDark, true, P.rotor);
    const cage = P.keep(merge([0, 1, 2].map((i) => at(new THREE.TorusGeometry(0.262, 0.009, 8, 56), 0, Y, 0, 0, (i / 3) * Math.PI, 0)).concat([at(new THREE.TorusGeometry(0.262, 0.012, 8, 56), 0, Y, 0, Math.PI / 2), lathe([[0.1, 0.27], [0.06, 0.34], [0.09, 0.4]], 20)]))); P.add(cage, m.brassDark, true, P.rotor);
    const orb = P.add(P.keep(new THREE.SphereGeometry(0.25, 40, 28)), P.keep(glass({ tint: c.clone().lerp(new THREE.Color(1, 1, 1), 0.08), alpha: 0.62, iri: 0.1 })), true, P.rotor); orb.position.y = Y; orb.renderOrder = 8;
    P.tick = (dt, t) => { P.rotor.rotation.y = t * 0.12; orb.material.uniforms.uGlow.value.copy(c).multiplyScalar(0.16 + P.lit * 0.9); };
    P.glows.push({ y: Y, size: () => 0.9 + P.lit * 0.5, color: c, k: () => 0.1 + P.lit * 0.35 });
  },
  portal(P) {
    const m = pm(); const g = geos(); stand(P, false); P.add(g.inlay, m.silver, false); const hue = P.p.g ? new THREE.Color(0.2, 0.9, 0.85) : new THREE.Color(0.55, 0.32, 1.0);
    const mk = (r, w) => P.keep(new THREE.TorusGeometry(r, w, 12, 80)); const rings = [P.add(mk(0.36, 0.014), m.silver), P.add(mk(0.32, 0.01), m.brass), P.add(mk(0.285, 0.008), m.silver)]; rings.forEach((x) => { x.position.y = Y; });
    const mat = P.keep(new THREE.ShaderMaterial({ uniforms: { ...pick('uTime'), uCol: { value: hue }, uK: { value: 0 } }, vertexShader: VS, fragmentShader: `varying vec3 vN,vWP,vL; uniform vec3 uCol; uniform float uTime,uK; ${NOISE} void main(){ vec3 V=normalize(cameraPosition-vWP); float nv=max(dot(normalize(vN),V),0.); vec3 d=normalize(vL); float a=atan(d.z,d.x)+uTime*.5+d.y*3.; float n=fbm(vec2(a*1.6,d.y*3.-uTime*.3))+.5*fbm(vec2(a*3.+4.,d.y*7.+uTime*.2)); float s=smoothstep(.45,1.1,n); vec3 c=mix(vec3(.012,.008,.05),uCol*(.7+uK*1.6),s*(.35+.65*nv)); vec3 q=normalize(-V+vN*.4)*26.; c+=smoothstep(.975,1.,h13(floor(q+uTime*.2)))*1.5; c+=uCol*pow(1.-nv,2.6)*(1.6+uK*3.); gl_FragColor=vec4(c,1.); }` }));
    const orb = P.add(P.keep(new THREE.SphereGeometry(0.24, 40, 28)), mat); orb.position.y = Y;
    P.tick = (dt, t) => { const s = t * (0.35 + P.lit * 0.5); rings[0].rotation.set(0.2, s, 0.3); rings[1].rotation.set(s * 1.1, 0.4, 0.8); rings[2].rotation.set(0.7, 0.5, -s * 1.3); mat.uniforms.uK.value = P.lit; };
    P.glows.push({ y: Y, size: () => 1.1 + P.lit * 0.7, color: hue, k: () => 0.16 + P.lit * 0.4 });
  },
  bell(P) {
    const m = pm(); const g = geos(); stand(P, false); P.add(g.inlay, m.brass, false); const c = new THREE.Color(0.25, 0.95, 0.85);
    // arco de latón con un carillón de cristal: la luz lo atraviesa y suena
    const arch = P.keep(merge([at(new THREE.TorusGeometry(0.29, 0.016, 10, 48, Math.PI), 0, 0.72, 0), at(new THREE.CylinderGeometry(0.016, 0.02, 0.6, 12), 0.29, 0.42, 0), at(new THREE.CylinderGeometry(0.016, 0.02, 0.6, 12), -0.29, 0.42, 0), at(new THREE.SphereGeometry(0.03, 14, 10), 0, 1.02, 0)])); P.add(arch, m.brass, true, P.rotor);
    const tubes = []; const sg = P.keep(new THREE.OctahedronGeometry(0.1, 0).toNonIndexed()); for (let i = 0; i < 5; i++) { const x = P.add(sg, P.keep(glass({ tint: '#aef5e8', alpha: 0.4, iri: 0.8 })), true, P.rotor); x.position.set((i - 2) * 0.105, 0.64 - Math.abs(i - 2) * -0.02, 0); x.scale.set(0.42, 1.75 - Math.abs(i - 2) * 0.32, 0.42); x.renderOrder = 8; tubes.push(x); }
    P.tick = (dt, t) => { P.rotor.rotation.y = 0.785; tubes.forEach((x, i) => { x.rotation.z = Math.sin(t * (1.6 + i * 0.23) + i) * (0.05 + P.lit * 0.16); x.rotation.y = t * 0.6 + i; x.material.uniforms.uGlow.value.copy(c).multiplyScalar(0.06 + P.lit * 1.1); }); };
    P.glows.push({ y: Y, size: () => 0.9 + P.lit * 0.6, color: c, k: () => 0.05 + P.lit * 0.45 });
  },
  gate(P) {
    // estela de piedra con un sello: se hunde en el suelo al sonar su carillón
    const m = pm(); const c = new THREE.Color(0.25, 0.95, 0.85); const body = new THREE.Group(); P.group.add(body);
    const slab = P.keep(merge([at(new THREE.CylinderGeometry(0.27, 0.33, 1.05, 8), 0, 0.45, 0, 0, Math.PI / 8), at(new THREE.CylinderGeometry(0.2, 0.27, 0.09, 8), 0, 1.02, 0, 0, Math.PI / 8)]).toNonIndexed()); slab.computeVertexNormals(); P.add(slab, m.pale, true, body);
    P.add(P.keep(merge([0.2, 0.86].map((y) => at(new THREE.TorusGeometry(0.31 - y * 0.055, 0.012, 6, 8), 0, y, 0, Math.PI / 2, 0, Math.PI / 8)))), m.brass, false, body);
    const rune = P.keep(new THREE.MeshBasicMaterial({ color: c.clone() })); const rg = P.keep(merge([0, 1, 2, 3].map((k) => { const a = (k / 4) * TAU; const q = merge([new THREE.TorusGeometry(0.075, 0.009, 6, 32), at(new THREE.OctahedronGeometry(0.03, 0), 0, 0, 0, 0, 0, 0, [0.7, 1.6, 0.5]), at(new THREE.BoxGeometry(0.011, 0.12, 0.01), 0, -0.16, 0)]); return at(q, Math.sin(a) * 0.283, 0.58, Math.cos(a) * 0.283, 0.05, 0, 0).applyMatrix4(new THREE.Matrix4()); }))); const rm = P.add(rg, rune, false, body); rm.receiveShadow = false;
    P.add(P.keep(lathe([[0.36, 0.0], [0.42, 0.05], [0.47, 0.03], [0.49, -0.06]], 48)), m.basalt);
    P.open = 0; P.tick = (dt, t) => { P.open += (P.target - P.open) * Math.min(1, dt * 2.6); body.position.y = -1.06 * P.open; rune.color.copy(c).multiplyScalar(0.5 + 0.15 * Math.sin(t * 1.5) + P.lit * 1.5); };
  },
  rock(P, world) {
    const m = mats(); const r = rng(P.p.x * 31 + P.p.y * 57 + 3); const g = geos();
    if (world.rock === 'lantern' && (P.p.x + P.p.y) % 2 === 0) { P.add(g.lantern.stone, m.stone); const l = P.add(g.lantern.lamp, m.lampGlow, false); l.receiveShadow = false; P.group.rotation.y = r() * 6; P.glows.push({ y: 0.63, size: () => 1.0, color: new THREE.Color(1, 0.55, 0.2), k: () => 0.16 }); return; }
    if (world.rock === 'ice') { P.add(P.keep(iceGeo(P.p.x * 9 + P.p.y)), m.ice); P.group.rotation.y = r() * 6; P.group.scale.setScalar(0.95 + r() * 0.12); return; }
    const k = 0.44 + r() * 0.05; const a = P.add(P.keep(rockGeo(P.p.x * 17 + P.p.y * 5 + 1, 11, k, 0.72 + r() * 0.2, k)), m.rock); a.position.y = 0.26; a.rotation.y = r() * 6;
    const b = P.add(P.keep(rockGeo(P.p.x * 7 + P.p.y * 3 + 9, 3, 0.17, 0.16, 0.15)), m.rock); const w = r() * 6; b.position.set(Math.cos(w) * 0.4, 0.05, Math.sin(w) * 0.4);
  },
  src(P) {
    const m = pm(); const g = geos(); stand(P, false); P.add(g.inlay, m.brass, false); const c = lightColor(P.p.c ?? 7); P.rotor.rotation.y = -(P.p.d * Math.PI) / 4;
    const body = P.keep(merge([lathe([[0.16, 0.12], [0.1, 0.17], [0.045, 0.22], [0.035, 0.3], [0.09, 0.34], [0.13, 0.38]], 32), at(lathe([[0.1, 0], [0.12, 0.03], [0.1, 0.07], [0.085, 0.16], [0.1, 0.19], [0.115, 0.2]], 32), 0.19, Y, 0, 0, 0, -Math.PI / 2)])); P.add(body, m.brass, true, P.rotor);
    const sun = P.keep(sunMat()); sun.uniforms.uCol.value.copy(c); const orb = P.add(P.keep(new THREE.SphereGeometry(0.17, 40, 28)), sun, false); orb.position.y = Y; orb.receiveShadow = false;
    const r1 = P.add(P.keep(new THREE.TorusGeometry(0.31, 0.012, 10, 80)), m.brass); const r2 = P.add(P.keep(new THREE.TorusGeometry(0.265, 0.009, 10, 80)), m.brass); const r3 = P.add(P.keep(merge([new THREE.TorusGeometry(0.36, 0.008, 8, 90)].concat([0, 1, 2, 3].map((i) => at(new THREE.SphereGeometry(0.02, 10, 8), Math.cos(i * 1.57) * 0.36, Math.sin(i * 1.57) * 0.36, 0))))), m.brass); [r1, r2, r3].forEach((x) => { x.position.y = Y; });
    P.tick = (dt, t) => { r1.rotation.set(Math.PI / 2 + 0.25, t * 0.3, 0); r2.rotation.set(t * 0.42, 0.5, 0.3); r3.rotation.set(0.5, 0, t * 0.22); sun.uniforms.uK.value = 0.9 + 0.1 * Math.sin(t * 2.1); };
    P.glows.push({ y: Y, size: () => 2.3 + Math.sin(U.uTime.value * 1.7) * 0.12, color: c, k: () => 0.6 });
  },
  goal(P) {
    const m = pm(); const g = geos(); P.add(g.bowl, m.pale); P.add(g.pads, m.pad, false); const c = lightColor(P.p.c); const white = P.p.c === 7;
    const pmat = P.keep(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...pick(...SKY_KEYS, 'uWake', 'uWakeCol'), uCol: { value: c }, uK: { value: 0 }, uWhite: { value: white ? 1 : 0 } },
      vertexShader: 'varying vec3 vN,vWP; varying vec2 q; void main(){ q=uv; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vWP=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 vN,vWP; varying vec2 q; uniform vec3 uCol; uniform float uK,uWhite; ${NOISE} ${SKY} ${WAKE_GLSL}
      void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; vec3 V=normalize(cameraPosition-vWP); vec3 tip=mix(uCol*.85+.1,vec3(.98,.86,.8),uWhite*.8); vec3 a=mix(mix(tip,vec3(.98,.95,.9),.45+.55*uWhite),tip,smoothstep(.1,.9,q.y)*.92); a*=.86+.14*sin(q.x*42.)*smoothstep(0.,.3,q.y);
        vec3 amb=mix(uGroundCol,uSkyTop+uSkyHor*.55,n.y*.5+.5)*1.1+uSkyMid*.35; float wrap=max(dot(n,normalize(uSunDir+vec3(0.,.8,0.)))*.6+.4,0.); vec3 c=a*(amb+uSunCol*wrap*.4); float rim=pow(1.-abs(dot(n,V)),2.2);
        c+=uCol*(.035+.05*sin(uTime*1.6)*.5)*smoothstep(.3,1.,q.y); c+=mix(uCol,vec3(1.),.06+.2*uWhite)*uK*(1.3*pow(1.-q.y,1.6)+.45*q.y+rim*.6); c+=rim*uSkyHor*.18; gl_FragColor=vec4(fogMix(c,vWP),1.); }` }));
    const rings = [[8, 0], [7, 1], [6, 2]].map(([n, k]) => { const im = new THREE.InstancedMesh(g.petal[k], pmat, n); im.castShadow = true; im.frustumCulled = false; P.group.add(im); P.keep(im); return im; });
    const heart = P.add(P.keep(new THREE.SphereGeometry(0.052, 24, 16)), P.keep(new THREE.MeshBasicMaterial()), false); heart.receiveShadow = false; heart.position.y = 0.42;
    const d = new THREE.Object3D(); d.rotation.order = 'YXZ'; P.open = 0; let last = -1;
    P.set = (o, t) => { rings.forEach((im, k) => { const n = im.count; for (let i = 0; i < n; i++) { const wob = Math.sin(t * 1.3 + i * 1.7 + k) * 0.018 * (0.3 + o); const tilt = [0.2, 0.13, 0.07][k] + o * [1.18, 0.82, 0.42][k] + wob; d.rotation.set(tilt, ((i + k * 0.5) / n) * TAU, 0); const R = 0.03 + o * 0.02; d.position.set(Math.sin(d.rotation.y) * R, 0.235 + k * 0.012 + o * 0.03, Math.cos(d.rotation.y) * R); d.scale.setScalar(0.98 + o * 0.22); d.updateMatrix(); im.setMatrixAt(i, d.matrix); } im.instanceMatrix.needsUpdate = true; }); };
    P.partial = 0;
    P.tick = (dt, t) => { const goal = P.target ? 1 : P.partial ? 0.14 : 0; P.open += (goal - P.open) * Math.min(1, dt * (goal > P.open ? 2.6 : 4)); P.set(P.open, t); pmat.uniforms.uK.value = P.lit * 0.85 + P.partial * 0.12; heart.material.color.copy(c).lerp(new THREE.Color(1, 1, 1), 0.3 * P.lit).multiplyScalar(0.25 + P.lit * 5); heart.position.y = 0.4 + P.open * 0.05; last = P.open; };
    P.glows.push({ y: 0.45, size: () => 1.25 + 0.12 * Math.sin(U.uTime.value * 1.6) + P.lit * 1.6, color: c, k: () => 0.24 + 0.07 * Math.sin(U.uTime.value * 1.6) + P.lit * 0.45 });
  },
  mote(P) {
    const c = new THREE.Color(1, 0.8, 0.4); const s = new THREE.Group(); P.group.add(s); P.got = 0;
    const mat = P.keep(new THREE.MeshBasicMaterial()); const star = P.keep(merge([at(new THREE.OctahedronGeometry(0.06, 0), 0, 0, 0, 0, 0, 0, [0.6, 1.5, 0.6]), at(new THREE.OctahedronGeometry(0.06, 0), 0, 0, 0, 0, 0, 0, [1.25, 0.5, 0.5]), at(new THREE.OctahedronGeometry(0.06, 0), 0, 0, 0, 0, 0, 0, [0.5, 0.5, 1.25])])); const o = P.add(star, mat, false, s); o.receiveShadow = false;
    P.tick = (dt, t) => { s.position.y = Y + Math.sin(t * 1.4 + P.p.x * 2 + P.p.y) * 0.03; s.rotation.y = t * (0.7 + P.lit * 2.5); s.scale.setScalar(1 + P.lit * 0.55); mat.color.copy(c).multiplyScalar(0.75 + P.lit * 5); };
    P.glows.push({ y: Y, size: () => 0.42 + P.lit * 0.75, color: c, k: () => 0.28 + P.lit * 0.65 });
  },
};
export function buildPiece(p, world) { const P = new Piece(p); BUILD[p.t](P, world); return P; }

/** raíles de latón embutidos en el suelo */
export function buildRail(cells) {
  const m = pm(); const a = cells[0]; const b = cells[cells.length - 1]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const list = [];
  for (const s of [-1, 1]) list.push(at(new THREE.BoxGeometry(len + 0.5, 0.035, 0.026), 0, 0.03, s * 0.17));
  cells.forEach((_, i) => { const x = -len / 2 + (len * i) / (cells.length - 1); list.push(at(new THREE.BoxGeometry(0.05, 0.022, 0.38), x, 0.022, 0)); });
  for (const s of [-1, 1]) { list.push(at(new THREE.SphereGeometry(0.045, 14, 10), s * (len / 2 + 0.25), 0.05, 0.17), at(new THREE.SphereGeometry(0.045, 14, 10), s * (len / 2 + 0.25), 0.05, -0.17), at(new THREE.BoxGeometry(0.03, 0.04, 0.34), s * (len / 2 + 0.25), 0.035, 0)); }
  const g = merge(list); const me = new THREE.Mesh(g, m.brass); me.castShadow = me.receiveShadow = true; me.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); me.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); return me;
}
export { haloMat, geos, pm, mirrorMat };
