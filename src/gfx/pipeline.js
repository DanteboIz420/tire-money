import * as THREE from 'three';
import { Q } from './quality.js';
import { U, look } from './globals.js';
import { depthMat } from './toon.js';

const FSV = `out vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const pass = (frag, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FSV, fragmentShader: 'precision highp float; in vec2 vU;\n' + frag, uniforms, depthTest: false, depthWrite: false });

const COMPOSITE = /* glsl */`
layout(location=0) out vec4 o;
uniform sampler2D tC,tG,tS0,tS1,uN2,uSmokeSh; uniform vec2 uPx; uniform float uR,uTime,uNight,uRef,uBrake,uHazeAmt,uRayAmt,uDbg;
uniform vec3 uInk,uHaze,uRay,uCam,uSun,uSunCol,uCar; uniform vec2 uCarF; uniform mat4 uShadowMat,uInvVP;
uniform vec3 uSm[5]; uniform vec3 uAc[5];
float edge(float x){float f=max(fwidth(x),1e-4);return clamp(x/f+.5,0.,1.);}
void main(){
  vec4 g=texture(tG,vU); vec3 c=texture(tC,vU).rgb; vec4 far=uInvVP*vec4(vU*2.-1.,1.,1.); vec3 rd=normalize(far.xyz/far.w-uCam);
  // ---- ink ----
  float id=floor(g.b+.01), lw=fract(g.b+.01)*4.; float dist=g.a+uRef; float sc=clamp(uRef/max(dist,1.),.55,1.35);
  float wob=.86+.30*texture(uN2,gl_FragCoord.xy*uPx*vec2(5.,3.)).a;
  float thin=0.,thick=0.; float r1=uR*.80*sc*wob, r2=uR*1.65*sc*wob;
  for(int i=0;i<12;i++){
    float a=float(i)*.5236+.26; vec2 d=vec2(cos(a),sin(a));
    vec4 q=texture(tG,vU+d*r1*uPx); float qi=floor(q.b+.01), ql=fract(q.b+.01)*4.; float m=max(lw,ql);
    float e=step(.5,abs(qi-id)); e=max(e,smoothstep(.50,.72,length(q.xy-g.xy))*.9); e=max(e,smoothstep(.22,.42,abs(q.a-g.a)));
    thin+=e*min(m,1.);
    if((i&1)==0){ vec4 k=texture(tG,vU+d*r2*uPx); float kl=max(lw,fract(k.b+.01)*4.); thick+=step(.5,abs(floor(k.b+.01)-id))*smoothstep(.30,.75,abs(k.a-g.a))*step(1.5,kl); }
  }
  float ink=max(smoothstep(.05,.42,thin/12.),smoothstep(.12,.50,thick/6.)); 
  vec3 inkc=mix(uInk,c*.22,.30); c=mix(c,inkc,ink*.95);
  if(uDbg>.5&&uDbg<1.5){o=vec4(texture(tC,vU).rgb,1.);return;}
  // ---- distance haze + sun wash ----
  float hz=smoothstep(12.,95.,g.a); c=mix(c,uHaze,hz*uHazeAmt*.62);
  vec3 smk=vec3(0.); float al=0.;
  // ---- smoke ----
  vec4 s0=texture(tS0,vU), s1=texture(tS1,vU);
  if(s1.z>.004){
    vec3 n=normalize(s0.xyz/s0.w+vec3(0.,1e-3,0.)); float h=s1.y/s1.x, tint=clamp(s1.w/s1.x,0.,1.), D=s1.z;
    float t=-uCam.y/min(rd.y,-.05)-h; vec3 wp=uCam+rd*t;
    float nz=texture(uN2,wp.xz*.085+vec2(uTime*.010,wp.y*.06)).a, nf=texture(uN2,wp.xz*.33+vec2(wp.y*.2,-uTime*.03)).a;
    vec4 L=uShadowMat*vec4(wp,1.); L.xyz=L.xyz*.5+.5; vec2 oc=texture(uSmokeSh,L.xy).rg;
    float ocl=oc.r>.01?1.-exp(-oc.r*.50*clamp((L.z-oc.g/oc.r)*260.+.42,0.,1.)):0.;
    vec2 mu=vec2(uPx.x/uPx.y,1.)*(1./(.443*uRef)); float cav=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854+nz*2.; float R=(i&1)==0?.55:1.25; vec4 k=texture(tS1,vU+vec2(cos(a),sin(a))*R*mu); cav+=k.x>1e-5?clamp(k.y/k.x-h,-.9,1.1):-.35; } cav/=8.; // folds between billows
    float nl=dot(n,uSun); float nb=texture(uN2,wp.xz*.031+vec2(-uTime*.006,wp.y*.03)).a; float v=nl*.60+.35-ocl*.46+(nz-.5)*.46+(nb-.5)*.42+(nf-.5)*.12+h*.014-clamp(cav,-.35,.8)*.74;
    float b1=edge(v-.23), b2=edge(v-.42), b3=edge(v-.60), b4=edge(v-.80);
    vec3 A=mix(uSm[0],uSm[1],b1); A=mix(A,uSm[2],b2); A=mix(A,uSm[3],b3); A=mix(A,uSm[4],b4);
    vec3 B=mix(uAc[0],uAc[1],b1); B=mix(B,uAc[2],b2); B=mix(B,uAc[3],b3); B=mix(B,uAc[4],b4);
    smk=mix(A,B,smoothstep(.35,.65,tint+(nz-.5)*.6));
    // tail lights and headlights burn into the cloud
    vec2 r=wp.xz-uCar.xz; float bd=length(vec3(r+uCarF*2.4,wp.y-.7))+(nz-.5)*1.4; float bk=(.30+.70*uBrake)*(.30+.70*uNight);
    smk=mix(smk,vec3(1.,.36,.30),(step(bd,3.3)*.34+step(bd,2.0)*.36)*bk);
    float f=dot(r,uCarF)-2., l=abs(dot(r,vec2(uCarF.y,-uCarF.x))); float cone=step(0.,f)*step(l+(nz-.5),.8+f*.34)*step(f,20.); smk+=vec3(.36,.33,.24)*cone*uNight*(b2*.6+.4);
    float al0=1.-exp(-D*1.15); float e=al0+(nf-.5)*.10;
    al=smoothstep(.10,.135,e)*.30; al=mix(al,.66,smoothstep(.30,.335,e)); al=mix(al,.965,smoothstep(.52,.555,e));
    vec3 cr=uCar+vec3(0.,.5,0.)-uCam; float cl=length(cr); cr/=cl; vec3 wr=wp-uCam; float wl=dot(wr,cr), rr=length(wr-cr*wl)+(nf-.5)*1.5+(nz-.5)*.8; // the cloud thins over the car, in two painted rings
    if(wl<cl+1.) al=min(al,mix(.26,1.,smoothstep(1.75,1.85,rr)*.42+smoothstep(2.55,2.65,rr)*.58));
    c=mix(c,smk,al);
  }
  // warm light raking in from the sun side
  vec2 q=vU-vec2(.0,1.); float ray=smoothstep(1.35,.0,length(q*vec2(.9,1.))); float st=texture(uN2,vec2(atan(q.y,q.x)*.55,uTime*.004)).r; 
  ray*=.75+.5*smoothstep(.45,.62,st); c=1.-(1.-c)*(1.-uRay*uRayAmt*ray*.9);
  o=vec4(c,1.);
  if(uDbg>1.5) o=vec4(vec3(ink),1.);
}`;

const DOWN = `layout(location=0) out vec4 o; uniform sampler2D t; uniform vec2 px; uniform float th;
void main(){ vec3 s=texture(t,vU).rgb*4.; s+=texture(t,vU+px).rgb+texture(t,vU-px).rgb+texture(t,vU+vec2(px.x,-px.y)).rgb+texture(t,vU+vec2(-px.x,px.y)).rgb; s/=8.;
 if(th>0.){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(th,th+.35,l); s=min(s,vec3(3.)); } o=vec4(s,1.); }`;
const UP = `layout(location=0) out vec4 o; uniform sampler2D t,t2; uniform vec2 px; uniform float k;
void main(){ vec3 s=vec3(0.); s+=texture(t,vU+vec2(px.x,0.)*2.).rgb+texture(t,vU-vec2(px.x,0.)*2.).rgb+texture(t,vU+vec2(0.,px.y)*2.).rgb+texture(t,vU-vec2(0.,px.y)*2.).rgb;
 s+=2.*(texture(t,vU+px).rgb+texture(t,vU-px).rgb+texture(t,vU+vec2(px.x,-px.y)).rgb+texture(t,vU+vec2(-px.x,px.y)).rgb); o=vec4(s/12.*k+texture(t2,vU).rgb,1.); }`;

const FINAL = /* glsl */`
layout(location=0) out vec4 o; uniform sampler2D t,tB; uniform vec2 px; uniform float uTime,uBloom,uFlash; uniform sampler2D uN2; uniform vec2 uRes;
float L(vec3 c){return dot(min(c,vec3(1.)),vec3(.299,.587,.114));}
vec3 S(vec2 u){return texture(t,u).rgb;}
void main(){
  vec3 m=S(vU); float M=L(m),a=L(S(vU+vec2(-px.x,-px.y))),b=L(S(vU+vec2(px.x,-px.y))),c=L(S(vU+vec2(-px.x,px.y))),d=L(S(vU+px));
  float mn=min(M,min(min(a,b),min(c,d))),mx=max(M,max(max(a,b),max(c,d))); vec3 col=m;
  if(mx-mn>max(.04,mx*.10)){ vec2 v=vec2(-((a+b)-(c+d)),((a+c)-(b+d))); float rd=max((a+b+c+d)*.03125,.0078); v=clamp(v/(min(abs(v.x),abs(v.y))+rd),-6.,6.)*px;
    vec3 A=.5*(S(vU+v*(1./3.-.5))+S(vU+v*(2./3.-.5))), B=A*.5+.25*(S(vU-v*.5)+S(vU+v*.5)); float l=L(B); col=(l<mn||l>mx)?A:B; }
  col+=texture(tB,vU).rgb*uBloom;
  vec2 q=vU-.5; col*=1.-dot(q,q)*.34; 
  float lum=dot(col,vec3(.299,.587,.114)); col=mix(vec3(lum),col,1.07); 
  float gr=texture(uN2,gl_FragCoord.xy/256.+fract(floor(uTime*12.)*vec2(.37,.71))).b-.5; col+=gr*.018;
  col=mix(col,vec3(1.),uFlash); 
  o=vec4(clamp(col,0.,1.),1.);
}`;

export class Pipeline {
  constructor(renderer) {
    this.r = renderer; renderer.autoClear = false; renderer.info.autoReset = false;
    this.scene = new THREE.Scene(); this.glass = new THREE.Scene(); this.fx = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = this.glass.matrixWorldAutoUpdate = true;
    const HF = THREE.HalfFloatType, N = THREE.NearestFilter, Ln = THREE.LinearFilter;
    this.rtScene = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: HF, minFilter: N, magFilter: N, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.rtScene.textures[0].minFilter = this.rtScene.textures[0].magFilter = Ln;
    this.rtSmoke = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: HF, minFilter: Ln, magFilter: Ln, depthBuffer: false });
    this.rtComp = new THREE.WebGLRenderTarget(4, 4, { type: HF, minFilter: Ln, magFilter: Ln, depthBuffer: false });
    this.down = [], this.up = [];
    for (let i = 0; i < 5; i++) { const o = { type: HF, minFilter: Ln, magFilter: Ln, depthBuffer: false }; this.down.push(new THREE.WebGLRenderTarget(4, 4, o)); this.up.push(new THREE.WebGLRenderTarget(4, 4, o)); }

    const SH = Q.shadow; const dt = new THREE.DepthTexture(SH, SH, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = Ln;
    this.rtShadow = new THREE.WebGLRenderTarget(SH, SH, { depthTexture: dt, minFilter: N, magFilter: N, format: THREE.RedFormat, type: THREE.UnsignedByteType });
    this.sunCam = new THREE.OrthographicCamera(-46, 46, 46, -46, 1, 240); this.sunCam.layers.set(1);
    this.rtSmokeSh = new THREE.WebGLRenderTarget(512, 512, { type: HF, format: THREE.RGFormat, minFilter: Ln, magFilter: Ln, depthBuffer: false });
    Q.handShadow = new URLSearchParams(location.search).has('handshadow') || !this.compareWorks(HF, Ln, N); if (Q.handShadow) { dt.compareFunction = null; dt.minFilter = dt.magFilter = N; }
    U.uShadowMap.value = dt; U.uSmokeSh.value = this.rtSmokeSh.texture;

    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
    this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    this.px = new THREE.Vector2(); this.invVP = new THREE.Matrix4();
    this.mComp = pass(COMPOSITE, {
      tC: { value: this.rtScene.textures[0] }, tG: { value: this.rtScene.textures[1] }, tS0: { value: this.rtSmoke.textures[0] }, tS1: { value: this.rtSmoke.textures[1] },
      uPx: { value: this.px }, uR: { value: 1.3 }, uInk: { value: look.ink }, uHaze: { value: look.haze }, uHazeAmt: look.hazeAmt, uRay: { value: look.ray }, uRayAmt: look.rayAmt,
      uSm: { value: look.smoke }, uAc: { value: look.accent }, uInvVP: { value: this.invVP }, uDbg: { value: 0 },
      uN2: U.uN2, uSmokeSh: U.uSmokeSh, uTime: U.uTime, uNight: U.uNight, uRef: U.uRef, uBrake: U.uBrake, uCam: U.uCam, uSun: U.uSun, uSunCol: U.uSunCol, uCar: U.uCar, uCarF: U.uCarF, uShadowMat: U.uShadowMat,
    });
    this.mDown = pass(DOWN, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.mUp = pass(UP, { t: { value: null }, t2: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.mFinal = pass(FINAL, { t: { value: this.rtComp.texture }, tB: { value: this.up[0].texture }, px: { value: this.px }, uTime: U.uTime, uBloom: { value: .55 }, uFlash: { value: 0 }, uN2: U.uN2, uRes: { value: new THREE.Vector2() } });
    this.smoke = null;
  }
  // Some graphics chips say yes to hardware shadow lookups and then answer wrong, which puts the whole island in the shade.
  // So ask one question with a known answer: against a depth of .5, is .3 lit and .7 shaded?
  compareWorks(HF, Ln, N) {
    const r = this.r, dt = new THREE.DepthTexture(8, 8, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = Ln; const a = new THREE.WebGLRenderTarget(8, 8, { depthTexture: dt, minFilter: N, magFilter: N }), b = new THREE.WebGLRenderTarget(2, 1, { depthBuffer: false, minFilter: N, magFilter: N });
    const tri = () => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), draw = (rt, m) => { const s = new THREE.Scene(), o = new THREE.Mesh(tri(), m); o.frustumCulled = false; s.add(o); r.setRenderTarget(rt); r.clear(true, true, false); r.render(s, new THREE.Camera()); o.geometry.dispose(); m.dispose(); };
    const vs = 'void main(){ gl_Position=vec4(position.xy,0.,1.); }';
    draw(a, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthFunc: THREE.AlwaysDepth, vertexShader: vs, fragmentShader: 'precision highp float; layout(location=0) out vec4 o; void main(){ o=vec4(1.); }' }));
    draw(b, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { t: { value: dt } }, vertexShader: vs, fragmentShader: 'precision highp float; uniform highp sampler2DShadow t; layout(location=0) out vec4 o; void main(){ o=vec4(texture(t,vec3(.5,.5,gl_FragCoord.x<1.?.3:.7)),0.,0.,1.); }' }));
    const px = new Uint8Array(8); r.readRenderTargetPixels(b, 0, 0, 2, 1, px); r.setRenderTarget(null); a.dispose(); b.dispose(); dt.dispose(); return px[0] > 200 && px[4] < 55;
  }
  setSize(w, h) {
    this.w = w; this.h = h; this.rtScene.setSize(w, h); this.rtComp.setSize(w, h);
    this.rtSmoke.setSize(Math.ceil(w / Q.smokeDiv), Math.ceil(h / Q.smokeDiv)); this.px.set(1 / w, 1 / h);
    for (let i = 0; i < 5; i++) { const a = Math.max(2, w >> (i + 1)), b = Math.max(2, h >> (i + 1)); this.down[i].setSize(a, b); this.up[i].setSize(a, b); }
    this.mComp.uniforms.uR.value = Math.max(1, h / 1080 * 1.28);
  }
  blit(mat, rt) { this.quad.material = mat; this.r.setRenderTarget(rt); this.r.render(this.qs, this.qc); }
  aimSun(focus) {
    const s = U.uSun.value, c = this.sunCam; const t = this._t || (this._t = new THREE.Vector3());
    c.up.set(0, 1, 0); c.position.copy(focus).addScaledVector(s, 120); c.lookAt(focus); c.updateMatrixWorld();
    // snap to whole texels so shadow edges do not crawl while the camera moves
    const texel = 92 / Q.shadow; t.copy(focus).applyMatrix4(c.matrixWorldInverse.copy(c.matrixWorld).invert());
    const o = new THREE.Vector3(0, 0, 0).applyMatrix4(c.matrixWorldInverse);
    const dx = o.x - Math.round(o.x / texel) * texel, dy = o.y - Math.round(o.y / texel) * texel;
    c.translateX(dx); c.translateY(dy); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    U.uShadowMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  }
  render(cam, focus) {
    const r = this.r; r.info.reset();
    this.aimSun(focus);
    U.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    this.invVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
    const cc = r.getClearColor(this._cc || (this._cc = new THREE.Color()));
    r.setRenderTarget(this.rtShadow); r.clear(true, true, false); this.scene.overrideMaterial = depthMat; r.render(this.scene, this.sunCam); this.scene.overrideMaterial = null;
    if (this.smoke) this.smoke.renderLight(r, this);
    r.setRenderTarget(this.rtScene); r.setClearColor(0x000000, 0); r.clear(true, true, false);
    r.render(this.scene, cam); r.render(this.glass, cam);
    if (this.smoke) this.smoke.renderView(r, this, cam);
    this.blit(this.mComp, this.rtComp);
    let src = this.rtComp;
    for (let i = 0; i < 5; i++) { const u = this.mDown.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.th.value = i ? 0 : 1.0; this.blit(this.mDown, this.down[i]); src = this.down[i]; }
    for (let i = 3; i >= 0; i--) { const u = this.mUp.uniforms; const s = i === 3 ? this.down[4] : this.up[i + 1]; u.t.value = s.texture; u.t2.value = this.down[i].texture; u.px.value.set(1 / s.width, 1 / s.height); u.k.value = .9; this.blit(this.mUp, this.up[i]); }
    this.blit(this.mFinal, null);
    r.setClearColor(cc, 0);
  }
}
