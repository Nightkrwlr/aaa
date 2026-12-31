/** Uniformes y GLSL compartidos por todos los materiales, y `patch`, que mete nuestra iluminación en los materiales de three. */
import * as THREE from 'three';

export const BEAM_Y = 0.62;

export const U = {
  uTime: { value: 0 },
  uBeamMap: { value: null },
  uBeamRect: { value: new THREE.Vector4(-8, -8, 1 / 16, 1 / 16) },
  uInfo: { value: null },
  uInfoRect: { value: new THREE.Vector4(-8, -8, 1 / 16, 1 / 16) },
  uWake: { value: new THREE.Vector4(0, 0, -20, 0) },
  uWakeCol: { value: new THREE.Color(2.2, 1.35, 0.55) },
  // cielo
  uSkyTop: { value: new THREE.Color() }, uSkyMid: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() },
  uGroundCol: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() },
  uStars: { value: 1 }, uAurora: { value: 0 }, uCloud: { value: 0.5 }, uCloudCol: { value: new THREE.Color(1, 1, 1) }, uDisc: { value: 0.0006 },
  uFogCol: { value: new THREE.Color() }, uFogDen: { value: 0.012 },
  // suelo
  uGroundMode: { value: 0 },
  uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uC3: { value: new THREE.Color() }, uC4: { value: new THREE.Color() },
  uBoard: { value: new THREE.Vector2(4, 3) },
};
export const pick = (...k) => Object.fromEntries(k.map((n) => [n, U[n]]));

export const NOISE = /* glsl */`
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
`;

export const SKY_KEYS = ['uSkyTop', 'uSkyMid', 'uSkyHor', 'uGroundCol', 'uSunCol', 'uSunDir', 'uStars', 'uAurora', 'uCloud', 'uCloudCol', 'uDisc', 'uFogCol', 'uFogDen', 'uTime'];
export const SKY = /* glsl */`
uniform vec3 uSkyTop,uSkyMid,uSkyHor,uGroundCol,uSunCol,uSunDir,uCloudCol,uFogCol; uniform float uStars,uAurora,uCloud,uDisc,uFogDen,uTime;
vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uSkyHor,uSkyMid,smoothstep(0.,.24,h)); c=mix(c,uSkyTop,smoothstep(.1,.8,h));
  float s=max(dot(d,uSunDir),0.);
  c+=uSunCol*(pow(s,5.)*.07+pow(s,40.)*.22+pow(s,320.)*.6);
  if(d.y<0.) c=mix(c,uGroundCol,smoothstep(0.,-.3,d.y));
  return c;
}
vec3 aurora(vec3 d){
  if(uAurora<.01||d.y<.03) return vec3(0.);
  vec2 p=d.xz/(d.y+.28); vec3 a=vec3(0.);
  for(int i=0;i<3;i++){ float fi=float(i);
    float w=vn(vec2(p.x*1.1+fi*3.7+uTime*.02,fi*9.+uTime*.013))*2.2-1.1+fi*.55-.4;
    float b=p.y+1.5+w; float curt=exp(-b*b*(9.-fi*2.))*(.45+.55*vn(vec2(p.x*9.+fi*20.,uTime*.12)));
    a+=curt*mix(vec3(.12,.95,.62),vec3(.75,.28,.95),clamp(d.y*1.5+fi*.22,0.,1.)); }
  return a*uAurora*smoothstep(.03,.2,d.y);
}
vec3 fogMix(vec3 c,vec3 wp){
  vec3 v=wp-cameraPosition; float dist=length(v); float f=1.-exp(-pow(max(dist-16.,0.)*uFogDen,1.35));
  float s=pow(max(dot(v/dist,uSunDir),0.),6.); return mix(c,uFogCol+uSunCol*s*.1,f);
}
`;

