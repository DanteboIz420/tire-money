import { Q } from './quality.js';
import * as THREE from 'three';
import { U } from './globals.js';

const shadowKind = () => Q.handShadow ? '#define HAND_SHADOW\n' : '';
export const COMMON = /* glsl */`
precision highp float; precision highp sampler3D; precision highp sampler2DShadow;
uniform float uTime, uNight, uCloud, uCut, uBrake, uRef;
uniform vec3 uCam, uSun, uSunCol, uShade, uAsph, uCar; uniform vec2 uCarF;

#ifdef HAND_SHADOW
uniform highp sampler2D uShadowMap;
float shTap(vec3 s){ const float N=${Q.shadow.toFixed(1)}; vec2 t=s.xy*N-.5, f=fract(t), b=(floor(t)+.5)/N; float e=1./N; // same soft-edged lookup the graphics chip normally does by itself
  vec4 d=vec4(texture(uShadowMap,b).r,texture(uShadowMap,b+vec2(e,0.)).r,texture(uShadowMap,b+vec2(0.,e)).r,texture(uShadowMap,b+vec2(e,e)).r); d=step(vec4(s.z),d); return mix(mix(d.x,d.y,f.x),mix(d.z,d.w,f.x),f.y); }
#else
uniform highp sampler2DShadow uShadowMap;
float shTap(vec3 s){ return texture(uShadowMap,s); }
#endif
uniform mat4 uShadowMat; uniform sampler2D uSmokeSh;
uniform sampler2D uN2, uSdf, uSkid; uniform sampler3D uN3; uniform vec4 uMap;
float sat(float x){return clamp(x,0.,1.);}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ln(float d,float w){float f=max(fwidth(d),1e-4);return clamp((w+f*.5-abs(d))/f,0.,1.)*clamp(w*3./f,0.,1.);}
float edge(float x){float f=max(fwidth(x),1e-4);return clamp(x/f+.5,0.,1.);}
vec3 shadowUV(vec3 p){vec4 s=uShadowMat*vec4(p,1.);return s.xyz*.5+.5;}
float cloudShade(vec3 p){
  vec2 q=(p.xz-uSun.xz/uSun.y*p.y)*.0062+vec2(uTime*.0032,uTime*.0014);
  float n=texture(uN2,q).r*.72+texture(uN2,q*3.1+.3).a*.28;
  return smoothstep(.565,.585,n);
}
float smokeShade(vec3 p){
  vec3 s=shadowUV(p); vec2 a=texture(uSmokeSh,s.xy).rg; if(a.r<.02) return 0.;
  float m=a.g/a.r; float k=sat((s.z-m)*420.+.35);
  return smoothstep(.30,.36,1.-exp(-a.r*k*.55))*.55+smoothstep(.62,.68,1.-exp(-a.r*k*.55))*.35;
}
float sunShadow(vec3 p,vec3 n){
  vec2 w=(texture(uN2,p.xz*.09+p.y*.05).ra-.5)*.055;
  vec3 s=shadowUV(p+n*.055+vec3(w.x,0.,w.y)); if(any(greaterThan(abs(s.xy-.5),vec2(.498)))) return 1.;
  float o=.62/${Q.shadow.toFixed(1)},v=0.; s.z-=${(.00022 * Math.sqrt(4096 / Q.shadow)).toFixed(6)};
  v+=shTap(s+vec3(o,o*.4,0.)); v+=shTap(s+vec3(-o*.4,o,0.));
  v+=shTap(s+vec3(-o,-o*.4,0.)); v+=shTap(s+vec3(o*.4,-o,0.));
  return smoothstep(.22,.78,v*.25);
}
// Lamps, headlights and tail lights, all in hard-edged steps so they read as drawn light.
vec3 localLight(vec3 p,vec3 n,float lampD){
  if(uNight<.01) return vec3(0.);
  vec3 c=vec3(0.); float up=.55+.45*n.y, j=(texture(uN2,p.xz*.12).r-.5);
  float d=lampD+j*1.2+max(0.,p.y-4.)*2.; c+=vec3(1.,.70,.36)*(step(d,8.6)*.16+step(d,6.2)*.22+step(d,3.6)*.26)*up;
  vec2 r=p.xz-uCar.xz; float f=dot(r,uCarF), l=dot(r,vec2(uCarF.y,-uCarF.x));
  float hf=f-2.0, w=.75+hf*.34; float cone=step(0.,hf)*step(abs(l)+j*.5,w)*step(hf+j*3.,24.);
  float core=step(abs(l)+j*.4,w*.55)*step(hf+j*2.,13.);
  c+=vec3(1.,.93,.74)*(cone*.42+cone*core*.45)*step(p.y,2.6);
  float b=length(r+uCarF*2.6)+j*.6; float bl=uBrake*.75+.25;
  c+=vec3(1.,.10,.12)*(step(b,2.6)*.35+step(b,1.5)*.4)*bl*step(p.y,1.6);
  return c*min(1.,uNight*1.25);
}
vec3 toonLight(vec3 alb,vec3 n,vec3 p,float self,out float lit){
  float nl=dot(n,uSun);
  float s=min(sunShadow(p,n),1.); 
  float k=smoothstep(.0,.03,nl)*s;
  float cl=1.-cloudShade(p)*uCloud*.62; float sm=1.-smokeShade(p);
  lit=k*cl*sm*self;
  float half_=mix(.70,1.,smoothstep(.30,.33,nl));
  vec3 sh=alb*uShade; float sky=.90+.16*n.y; 
  vec3 L=alb*uSunCol*half_;
  return mix(sh*sky,L,lit);
}
`;

