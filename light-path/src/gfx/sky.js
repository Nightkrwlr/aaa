import * as THREE from 'three';
import { U, pick, SKY, SKY_KEYS, NOISE } from './shared.js';

const VS = 'varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,0.)).xyz; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }';
const FS = (full) => /* glsl */`varying vec3 vD; ${NOISE} ${SKY}
void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d);
${full ? `
  float up=max(d.y,0.);
  // estrellas
  if(uStars>.01){ vec3 q=d*150.; vec3 i=floor(q); float r=h13(i); vec3 o=fract(q)-.5; float tw=.6+.4*sin(uTime*(1.+r*3.)+r*90.);
    float s=smoothstep(.985,1.,r)*smoothstep(.28,.0,length(o))*tw; c+=vec3(1.,.95,.9)*s*uStars*1.6*smoothstep(.02,.4,d.y);
  }
  c+=aurora(d);
  // nubes: dos capas de fbm deformado iluminadas hacia el sol
  if(d.y>.005){ vec2 p=d.xz/(d.y+.16); vec2 w=vec2(uTime*.006,0.); float n=fbm(p*.9+w+fbm(p*1.7-w)*.9); float n2=fbm(p*.9+w+uSunDir.xz*.22+fbm(p*1.7-w)*.9);
    float cov=smoothstep(.62-uCloud*.22,.92-uCloud*.12,n)*smoothstep(.0,.14,d.y); float lit=clamp(.45+(n-n2)*3.2,0.,1.4); float s=pow(max(dot(d,uSunDir),0.),8.);
    vec3 cc=mix(mix(uSkyMid,uSkyTop,.35),uCloudCol,lit)+uSunCol*s*.35*lit; c=mix(c,cc,cov*.82); }
  float s=dot(d,uSunDir); float disc=smoothstep(1.-uDisc,1.-uDisc*.82,s); c+=uSunCol*disc*3.2;
  // bruma del horizonte
  c=mix(c,uFogCol,exp(-up*13.)*.55);
` : 'c+=aurora(d)*.8;'}
  gl_FragColor=vec4(max(c,0.),1.); }`;
const mat = (full) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS(full), uniforms: pick(...SKY_KEYS), side: THREE.BackSide, depthWrite: false, depthTest: full });

export class Sky {
  constructor(renderer) {
    const geo = new THREE.IcosahedronGeometry(1, 4);
    this.mesh = new THREE.Mesh(geo, mat(true)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000; // al final de los opacos: solo pinta lo que queda libre
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene(); const m = new THREE.Mesh(geo, mat(false)); m.frustumCulled = false; this.envScene.add(m);
    this.rt = null;
  }
  /** vuelve a hornear la luz ambiente con el cielo actual */
  bake(scene) { const old = this.rt; this.rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 10, { size: 64 }); scene.environment = this.rt.texture; old?.dispose(); }

  /** mezcla noche → amanecer */
  static apply(w, k) {
    const a = w.night; const b = w.dawn; const L = THREE.MathUtils.lerp;
    U.uSkyTop.value.lerpColors(a.top, b.top, k); U.uSkyMid.value.lerpColors(a.mid, b.mid, k); U.uSkyHor.value.lerpColors(a.hor, b.hor, k); U.uGroundCol.value.lerpColors(a.ground, b.ground, k);
    U.uSunCol.value.lerpColors(a.sun, b.sun, k).multiplyScalar(L(a.sunI, b.sunI, k)); U.uSunDir.value.lerpVectors(a.sunDir, b.sunDir, k).normalize();
    U.uFogCol.value.lerpColors(a.fog, b.fog, k); U.uFogDen.value = L(a.den, b.den, k); U.uCloudCol.value.lerpColors(a.cloudCol, b.cloudCol, k);
    U.uStars.value = L(a.stars, b.stars, k); U.uAurora.value = L(a.aurora, b.aurora, k); U.uCloud.value = L(a.cloud, b.cloud, k); U.uDisc.value = L(a.disc, b.disc, k);
  }
}