export const BEAM_GLSL = /* glsl */`
uniform sampler2D uBeamMap; uniform vec4 uBeamRect;
vec3 beamAt(vec2 xz){ vec2 uv=(xz-uBeamRect.xy)*uBeamRect.zw; vec2 e=step(0.,uv)*step(uv,vec2(1.)); return texture2D(uBeamMap,uv).rgb*e.x*e.y; }
vec4 beam4(vec2 xz){ vec2 uv=(xz-uBeamRect.xy)*uBeamRect.zw; vec2 e=step(0.,uv)*step(uv,vec2(1.)); return texture2D(uBeamMap,uv)*e.x*e.y; }
vec3 beamLight(vec3 wp,vec3 n){
  vec3 c=beamAt(wp.xz); float l=dot(c,vec3(.34)); if(l<.002) return vec3(0.);
  const float e=.09; const vec3 k=vec3(.34);
  vec2 g=vec2(dot(beamAt(wp.xz+vec2(e,0.)),k)-dot(beamAt(wp.xz-vec2(e,0.)),k),dot(beamAt(wp.xz+vec2(0.,e)),k)-dot(beamAt(wp.xz-vec2(0.,e)),k))/(l*2.*e);
  float dy=${BEAM_Y.toFixed(2)}-wp.y;
  vec3 L=normalize(vec3(g.x*.35,dy*1.6,g.y*.35)+1e-4);
  return c*(max(dot(n,L),0.)*.8+.2)/(1.+dy*dy*1.1);
}
`;
export const WAKE_GLSL = /* glsl */`
uniform vec4 uWake; uniform vec3 uWakeCol;
float wakeD(vec2 xz){ return uWake.z-distance(xz,uWake.xy); }
`;

/**
 * Añade a un material estándar: luz de los haces, despertar del mundo (color y onda dorada), viento, musgo y suelo de jardín.
 * opts: { wind: amplitud, ground: bool, moss: 0..1, grow: bool (brota con el despertar), twoSide: bool }
 */
