/* vfx.js — PROJECT OVERDRIVE エフェクト一式
   ・ソフトな円形ビルボード粒子(インスタンシング)。通常合成(煙)と加算合成(炎・火花・光)の2層
   ・速度方向に伸びる火花/風切り線、炎シェーダー、衝撃波リング、焦げ跡、フレネルシールド
   粒子のCPU計算(Pool)はTHREE非依存なのでNodeでテストできる。描画側は VFX.init(scene) 後に有効。 */
(function(G){
'use strict';
const R=Math.random,rnd=s=>(R()-.5)*s,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/* ---------- 粒子プール(THREE非依存) ---------- */
const KS=16;
class Pool{
 constructor(n){this.n=n;this.i=0;this.alive=0;
  this.pos=new Float32Array(n*3);this.vel=new Float32Array(n*3);this.col=new Float32Array(n*4);this.par=new Float32Array(n*4);
  this.life=new Float32Array(n);this.ttl=new Float32Array(n).fill(1);this.k=new Float32Array(n*KS);
  for(let q=0;q<n;q++)this.pos[q*3+1]=-9999}
 /* c0→c1 で色を補間。size s0→s1。drag=空気抵抗, grav=重力(負で上昇), stretch>0: 速度に比例して伸びる / <0: 固定長 / 0: 伸ばさない, fp=消え方の指数 */
 emit(x,y,z,vx,vy,vz,ttl,s0,s1,c0,c1,a0,tex,drag,grav,spin,stretch,fp){
  const i=this.i++%this.n,j=i*3,k=i*KS;this.life[i]=ttl;this.ttl[i]=ttl;
  this.pos[j]=x;this.pos[j+1]=y;this.pos[j+2]=z;this.vel[j]=vx;this.vel[j+1]=vy;this.vel[j+2]=vz;
  const K=this.k;K[k]=s0;K[k+1]=s1;K[k+2]=c0[0];K[k+3]=c0[1];K[k+4]=c0[2];K[k+5]=c1[0];K[k+6]=c1[1];K[k+7]=c1[2];
  K[k+8]=a0;K[k+9]=drag||0;K[k+10]=grav||0;K[k+11]=spin||0;K[k+12]=stretch||0;K[k+13]=fp==null?1:fp;K[k+14]=R()*6.283;
  this.par[i*4+3]=tex||0;this.col[i*4+3]=0;this.par[i*4]=s0}
 update(dt){let al=0;const P=this.pos,V=this.vel,C=this.col,A=this.par,K=this.k,L=this.life,T=this.ttl;
  for(let i=0;i<this.n;i++){if(L[i]<=0)continue;L[i]-=dt;const j=i*3,k=i*KS,c=i*4;
   if(L[i]<=0){C[c+3]=0;A[c]=0;P[j+1]=-9999;continue}
   al++;const t=1-L[i]/T[i],d=Math.exp(-K[k+9]*dt);
   V[j]*=d;V[j+1]=V[j+1]*d-K[k+10]*dt;V[j+2]*=d;P[j]+=V[j]*dt;P[j+1]+=V[j+1]*dt;P[j+2]+=V[j+2]*dt;
   const s=K[k]+(K[k+1]-K[k])*t;
   C[c]=K[k+2]+(K[k+5]-K[k+2])*t;C[c+1]=K[k+3]+(K[k+6]-K[k+3])*t;C[c+2]=K[k+4]+(K[k+7]-K[k+4])*t;
   const fi=Math.min(1,t/.1),fo=K[k+13]===1?1-t:Math.pow(1-t,K[k+13]);C[c+3]=K[k+8]*fi*fo;
   const st=K[k+12];A[c]=s;A[c+1]=st>0?1+st*Math.hypot(V[j],V[j+1],V[j+2])/Math.max(s,1e-3):st<0?-st/Math.max(s,1e-3):0;
   K[k+14]+=K[k+11]*dt;A[c+2]=K[k+14]}
  this.alive=al}}

/* ---------- 色 ---------- */
const C={white:[1,1,1],hot:[1,.95,.8],fire0:[1,.88,.5],fire1:[.62,.1,.02],orange:[1,.55,.12],red:[.75,.08,0],blue0:[.75,.92,1],blue1:[.2,.45,1],
 smk0:[.1,.09,.085],smk1:[.4,.4,.43],gry0:[.85,.85,.88],gry1:[.55,.55,.58],dust0:[.56,.5,.4],dust1:[.46,.43,.36],sp0:[1,.85,.45],sp1:[1,.25,.02],
 cy0:[.7,1,1],cy1:[.1,.55,1],grn:[.5,.45,.35]};

let S=new Pool(1500),A=new Pool(2800);          // S=煙(通常合成) A=光(加算合成)
const V={Pool,C,S,A,t:0,ready:false,U:{uT:{value:0}},shocks:[],scorch:[],flames:[],light:null,flash:0};

/* ---------- 描画側の初期化 ---------- */
const VERT='attribute vec3 iPos;attribute vec3 iVel;attribute vec4 iCol;attribute vec4 iPar;varying vec2 vUv;varying vec4 vCol;varying float vTex;\n'+
'void main(){vec4 mv=modelViewMatrix*vec4(iPos,1.);vec2 q=position.xy;float sz=iPar.x;vec2 off;\n'+
' if(iPar.y>0.){vec3 vv=(modelViewMatrix*vec4(iVel,0.)).xyz;vec2 d=vv.xy;float l=length(d);d=l>1e-5?d/l:vec2(1.,0.);vec2 n=vec2(-d.y,d.x);off=d*q.x*sz*iPar.y+n*q.y*sz;}\n'+
' else{float c=cos(iPar.z),s=sin(iPar.z);off=vec2(c*q.x-s*q.y,s*q.x+c*q.y)*sz;}\n'+
' mv.xy+=off;gl_Position=projectionMatrix*mv;vUv=q+.5;vCol=iCol;vTex=iPar.w;}';
const FRAG='uniform sampler2D map;varying vec2 vUv;varying vec4 vCol;varying float vTex;\n'+
'void main(){if(vCol.a<=.002)discard;float tx=vTex+.5;vec2 cell=vec2(floor(mod(tx,2.)),floor(tx/2.));float a=texture2D(map,(vUv+cell)*.5).r;\n'+
' gl_FragColor=vec4(vCol.rgb,vCol.a*a);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}';

function mkAtlas(){
 const SZ=256,cv=document.createElement('canvas');cv.width=cv.height=SZ*2;const x=cv.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,SZ*2,SZ*2);
 let sd=12345;const rr=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
 const cell=(i,fn)=>{const t=document.createElement('canvas');t.width=t.height=SZ;const c=t.getContext('2d');fn(c);x.drawImage(t,(i%2)*SZ,(i>>1)*SZ)};
 const rad=(c,cx,cy,r,st)=>{const g=c.createRadialGradient(cx,cy,0,cx,cy,r);st.forEach(s=>g.addColorStop(s[0],'rgba(255,255,255,'+s[1]+')'));c.fillStyle=g;c.fillRect(0,0,SZ,SZ)};
 cell(0,c=>rad(c,SZ/2,SZ/2,SZ/2,[[0,1],[.18,.6],[.45,.16],[.75,.03],[1,0]]));
 cell(1,c=>{for(let i=0;i<30;i++){const a=rr()*6.283,d=rr()*SZ*.26,cx=SZ/2+Math.cos(a)*d,cy=SZ/2+Math.sin(a)*d,r=SZ*(.1+rr()*.16);
   const g=c.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,'rgba(255,255,255,'+(.12+rr()*.1)+')');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,SZ,SZ)}
  c.globalCompositeOperation='destination-in';rad(c,SZ/2,SZ/2,SZ/2,[[0,1],[.55,.85],[1,0]])});
 cell(2,c=>rad(c,SZ/2,SZ/2,SZ/2,[[0,1],[.08,.85],[.22,.3],[.5,0],[1,0]]));
 cell(3,c=>{rad(c,SZ/2,SZ/2,SZ*.3,[[0,1],[.3,.4],[1,0]]);c.save();c.translate(SZ/2,SZ/2);c.scale(1,.05);const g=c.createRadialGradient(0,0,0,0,0,SZ/2);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(-SZ/2,-SZ/2*20,SZ,SZ*20);c.restore();
  c.save();c.translate(SZ/2,SZ/2);c.scale(.05,1);c.fillStyle=g;const g2=c.createRadialGradient(0,0,0,0,0,SZ/2);g2.addColorStop(0,'rgba(255,255,255,.5)');g2.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g2;c.fillRect(-SZ/2*20,-SZ/2,SZ*20,SZ);c.restore()});
 const t=new THREE.CanvasTexture(cv);t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;return t}