const VERT = /* glsl */`
in vec3 color; in vec3 info;
out vec3 vW, vN, vCol, vL, vLN; out vec2 vUv; flat out vec3 vInfo; flat out float vSeed;
uniform float uObj; 
void main(){
  mat4 M=modelMatrix; vSeed=uObj;
  vCol=color;
  #ifdef USE_INSTANCING
    M=modelMatrix*instanceMatrix; vSeed=uObj+float(gl_InstanceID)*7.;
    #ifdef USE_INSTANCING_COLOR
      vCol*=instanceColor;
    #endif
  #endif
  vL=position; vLN=normal; vec4 w=M*vec4(position,1.); 
  vN=normalize(mat3(M)*normal); vUv=uv; vInfo=info;
  #ifdef SWAY
    float s=sin(uTimeV*1.3+w.x*.35+w.z*.21)*.5+sin(uTimeV*2.7+w.x*.9)*.2; w.xz+=vec2(s,s*.6)*max(0.,position.y-1.2)*.028;
  #endif
  vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
}`;

// Material ids used in the "info" attribute.
export const MAT = { FLAT: 0, PAINT: 1, METAL: 2, RUBBER: 3, GLOW: 4, TILE: 6, GRASS: 7, HATCH: 8, CORR: 9, WALL: 10, ROOF: 11, WOOD: 12, LEAF: 13, GLASS: 14, KERB: 15, BRICK: 16, PLAZA: 17, STONE: 18, SHUTTER: 19 };

