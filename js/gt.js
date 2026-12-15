/* gt.js — コース脇の造形・後処理(ブルーム/色調整)・レースHUD */
(function(G){
'use strict';
let T,rtS,rtA,rtB,qs,qc,quad,mB,mC,mir,rtM,mM,sw=0,sh=0;
function tex(w,h,f,rx){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx||1,1);t.encoding=T.sRGBEncoding;t.anisotropy=8;return t}
function build(three,sc,K){T=three;const{N,WALL,TP,TT,TN}=K;
 const main=!K.CI,at=(k,o,y)=>{k=(k+N)%N;const p=TP[k],n=TN[k];return[p.x+n.x*o,p.y+y,p.z+n.z*o]};
 function ribbon(o,y0,y1,mat,vs){const pos=[],uv=[],ix=[];for(let i=0;i<=N;i++){pos.push(...at(i,o,y0),...at(i,o,y1));const u=i*K.SP/vs;uv.push(u,0,u,1);if(i<N){const a=i*2;ix.push(a,a+2,a+1,a+1,a+2,a+3)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();sc.add(new T.Mesh(g,mat))}
 const ads=tex(2048,64,x=>{[['APEX OIL','#c8102e'],['VELOCE TYRES','#f4f4f2'],['NORTHWIND','#10305c'],['OVERDRIVE','#111418']].forEach(([s,c],i)=>{x.fillStyle=c;x.fillRect(i*512,0,512,64);x.fillStyle=i===1?'#c8102e':'#fff';x.font='italic 900 42px Arial';x.textAlign='center';x.fillText(s,i*512+256,47)})});
 const fence=tex(64,128,x=>{x.strokeStyle='rgba(190,200,210,.55)';x.lineWidth=1.5;for(let i=-128;i<128;i+=16){x.beginPath();x.moveTo(i,0);x.lineTo(i+128,128);x.moveTo(i+128,0);x.lineTo(i,128);x.stroke()}x.fillStyle='#69727c';x.fillRect(0,0,5,128);x.fillRect(0,0,64,4)});
 const rail=new T.MeshStandardMaterial({color:0x8d959d,metalness:.8,roughness:.35,side:T.DoubleSide});
 for(const s of[-1,1]){ribbon(s*(WALL+.22),.12,1.02,new T.MeshBasicMaterial({map:ads,side:T.DoubleSide,color:0xc4c4c4}),64*s);
  ribbon(s*(WALL+.35),1.15,1.38,rail,4);ribbon(s*(WALL+.35),1.5,1.73,rail,4);
  ribbon(s*(WALL+.6),1.7,5,new T.MeshBasicMaterial({map:fence,transparent:true,depthWrite:false,side:T.DoubleSide}),4)}
 /* ピット棟(ガラス張り+屋根+青いバナー) */
 const glass=tex(256,128,x=>{x.fillStyle='#1b2733';x.fillRect(0,0,256,128);for(let i=0;i<8;i++){const g=x.createLinearGradient(0,0,0,80);g.addColorStop(0,'#8fb6d8');g.addColorStop(1,'#243a52');x.fillStyle=g;x.fillRect(i*32+2,8,28,66);x.fillStyle='#0c1014';x.fillRect(i*32+4,86,24,42)}x.fillStyle='#d9dde2';x.fillRect(0,76,256,8)},2);
 const gm=new T.MeshStandardMaterial({map:glass,metalness:.4,roughness:.25}),wm=new T.MeshStandardMaterial({color:0xaab0b6,roughness:.6}),
  banner=new T.MeshStandardMaterial({color:0x0b3d91,roughness:.4,side:T.DoubleSide}),box=(w,h,d,m,k,o,y)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,d),m);b.position.set(...at(k,o,y));b.rotation.y=Math.atan2(TT[(k+N)%N].x,TT[(k+N)%N].z);b.castShadow=b.receiveShadow=true;sc.add(b)};
 if(main)for(let k=-36;k<=24;k+=3){box(8,8,14.9,gm,k,WALL+9,4);box(11,.6,15,wm,k,WALL+8,8.6);box(7,3,14,gm,k,WALL+10,10.4);box(9,.4,15,wm,k,WALL+9.5,12.2);box(.15,7,1.8,banner,k,WALL+3,4.2)}
 /* 旗 */
 const cols=[0xd62828,0x1d4ed8,0xf5c400,0x16a34a,0xf8fafc];if(main)for(let i=0;i<30;i++){const k=-60+i*4,o=-(WALL+3);box(.12,9,.12,wm,k,o,4.5);box(.05,1.3,2,new T.MeshBasicMaterial({color:cols[i%5]}),k,o,8.2)}
}
/* ---------- 後処理 ---------- */
const V='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
function mat(f,u){return new T.ShaderMaterial({uniforms:u,vertexShader:V,fragmentShader:'uniform sampler2D a;uniform sampler2D b;uniform vec2 d;varying vec2 v;'+f,depthTest:false,depthWrite:false})}
function init(R,w,h){const pr=R.getPixelRatio();w=Math.floor(w*pr);h=Math.floor(h*pr);if(w===sw&&h===sh)return;sw=w;sh=h;[rtS,rtA,rtB].forEach(r=>r&&r.dispose());
 const o={minFilter:T.LinearFilter,magFilter:T.LinearFilter};const Cls=R.capabilities.isWebGL2&&T.WebGLMultisampleRenderTarget||T.WebGLRenderTarget;
 rtS=new Cls(w,h,o);rtS.texture.encoding=T.sRGBEncoding;rtA=new T.WebGLRenderTarget(w>>2,h>>2,o);rtB=rtA.clone();
 if(!qs){qs=new T.Scene();qc=new T.OrthographicCamera(-1,1,1,-1,0,1);quad=new T.Mesh(new T.PlaneGeometry(2,2));quad.frustumCulled=false;qs.add(quad);
  mB=mat('void main(){vec3 s=vec3(0.);for(float i=-4.;i<=4.;i+=1.){vec3 c=texture2D(a,v+d*i).rgb;s+=max(c-b_t,0.)*(1.-abs(i)/5.);}gl_FragColor=vec4(s/5.,1.);}'.replace('b_t','d.x*0.'),{a:{value:null},d:{value:new T.Vector2()}});
  mC=mat('void main(){vec3 c=texture2D(a,v).rgb;vec3 g=max(texture2D(b,v).rgb-.55,0.);c+=g*.6;float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,.93);c=mix(c,c*c*(3.-2.*c),.32);c*=mix(vec3(.96,.99,1.05),vec3(1.04,1.01,.95),l);vec2 q=v-.5;c*=1.-dot(q,q)*.38;gl_FragColor=vec4(c,1.);}',{a:{value:null},b:{value:null}})}}