function mkGlowTex(){const cv=document.createElement('canvas');cv.width=cv.height=128;const c=cv.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
 g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.25,'rgba(255,255,255,.45)');g.addColorStop(.6,'rgba(255,255,255,.1)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,128,128);return new THREE.CanvasTexture(cv)}

function mkLayer(pool,additive,order,atlas){
 const g=new THREE.InstancedBufferGeometry(),b=new THREE.PlaneBufferGeometry(1,1);g.index=b.index;g.setAttribute('position',b.attributes.position);g.setAttribute('uv',b.attributes.uv);
 const at=(a,n)=>{const q=new THREE.InstancedBufferAttribute(a,n);q.setUsage(THREE.DynamicDrawUsage);return q};
 pool._a={pos:at(pool.pos,3),vel:at(pool.vel,3),col:at(pool.col,4),par:at(pool.par,4)};
 g.setAttribute('iPos',pool._a.pos);g.setAttribute('iVel',pool._a.vel);g.setAttribute('iCol',pool._a.col);g.setAttribute('iPar',pool._a.par);g.instanceCount=pool.n;
 const m=new THREE.ShaderMaterial({uniforms:{map:{value:atlas}},vertexShader:VERT,fragmentShader:FRAG,transparent:true,depthWrite:false,
  blending:additive?THREE.AdditiveBlending:THREE.NormalBlending});
 const o=new THREE.Mesh(g,m);o.frustumCulled=false;o.renderOrder=order;return o}

/* 炎(円錐シェーダー) */
const FV='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const FF='uniform float uT;uniform float uPh;uniform float uK;uniform vec3 uC1;uniform vec3 uC2;varying vec2 vUv;\n'+
'void main(){float a=vUv.y;float n1=sin(vUv.x*37.7+uT*55.+uPh-a*20.)*.5+.5;float n2=sin(vUv.x*12.6-uT*37.+uPh*1.7+a*11.)*.5+.5;float n3=sin(a*38.-uT*80.+uPh)*.5+.5;\n'+
' float body=pow(clamp(1.-a,0.,1.),1.15)*(.5+.5*n1*n2)*(.8+.2*n3);vec3 c=mix(uC1,uC2,smoothstep(0.,.85,a));c*=1.+(1.-a)*1.8;\n'+
' gl_FragColor=vec4(c,body*uK*smoothstep(0.,.05,a));\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}';
/* シールド(フレネル+六角風グリッド) */
const SV='varying vec3 vN;varying vec3 vV;varying vec2 vUv;void main(){vUv=uv;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}';
const SF='uniform float uT;uniform vec3 uC;varying vec3 vN;varying vec3 vV;varying vec2 vUv;\n'+
'void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.4);float gx=abs(sin(vUv.x*70.+vUv.y*6.));float gy=abs(sin(vUv.y*34.-uT*2.));float gr=smoothstep(.93,1.,max(gx,gy));\n'+
' float sc=smoothstep(.0,1.,sin(vUv.y*20.-uT*5.)*.5+.5);float a=.05+.75*f+.3*gr*(.25+f)+.06*sc;vec3 c=uC*(.7+1.3*f)+vec3(.3,.5,.6)*gr*.5;gl_FragColor=vec4(c,clamp(a,0.,.95));\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}';
const RV='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const RF='uniform float uP;uniform vec3 uC;varying vec2 vUv;\n'+
'void main(){float r=length(vUv-.5)*2.;float w=.22*(1.-uP)+.05;float a=smoothstep(uP-w,uP,r)*(1.-smoothstep(uP,uP+.035,r));a*=pow(1.-uP,1.3);if(a<.003)discard;gl_FragColor=vec4(uC*(1.+a),a);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}';

V.init=function(scene){
 if(V.ready)return;V.scene=scene;const atlas=mkAtlas();V.glowTex=mkGlowTex();
 V.smokeMesh=mkLayer(S,false,5,atlas);V.glowMesh=mkLayer(A,true,6,atlas);scene.add(V.smokeMesh,V.glowMesh);
 V.light=new THREE.PointLight(0xffa550,0,95);scene.add(V.light);
 const rg=new THREE.PlaneBufferGeometry(1,1);rg.rotateX(-Math.PI/2);
 for(let i=0;i<8;i++){const uP={value:1},col=new THREE.Color(1,.7,.35),m=new THREE.Mesh(rg,new THREE.ShaderMaterial({uniforms:{uP,uC:{value:col}},vertexShader:RV,fragmentShader:RF,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
  m.visible=false;m.frustumCulled=false;m.renderOrder=4;m.userData={t:0,d:1,R:1,uP,col};scene.add(m);V.shocks.push(m)}
 const sc=document.createElement('canvas');sc.width=sc.height=128;const x=sc.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);
 g.addColorStop(0,'rgba(0,0,0,.85)');g.addColorStop(.55,'rgba(10,8,6,.5)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);
 const stex=new THREE.CanvasTexture(sc),sg=new THREE.PlaneBufferGeometry(1,1);sg.rotateX(-Math.PI/2);
 for(let i=0;i<10;i++){const m=new THREE.Mesh(sg,new THREE.MeshBasicMaterial({map:stex,transparent:true,depthWrite:false,opacity:0,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));
  m.visible=false;m.renderOrder=3;m.userData={t:0};scene.add(m);V.scorch.push(m)}
 V.ready=true};

V.update=function(dt){V.t+=dt;V.U.uT.value=V.t;S.update(dt);A.update(dt);
 if(V.ready){for(const p of [S,A]){const a=p._a;a.pos.needsUpdate=a.vel.needsUpdate=a.col.needsUpdate=a.par.needsUpdate=true}
  V.light.intensity*=Math.pow(.0004,dt);
  for(const m of V.shocks)if(m.visible){const u=m.userData;u.t+=dt;const k=u.t/u.d;if(k>=1){m.visible=false;continue}u.uP.value=Math.min(.999,1-Math.pow(1-k,2.2));m.scale.setScalar(u.R*2)}
  for(const m of V.scorch)if(m.visible){const u=m.userData;u.t+=dt;const k=u.t/14;if(k>=1){m.visible=false;continue}m.material.opacity=.85*Math.min(1,u.t*6)*(1-k*k)}}
 V.flash=Math.max(0,V.flash-dt*2.6)};

/* ---------- 部品 ---------- */
V.sprite=function(c,size,op){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:V.glowTex||mkGlowTex(),color:new THREE.Color(c[0],c[1],c[2]),blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,fog:false,opacity:op==null?1:op}));s.scale.set(size,size,1);return s};
V.makeFlame=function(o){o=o||{};const len=o.len||2.4,r=o.r||.16,grp=new THREE.Group();
 const mk=(rr,ll,c1,c2,k)=>{const g=new THREE.CylinderGeometry(.002,rr,ll,14,1,true);g.rotateX(-Math.PI/2);g.translate(0,0,-ll/2);
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:{uT:V.U.uT,uPh:{value:R()*10},uK:{value:k},uC1:{value:new THREE.Color(c1[0],c1[1],c1[2])},uC2:{value:new THREE.Color(c2[0],c2[1],c2[2])}},
   vertexShader:FV,fragmentShader:FF,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));m.frustumCulled=false;return m};
 grp.add(mk(r,len,[1,.78,.4],[1,.22,.03],1.1),mk(r*.55,len*.62,[.9,.97,1],[.3,.55,1],1.35));
 const gl=V.sprite([1,.6,.25],r*7,.9);gl.position.z=-.1;grp.add(gl);const gl2=V.sprite([.6,.85,1],r*3.4,.9);gl2.position.z=-.05;grp.add(gl2);return grp};