const FRAG = /* glsl */`
in vec3 vW, vN, vCol, vL, vLN; in vec2 vUv; flat in vec3 vInfo; flat in float vSeed;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oG;
#ifdef CARSHADER
uniform vec3 uPaint, uPaint2, uTrim; uniform float uHead; uniform sampler2D uDecal;
CAR_REGION
#endif
void main(){
  vec3 n=normalize(vN), alb=vCol; float id=vInfo.x+vSeed, lw=vInfo.z; int mat=int(vInfo.y+.5);
  vec3 V=normalize(uCam-vW); vec3 glow=vec3(0.); float self=1., spec=0.;
  float vd=length(uCam-vW);
  #ifndef NOCUT
  { // open a porthole through anything standing between the camera and the car
    vec3 c=uCar+vec3(0.,.6,0.)-uCam; float cd=length(c); c/=cd; vec3 r=vW-uCam; float t=dot(r,c);
    if(t<cd-3.2 && vW.y>1.7){ float d=length(r-c*t); float w=(texture(uN2,vec2(atan(r.x-c.x*t,r.y-c.y*t)*.35,uTime*.05)).r-.5)*1.4;
      if(d<uCut+w) discard; }
  }
  #endif
  #ifdef CARSHADER
    float win=0.; carRegion(vL,normalize(vLN),alb,id,mat,win,glow,lw);
    #ifdef GLASSPASS
      if(win<.5||win>1.5) discard;
    #else
      if(win>.5&&win<1.5) discard; // win 2 = privacy glass, drawn solid below
    #endif
  #endif
  vec4 S=texture(uSdf,(vW.xz-uMap.xy)/uMap.zw);
  if(mat==6||mat==17){ // paving, with a dressed kerb along the road edge
    float g=mat==6?1.3:2.4; vec2 q=vW.xz/g; if(mat==17) q=mat2(.7071,.7071,-.7071,.7071)*q; q.x+=.5*step(1.,mod(q.y,2.)); vec2 c=floor(q);
    float r=h21(c); alb*=.955+.09*step(.62,r)-.05*step(.9,r);
    vec2 e=abs(fract(q-.5)-.5)*g; float l=max(ln(e.y,.014),ln(e.x,.014)); alb*=1.-l*.34;
    alb*=1.-.07*smoothstep(.54,.56,texture(uN2,vW.xz*.021).r);
    float k=step(S.r,.34); alb=mix(alb,vec3(.80,.77,.73),k*edge(.34-S.r)); alb*=1.-.55*ln(S.r-.34,.012);
    alb*=1.-.30*smoothstep(.36,.6,texture(uSkid,(vW.xz-uMap.xy)/uMap.zw).r);
    lw=.0;
  } else if(mat==7){ // lawn
    float a=texture(uN2,vW.xz*.026).r, b=texture(uN2,vW.xz*.16).a, c=texture(uN2,vW.xz*.55).a;
    alb*=mix(vec3(1.),vec3(1.12,1.10,.80),smoothstep(.50,.53,a+.10*(b-.5)));
    alb*=1.-.16*smoothstep(.60,.63,b+(a-.5)*.4); alb*=1.+.10*smoothstep(.66,.68,c); alb*=1.-.13*smoothstep(.67,.69,texture(uN2,vW.xz*.55+.37).a);
    float t=texture(uSkid,(vW.xz-uMap.xy)/uMap.zw).r; alb=mix(alb,vec3(.40,.30,.21),smoothstep(.2,.3,t+.2*(c-.5))*.85); lw=0.;
  } else if(mat==8){ // hatched deck, thin ink diagonals over flat colour
    float d=dot(vW.xz,vec2(.7071,.7071)); float l=ln((fract(d/.62)-.5)*.62,.026); alb*=1.-.62*l;
    alb*=1.-.08*smoothstep(.52,.54,texture(uN2,vW.xz*.03).r);
    float t=texture(uSkid,(vW.xz-uMap.xy)/uMap.zw).r; alb*=1.-.45*smoothstep(.2,.32,t); lw=0.;
  } else if(mat==9){ // corrugated steel
    float u=vUv.x/.30; float f=fract(u); float up=step(abs(n.y),.5);
    float r=step(.12,f)*step(f,.50); alb*=mix(1.,mix(.86,1.05,r),1.); alb*=1.-.55*max(ln((f-.12)*.3,.008),ln((f-.50)*.3,.008));
    alb*=1.-.10*smoothstep(.57,.60,texture(uN2,vUv*.05+vInfo.x*.13).a);
  } else if(mat==10){ // painted render, slightly stained near the ground
    float a=texture(uN2,vUv*.045+vInfo.x*.17).r; alb*=1.-.055*smoothstep(.53,.55,a);
    alb*=1.-.10*smoothstep(1.6,.2,vW.y+a*1.3); 
  } else if(mat==11){ // roof felt / pitched tiles use uv in metres
    vec2 q=vUv/vec2(.42,.36); q.x+=.5*step(1.,mod(q.y,2.)); float l=max(ln((fract(q.y)-.5)*.36,.012),ln((fract(q.x)-.5)*.42,.007));
    alb*=.95+.10*step(.7,h21(floor(q))); alb*=1.-.42*l;
  } else if(mat==12){ float q=vUv.x/.28; alb*=.93+.12*h11(floor(q)+3.); alb*=1.-.6*ln((fract(q)-.5)*.28,.010);
  } else if(mat==13){ // foliage: noisy normals, four leaf tones, ragged silhouette
    vec3 q=vW*.55+vSeed*.37; vec4 a=texture(uN3,q*.30), b=texture(uN3,q*.95); vec3 g=(a.rgb-.5)*1.3+(b.rgb-.5)*1.5;
    float nv=dot(n,V); if(nv<.50*(b.a*.75+a.a*.35)) discard;
    n=normalize(n-g*.75); float l=dot(n,uSun)*.5+.5; float s=sunShadow(vW,vec3(0.,1.,0.)); l*=mix(.55,1.,s); l+=(vW.y-2.)*.018;
    vec3 c0=alb*vec3(.26,.38,.50), c1=alb*vec3(.50,.66,.60), c2=alb, c3=min(alb*vec3(1.42,1.30,.92)+vec3(.05,.05,0.),vec3(1.));
    vec3 c=mix(c0,c1,edge(l-.34)); c=mix(c,c2,edge(l-.56)); c=mix(c,c3,edge(l-.80));
    c*=mix(vec3(1.),uSunCol,smoothstep(.5,.7,l)); c*=mix(1.,.80,cloudShade(vW)*uCloud); c=mix(c,c*uShade*1.7,uNight*.55); c+=alb*localLight(vW,vec3(0.,1.,0.),S.b)*.8;
    oC=vec4(c,1.); oG=vec4(vN.xz*.15,id*1.,vd-uRef); oG.b=floor(mod(id,250.))+.25*min(lw,3.); return;
  } else if(mat==15){ // red/white rumble kerb, uv.x in metres along the edge
    float k=step(.5,fract(vUv.x/2.4)); alb=mix(vec3(.93,.89,.84),vec3(.80,.17,.17),k); alb*=1.-.6*ln((fract(vUv.x/1.2)-.5)*1.2-.6*sign(fract(vUv.x/1.2)-.5),.012);
    alb*=1.-.35*smoothstep(.3,.5,texture(uSkid,(vW.xz-uMap.xy)/uMap.zw).r);
  } else if(mat==16){ vec2 q=vUv/vec2(.62,.26); q.x+=.5*step(1.,mod(q.y,2.)); float r=h21(floor(q)); alb*=.92+.14*step(.72,r)-.06*step(.93,r);
    alb*=1.-.42*max(ln((fract(q.y)-.5)*.26,.010),ln((fract(q.x)-.5)*.62,.010));
  } else if(mat==18){ vec2 q=vUv/vec2(1.5,.62); q.x+=.5*step(1.,mod(q.y,2.)); alb*=.97+.06*step(.6,h21(floor(q))); alb*=1.-.30*max(ln((fract(q.y)-.5)*.62,.012),ln((fract(q.x)-.5)*1.5,.012));
  } else if(mat==19){ float f=fract(vUv.y/.16); alb*=mix(.90,1.03,step(.35,f)); alb*=1.-.45*ln((f-.35)*.16,.006);
  }
  if(mat==14){ // building glass: flat blue with drawn reflections, some rooms lit at night
    float r=h21(floor(vUv*.01)+vec2(vInfo.x,vInfo.x*1.7)); float d=fract((vW.x-vW.z)*.11+vW.y*.17+r*.6); 
    alb=mix(vec3(.23,.34,.46),vec3(.42,.58,.69),step(.62,d)); alb=mix(alb,vec3(.80,.90,.94),step(.86,d)*step(d,.93));
    float on=step(.42,r)*smoothstep(.15,.7,uNight); vec3 wl=mix(vec3(1.,.77,.42),vec3(1.,.90,.68),step(.8,r)); alb=mix(alb,wl,on); glow+=wl*on*.42;
  }
  float lit; vec3 c=toonLight(alb,n,vW,self,lit);
  c+=alb*localLight(vW,n,S.b);
  if(mat==1||mat==2){ // car paint and metal: a drawn environment, so highlights slide over the body as it turns
    vec3 R=reflect(-V,n); float w=(texture(uN2,vL.zy*.23).a-.5)*.05;
    float el=R.y+w, az=dot(normalize(R.xz+1e-4),normalize(uSun.xz));
    if(mat==1){
      float fr=pow(1.-sat(dot(n,V)),3.);
      float a=edge(el-.60)*edge(.80-el)*step(.0,az+.35); float b=edge(dot(normalize(R+vec3(0.,.12,0.)),uSun)-.955);
      c=mix(c,mix(c,vec3(1.,.98,.94)*mix(vec3(1.),uSunCol,.6),.26),a*mix(.35,1.,lit));
      float dk=smoothstep(.14,.42,dot(alb,vec3(.33))); c=mix(c,vec3(1.,.985,.95),b*lit*mix(.22,.92,dk)); // black carbon only glints
      c=mix(c,c*.70+vec3(.10,.15,.24)*.6,edge(.10-el)*step(n.y,.55)*.55);
      c+=fr*uShade*.18;
    } else {
      float a=edge(el-.35)*edge(.62-el), b=edge(el-.82), k=edge(.02-el);
      c=mix(c,c*1.35+.10,a*.8); c=mix(c,vec3(1.),b*lit*.8); c*=1.-k*.38;
    }
  }
  if(mat==3){ float a=edge(dot(reflect(-V,n),uSun)-.80); c+=a*lit*.07; }
  if(mat==4){ glow+=vCol*mix(.25,1.15,uNight); c=mix(c,vCol,.8); }
  if(mat>2) c=mix(c,.80+.21*(1.-exp(-(c-.80)/.21)),step(.80,c));
  c+=glow;
  #ifdef GLASSPASS
    vec3 R=reflect(-V,n); float st=vL.z*.95-vL.y*1.25+vL.x*.45; float s1=edge(sin(st*5.2+1.1)-.62), s2=edge(sin(st*5.2+2.0)-.93);
    float hi=edge(dot(R,uSun)-.93); vec3 gc=mix(vec3(.16,.27,.40),vec3(.30,.47,.62),lit*.8+.1); gc=mix(gc,vec3(.74,.88,.96),max(s1*.55,s2*.8));
    #ifdef TINT
      gc=mix(vec3(.050,.062,.090),vec3(.110,.140,.185),lit*.8+.1); gc=mix(gc,vec3(.46,.58,.68),max(s1*.30,s2*.62));
    #endif
    gc=mix(gc,gc*uShade*1.9,uNight*.4);
    #ifdef TINT
      oC=vec4(mix(gc,vec3(1.,.99,.95),hi*lit*.8),mix(.66,.95,hi*lit)); oG=vec4(0.); return;
    #endif
    oC=vec4(mix(gc,vec3(1.,.99,.95),hi*lit),mix(mix(.42,.62,max(s1,s2)),.95,hi*lit)); oG=vec4(0.); return;
  #endif
  #if defined(CARSHADER) && !defined(GLASSPASS)
  if(win>1.5){ // privacy glass: near black with two drawn reflections that slide as the car turns
    vec3 R=reflect(-V,n); float az=R.x*.8+R.z*.5+vL.z*.55-vL.y*1.1; float s1=edge(sin(az*4.2+.6)-.74), s2=edge(sin(az*4.2+1.5)-.95);
    c=mix(vec3(.052,.062,.090),vec3(.105,.130,.175),lit*.85); c=mix(c,vec3(.40,.52,.63),max(s1*.34,s2*.70)); c=mix(c,c*uShade*1.9,uNight*.4); c=mix(c,vec3(1.,.99,.95),edge(dot(R,uSun)-.95)*lit*.85); }
  #endif
  oC=vec4(c,1.);
  oG=vec4(n.x,n.z,floor(mod(id,250.))+.25*min(lw,3.),vd-uRef);
}`;

