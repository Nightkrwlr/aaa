import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { U, pick, SKY, SKY_KEYS, NOISE, BEAM_GLSL, WAKE_GLSL } from './shared.js';

export const WATER_Y = -0.62;
const shader = {
  name: 'LightPathWater',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uDeep: { value: new THREE.Color() }, uShal: { value: new THREE.Color() } },
  vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWP; void main(){ vUv=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: /* glsl */`
uniform sampler2D tDiffuse,uInfo; uniform vec4 uInfoRect; uniform vec3 uDeep,uShal; varying vec4 vUv; varying vec3 vWP;
${NOISE} ${SKY} ${BEAM_GLSL} ${WAKE_GLSL}
float wv(vec2 p){ float t=uTime; return vn(p*1.1+vec2(t*.22,t*.1))*.5+vn(p*2.7-vec2(t*.2,-t*.26))*.27+vn(p*6.3+vec2(-t*.35,t*.3))*.12+sin(p.x*.6+p.y*1.1+t*.7)*.12; }
void main(){
  vec2 p=vWP.xz; vec3 V=cameraPosition-vWP; float dist=length(V); V/=dist;
  float e=.05+dist*.0016; float h=wv(p); vec2 g=vec2(wv(p+vec2(e,0.))-h,wv(p+vec2(0.,e))-h)/e; float calm=1./(1.+dist*.02);
  // onda del despertar sobre el agua
  float wd=wakeD(p); float ring=exp(-wd*wd*1.2)*step(-12.,uWake.z)*exp(-max(uWake.z-14.,0.)*.12); g+=normalize(p-uWake.xy+1e-3)*sin(wd*9.)*ring*.55;
  vec3 n=normalize(vec3(-g.x*.12*calm,1.,-g.y*.12*calm));
  vec4 uv=vUv; uv.xy+=n.xz*uv.w*.55; vec3 refl=texture2DProj(tDiffuse,uv).rgb; { float m=max(refl.r,max(refl.g,refl.b)); float lim=mix(.55,2.2,smoothstep(9.,34.,dist)); refl*=m>lim?(lim+(m-lim)*.18)/m:1.; }
  float F=.03+.97*pow(1.-max(dot(n,V),0.),5.); F=clamp(F*1.15+.05,0.,1.);
  vec2 iu=(p-uInfoRect.xy)*uInfoRect.zw; vec2 in_=step(0.,iu)*step(iu,vec2(1.)); float d=mix(6.,texture2D(uInfo,iu).g,in_.x*in_.y);
  float shore=exp(-max(d-1.15,0.)*1.5); vec3 body=mix(uDeep,uShal,shore*.75);
  body*=.35+dot(uSkyMid+uSkyHor,vec3(.33))*.85;
  // cáusticas y luz de los haces dentro del agua
  float ca=pow(1.-abs(vn(p*3.1+uTime*.25)-vn(p*3.4-uTime*.21+7.))*1.4,9.); body+=uShal*ca*shore*.35*dot(uSunCol,vec3(.33));
  vec3 bl=beamAt(p+n.xz*.8); body+=bl*(uShal*.9+.12)*.8;
  vec3 c=mix(body,refl,F);
  float foam=smoothstep(.12,.0,abs(d-1.32-.09*sin(uTime*.8+vn(p*2.)*5.)+(vn(p*6.)-.5)*.22))*smoothstep(.35,.75,vn(p*13.+uTime*.15)); c+=foam*(uSkyHor*.45+.05);
  // destellos del sol
  vec3 H=normalize(V+uSunDir); float sp=pow(max(dot(normalize(vec3(n.x*3.,1.,n.z*3.)),H),0.),520.); c+=uSunCol*sp*smoothstep(8.,24.,dist)*pow(1.-V.y,3.)*pow(max(dot(-normalize(V.xz),normalize(uSunDir.xz)),0.),10.)*2.;
  c+=uWakeCol*ring*.22;
  gl_FragColor=vec4(fogMix(c,vWP),1.);
}`,
};
export class Water {
  constructor(res) {
    this.mesh = new Reflector(new THREE.PlaneGeometry(420, 420), { textureWidth: res, textureHeight: res, clipBias: 0.002, shader, multisample: 0 });
    Object.assign(this.mesh.material.uniforms, pick('uInfo', 'uInfoRect', 'uBeamMap', 'uBeamRect', 'uWake', 'uWakeCol', ...SKY_KEYS));
    this.mesh.rotation.x = -Math.PI / 2; this.mesh.position.y = WATER_Y; this.mesh.frustumCulled = false;
    this.every = 1; let n = 0; const draw = this.mesh.onBeforeRender; this.mesh.onBeforeRender = (...a) => { if (n++ % this.every === 0) draw.apply(this.mesh, a); };
  }
  palette(w) { this.mesh.material.uniforms.uDeep.value.set(w.water[0]); this.mesh.material.uniforms.uShal.value.set(w.water[1]); }
}