V.makeShield=function(rad,col){col=col||[.2,.75,1];return new THREE.Mesh(new THREE.SphereGeometry(rad,30,20),new THREE.ShaderMaterial({uniforms:{uT:V.U.uT,uC:{value:new THREE.Color(col[0],col[1],col[2])}},
 vertexShader:SV,fragmentShader:SF,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.FrontSide}))};

/* ---------- エフェクト(CPUのみ。init前でも呼べる) ---------- */
V.ring=function(x,y,z,maxR,ttl,c){if(!V.ready)return;const m=V.shocks.find(q=>!q.visible)||V.shocks[0];m.visible=true;m.position.set(x,y+.15,z);m.userData.t=0;m.userData.d=ttl;m.userData.R=maxR;
 m.userData.col.setRGB(c[0],c[1],c[2]);m.userData.uP.value=0;m.scale.setScalar(.01)};
V.mark=function(x,y,z,r){if(!V.ready)return;const m=V.scorch.find(q=>!q.visible)||V.scorch.reduce((a,b)=>a.userData.t>b.userData.t?a:b);m.visible=true;m.userData.t=0;m.position.set(x,y+.06,z);m.rotation.y=R()*6.283;m.scale.setScalar(r*2);m.material.opacity=0};

V.explosion=function(x,y,z,s){s=s||1;const cy=y+.7;
 A.emit(x,cy,z,0,0,0,.18,9*s,17*s,C.white,C.fire0,1,3,0,0,0,0,1.2);
 A.emit(x,cy,z,0,0,0,.5,7*s,24*s,C.fire0,C.fire1,.55,0,0,0,0,0,1.6);
 for(let i=0;i<24;i++){const a=R()*6.283,e=R()*.9,sp=(5+R()*15)*s,ce=Math.cos(e);
  A.emit(x+rnd(1.2)*s,cy+rnd(.8)*s,z+rnd(1.2)*s,Math.cos(a)*sp*ce,Math.sin(e)*sp*.8+3,Math.sin(a)*sp*ce,.45+R()*.55,(2.2+R()*2.2)*s,(5.5+R()*4)*s,C.fire0,C.fire1,.7,0,2.8,-3,rnd(4),0,1.7)}
 for(let i=0;i<30;i++){const a=R()*6.283,sp=(2+R()*9)*s;
  S.emit(x+rnd(2.5)*s,cy+R()*s,z+rnd(2.5)*s,Math.cos(a)*sp,2+R()*9*s,Math.sin(a)*sp,1.9+R()*1.8,(2.2+R()*2)*s,(8+R()*5)*s,C.smk0,C.smk1,.7,1,1.3,-1.1,rnd(1.2),0,1.2)}
 for(let i=0;i<50;i++){const a=R()*6.283,e=R()*1.2,sp=(14+R()*44)*s,ce=Math.cos(e);
  A.emit(x,cy,z,Math.cos(a)*sp*ce,Math.sin(e)*sp+4,Math.sin(a)*sp*ce,.5+R()*.95,.3*s+.1,.07,C.sp0,C.sp1,1,2,.5,24,0,.05,1)}
 for(let i=0;i<14;i++){const a=R()*6.283,sp=(7+R()*20)*s;
  S.emit(x,cy,z,Math.cos(a)*sp,6+R()*16,Math.sin(a)*sp,1.1+R()*.5,.55,.45,C.smk0,C.smk0,.95,2,.2,32,rnd(10),0,1)}
 V.ring(x,y-.4,z,22*s,.55,[1,.75,.4]);V.mark(x,y-.7,z,3.2*s);
 if(V.ready){V.light.position.set(x,y+3.5,z);V.light.intensity=Math.max(V.light.intensity,22*s)}};