export function patch(mat, opts = {}) {
  const key = JSON.stringify(opts); mat.customProgramCacheKey = () => `lp:${key}`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, pick('uTime', 'uBeamMap', 'uBeamRect', 'uWake', 'uWakeCol', 'uInfo', 'uInfoRect', 'uGroundMode', 'uC1', 'uC2', 'uC3', 'uC4', 'uBoard', ...SKY_KEYS));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime; uniform vec4 uWake;\n${opts.wind || opts.grow ? 'attribute float aSeed;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${opts.grow ? `{ vec2 c=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz; float k=clamp((uWake.z-distance(c,uWake.xy)-aSeed*1.6)*.9,0.,1.); k=1.-pow(1.-k,3.); k*=1.+.35*sin(k*3.14159); transformed*=k; }` : ''}`)
      .replace('#include <project_vertex>', `
        vec4 lpw=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          lpw=instanceMatrix*lpw;
        #endif
        lpw=modelMatrix*lpw;
        ${opts.wind ? `{ float t=uTime*1.1; float k=${opts.windRoot ? 'uv.y*uv.y' : '1.'}*${opts.wind.toFixed(3)};
          lpw.x+=(sin(t+lpw.x*.8+lpw.z*.5)+.5*sin(t*2.3+aSeed*20.+lpw.z*2.))*k; lpw.z+=(cos(t*.8+lpw.z*.7)+.4*sin(t*1.9+aSeed*31.))*k*.7; lpw.y+=sin(t*1.7+aSeed*40.)*k*.25; }` : ''}
        vec4 mvPosition=viewMatrix*lpw; gl_Position=projectionMatrix*mvPosition; vWP=lpw.xyz;
        #ifdef USE_INSTANCING
          vWN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
        #else
          vWN=normalize(mat3(modelMatrix)*objectNormal);
        #endif`);
    let f = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; float lpWake; float lpAO=1.;\n${NOISE}\n${SKY}\n${BEAM_GLSL}\n${WAKE_GLSL}\n${opts.moss && !opts.ground ? 'uniform vec3 uC2,uC3;' : ''}\n${opts.ground ? GROUND : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        lpWake=smoothstep(0.,1.6,wakeD(vWP.xz)+(vn(vWP.xz*3.)-.5)*.7);
        ${opts.ground ? 'lpGround(diffuseColor.rgb);' : ''}
        ${opts.moss ? `{ float m=smoothstep(.45,.8,normalize(vWN).y+(vn3(vWP*7.)-.5)*.7+(vn3(vWP*24.)-.5)*.3)*${opts.moss.toFixed(2)}; float g=vn3(vWP*13.); float st=vn3(vec3(vWP.x*2.,vWP.y*15.+vn3(vWP*3.)*5.,vWP.z*2.)); diffuseColor.rgb*=.55+.42*vn3(vWP*4.)+.34*st+.3*(vn3(vWP*30.)-.5); diffuseColor.rgb*=mix(vec3(1.06,1.,.92),vec3(.92,.98,1.08),vn3(vWP*2.3+5.)); diffuseColor.rgb=mix(diffuseColor.rgb,mix(uC2,uC3,g)*(.75+.5*vn3(vWP*40.)),m); lpAO*=mix(.55,1.,smoothstep(0.,.45,vWP.y+.02)); }` : ''}
        { float l=dot(diffuseColor.rgb,vec3(.3,.55,.15)); diffuseColor.rgb=mix(mix(vec3(l),diffuseColor.rgb,.62)*.92,diffuseColor.rgb*1.06,lpWake); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${opts.trans ? '#ifdef DOUBLE_SIDED\n normal*=faceDirection;\n#endif' : ''}
        ${opts.moss ? `{ vec3 q=vWP*9.; vec3 b=vec3(vn3(q),vn3(q+31.),vn3(q+67.))-.5; q=vWP*27.; b+=(vec3(vn3(q),vn3(q+31.),vn3(q+67.))-.5)*.7; q=vWP*70.; b+=(vec3(vn3(q),vn3(q+31.),vn3(q+67.))-.5)*.45; normal=normalize(normal+(viewMatrix*vec4(b,0.)).xyz*.62*${Math.min(1, opts.moss + 0.2).toFixed(2)}); }` : ''}
        ${opts.ground ? 'normal=normalize((viewMatrix*vec4(lpN,0.)).xyz);' : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${opts.ground ? 'roughnessFactor=lpR;' : ''}`)
      .replace('#include <opaque_fragment>', `
        { vec3 nW=normalize((vec4(normal,0.)*viewMatrix).xyz); outgoingLight*=lpAO;
          vec3 bl=beamLight(vWP,nW); outgoingLight+=diffuseColor.rgb*bl*${opts.metalBeam ? '.4' : '1.25'};
          ${opts.trans ? 'outgoingLight+=diffuseColor.rgb*pow(max(dot(normalize(vWP-cameraPosition),uSunDir),0.),3.)*uSunCol*.25;' : ''}
          ${opts.ground ? `if(lpGloss>.01){ vec3 V=normalize(vWP-cameraPosition); vec3 R=reflect(V,normalize(mix(vec3(0.,1.,0.),nW,.22))); if(R.y>.02){ vec3 q=vWP+R*((${BEAM_Y.toFixed(2)}-vWP.y)/R.y); vec4 b=beam4(q.xz); float F=.12+.88*pow(1.-max(-dot(V,nW),0.),4.); outgoingLight+=(b.rgb/(dot(b.rgb,vec3(.34))+.02))*b.a*2.6*lpGloss*F; outgoingLight+=skyBase(R)*lpGloss*F*.55; } }` : ''}
          float wd=wakeD(vWP.xz); outgoingLight+=uWakeCol*exp(-wd*wd*3.5)*(.25+diffuseColor.rgb)*step(-12.,uWake.z)*exp(-max(uWake.z-9.,0.)*.4)*step(uWake.z,90.);
          outgoingLight=fogMix(outgoingLight,vWP); }
        #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  return mat;
}

/** suelo: arena rastrillada (0), losas entre musgo (1) o lago helado (2). R = distancia al objeto, G = distancia al borde del tablero, B = oclusión */
const GROUND = /* glsl */`
uniform sampler2D uInfo; uniform vec4 uInfoRect; uniform float uGroundMode; uniform vec3 uC1,uC2,uC3,uC4; uniform vec2 uBoard;
vec3 lpN; float lpR; float lpGloss=0.;
vec4 infoAt(vec2 p){ return texture2D(uInfo,(p-uInfoRect.xy)*uInfoRect.zw); }
float rake(vec2 p,float dObj){
  float ring=step(dObj,.93); float ph=ring>.5?dObj*7.5:(p.y+sin(p.x*.55)*.16)*7.5;
  float w=fwidth(ph); float a=abs(fract(ph)-.5)*2.; a=smoothstep(.08,.92,a);
  float edge=smoothstep(.0,.05,abs(dObj-.93)); return a*edge*(1.-smoothstep(.35,.9,w));
}
float slab(vec2 p,out float id){
  vec2 c=floor(p+.5); id=h12(c+7.); vec2 q=p-c; q+=(vec2(h12(c+3.),h12(c+5.))-.5)*.06; q+=(vec2(vn(p*3.1),vn(p*3.1+9.))-.5)*.07;
  float r=.16; vec2 b=abs(q)-(.43-.03*id)+r; return length(max(b,0.))+min(max(b.x,b.y),0.)-r;
}
float crack(vec2 p){ float m=1.; vec2 i=floor(p),f=fract(p); float a=8.,b=8.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=vec2(h12(i+g),h12(i+g+41.)); float d=length(g+o-f); if(d<a){b=a;a=d;}else if(d<b)b=d; } return b-a; }
float gH(vec2 p,vec4 I,float mossy){
  float h=0.;
  if(uGroundMode<.5) h=rake(p,I.r)*.028+vn(p*60.)*.004;
  else if(uGroundMode<1.5){ float id; float s=slab(p,id); h=smoothstep(.03,-.04,s)*.05+vn(p*14.+id*9.)*.008; }
  else h=vn(p*1.3)*.012+smoothstep(.035,.0,crack(p*.9))*-.004;
  float m=vn(p*5.)*.09+vn(p*17.)*.035+vn(p*46.)*.012;
  if(uGroundMode>1.5) m=vn(p*2.2)*.12+vn(p*50.)*.006;
  return mix(h,m,mossy);
}
void lpGround(inout vec3 col){
  vec2 p=vWP.xz; vec4 I=infoAt(p); vec3 gn=normalize(vWN);
  float wob=(vn(p*2.3)-.5)*.34+(vn(p*9.)-.5)*.08;
  float mossy=smoothstep(.0,.07,I.g-.12+wob*.7);
  float rocky=clamp(smoothstep(.72,.5,gn.y+(vn3(vWP*4.)-.5)*.25)+smoothstep(-.32,-.5,vWP.y),0.,1.);
  const float e=.012; float h0=gH(p,I,mossy); float hx=gH(p+vec2(e,0.),infoAt(p+vec2(e,0.)),mossy); float hz=gH(p+vec2(0.,e),infoAt(p+vec2(0.,e)),mossy);
  float amp=1.-rocky; vec3 gn2=normalize(gn+vec3(-(hx-h0)/e,0.,-(hz-h0)/e)*amp*.85);
  float r3=vn3(vWP*vec3(6.,14.,6.)); float r4=vn3(vWP*19.);
  gn2=normalize(gn2+(vec3(vn3(vWP*8.),vn3(vWP*8.+31.),vn3(vWP*8.+67.))-.5)*1.1*rocky+(vec3(vn3(vWP*24.),vn3(vWP*24.+31.),vn3(vWP*24.+67.))-.5)*.5*rocky);
  lpN=gn2; vec3 base; lpR=.95;
  if(uGroundMode<.5){ float k=rake(p,I.r); base=uC1*(.8+.24*k)*(.94+.12*h12(floor(p*90.))); }
  else if(uGroundMode<1.5){ float id; float s=slab(p,id); float in_=smoothstep(.015,-.02,s); vec3 st=uC1*(.72+.5*id)*(.8+.4*fbm(p*4.+id*20.)); vec3 ms=mix(uC2,uC3,vn(p*11.))*(.7+.5*vn(p*40.)); base=mix(ms,st,in_); lpR=mix(.95,.42,in_); lpGloss=in_*.35*smoothstep(.35,.75,fbm(p*1.7+4.)); base*=mix(.62,1.,smoothstep(.0,.05,abs(s))); }
  else { float cr=crack(p*.9); float f=fbm(p*1.6); base=mix(uC1*.75,uC1*1.7,f*f*1.3); base+=vec3(.3,.42,.55)*smoothstep(.05,.0,cr)*.55; float sn=smoothstep(.52,.78,fbm(p*1.9+11.)); base=mix(base,uC3*.9,sn*.75); lpR=mix(.12,.8,sn); lpGloss=(1.-sn*.85); }
  vec3 moss=mix(uC2,uC3,smoothstep(.25,.8,vn(p*4.)*.6+vn(p*21.)*.4)); moss*=.62+.62*vn(p*46.);
  if(uGroundMode>1.5) moss=uC3*(.88+.14*vn(p*7.));
  base=mix(base,moss,mossy); lpR=mix(lpR,.95,mossy); lpGloss*=1.-mossy;
  vec3 rock=uC4*(.5+.75*r3)*(.8+.4*r4); rock=mix(rock,moss*.8,smoothstep(.35,.7,gn.y+r4*.3-.1)*.55);
  float wet=smoothstep(-.42,-.72,vWP.y); rock*=1.-.55*wet;
  base=mix(base,rock,rocky); lpR=mix(lpR,mix(.9,.3,wet),rocky); lpGloss*=1.-rocky;
  lpAO=I.b*mix(1.,.5+.5*r3,rocky);
  col=base;
}
`;

/** ruido determinista en JS para la geometría */
export function rng(seed) { let s = seed | 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hsh = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function noise3(x, y, z = 0) {
  const ix = Math.floor(x); const iy = Math.floor(y); const iz = Math.floor(z); let fx = x - ix; let fy = y - iy; let fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t; const H = (a, b, c) => hsh(ix + a, iy + b, iz + c);
  return L(L(L(H(0, 0, 0), H(1, 0, 0), fx), L(H(0, 1, 0), H(1, 1, 0), fx), fy), L(L(H(0, 0, 1), H(1, 0, 1), fx), L(H(0, 1, 1), H(1, 1, 1), fx), fy), fz);
}