function pass(R,m,t){quad.material=m;R.setRenderTarget(t);R.render(qs,qc)}
function render(R,sc,cam,hi,race,p){
 if(!hi){R.setRenderTarget(null);R.render(sc,cam)}else{init(R,innerWidth,innerHeight);R.setRenderTarget(rtS);R.render(sc,cam);
  mB.uniforms.a.value=rtS.texture;mB.uniforms.d.value.set(3/sw,0);pass(R,mB,rtA);mB.uniforms.a.value=rtA.texture;mB.uniforms.d.value.set(0,3/sh);pass(R,mB,rtB);
  mC.uniforms.a.value=rtS.texture;mC.uniforms.b.value=rtB.texture;pass(R,mC,null)}
 if(hi&&race){const w=Math.min(360,innerWidth*.34),h=w*.22,x=(innerWidth-w)/2,y=innerHeight-h-8;mir=mir||new T.PerspectiveCamera(32,w/h,1,600);mir.aspect=w/h;mir.updateProjectionMatrix();
  const s=Math.sin(p.h),c=Math.cos(p.h);mir.position.set(p.x-s*2.6,p.y+1.6,p.z-c*2.6);mir.lookAt(p.x-s*30,p.y+1,p.z-c*30);if(!rtM){rtM=new T.WebGLRenderTarget(512,112);rtM.texture.encoding=T.sRGBEncoding;mM=mat('void main(){gl_FragColor=texture2D(a,vec2(1.-v.x,v.y));}',{a:{value:rtM.texture}})}
  const cull=R.shadowMap.autoUpdate;R.shadowMap.autoUpdate=false;R.setRenderTarget(rtM);R.render(sc,mir);R.setRenderTarget(null);R.setViewport(x,y,w,h);R.autoClear=false;pass(R,mM,null);R.autoClear=true;R.setViewport(0,0,innerWidth,innerHeight);R.shadowMap.autoUpdate=cull}
}
/* ---------- HUD ---------- */
function hud(x,W,H,d){const{p,cars}=d,u=Math.min(1,W/1000),ord=[...cars].sort((a,b)=>b.prog-a.prog),me=ord.indexOf(p);
 const box=(a,b,w,h,c)=>{x.fillStyle=c||'rgba(8,10,14,.62)';x.fillRect(a,b,w,h)},tx=(s,a,b,sz,al,c)=>{x.font='600 '+sz+'px "Helvetica Neue",Arial,sans-serif';x.textAlign=al||'left';x.fillStyle=c||'#fff';x.fillText(s,a,b)};
 x.save();x.scale(u,u);W/=u;H/=u;x.textBaseline='alphabetic';
 box(12,10,86,58);box(12,10,4,58,'#c8102e');tx('POSITION',22,23,10,'left','#9aa7b6');tx(me+1,22,60,38);tx('/ '+cars.length,60,60,15,'left','#9aa7b6');box(104,10,86,58);tx('LAP',114,28,11);tx(d.lap,147,56,26,'center');
 ord.forEach((c,i)=>{const y=76+i*23;const lg=x.createLinearGradient(12,0,200,0);lg.addColorStop(0,c===p?'rgba(200,16,46,.95)':'rgba(10,13,18,.82)');lg.addColorStop(1,c===p?'rgba(200,16,46,.35)':'rgba(10,13,18,.25)');box(12,y,188,21,lg);box(12,y,24,21,'#fff');tx(i+1,24,y+16,13,'center','#111');box(40,y+3,4,15,'#'+c.col.toString(16).padStart(6,'0'));tx(c.name.split('(')[0],50,y+16,13);
  if(c!==p){const g=(c.prog-p.prog)*d.sp/Math.max(15,p.sp);tx((g>0?'-':'+')+Math.abs(g).toFixed(1),184,y+16,12,'right')}});
 box(W/2-64,H>500?96:88,128,30);tx(d.time,W/2,H>500?119:111,22,'center');
 const cx=W/2,cy=H-62;const gr=x.createLinearGradient(0,H-150,0,H);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.7)');x.fillStyle=gr;x.fillRect(cx-240,H-150,480,150);
 const dial=(ox,v,max,label,red)=>{x.lineWidth=2;x.strokeStyle=red?'#e11d48':'#cfd6de';x.beginPath();x.arc(ox,cy,46,2.36,7.07);x.stroke();for(let i=0;i<=10;i++){const a=2.36+i*.471;x.beginPath();x.moveTo(ox+Math.cos(a)*39,cy+Math.sin(a)*39);x.lineTo(ox+Math.cos(a)*46,cy+Math.sin(a)*46);x.stroke()}
  const a=2.36+Math.min(1,v/max)*4.71;x.strokeStyle='#ff3b30';x.lineWidth=3;x.beginPath();x.moveTo(ox,cy);x.lineTo(ox+Math.cos(a)*42,cy+Math.sin(a)*42);x.stroke();tx(label,ox,cy+32,10,'center')};
 dial(cx-160,p.sp*3.6,340,'km/h');dial(cx+160,p.rpm,1,'×1000rpm',1);
 for(let i=0;i<24;i++)box(cx-84+i*7,cy-42,5,8,i/24<p.rpm?(i>19?'#ff3b30':'#fff'):'rgba(255,255,255,.18)');
 tx(Math.round(p.sp*3.6),cx-14,cy+14,44,'right');tx('km/h',cx-14,cy+30,11,'right');box(cx+4,cy-26,2,58,'#fff6');tx(p.gear,cx+40,cy+22,50,'center',p.rpm>.92?'#ff3b30':'#fff');
 /* コースマップ */
 const TP=d.TP;if(!G.GT.bb){const xs=TP.map(q=>q.x),zs=TP.map(q=>q.z);G.GT.bb=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)]}
 const[a,b,c2,e]=G.GT.bb,k=Math.min(170/(c2-a),120/(e-b)),mx=q=>W-190+(q.x-a)*k,my=q=>130-(q.z-b)*k;x.strokeStyle='#fff';x.lineWidth=2.5;x.beginPath();TP.forEach((q,i)=>i?x.lineTo(mx(q),my(q)):x.moveTo(mx(q),my(q)));x.closePath();x.stroke();
 ord.forEach(c=>{x.fillStyle=c===p?'#ff3b30':'#'+c.col.toString(16).padStart(6,'0');x.beginPath();x.arc(mx(c),my(c),c===p?5:3.5,0,7);x.fill()});
 x.restore()}
