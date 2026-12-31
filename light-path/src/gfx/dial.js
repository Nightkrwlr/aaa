/** Flor de luz: ocho pétalos que se abren alrededor de la pieza elegida y señalan hacia dónde sale el rayo. */
import * as THREE from 'three';
const SIZE = 3.7; const TAU = Math.PI * 2;
export class Dial {
  constructor(scene) {
    this.u = { uOpen: { value: 0 }, uDir: { value: 0 }, uHand: { value: 0 }, uHold: { value: 0 }, uBack: { value: 0 }, uLit: { value: 1 }, uT: { value: 0 }, uC: { value: new THREE.Color(1, 0.9, 0.7) } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: 'varying vec2 p; void main(){ vec4 w=modelMatrix*vec4(position,1.); p=(uv-.5)*vec2(1.,-1.)*' + SIZE.toFixed(1) + '; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */`varying vec2 p; uniform float uOpen,uDir,uHand,uHold,uBack,uLit,uT; uniform vec3 uC;
      const float PI=3.14159265;
      float wrap(float a){ return mod(a+PI,2.*PI)-PI; }
      float line(float d,float w){ float f=fwidth(d); return smoothstep(w+f,w-f*.2,abs(d)); }
      void main(){
        float r=length(p); if(r>1.84) discard; float a=atan(p.y,p.x); vec3 warm=vec3(1.,.86,.62); vec3 c=vec3(0.); float shade=0.;
        // velo oscuro para que la flor se lea sobre cualquier suelo
        shade=.42*smoothstep(1.8,.7,r)*smoothstep(.1,.45,r)*uOpen;
        float k=floor(a/(PI*.25)+.5); float dir=k*PI*.25; float near=abs(wrap(dir-uDir)); float sel=exp(-near*near*14.); float back=uLit*exp(-pow(wrap(dir-uBack),2.)*20.);
        // cada pétalo se abre un instante después del anterior, empezando por el elegido
        float o=smoothstep(0.,1.,clamp(uOpen*1.9-near*.29,0.,1.)); float l=wrap(a-dir); float u=r*cos(l),v=r*sin(l);
        float s0=mix(.3,.6,o); float len=mix(.12,.62+.2*sel,o); float t=clamp((u-s0)/len,0.,1.); float w=(.115+.05*sel)*o*pow(sin(PI*pow(t,.8)),.85); float in_=step(s0,u)*step(u,s0+len);
        float d=abs(v)-w; float f=(fwidth(p.x)+fwidth(p.y))*.8+.002; float fill=smoothstep(f,-f,d)*in_; float rim=exp(-abs(d)*46.)*in_*smoothstep(0.,.06,w);
        float vein=exp(-abs(v)*60.)*smoothstep(.05,.4,t)*smoothstep(1.,.6,t)*in_; float keep=1.-back*.75; vec3 pc=mix(warm,uC,.35+.65*sel);
        float breathe=.9+.1*sin(uT*3.+k); c+=pc*fill*mix(.10+.10*t,.75+.75*t,sel)*keep*breathe; c+=pc*rim*mix(.62,1.7,sel)*keep; c+=mix(pc,vec3(1.),.5)*vein*mix(.22,1.2,sel)*keep; shade=max(shade,fill*mix(.25,.5,sel)*uOpen);
        // aro interior, con el brillo hacia el lado elegido
        float da=wrap(a-uDir); float toward=exp(-da*da*5.); c+=mix(warm,uC,toward)*line(r-.5*mix(.6,1.,uOpen),.007)*(.35+1.6*toward);
        // aro exterior de puntos y cuenta que acompaña al dedo
        float R=1.6; float tick=wrap(a*16.)/16.; float dotm=smoothstep(.034,.012,length(vec2(tick*R,r-R))); c+=warm*dotm*(.3+.9*toward);
        float ha=wrap(a-uHand); float bead=exp(-(ha*ha*R*R+(r-R)*(r-R))*260.); c+=mix(uC,vec3(1.),.6)*bead*2.2*uHold; float arc=line(r-R,.008)*smoothstep(.02,-.02,abs(wrap(a-mix(uDir,uDir+wrap(uHand-uDir),.5)))-abs(wrap(uHand-uDir))*.5); c+=uC*arc*1.2*uHold;
        // resplandor hacia donde sale la luz
        c+=uC*exp(-da*da*16.)*smoothstep(.3,.7,r)*smoothstep(1.8,.8,r)*.28;
        gl_FragColor=vec4(c*uOpen,clamp(shade,0.,.6)); }` });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; scene.add(this.mesh); this.open = 0;
  }
  /** P: pieza elegida o null · dir: ángulo de salida · hand: ángulo del dedo o null · back: de dónde viene la luz o null */
  update(dt, t, P, dir, hand, back, color) {
    const u = this.u; const ease = (k) => 1 - Math.exp(-dt * k); const near = (cur, to, k) => { let d = (to - cur) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return cur + d * ease(k); };
    if (P) {
      if (this.P !== P || this.open < 0.02) { this.open = Math.min(this.open, 0.25); u.uDir.value = dir; u.uHand.value = hand ?? dir; } this.P = P; const g = P.group.position; this.mesh.position.set(g.x, 0.16, g.z);
      u.uDir.value = near(u.uDir.value, dir, 24); u.uHand.value = near(u.uHand.value, hand ?? dir, 40); u.uC.value.lerp(color, ease(12)); u.uLit.value = back == null ? 0 : 1; if (back != null) u.uBack.value = back;
    }
    this.open += ((P ? 1 : 0) - this.open) * ease(P ? 13 : 8); u.uHold.value += ((P && hand != null ? 1 : 0) - u.uHold.value) * ease(14); u.uOpen.value = this.open; u.uT.value = t; this.mesh.visible = this.open > 0.01;
  }
}