export function toon({ defines = {}, uniforms = {}, carRegion = null, glass = false, side = THREE.FrontSide, sway = false } = {}) {
  const d = { ...defines }; if (carRegion) d.CARSHADER = 1; if (glass) d.GLASSPASS = 1; if (sway) d.SWAY = 1;
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, defines: d, side,
    uniforms: { ...U, uTimeV: U.uTime, uObj: { value: 0 }, ...uniforms },
    vertexShader: 'uniform float uTimeV;\n' + VERT, fragmentShader: shadowKind() + COMMON + FRAG.replace('CAR_REGION', carRegion || ''),
  });
  if (glass) {
    m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  }
  return m;
}

// Road surface and everything painted on it. Paint uses the same asphalt function underneath, so worn paint blends perfectly.
const GROUND_FRAG = /* glsl */`
in vec3 vW, vN, vCol, vL, vLN; in vec2 vUv; flat in vec3 vInfo; flat in float vSeed;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oG;
uniform sampler2D uText; uniform float uHasText;
void main(){
  vec2 p=vW.xz; vec4 S=texture(uSdf,(p-uMap.xy)/uMap.zw); float a=S.r;
  float n1=texture(uN2,p*.0105).r, n2=texture(uN2,p*.052).a, n3=texture(uN2,p*.31).a, n4=texture(uN2,p*.9).r, w=texture(uN2,p*1.7).b;
  vec3 c=uAsph; 
  c*=1.+.055*smoothstep(.505,.515,n1+(n3-.5)*.04); c*=1.-.034*smoothstep(.585,.595,n2+(n4-.5)*.04); c*=1.-.028*smoothstep(.66,.67,n3);
  c*=1.+.06*step(.955,w)-.07*step(w,.04);
  c*=1.-.24*smoothstep(-.55-1.1*n3,-.05,a)*step(a,.2);
  float wear=texture(uN2,p*.115+.2).a*.55+texture(uN2,p*.47).a*.45;
  float skid=texture(uSkid,(p-uMap.xy)/uMap.zw).r;
  vec3 paint=vec3(0.); float pm=0.;
  if(vInfo.y>.5){ // a painted shape
    float al=1.; if(uHasText>.5){ float t=texture(uText,vUv).r; al=edge(t-.5); }
    float full=step(1.5,vInfo.y); // 2 = broad colour field, wears less and in long strokes
    float k=mix(edge(.585-wear+.02),edge(.63-wear*.6-n2*.4),full); float thin=mix(.93,.97,h11(floor(wear*7.)));
    paint=vCol*thin; pm=al*k*mix(.92,.86,full);
  } else {
    float d=abs(a+1.05)-.075; float k=edge(.60-wear); paint=vec3(.93,.90,.85); pm=edge(-d)*k*.92;
  }
  c=mix(c,paint,pm);
  float gr=.5+.5*texture(uN2,p*vec2(.8,.8)).b; float s1=smoothstep(.16,.24,skid), s2=smoothstep(.46,.56,skid+(n3-.5)*.12);
  c*=1.-s1*.36; c*=1.-s2*.34*gr; c=mix(c,c*vec3(.93,.95,1.05),s1);
  vec3 n=vec3(0.,1.,0.); float lit; vec3 o=toonLight(c,n,vW,1.,lit); o+=c*localLight(vW,n,S.b);
  float vd=length(uCam-vW);
  o=mix(o,.74+.27*(1.-exp(-(o-.74)/.27)),step(.74,o)); // paint and pavement roll off softly instead of blowing out
  oC=vec4(o,1.); oG=vec4(0.,0.,3.,vd-uRef);
}`;
export function groundMat(tex = null) {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...U, uTimeV: U.uTime, uObj: { value: 0 }, uText: { value: tex }, uHasText: { value: tex ? 1 : 0 } },
    vertexShader: 'uniform float uTimeV;\n' + VERT, fragmentShader: shadowKind() + COMMON + GROUND_FRAG,
  });
  return m;
}