V.sparks=function(x,y,z,n,col,sp){sp=sp||1;const c0=col||C.sp0;
 for(let i=0;i<n;i++){const a=R()*6.283,e=R()*1.1,v=(8+R()*26)*sp,ce=Math.cos(e);
  A.emit(x,y,z,Math.cos(a)*v*ce,Math.sin(e)*v+2,Math.sin(a)*v*ce,.3+R()*.5,.22,.06,c0,C.sp1,1,2,.4,20,0,.045,1)}
 A.emit(x,y,z,0,0,0,.1,1.8*sp,.6*sp,C.hot,C.fire0,.8,3,0,0,0,0,1)};

V.launch=function(x,y,z,fx,fz,vx,vz){A.emit(x+fx*1.2,y,z+fz*1.2,0,0,0,.09,3.2,5.5,C.hot,C.fire0,.95,3,0,0,0,0,1);
 for(let i=0;i<14;i++)S.emit(x+rnd(.8),y+rnd(.4),z+rnd(.8),vx*.25-fx*(2+R()*7)+rnd(4),R()*2,vz*.25-fz*(2+R()*7)+rnd(4),1+R()*.8,.6,2.8+R()*1.4,C.gry0,C.gry1,.5,1,1.6,-.3,rnd(2),0,1.2);
 for(let i=0;i<10;i++)A.emit(x+fx*.8,y,z+fz*.8,fx*(8+R()*16)+rnd(5),rnd(3)+1,fz*(8+R()*16)+rnd(5),.25+R()*.3,.2,.05,C.sp0,C.sp1,1,2,.5,6,0,.05,1)};

