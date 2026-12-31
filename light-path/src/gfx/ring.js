/** Aro de giro alrededor de una pieza, con dos asas unidas al eje del espejo y una marca por cada posición. */
import * as THREE from 'three';
export const RING_Y = 0.35;
export class Ring {
  constructor(scene, free = false) {
    this.u = { uOpen: { value: 0 }, uAng: { value: 0 }, uGrip: { value: 0 }, uHold: { value: 0 }, uLock: { value: 0 }, uT: { value: 0 }, uFree: { value: free ? 1 : 0 }, uC: { value: new THREE.Color(1, 0.86, 0.6) } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: 'varying vec2 p; void main(){ p=(uv-.5)*vec2(1.,-1.)*3.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */`varying vec2 p; uniform float uOpen,uAng,uGrip,uHold,uLock,uT,uFree; uniform vec3 uC; const float PI=3.14159265;
      float wrap(float a){ return mod(a+PI,2.*PI)-PI; }
      void main(){
        float r=length(p)/mix(.7,1.,uOpen); if(r>1.5) discard; float a=atan(p.y,p.x); float f=(fwidth(p.x)+fwidth(p.y))*.6; vec3 warm=vec3(1.,.86,.6); vec3 c=vec3(0.);
        #define EDGE(d) smoothstep(f,-f,d)
        // pista oscura translúcida para que se lea sobre cualquier suelo
        float band=EDGE(abs(r-1.)-.105); float shade=.26*band+.2*smoothstep(1.42,1.1,r)*smoothstep(.45,.95,r);
        c+=warm*EDGE(abs(abs(r-1.)-.105)-.007)*.75+vec3(.5,.42,.62)*band*.16;
        // una marca por posición (22,5°); se encienden las que señala el espejo
        float k=floor(a/(PI/8.)+.5)*PI/8.; float off=(a-k)*r; float on=pow(abs(cos(k-uAng)),60.); c+=(1.-uFree)*mix(warm*.55,vec3(1.,.95,.85)*2.,on*uLock)*EDGE(max(abs(off)-mix(.009,.017,on),abs(r-1.215)-mix(.035,.055,on)));
        if(uFree>.5){ // giro libre: regla graduada cada 3°, sin posiciones marcadas
          float s3=PI/60.; float n=floor(a/s3+.5); float o3=abs(a-n*s3)*r; float five=step(abs(mod(n+.5,5.)-.5),.1); float lit=pow(abs(cos(a-uAng)),40.); c+=warm*mix(.3,1.3,lit)*mix(.6,1.,five)*EDGE(max(o3-.0035,abs(r-1.165-.018*five)-.016-.018*five)); }
        // eje y asas: giran con el espejo
        vec2 q=mat2(cos(uAng),-sin(uAng),sin(uAng),cos(uAng))*p/mix(.7,1.,uOpen); q=vec2(abs(q.x),q.y*sign(q.x+1e-5)); c+=uC*EDGE(max(abs(q.y)-.008,abs(q.x-.64)-.25))*.8;
        float kn=length(q-vec2(1.,0.)); float knob=EDGE(kn-.125); c=mix(c,mix(warm,uC,.5)*(1.15+.5*uHold+.5*uLock),knob); c+=vec3(1.)*EDGE(kn-.045)*.9; c+=uC*exp(-max(kn-.12,0.)*13.)*(.35+.25*uHold)*(1.-knob); shade=max(shade,knob);
        // flechas a los lados de cada asa mientras nadie lo toca
        float s=atan(q.y,q.x); float w=abs(s)-(.25+.02*sin(uT*3.)); float tri=max(abs(r-1.)-.055*(1.-w/.09),max(-w,w-.09)); c+=warm*EDGE(tri)*1.1*(1.-uHold);
        // tramo iluminado bajo el dedo
        float g=wrap(a-uGrip); c+=uC*exp(-g*g*9.)*band*.55*uHold;
        gl_FragColor=vec4(c*uOpen,clamp(shade,0.,.85)*uOpen); }` });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; scene.add(this.mesh); this.open = 0;
  }
  update(dt, t, P, R, grip, locked, color) {
    const u = this.u; const e = (k) => 1 - Math.exp(-dt * k);
    if (P) { if (this.P !== P) { this.P = P; this.open = 0; } this.mesh.position.set(P.group.position.x, RING_Y, P.group.position.z); this.mesh.scale.setScalar(R); u.uAng.value = P.angle; if (grip != null) u.uGrip.value = grip; u.uC.value.lerp(color, e(12)); }
    this.open += ((P ? 1 : 0) - this.open) * e(P ? 16 : 12); if (!P && this.open < 0.02) this.P = null; u.uHold.value += ((grip != null ? 1 : 0) - u.uHold.value) * e(16); u.uLock.value += ((locked ? 1 : 0) - u.uLock.value) * e(26); u.uOpen.value = this.open; u.uT.value = t; this.mesh.visible = this.open > 0.01;
  }
}