const WATER_FRAG = /* glsl */`
in vec3 vW, vN, vCol, vL, vLN; in vec2 vUv; flat in vec3 vInfo; flat in float vSeed;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oG;
uniform vec3 uWaterA,uWaterB,uWaterC;
void main(){
  vec2 p=vW.xz; vec4 S=texture(uSdf,(p-uMap.xy)/uMap.zw); float d=S.g; vec2 mm=(p-uMap.xy)/uMap.zw; if(any(greaterThan(abs(mm-.5),vec2(.498)))) d=60.;
  float t=uTime; vec2 fl=(texture(uN2,p*.013+t*.004).ra-.5)*3.2;
  float a=texture(uN2,(p+fl)*.030+vec2(t*.010,t*.004)).g, b=texture(uN2,(p-fl)*.021-vec2(t*.006,t*.009)).g;
  float big=texture(uN2,p*.0055+t*.0012).r;
  vec3 c=mix(uWaterA,uWaterB,smoothstep(.48,.50,big+.10*(a-.5)));
  float w=min(a,b); c=mix(c,uWaterB*1.12,smoothstep(.40,.43,w)*.55);
  float foam=smoothstep(.575,.59,w)*smoothstep(60.,8.,d)*.55; 
  float gl=smoothstep(.70,.71,texture(uN2,(p+fl*.4)*.055+vec2(-t*.012,t*.016)).a)*smoothstep(.50,.56,big); 
  float ed=d+ (texture(uN2,p*.06+t*.012).a-.5)*2.6; float sh=smoothstep(.85,.65,ed); 
  float r1=smoothstep(.34,.18,abs(ed-2.6-sin(t*.55)*.55)), r2=smoothstep(.22,.10,abs(ed-5.0-sin(t*.55+1.)*.7))*.6;
  c=mix(c,uWaterC,sat(max(max(sh,r1*.85),r2*.7)+foam)*.86); c=mix(c,uWaterC,gl*.75*uSunCol.r);
  c=mix(c,c*vec3(.60,.68,.86),max(cloudShade(vW)*uCloud*.7, 1.-sunShadow(vW,vec3(0.,1.,0.))));
  c*=mix(vec3(1.),vec3(.86,.95,1.02),smoothstep(6.,0.,d)*.0);
  oC=vec4(c,1.); oG=vec4(0.,0.,5.,length(uCam-vW)-uRef);
}`;
export function waterMat() {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, uTimeV: U.uTime, uObj: { value: 0 } }, vertexShader: 'uniform float uTimeV;\n' + VERT, fragmentShader: shadowKind() + COMMON + WATER_FRAG });
}

// Depth-only material for the sun's shadow map.
export const depthMat = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
  vertexShader: `void main(){ mat4 M=modelMatrix;
  #ifdef USE_INSTANCING
  M=modelMatrix*instanceMatrix;
  #endif
  gl_Position=projectionMatrix*viewMatrix*M*vec4(position,1.); }`,
  fragmentShader: `precision highp float; layout(location=0) out vec4 o; void main(){ o=vec4(1.); }`,
});