V.rocketTrail=function(x,y,z,dx,dz,speed,dt){const L=speed*dt,n=Math.max(1,Math.ceil(L/1.1));
 for(let k=0;k<n;k++){const f=(k+R())/n,px=x-dx*L*(1-f),pz=z-dz*L*(1-f);
  A.emit(px-dx*1.1,y,pz-dz*1.1,-dx*7+rnd(1.2),rnd(1.2),-dz*7+rnd(1.2),.12+R()*.08,.62,.14,C.hot,C.orange,.95,0,2,0,0,0,1.2);
  A.emit(px-dx*1.7,y,pz-dz*1.7,-dx*13+rnd(2),rnd(2),-dz*13+rnd(2),.26,.5,1.7,C.orange,C.red,.5,0,2.2,0,0,0,1.4);
  S.emit(px-dx*1.9,y+.1,pz-dz*1.9,rnd(1.3),.3+R()*.7,rnd(1.3),1.3+R()*.6,.45,2.3+R()*.9,C.gry0,C.gry1,.48,1,1.1,-.3,rnd(1.6),0,1.3);
  if(R()<.18)A.emit(px-dx*1.6,y,pz-dz*1.6,-dx*(6+R()*10)+rnd(5),rnd(5),-dz*(6+R()*10)+rnd(5),.35+R()*.3,.16,.05,C.sp0,C.sp1,1,2,.6,10,0,.05,1)}
 A.emit(x-dx*1.2,y,z-dz*1.2,0,0,0,.07,3.4,3.4,C.fire0,C.fire0,.45,0,0,0,0,0,1)};

