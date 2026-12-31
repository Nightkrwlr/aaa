/** Aro de giro alrededor de una pieza, con dos asas unidas al eje del espejo y una regla fina, sin posiciones marcadas. */
import * as THREE from 'three';
export const RING_Y = 0.35;
export class Ring {
  constructor(scene) {
    this.u = { uOpen: { value: 0 }, uAng: { value: 0 }, uGrip: { value: 0 }, uHold: { value: 0 }, uT: { value: 0 }, uGoal: { value: 0 }, uHint: { value: 0 }, uOk: { value: 0 }, uC: { value: new THREE.Color(1, 0.86, 0.6) } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: 'varying vec2 p; void main(){ p=(uv-.5)*vec2(1.,-1.)*3.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */`varying vec2 p; uniform float uOpen,uAng,uGrip,uHold,uT,uGoal,uHint,uOk; uniform vec3 uC; const float PI=3.14159265;
      float wrap(float a){ return mod(a+PI,2.*PI)-PI; }
      void main(){
        float r=length(p)/mix(.7,1.,uOpen); if(r>1.5) discard; float a=atan(p.y,p.x); float f=(fwidth(p.x)+fwidth(p.y))*.6; vec3 warm=vec3(1.,.86,.6); vec3 c=vec3(0.);
        #define EDGE(d) smoothstep(f,-f,d)
        // pista oscura translúcida para que se lea sobre cualquier suelo
        float band=EDGE(abs(r-1.)-.105); float shade=.26*band+.2*smoothstep(1.42,1.1,r)*smoothstep(.45,.95,r);
        c+=warm*EDGE(abs(abs(r-1.)-.105)-.007)*.75+vec3(.5,.42,.62)*band*.16;
        // regla graduada cada 3°
        float s3=PI/60.; float n=floor(a/s3+.5); float o3=abs(a-n*s3)*r; float five=step(abs(mod(n+.5,5.)-.5),.1); float lit=pow(abs(cos(a-uAng)),40.); c+=warm*mix(.3,1.3,lit)*mix(.6,1.,five)*EDGE(max(o3-.0035,abs(r-1.165-.018*five)-.016-.018*five));
        // eje y asas: giran con el espejo
        vec2 q=mat2(cos(uAng),-sin(uAng),sin(uAng),cos(uAng))*p/mix(.7,1.,uOpen); q=vec2(abs(q.x),q.y*sign(q.x+1e-5)); c+=uC*EDGE(max(abs(q.y)-.008,abs(q.x-.64)-.25))*.8;
        float kn=length(q-vec2(1.,0.)); float knob=EDGE(kn-.125); c=mix(c,mix(warm,uC,.5)*(1.65+.5*uHold),knob); c+=vec3(1.)*EDGE(kn-.045)*.9; c+=uC*exp(-max(kn-.12,0.)*13.)*(.35+.25*uHold)*(1.-knob); shade=max(shade,knob);
        // flechas a los lados de cada asa mientras nadie lo toca
        float s=atan(q.y,q.x); float w=abs(s)-(.25+.02*sin(uT*3.)); float tri=max(abs(r-1.)-.055*(1.-w/.09),max(-w,w-.09)); c+=warm*EDGE(tri)*1.1*(1.-uHold);
        // tramo iluminado bajo el dedo
        float g=wrap(a-uGrip); c+=uC*exp(-g*g*9.)*band*.55*uHold;
        // pista: marca dorada en la posición buscada y arco desde el asa hasta ella; al llegar se vuelve verde
        if(uHint>.01){ vec3 gold=mix(vec3(1.9,1.15,.3),vec3(.45,1.9,.95),uOk); float beat=.5+.5*sin(uT*5.);
          float sd=s*sign(uGoal); float arc=EDGE(abs(r-1.)-.06)*step(.13,sd)*step(sd,abs(uGoal)-.13); float run=.55+.45*sin(sd*26.-uT*7.); c+=gold*arc*run*.85*uHint; shade=max(shade,arc*.5*uHint);
          vec2 m=mat2(cos(uAng+uGoal),-sin(uAng+uGoal),sin(uAng+uGoal),cos(uAng+uGoal))*p/mix(.7,1.,uOpen); m.x=abs(m.x); float md=length(m-vec2(1.,0.));
          float hoop=EDGE(abs(md-(.185+.02*beat*(1.-uOk)))-.022); c=mix(c,gold*1.25,hoop*uHint); shade=max(shade,hoop*uHint); c+=gold*exp(-max(md-.16,0.)*9.)*(.35+.3*beat)*uHint; c+=gold*EDGE(max(abs(m.y)-.007,abs(m.x-.5)-.3))*.7*uHint; }
        gl_FragColor=vec4(c*uOpen,clamp(shade,0.,.85)*uOpen); }` });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; scene.add(this.mesh); this.open = 0;
  }
  update(dt, t, P, R, grip, color, goal = null, ok = false) {
    const u = this.u; const e = (k) => 1 - Math.exp(-dt * k);
    if (P) { if (this.P !== P) { this.P = P; this.open = 0; } this.mesh.position.set(P.group.position.x, RING_Y, P.group.position.z); this.mesh.scale.setScalar(R); u.uAng.value = P.angle; if (grip != null) u.uGrip.value = grip; u.uC.value.lerp(color, e(12)); }
    this.open += ((P ? 1 : 0) - this.open) * e(P ? 16 : 12); if (!P && this.open < 0.02) this.P = null; u.uHold.value += ((grip != null ? 1 : 0) - u.uHold.value) * e(16); if (goal != null) u.uGoal.value = goal; u.uHint.value += ((goal != null ? 1 : 0) - u.uHint.value) * e(12); u.uOk.value += ((ok ? 1 : 0) - u.uOk.value) * e(14); u.uOpen.value = this.open; u.uT.value = t; this.mesh.visible = this.open > 0.01;
  }
}