function trees(three,sc,TS,hi,th){T=three;let s=7;const R=()=>(s=(s*16807)%2147483647)/2147483647;
 const leaf=(pine)=>{const t=tex(256,512,x=>{x.fillStyle='#3b2a1c';x.fillRect(121,pine?400:250,14,262);
  const bunch=(cx,cy,rw,rh,n)=>{for(let i=0;i<n;i++){const a=R()*6.283,q=Math.sqrt(R()),px=cx+Math.cos(a)*q*rw,py=cy+Math.sin(a)*q*rh,l=19+(cy-py)/rh*10+(px-128)/128*7+R()*11;x.fillStyle='hsl('+(pine?128:88+R()*24)+','+(28+R()*14)+'%,'+l+'%)';x.beginPath();x.ellipse(px,py,6,2.6,R()*3,0,7);x.fill()}};
  if(pine)for(let i=13;i>=0;i--){const v=i/13,w=14+v*96;for(let j=-1;j<=1;j++)bunch(128+j*w*.55,40+v*390+Math.abs(j)*16+R()*8,w*.55,20+v*10,120)}
  else for(let i=0;i<34;i++){const a=R()*6.283,q=Math.sqrt(R());bunch(128+Math.cos(a)*q*82,185+Math.sin(a)*q*140,30+R()*14,28+R()*14,150)}});t.wrapS=t.wrapT=T.ClampToEdgeWrapping;return t};
 const pos=[],uv=[],nor=[],ix=[];for(let k=0;k<3;k++){const a=k*Math.PI/3,c=Math.cos(a)*.5,d=Math.sin(a)*.5,b=pos.length/3;pos.push(-c,0,-d,c,0,d,-c,1,-d,c,1,d);uv.push(0,0,1,0,0,1,1,1);for(let i=0;i<4;i++)nor.push(0,1,0);ix.push(b,b+1,b+2,b+1,b+3,b+2,b,b+2,b+1,b+1,b+2,b+3)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setIndex(ix);
 const n=th==='city'?0:Math.round((hi?5200:2200)*(th==='forest'?1.6:1)),gap=th==='forest'?19:th==='town'?21:th==='pass'?24:38,o=new T.Object3D(),col=new T.Color();
 for(const pine of[0,1]){const m=new T.InstancedMesh(g,new T.MeshLambertMaterial({map:leaf(pine),alphaTest:.35,color:0xffffff,emissive:0x070b05}),n);let c=0;
  for(let i=0;i<n*5&&c<n;i++){const x=-750+R()*1800,z=-500+R()*1600;if(TS.some(p=>(p.x-x)**2+(p.z-z)**2<(gap+p.y*1.6)**2))continue;
   if((Math.sin(x*.017)+Math.cos(z*.013)+(pine?.3:-.3)*Math.sin((x+z)*.008))<-.35)continue;
   const h=10+R()*11;o.position.set(x,-.2,z);o.rotation.y=R()*6.3;o.scale.set(h*(pine?.55:.75),h,h*(pine?.55:.75));o.updateMatrix();m.setMatrixAt(c,o.matrix);const v=.8+R()*.45;col.setRGB(v,v,v*.92);m.setColorAt(c,col);c++}
  m.count=c;m.castShadow=true;m.frustumCulled=false;sc.add(m)}}
function stand(three,sc,K){T=three;const{WALL,TP,TT}=K,p=TP[24],g=new T.Group();g.position.set(p.x,p.y,p.z);g.rotation.y=Math.atan2(TT[24].x,TT[24].z);sc.add(g);
 const M=(c,r,m)=>new T.MeshStandardMaterial({color:c,roughness:r==null?.8:r,metalness:m||0}),con=M(0x9a9da1),dk=M(0x2b3038,.5,.5),white=M(0xe8ebee,.5,.2),glass=M(0x24405c,.15,.6),X=-(WALL+7),L=150;
 const box=(w,h,d,m,x,y,z)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,d),m);b.position.set(x,y,z);b.castShadow=b.receiveShadow=true;g.add(b)};
 const ROWS=14;for(let r=0;r<ROWS;r++){const h=2+r*.62;box(1.15,h,L,con,X-r*1.15,h/2,0)}
 box(.12,1,L,dk,X+.8,2.5,0);for(let z=-L/2;z<=L/2;z+=25)box(ROWS*1.15,.12,.16,dk,X-ROWS*.55,2+ROWS*.31+1,z);
 box(1,7,L,glass,X-ROWS*1.15,ROWS*.62+5,0);box(20,.45,L+6,white,X-ROWS*.8,ROWS*.62+9,0);box(.5,1.2,L+6,dk,X-ROWS*.8+10,ROWS*.62+8.7,0);
 for(let z=-L/2;z<=L/2;z+=15)box(.35,ROWS*.62+9,.35,dk,X-ROWS*1.15-.8,(ROWS*.62+9)/2,z);
 const per=Math.floor(L/.72),n=ROWS*per,body=new T.InstancedMesh(new T.CylinderGeometry(.17,.23,.62,6),new T.MeshLambertMaterial(),n),head=new T.InstancedMesh(new T.SphereGeometry(.15,6,5),new T.MeshLambertMaterial(),n),o=new T.Object3D(),c=new T.Color(),
  shirt=[0xb91c1c,0x1e40af,0xe5e7eb,0x111827,0xd97706,0x166534,0x6b7280,0x7dd3fc],skin=[0xf1c9a5,0xd9a37b,0xa8744f,0x3b2a20];let k=0,s=11;const R=()=>(s=(s*16807)%2147483647)/2147483647;
 for(let r=0;r<ROWS;r++)for(let i=0;i<per;i++){if(R()<.12||i%34<2)continue;const z=-L/2+i*.72+(R()-.5)*.2,x=X-r*1.15+(R()-.5)*.2,y=2+r*.62+.33+R()*.1;o.position.set(x,y,z);o.updateMatrix();body.setMatrixAt(k,o.matrix);body.setColorAt(k,c.setHex(shirt[R()*8|0]));o.position.y=y+.45;o.updateMatrix();head.setMatrixAt(k,o.matrix);head.setColorAt(k,c.setHex(skin[R()*4|0]));k++}
 body.count=head.count=k;body.frustumCulled=head.frustumCulled=false;g.add(body,head)}
G.GT={stand,trees,build,render,hud};
})(typeof window!=='undefined'?window:globalThis);