V.boltTrail=function(x,y,z,dx,dz){A.emit(x,y,z,0,0,0,.14,.9,.25,C.cy0,C.cy1,.8,0,0,0,0,0,1);
 A.emit(x-dx*2,y,z-dz*2,-dx*4,0,-dz*4,.1,.22,.12,C.white,C.cy0,.9,2,0,0,0,-2.6,1);
 A.emit(x,y,z,0,0,0,.05,2.4,2.4,C.cy1,C.cy1,.4,0,0,0,0,0,1)};
V.boltHit=function(x,y,z){A.emit(x,y,z,0,0,0,.14,1,4,C.white,C.cy1,1,3,0,0,0,0,1);
 for(let i=0;i<12;i++){const a=R()*6.283,v=8+R()*18;A.emit(x,y,z,Math.cos(a)*v,R()*8,Math.sin(a)*v,.25+R()*.3,.2,.05,C.cy0,C.cy1,1,2,.6,14,0,.05,1)}};

V.tireSmoke=function(x,y,z,vx,vz,k){k=clamp(k,.2,1);S.emit(x+rnd(.5),y,z+rnd(.5),vx*.25+rnd(2.5),.8+R()*1.6,vz*.25+rnd(2.5),.9+R()*.7,.7,2.6+R()*1.6,C.gry0,C.gry1,.3*k,1,.9,-.5,rnd(1.4),0,1.1)};
V.dust=function(x,y,z,vx,vz,k){k=clamp(k,.2,1);S.emit(x+rnd(.6),y,z+rnd(.6),vx*.2+rnd(3),.6+R()*2,vz*.2+rnd(3),.8+R()*.6,.6,2.2+R()*1.4,C.dust0,C.dust1,.36*k,1,1.2,-.4,rnd(1.4),0,1.3)};
V.landing=function(x,y,z,k){k=clamp(k,.3,1.6);for(let i=0;i<14;i++){const a=i/14*6.283,v=(5+R()*7)*k;S.emit(x+Math.cos(a)*1.2,y+.3,z+Math.sin(a)*1.2,Math.cos(a)*v,.5+R()*1.5,Math.sin(a)*v,.8+R()*.6,.8,3.4*k,C.dust0,C.dust1,.4,1,1.8,-.3,rnd(2),0,1.3)}
 V.sparks(x,y+.2,z,Math.round(10*k),C.sp0,.6);V.ring(x,y,z,7*k,.4,[.9,.85,.75])};
