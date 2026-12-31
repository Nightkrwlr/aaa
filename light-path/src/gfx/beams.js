/** Haces de luz: cinta volumétrica, mapa de irradiancia visto desde arriba, destellos y polvo iluminado. */
import * as THREE from 'three';
import { U, NOISE, BEAM_Y, BEAM_GLSL, WAKE_GLSL, pick, rng } from './shared.js';
const MAX = 128;

export class Beams {
  constructor(renderer, scene, quality) {
    this.renderer = renderer; const q = new THREE.PlaneGeometry(1, 1); const ig = new THREE.InstancedBufferGeometry(); ig.index = q.index; ig.setAttribute('position', q.attributes.position); ig.setAttribute('uv', q.attributes.uv);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.u = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    ig.setAttribute('iA', this.a); ig.setAttribute('iC', this.c); ig.setAttribute('iU', this.u); ig.instanceCount = 0; this.geo = ig;
    // cinta orientada a cámara. iU = (u inicial, longitud, desvanecer al final, ancho)
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: pick('uTime'),
      vertexShader: `attribute vec4 iA,iC,iU; varying vec2 q; varying vec4 vC; varying vec3 vU; void main(){ vec3 a=vec3(iA.x,${BEAM_Y},iA.y),b=vec3(iA.z,${BEAM_Y},iA.w); vec3 d=b-a; float L=length(d); d/=max(L,1e-4); float w=.36*iU.w; float t=uv.x; vec3 p=mix(a-d*.05,b+d*.05,t); vec3 V=normalize(cameraPosition-p); vec3 s=normalize(cross(d,V)); p+=s*position.y*2.*w; q=vec2(t*(L+.1)-.05,uv.y*2.-1.); vC=iC; vU=vec3(iU.x,L,iU.z); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 q; varying vec4 vC; varying vec3 vU; uniform float uTime; ${NOISE}
      void main(){ float r=abs(q.y); float u=q.x+vU.x; float n=vn(vec2(u*2.2-uTime*1.5,q.y*1.6+uTime*.12)); float n2=vn(vec2(u*7.-uTime*3.6,q.y*5.));
        float core=exp(-r*r*620.); float mid=exp(-r*r*78.); float halo=pow(1.-smoothstep(0.,1.,r),2.6)*exp(-r*2.6);
        float cap=smoothstep(-.05,.02,q.x)*smoothstep(vU.y+.05,vU.y-.02,q.x); float end=mix(1.,pow(clamp(1.-q.x/max(vU.y,.01),0.,1.),1.3),vU.z);
        vec3 c=mix(vC.rgb,vec3(1.),.72)*core*4.6+vC.rgb*mid*(1.3+.6*n2)+vC.rgb*halo*(.2+.42*n); float pulse=exp(-pow((fract(u*.16-uTime*.55)-.5)*13.,2.)); c+=vC.rgb*mid*pulse*1.5; gl_FragColor=vec4(c*vC.a*cap*end,1.); }` });
    this.mesh = new THREE.Mesh(ig, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh);
    // mapa de irradiancia
    const S = quality.high ? 512 : 256; this.rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType, depthBuffer: false }); U.uBeamMap.value = this.rt.texture;
    this.mapMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, uniforms: pick('uBeamRect'), side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 iA,iC,iU; varying vec2 p; varying vec4 vA,vC; varying float fade; uniform vec4 uBeamRect; void main(){ vec2 a=iA.xy,b=iA.zw; vec2 d=b-a; float L=max(length(d),1e-4); d/=L; vec2 s=vec2(-d.y,d.x); float R=1.7; p=mix(a-d*R,b+d*R,uv.x)+s*position.y*2.*R; vA=iA; vC=iC; fade=iU.z; vec2 uvv=(p-uBeamRect.xy)*uBeamRect.zw; gl_Position=vec4(uvv*2.-1.,0.,1.); }',
      fragmentShader: 'varying vec2 p; varying vec4 vA,vC; varying float fade; void main(){ vec2 d=vA.zw-vA.xy; float L=max(dot(d,d),1e-6); float t=clamp(dot(p-vA.xy,d)/L,0.,1.); float r=distance(p,vA.xy+d*t); float k=(1./(1.+r*r*26.)-.0135)*smoothstep(1.7,1.1,r); float e=mix(1.,1.-t,fade); float sh=exp(-r*r*420.); gl_FragColor=vec4(vC.rgb*vC.a*k*e*1.25,vC.a*sh*e); }' });
    this.mapScene = new THREE.Scene(); const mm = new THREE.Mesh(ig, this.mapMat); mm.frustumCulled = false; this.mapScene.add(mm); this.cam = new THREE.Camera();
    // luces puntuales (fuente, lotos, faroles) dentro del mismo mapa y destellos visibles
    const G = 160; const pg = new THREE.InstancedBufferGeometry(); pg.index = q.index; pg.setAttribute('position', q.attributes.position); pg.setAttribute('uv', q.attributes.uv); this.gP = new THREE.InstancedBufferAttribute(new Float32Array(G * 4), 4).setUsage(THREE.DynamicDrawUsage); this.gC = new THREE.InstancedBufferAttribute(new Float32Array(G * 4), 4).setUsage(THREE.DynamicDrawUsage); pg.setAttribute('iP', this.gP); pg.setAttribute('iC', this.gC); this.gGeo = pg; this.gMax = G; pg.instanceCount = 0;
    const flare = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: pick('uTime'),
      vertexShader: 'attribute vec4 iP,iC; varying vec2 q; varying vec4 vC; void main(){ q=uv*2.-1.; vC=iC; vec4 mv=viewMatrix*vec4(iP.xyz,1.); mv.xy+=position.xy*iP.w; mv.z+=.12; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec2 q; varying vec4 vC; uniform float uTime; void main(){ float r=length(q); if(r>1.) discard; float g=exp(-r*r*9.)*.55+exp(-r*r*90.)*1.2; float ray=0.; if(vC.a>.5){ float a=uTime*.12; vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*q; ray=exp(-abs(p.x)*46.)*exp(-abs(p.y)*4.5)+exp(-abs(p.y)*46.)*exp(-abs(p.x)*4.5); p=mat2(.7071,-.7071,.7071,.7071)*p; ray+=.5*(exp(-abs(p.x)*60.)*exp(-abs(p.y)*8.)+exp(-abs(p.y)*60.)*exp(-abs(p.x)*8.)); } gl_FragColor=vec4(vC.rgb*(g+ray*1.1)*smoothstep(1.,.6,r),1.); }' });
    this.flares = new THREE.Mesh(pg, flare); this.flares.frustumCulled = false; this.flares.renderOrder = 21; scene.add(this.flares);
    const pm2 = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: pick('uBeamRect'), vertexShader: 'attribute vec4 iP,iC; varying vec2 q; varying vec4 vC; uniform vec4 uBeamRect; void main(){ q=uv*2.-1.; vC=iC; vec2 p=iP.xz+position.xy*iP.w*1.7; gl_Position=vec4((p-uBeamRect.xy)*uBeamRect.zw*2.-1.,0.,1.); }', fragmentShader: 'varying vec2 q; varying vec4 vC; void main(){ float r=length(q); float k=max(1./(1.+r*r*9.)-.1,0.); gl_FragColor=vec4(vC.rgb*k*.75,0.); }' });
    const pmesh = new THREE.Mesh(pg, pm2); pmesh.frustumCulled = false; this.mapScene.add(pmesh);
    // polvo en suspensión: invisible hasta que lo cruza la luz, y luciérnagas
    const N = quality.high ? 2600 : 1100; const pos = new Float32Array(N * 3); const s = new Float32Array(N * 2); const r = rng(4); for (let i = 0; i < N; i++) { pos[i * 3] = r(); pos[i * 3 + 1] = r(); pos[i * 3 + 2] = r(); s[i * 2] = r(); s[i * 2 + 1] = i < N * 0.045 ? 1 : 0; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('aS', new THREE.BufferAttribute(s, 2));
    this.dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...pick('uTime', 'uBeamMap', 'uBeamRect', 'uWake', 'uWakeCol', 'uSunCol'), uPx: { value: 1 } },
      vertexShader: `attribute vec2 aS; varying vec3 vC; uniform float uTime,uPx; ${BEAM_GLSL} ${WAKE_GLSL} void main(){ vec2 sz=1./uBeamRect.zw; vec3 p=position; vec3 dr=vec3(sin(uTime*.11+aS.x*40.),sin(uTime*.17+aS.x*70.),cos(uTime*.13+aS.x*55.)); vec3 w; w.x=uBeamRect.x+fract(p.x+uTime*.0022)*sz.x; w.z=uBeamRect.y+p.z*sz.y; w.y=.08+p.y*1.15; w+=dr*vec3(.25,.12,.25); if(aS.y>.5){ w.y=.25+p.y*1.7; w+=dr*.7; }
        vec4 mv=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mv; float tw=.5+.5*sin(uTime*(1.+aS.x*3.)+aS.x*60.); vec3 b=beamAt(w.xz); float dy=w.y-${BEAM_Y}; b*=exp(-dy*dy*22.); vC=b*b*1.3*(.4+tw)*(1.-aS.y)+aS.y*vec3(1.,.72,.28)*pow(tw,3.)*1.6; float s=aS.y>.5?.05:.016+.016*aS.x; gl_PointSize=clamp(s*uPx/-mv.z,1.,16.); if(dot(vC,vec3(1.))<.004) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: 'varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(min(vC,vec3(4.))*exp(-r*r*4.)*smoothstep(1.,.7,r),1.); }' });
    this.dust = new THREE.Points(dg, this.dustMat); this.dust.frustumCulled = false; this.dust.renderOrder = 22; scene.add(this.dust);
  }
  area(w, h) { const W = w + 7; const H = h + 7; U.uBeamRect.value.set(-W / 2, -H / 2, 1 / W, 1 / H); }
  begin() { this.n = 0; this.g = 0; }
  /** segmento visible; alpha ya incluye desvanecidos */
  seg(x0, z0, x1, z1, col, alpha, u0, fadeEnd, width = 1) { if (this.n >= MAX || alpha < 0.004) return; const i = this.n++ * 4; const { a, c, u } = this; a.array[i] = x0; a.array[i + 1] = z0; a.array[i + 2] = x1; a.array[i + 3] = z1; c.array[i] = col.r; c.array[i + 1] = col.g; c.array[i + 2] = col.b; c.array[i + 3] = alpha; u.array[i] = u0; u.array[i + 1] = 0; u.array[i + 2] = fadeEnd ? 1 : 0; u.array[i + 3] = width; }
  glow(x, y, z, size, col, k, rays = 0) { if (this.g >= this.gMax || k < 0.004) return; const i = this.g++ * 4; const { gP, gC } = this; gP.array[i] = x; gP.array[i + 1] = y; gP.array[i + 2] = z; gP.array[i + 3] = size; gC.array[i] = col.r * k; gC.array[i + 1] = col.g * k; gC.array[i + 2] = col.b * k; gC.array[i + 3] = rays; }
  end() {
    this.a.needsUpdate = this.c.needsUpdate = this.u.needsUpdate = this.gP.needsUpdate = this.gC.needsUpdate = true; this.geo.instanceCount = this.n; this.gGeo.instanceCount = this.g; this.mesh.visible = this.n > 0; this.flares.visible = this.g > 0;
    const r = this.renderer; const t = r.getRenderTarget(); const ac = r.autoClear; r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.autoClear = false; r.clear(true, false, false); r.render(this.mapScene, this.cam); r.autoClear = ac; r.setRenderTarget(t);
  }
}

/** pétalos al viento cuando el mundo despierta */
export class Petals {
  constructor(scene, colors) {
    const n = 260; const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 0.7, 2, 1); const p = q.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getX(i) ** 2 * 0.7); g.index = q.index; g.setAttribute('position', p); const s = new Float32Array(n * 4); const r = rng(8); for (let i = 0; i < n * 4; i++) s[i] = r(); g.setAttribute('iS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { ...pick('uTime', 'uSunCol', 'uSkyTop'), uK: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } },
      vertexShader: 'attribute vec4 iS; varying vec3 vC; varying float vA; uniform float uTime,uK; uniform vec3 uA,uB,uSunCol,uSkyTop; mat3 rot(vec3 a){ vec3 s=sin(a),c=cos(a); return mat3(c.z*c.y,s.z*c.y,-s.y,c.z*s.y*s.x-s.z*c.x,s.z*s.y*s.x+c.z*c.x,c.y*s.x,c.z*s.y*c.x+s.z*s.x,s.z*s.y*c.x-c.z*s.x,c.y*c.x); } void main(){ float t=uTime*(.045+.03*iS.w)+iS.x; float f=fract(t); vec3 c=vec3((iS.y-.5)*17.+f*5.-2.+sin(uTime*.7+iS.x*30.)*.4,4.2-f*5.,(iS.z-.5)*14.+cos(uTime*.6+iS.y*30.)*.4); mat3 R=rot(vec3(uTime*(.8+iS.x),uTime*(.6+iS.y),iS.z*6.)); vec3 p=c+R*position*(.07+.05*iS.w); vec3 n=R*vec3(0.,0.,1.); vC=mix(uA,uB,iS.w)*(.45+uSkyTop*.4+uSunCol*(.18+.3*abs(n.y))); vA=uK*smoothstep(0.,.08,f)*smoothstep(1.,.9,f)*step(iS.y*.999,uK); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ if(vA<.02) discard; gl_FragColor=vec4(vC,vA); }' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; scene.add(this.mesh); this.set(0);
  }
  palette(a, b) { this.mat.uniforms.uA.value.set(a); this.mat.uniforms.uB.value.set(b); }
  set(k) { this.mat.uniforms.uK.value = k; this.mesh.visible = k > 0.01; }
}
