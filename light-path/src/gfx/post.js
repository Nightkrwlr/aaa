/** Posproceso propio en HDR: bloom físico por niveles, profundidad de campo suave, rayos de sol, mapeo tonal y color. */
import * as THREE from 'three';
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mk = (fs, u, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv; ${fs}`, uniforms: u, depthTest: false, depthWrite: false, ...extra });
const N = 6;
export class Post {
  constructor(renderer, quality) {
    this.r = renderer; this.q = quality; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const depth = new THREE.DepthTexture(4, 4); depth.type = THREE.UnsignedIntType;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality.msaa, depthTexture: depth });
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.dn = Array.from({ length: N }, rt); this.up = Array.from({ length: N - 1 }, rt);
    this.mDown = mk(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c=texture2D(t,vUv+o*px).rgb; c=min(max(c,0.),vec3(24.)); if(first>.5) c/=1.+max(c.r,max(c.g,c.b))*.12; return c; }
      void main(){ vec3 a=s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)); vec3 b=s(vec2(-2.,-2.))+s(vec2(2.,-2.))+s(vec2(-2.,2.))+s(vec2(2.,2.)); vec3 c=s(vec2(0.,-2.))+s(vec2(0.,2.))+s(vec2(-2.,0.))+s(vec2(2.,0.)); gl_FragColor=vec4(a*.125+b*.03125+c*.0625+s(vec2(0.))*.125,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.mUp = mk(`uniform sampler2D t,b; uniform vec2 px; uniform float k; void main(){ vec3 c=texture2D(t,vUv).rgb*4.; c+=(texture2D(t,vUv+px*vec2(-1.,0.)).rgb+texture2D(t,vUv+px*vec2(1.,0.)).rgb+texture2D(t,vUv+px*vec2(0.,-1.)).rgb+texture2D(t,vUv+px*vec2(0.,1.)).rgb)*2.; c+=texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px).rgb; gl_FragColor=vec4(mix(texture2D(b,vUv).rgb,c/16.,k),1.); }`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.62 } });
    this.mFin = mk(/* glsl */`uniform sampler2D tScene,tBloom,tSoft,tSoft2,tDepth; uniform vec2 uRes; uniform vec4 uCam; uniform vec3 uSun; uniform vec3 uSunC; uniform float uTime,uExp,uBloom,uFade,uDof,uSat; uniform vec3 uVeil;
      float lin(float d){ float z=d*2.-1.; return 2.*uCam.x*uCam.y/(uCam.y+uCam.x-z*(uCam.y-uCam.x)); }
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537; vec3 b=c*(.983729*c+.432951)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
      void main(){ vec2 q=vUv-.5; float r2=dot(q,q);
        vec2 ca=q*r2*.006; vec3 c=vec3(texture2D(tScene,vUv-ca).r,texture2D(tScene,vUv).g,texture2D(tScene,vUv+ca).b); c=clamp(c,0.,40.);
        float z=lin(texture2D(tDepth,vUv).r); float coc=smoothstep(uCam.w,uCam.w*3.4,abs(z-uCam.z)-uCam.w*.15)*uDof; vec3 s1=texture2D(tSoft,vUv).rgb,s2=texture2D(tSoft2,vUv).rgb; c=mix(c,s1,smoothstep(0.,.55,coc)); c=mix(c,s2,smoothstep(.5,1.,coc)*.75);
        vec3 b=texture2D(tBloom,vUv).rgb; c=mix(c,b,uBloom)+b*b*.03;
        if(uSun.z>.01){ vec2 d=(uSun.xy-vUv)*.055; vec2 u=vUv+d*h(gl_FragCoord.xy); vec3 g=vec3(0.); float w=1.; for(int i=0;i<16;i++){ vec3 x=texture2D(tSoft,u).rgb; float far=step(120.,lin(texture2D(tDepth,u).r)); g+=max(x-.55,0.)*far*w; w*=.93; u+=d; } c+=g*uSunC*uSun.z*.05; }
        c*=uExp*(1.-r2*.62); c=aces(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uSat); c=mix(c,c*c*(3.-2.*c),.18); c+=vec3(.012,.006,.022)*(1.-l)*(1.-l);
        c=mix(12.92*c,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(vec3(.0031308),c)); c=mix(c,uVeil,uFade); c+=(h(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.017; gl_FragColor=vec4(c,1.); }`,
      { tScene: { value: this.main.texture }, tDepth: { value: depth }, tBloom: { value: null }, tSoft: { value: null }, tSoft2: { value: null }, uRes: { value: new THREE.Vector2() }, uCam: { value: new THREE.Vector4(0.1, 400, 14, 5) }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uTime: { value: 0 }, uExp: { value: 1 }, uBloom: { value: 0.17 }, uFade: { value: 0 }, uDof: { value: 1 }, uSat: { value: 1.12 }, uVeil: { value: new THREE.Color(0.02, 0.02, 0.06) } });
  }
  size(w, h) { this.main.setSize(w, h); let a = w; let b = h; this.dn.forEach((t, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); if (i < N - 1) this.up[i].setSize(a, b); }); }
  msaa(n) { if (this.main.samples === n) return; this.main.dispose(); this.main.samples = n; }
  draw(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera) {
    const { r } = this; r.setRenderTarget(this.main); r.setClearColor(0, 1); r.clear(); r.render(scene, camera);
    let src = this.main; const d = this.mDown.uniforms; this.dn.forEach((t, i) => { d.t.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.first.value = i ? 0 : 1; this.draw(this.mDown, t); src = t; });
    let up = this.dn[N - 1]; const u = this.mUp.uniforms; for (let i = N - 2; i >= 0; i--) { u.t.value = up.texture; u.b.value = this.dn[i].texture; u.px.value.set(1 / up.width, 1 / up.height); this.draw(this.mUp, this.up[i]); up = this.up[i]; }
    const f = this.mFin.uniforms; f.tBloom.value = this.up[0].texture; f.tSoft.value = this.dn[1].texture; f.tSoft2.value = this.dn[2].texture; f.uCam.value.x = camera.near; f.uCam.value.y = camera.far; this.draw(this.mFin, null);
  }
}