V.boostBurst=function(x,y,z,fx,fz){A.emit(x,y,z,0,0,0,.14,1.6,3.8,C.blue0,C.orange,.9,3,0,0,0,0,1);
 for(let i=0;i<10;i++)A.emit(x,y,z,-fx*(10+R()*16)+rnd(5),rnd(3),-fz*(10+R()*16)+rnd(5),.28+R()*.25,.2,.05,C.blue0,C.orange,1,2,.8,4,0,.05,1)};
V.boostSpark=function(x,y,z,fx,fz,vx,vz){if(R()<.7)A.emit(x,y,z,vx-fx*(14+R()*14)+rnd(3),rnd(2),vz-fz*(14+R()*14)+rnd(3),.22+R()*.2,.2,.05,R()<.5?C.blue0:C.sp0,C.sp1,1,2,.5,3,0,.05,1);
 if(R()<.4)A.emit(x,y,z,vx*.4-fx*8+rnd(3),.3+R()*1.2,vz*.4-fz*8+rnd(3),.35+R()*.25,.5,1.6,C.blue1,C.red,.28,0,1.5,0,0,0,1.4)};
V.backfire=function(x,y,z,fx,fz,vx,vz){A.emit(x-fx*.4,y,z-fz*.4,0,0,0,.09,1.1,2,C.hot,C.orange,.9,3,0,0,0,0,1);
 for(let i=0;i<4;i++)A.emit(x,y,z,vx-fx*(8+R()*10)+rnd(3),R()*2,vz-fz*(8+R()*10)+rnd(3),.18+R()*.15,.18,.05,C.sp0,C.sp1,1,2,.5,6,0,.05,1)};
V.wind=function(px,py,pz,dx,dz,speed,dt,boost){if(speed<32)return;const rate=(speed-30)*.07+(boost?2:0),n=Math.floor(rate*dt*60+R());
 for(let i=0;i<n;i++){const lat=(R()-.5)*30,h=.2+R()*7,ah=-4+R()*46;let l=lat;if(Math.abs(l)<2.4&&h<2.4)l+=l<0?-3:3;
  A.emit(px+dx*ah-dz*l,py+h,pz+dz*ah+dx*l,dx*.001,0,dz*.001,.2+R()*.18,.06,.05,boost?C.blue0:C.white,C.blue0,.2+.12*(speed>60?1:0)+(boost?.15:0),2,0,0,0,-(speed*.06+1.5),1)}};
V.damage=function(x,y,z,k,t){if(R()>dtRate(t))return;S.emit(x+rnd(.6),y,z+rnd(.6),rnd(1.5),1.5+R()*2,rnd(1.5),1.3+R()*.8,.5,2+R()*1.2,k>.7?C.smk0:[.3,.3,.32],C.smk1,.55,1,.8,-1.2,rnd(1),0,1.2);
 if(k>.85&&R()<.5)A.emit(x+rnd(.5),y,z+rnd(.5),rnd(1),1+R()*2,rnd(1),.3+R()*.2,.4,.9,C.fire0,C.fire1,.6,0,1,-3,0,0,1.4)};
const dtRate=t=>clamp(t*14,0,1);
V.emp=function(x,y,z){V.ring(x,y,z,70,.7,[.4,.7,1]);V.ring(x,y,z,45,.5,[.6,.85,1]);A.emit(x,y+1,z,0,0,0,.2,5,20,C.white,C.cy1,.9,3,0,0,0,0,1);
 for(let i=0;i<46;i++){const a=R()*6.283,v=18+R()*50;A.emit(x,y+1,z,Math.cos(a)*v,R()*10,Math.sin(a)*v,.35+R()*.5,.25,.06,C.cy0,C.cy1,1,2,1.5,6,0,.05,1)}};
V.screenFlash=function(a){V.flash=Math.max(V.flash,a)};

G.VFX=V;if(typeof module!=='undefined')module.exports=V;
})(typeof window!=='undefined'?window:globalThis);
