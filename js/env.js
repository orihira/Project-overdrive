/* env.js — 環境の見た目(空・雲・山・路面や芝などのテクスチャ)。外部画像なし、すべてその場で生成する。
   ノイズ(fbm)の計算はTHREE非依存でNodeでもテストできる。描画側は ENV3.init(THREE, renderer) 後に使う。 */
(function(G){
'use strict';
const E={};
/* ---------- 乱数・ノイズ(THREE非依存) ---------- */
function rng(seed){let s=(seed>>>0)||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296}}
/* 周期的なfbm。N×N、最初の格子数per、オクターブ数oct。値は0..1。タイル張りしても継ぎ目が出ない */
function field(N,per,oct,seed,gain){const out=new Float32Array(N*N),r=rng(seed);let amp=1,tot=0;gain=gain||.5;
 for(let o=0;o<oct;o++){const L=per<<o,lat=new Float32Array(L*L);for(let i=0;i<lat.length;i++)lat[i]=r();const sc=L/N;
  for(let y=0;y<N;y++){const fy=y*sc,iy=fy|0,ty=fy-iy,sy=ty*ty*(3-2*ty),y0=iy*L,y1=((iy+1)%L)*L;
   for(let x=0;x<N;x++){const fx=x*sc,ix=fx|0,tx=fx-ix,sx=tx*tx*(3-2*tx),x1=(ix+1)%L;
    out[y*N+x]+=amp*(lat[y0+ix]*(1-sx)*(1-sy)+lat[y0+x1]*sx*(1-sy)+lat[y1+ix]*(1-sx)*sy+lat[y1+x1]*sx*sy)}}
  tot+=amp;amp*=gain}
 for(let i=0;i<out.length;i++)out[i]/=tot;return out}
/* 2Dの非周期value noise(山の地形用) */
function hash2(x,y){let h=(x*374761393+y*668265263)|0;h=(h^(h>>>13))*1274126177|0;return((h^(h>>>16))>>>0)/4294967296}
function vnoise(x,y){const ix=Math.floor(x),iy=Math.floor(y),tx=x-ix,ty=y-iy,sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);
 return hash2(ix,iy)*(1-sx)*(1-sy)+hash2(ix+1,iy)*sx*(1-sy)+hash2(ix,iy+1)*(1-sx)*sy+hash2(ix+1,iy+1)*sx*sy}
function fbm2(x,y,oct){let a=.5,s=0,f=1;for(let i=0;i<oct;i++){s+=a*vnoise(x*f,y*f);f*=2.03;a*=.5}return s}
function ridged(x,y,oct){let a=.5,s=0,f=1;for(let i=0;i<oct;i++){const n=1-Math.abs(2*vnoise(x*f,y*f)-1);s+=a*n*n;f*=2.1;a*=.5}return s}
E.field=field;E.vnoise=vnoise;E.fbm2=fbm2;E.ridged=ridged;E.rng=rng;
/* 山の高さ・色(Nodeでテスト可能) */
E.mountainHeight=function(x,z,t){ // t: 0(手前)..1(奥)のリング内位置
 const bump=Math.sin(Math.PI*Math.min(1,Math.max(0,t)));const m=.35+.65*fbm2(x*.0011+7.3,z*.0011-2.1,3);
 return Math.max(0,(ridged(x*.0011,z*.0011,3)*260+fbm2(x*.0024,z*.0024,4)*330*m+fbm2(x*.011,z*.011,3)*22)*Math.pow(bump,.9))};
E.mountainColor=function(h,hmax,slope,n){const t=h/hmax;let r,g,b;
 if(t<.16){r=.17;g=.30;b=.14}else if(t<.42){const k=(t-.16)/.26;r=.17+.2*k;g=.30+.04*k;b=.14+.16*k}else if(t<.6){const k=(t-.42)/.18;r=.37+.07*k;g=.34+.07*k;b=.30+.1*k}else{const k=Math.min(1,(t-.6)/.14);r=.44+.5*k;g=.41+.53*k;b=.4+.56*k}
 const rock=Math.min(1,slope*1.6);r+=(.42-r)*rock*.5;g+=(.40-g)*rock*.5;b+=(.38-b)*rock*.5;const v=.86+.28*n;return[r*v,g*v,b*v]};
/* ---------- 以降はTHREE/DOM依存 ---------- */
let T=null,RR=null;
const cvs=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function mkTex(cv,rx,ry,srgb){const t=new T.CanvasTexture(cv);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx||1,ry||1);t.anisotropy=Math.min(16,RR.capabilities.getMaxAnisotropy());if(srgb)t.encoding=T.sRGBEncoding;return t}
/* 輝度から法線マップを作る(512px。strengthが大きいほど凹凸が強い) */
function normalFrom(cv,S,strength,rx,ry){const t=cvs(S,S),c=t.getContext('2d');c.drawImage(cv,0,0,S,S);const d=c.getImageData(0,0,S,S).data,h=new Float32Array(S*S);
 for(let i=0;i<S*S;i++)h[i]=(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11)/255;
 const out=c.createImageData(S,S),o=out.data;
 for(let y=0;y<S;y++){const yu=((y-1+S)%S)*S,yd=((y+1)%S)*S,y0=y*S;for(let x=0;x<S;x++){const xl=(x-1+S)%S,xr=(x+1)%S,dx=(h[y0+xr]-h[y0+xl])*strength,dy=(h[yd+x]-h[yu+x])*strength,l=Math.sqrt(dx*dx+dy*dy+1),i=(y0+x)*4;
   o[i]=(-dx/l*.5+.5)*255;o[i+1]=(dy/l*.5+.5)*255;o[i+2]=(1/l*.5+.5)*255;o[i+3]=255}}
 c.putImageData(out,0,0);return mkTex(t,rx,ry,false)}
function paint(cv,N,fn){const c=cv.getContext('2d'),t=cvs(N,N),tc=t.getContext('2d'),im=tc.createImageData(N,N),d=im.data;for(let i=0;i<N*N;i++){const p=fn(i,i%N,(i/N)|0);d[i*4]=p[0];d[i*4+1]=p[1];d[i*4+2]=p[2];d[i*4+3]=255}
 tc.putImageData(im,0,0);c.imageSmoothingEnabled=true;c.drawImage(t,0,0,cv.width,cv.height)}
const clamp8=v=>v<0?0:v>255?255:v|0;

/* ---------- 路面 ---------- */
E.asphalt=function(hi,rx,ry){const S=hi?1024:512,N=512,cv=cvs(S,S),x=cv.getContext('2d'),R=rng(11);
 const f1=field(N,6,5,101,.55),f2=field(N,48,2,202,.5);
 paint(cv,N,(i)=>{const b=52+(f1[i]-.5)*34+(f2[i]-.5)*26;return[clamp8(b),clamp8(b+1),clamp8(b+4)]});
 const sp=(n,a,lighter)=>{for(let i=0;i<n;i++){const v=lighter?150+R()*105:R()*45|0;x.fillStyle='rgba('+(v|0)+','+(v|0)+','+(v|0)+','+(a*(.4+R()*.6))+')';const s=S/512;x.fillRect(R()*S,R()*S,(.6+R()*1.7)*s,(.6+R()*1.7)*s)}};
 sp(S*S/22,.3,true);sp(S*S/30,.32,false);
 // 補修跡・タイヤ痕(走行ラインが黒く光る)
 for(let i=0;i<7;i++){x.fillStyle='rgba('+(R()<.5?'0,0,0':'80,80,86')+','+(.04+R()*.05)+')';x.fillRect(R()*S*.9,R()*S,S*(.08+R()*.35),S*(.05+R()*.2))}
 for(const[a,b]of[[.25,.43],[.57,.75]]){const g=x.createLinearGradient(S*a,0,S*b,0);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.5,'rgba(0,0,0,.30)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(S*a,0,S*(b-a),S)}
 // ひび割れ
 x.lineCap='round';for(let i=0;i<16;i++){let px=R()*S,py=R()*S;x.strokeStyle='rgba(8,8,10,'+(.25+R()*.3)+')';x.lineWidth=.8+R()*1.4;x.beginPath();x.moveTo(px,py);for(let k=0;k<14;k++){px+=(R()-.5)*S*.04;py+=R()*S*.03*(R()<.5?-1:1);x.lineTo(px,py)}x.stroke()}
 // 白線(摩耗あり)
 const lines=[[.031,.051,1],[.949,.969,1],[.492,.508,.4]];x.fillStyle='#f0f0ee';for(const[a,b,l]of lines)x.fillRect(S*a,0,S*(b-a),S*l);
 x.globalCompositeOperation='destination-out';for(let i=0;i<S*S/90;i++){x.fillStyle='rgba(0,0,0,'+(.25+R()*.6)+')';const v=R()<.5?S*(.03+R()*.02):R()<.5?S*(.949+R()*.02):S*(.49+R()*.02);x.fillRect(v,R()*S,1+R()*2,1+R()*3)}x.globalCompositeOperation='source-over';
 // 黒いタイヤカス・汚れを白線上に少し
 x.fillStyle='rgba(30,30,34,.18)';for(let i=0;i<40;i++)x.fillRect(S*(R()<.5?.03:.95)+R()*S*.02,R()*S,3,S*.02);
 const map=mkTex(cv,rx,ry,true);map.userData={cv};return{map,normal:hi?normalFrom(cv,512,2.2,rx,ry):null}};
/* ---------- 芝 ---------- */
E.grass=function(hi,rx,ry,seed){const S=hi?1024:512,N=512,cv=cvs(S,S),x=cv.getContext('2d'),R=rng(seed||33);
 const f1=field(N,5,5,303,.55),f2=field(N,32,3,404,.5);
 paint(cv,N,(i)=>{const a=f1[i],b=f2[i];return[clamp8(66+a*38+b*18),clamp8(104+a*46+b*22),clamp8(40+a*16+b*10)]});
 x.lineCap='round';const cols=['#2f5a22','#3d7029','#4f8534','#6a9c42','#7aa84e','#86963f','#58792f'];
 for(let i=0;i<S*S/26;i++){const px=R()*S,py=R()*S,l=(3+R()*7)*(S/512),a=-1.57+(R()-.5)*.9;x.strokeStyle=cols[(R()*cols.length)|0];x.globalAlpha=.35+R()*.45;x.lineWidth=(.7+R()*.9)*(S/512);x.beginPath();x.moveTo(px,py);x.lineTo(px+Math.cos(a)*l,py+Math.sin(a)*l);x.stroke()}
 x.globalAlpha=1;for(let i=0;i<S*S/2400;i++){x.fillStyle=R()<.5?'rgba(235,235,210,.7)':'rgba(240,210,70,.6)';const s=(1+R()*1.6)*(S/512);x.fillRect(R()*S,R()*S,s,s)}
 const map=mkTex(cv,rx,ry,true);return{map,normal:hi?normalFrom(cv,512,1.6,rx,ry):null}};
/* ---------- 縁石(赤白・汚れ) ---------- */
E.curb=function(hi,rx,ry){const S=hi?256:128,cv=cvs(S,S),x=cv.getContext('2d'),R=rng(55);
 x.fillStyle='#d3302a';x.fillRect(0,0,S,S/2);x.fillStyle='#f1efe9';x.fillRect(0,S/2,S,S/2);
 for(let i=0;i<S*S/10;i++){const v=R()*60|0;x.fillStyle='rgba('+v+','+v+','+v+','+R()*.12+')';x.fillRect(R()*S,R()*S,1+R()*2,1+R()*2)}
 const g=x.createLinearGradient(0,0,S,0);g.addColorStop(0,'rgba(20,16,12,.34)');g.addColorStop(.12,'rgba(20,16,12,0)');g.addColorStop(.88,'rgba(20,16,12,0)');g.addColorStop(1,'rgba(20,16,12,.3)');x.fillStyle=g;x.fillRect(0,0,S,S);
 x.fillStyle='rgba(15,15,15,.45)';x.fillRect(0,0,S,2);x.fillRect(0,S/2-1,S,2);
 return{map:mkTex(cv,rx,ry,true),normal:hi?normalFrom(cv,256,1.2,rx,ry):null}};
/* ---------- 壁(コンクリートバリア。赤/白を交互に塗装。周期=10m) ---------- */
E.wall=function(hi){const W=128,H=hi?1024:512,cv=cvs(W,H),x=cv.getContext('2d'),R=rng(77);
 x.fillStyle='#a3a6a8';x.fillRect(0,0,W,H);
 for(let i=0;i<W*H/8;i++){const v=110+R()*90|0;x.fillStyle='rgba('+v+','+v+','+v+','+R()*.25+')';x.fillRect(R()*W,R()*H,1+R()*2,1+R()*2)}
 const panel=(y0,c)=>{x.fillStyle=c;x.fillRect(W*.14,y0+H*.012,W*.72,H*.476)};
 panel(0,'#c9302c');panel(H/2,'#eeece6');
 x.fillStyle='rgba(20,20,22,.55)';x.fillRect(0,0,W,3);x.fillRect(0,H/2-1,W,3);        // 継ぎ目
 x.fillStyle='rgba(30,30,34,.35)';x.fillRect(0,0,W*.1,H);x.fillRect(W*.9,0,W*.1,H);      // 上下の縁
 for(let i=0;i<70;i++){x.fillStyle='rgba(15,15,18,'+(.05+R()*.18)+')';x.fillRect(W*.1+R()*W*.8,R()*H,1+R()*14,1+R()*40)}                // 擦れ・汚れ
 for(let i=0;i<26;i++){x.fillStyle='rgba(235,235,235,'+(.1+R()*.2)+')';x.fillRect(W*.1+R()*W*.8,R()*H,1+R()*8,1+R()*3)}
 return{map:mkTex(cv,1,1,true),normal:hi?normalFrom(cv,512,1.6,1,1):null}};
/* ---------- 砂利 ---------- */
E.gravel=function(hi,rx,ry){const S=hi?512:256,cv=cvs(S,S),x=cv.getContext('2d'),R=rng(88);const f=field(256,8,4,505,.55);
 paint(cv,256,(i)=>{const v=118+f[i]*60;return[clamp8(v+6),clamp8(v+4),clamp8(v-8)]});
 for(let i=0;i<S*S/18;i++){const v=70+R()*140|0;x.fillStyle='rgba('+(v+8)+','+v+','+(v-14)+','+(.35+R()*.45)+')';const s=(1+R()*2.6)*(S/256);x.beginPath();x.ellipse(R()*S,R()*S,s,s*(.6+R()*.4),R()*3,0,6.283);x.fill()}
 return{map:mkTex(cv,rx,ry,true),normal:hi?normalFrom(cv,256,2.4,rx,ry):null}};
/* ---------- ビルの窓(4列×8段の1タイル。256x512) ---------- */
E.windows=function(hi){const W=256,H=512,cv=cvs(W,H),x=cv.getContext('2d'),R=rng(99);
 x.fillStyle='#c4ccd4';x.fillRect(0,0,W,H);for(let i=0;i<W*H/40;i++){const v=170+R()*70|0;x.fillStyle='rgba('+v+','+v+','+v+','+R()*.12+')';x.fillRect(R()*W,R()*H,2,2)}
 for(let j=0;j<8;j++){x.fillStyle='rgba(60,70,80,.18)';x.fillRect(0,j*64+58,W,6)}   // 階の梁
 for(let i=0;i<4;i++)for(let j=0;j<8;j++){const px=i*64+8,py=j*64+9,w=48,h=44;x.fillStyle='#2b3138';x.fillRect(px-2,py-2,w+4,h+4);
  const g=x.createLinearGradient(px,py,px+w,py+h),k=R();const a=k<.2?['#e9d9a0','#d7bd78']:k<.55?['#5f8fb8','#27425f']:['#7fa6c6','#2f4d6b'];g.addColorStop(0,a[0]);g.addColorStop(1,a[1]);x.fillStyle=g;x.fillRect(px,py,w,h);
  x.fillStyle='rgba(255,255,255,.22)';x.beginPath();x.moveTo(px,py+h*.55);x.lineTo(px+w*.6,py);x.lineTo(px+w,py);x.lineTo(px,py+h*.95);x.fill();
  x.fillStyle='rgba(20,26,32,.8)';x.fillRect(px+w/2-1,py,2,h);}
 return mkTex(cv,1,1,true)};
/* ---------- 空 ---------- */
const SKY_V='varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}';
const SKY_F='uniform sampler2D uN;uniform vec3 uSun;uniform float uT;varying vec3 vD;\n'+
'float fbm(vec2 p){float a=.5;float s=0.;for(int i=0;i<5;i++){s+=a*texture2D(uN,p).r;p=p*2.03+vec2(.17,.31);a*=.5;}return s/.96875;}\n'+
'void main(){vec3 d=normalize(vD);float h=max(d.y,0.);\n'+
' vec3 hor=vec3(.76,.87,.97);vec3 zen=vec3(.12,.34,.76);vec3 col=mix(hor,zen,pow(h,.42));\n'+
' float sd=max(dot(d,uSun),0.);\n'+
' col=mix(col,vec3(.98,.95,.88),pow(sd,4.)*.22*(1.-h*.7));\n'+
' col+=vec3(1.,.92,.72)*(pow(sd,1200.)*5.+pow(sd,90.)*.35+pow(sd,7.)*.10);\n'+
' float dy=max(d.y,.012);vec2 p=d.xz/(dy+.1);vec2 q=p*.14+vec2(uT*.0022,uT*.0009);\n'+
'  float c=fbm(q);float cov=smoothstep(.42,.70,c);\n'+
'  float c2=fbm(q+uSun.xz*.03);float lit=clamp(1.-(c2-c)*9.,0.,1.);\n'+
'  vec3 cc=mix(vec3(.60,.67,.78),vec3(1.,.995,.97),lit);cc+=vec3(1.,.82,.55)*pow(sd,6.)*.5*lit;cc*=mix(.92,1.,smoothstep(.42,.8,c));\n'+
'  float fade=smoothstep(.012,.2,d.y);col=mix(col,cc,cov*fade*.96);\n'+
'  float ci=fbm(vec2(q.x*.35+.4,q.y*1.9+uT*.0002));float cir=smoothstep(.5,.8,ci)*smoothstep(.1,.5,d.y)*.3*(1.-cov);col=mix(col,vec3(.97,.98,1.),cir);\n'+
' if(d.y<0.)col=mix(hor*.97,vec3(.56,.66,.72),clamp(-d.y*5.,0.,1.));\n'+
' gl_FragColor=vec4(col,1.);}';
E.makeSky=function(sunDir){
 const nf=field(256,8,4,606,.5),cv=cvs(256,256);paint(cv,256,(i)=>{const v=clamp8(nf[i]*255);return[v,v,v]});
 const nt=new T.CanvasTexture(cv);nt.wrapS=nt.wrapT=T.RepeatWrapping;nt.magFilter=T.LinearFilter;nt.minFilter=T.LinearMipmapLinearFilter;nt.generateMipmaps=true;
 const u={uN:{value:nt},uSun:{value:sunDir.clone().normalize()},uT:{value:0}};
 const m=new T.ShaderMaterial({uniforms:u,vertexShader:SKY_V,fragmentShader:SKY_F,side:T.BackSide,depthWrite:false,depthTest:true,transparent:true,fog:false});
 const s=new T.Mesh(new T.SphereGeometry(3000,32,16),m);s.renderOrder=-10;s.frustumCulled=false;s.userData.u=u;return s};
/* ---------- 積雲スプライト ---------- */
E.cumulusTextures=function(n){const out=[];for(let k=0;k<n;k++){const W=512,H=256,cv=cvs(W,H),x=cv.getContext('2d'),R=rng(700+k*31);const blobs=[];
  const cnt=34+(R()*14|0);for(let i=0;i<cnt;i++){const t=R(),px=W*(.16+.68*t),env=Math.sin(Math.PI*t),py=H*(.74-env*(.18+R()*.34)),r=H*(.1+R()*.19)*(.55+env*.6);blobs.push([px,py,r])}
  blobs.sort((a,b)=>b[1]-a[1]);
  const draw=(dx,dy,rs,c0,c1,al)=>{for(const[px,py,r]of blobs){const g=x.createRadialGradient(px+dx*r,py+dy*r,r*.05,px+dx*r,py+dy*r,r*rs);g.addColorStop(0,'rgba('+c0+','+al+')');g.addColorStop(.6,'rgba('+c1+','+al*.55+')');g.addColorStop(1,'rgba('+c1+',0)');x.fillStyle=g;x.fillRect(0,0,W,H)}};
  draw(0,.1,1.25,'176,186,203','150,162,184',.55);          // 影の層(青灰)
  draw(.18,-.22,1.0,'255,252,246','238,240,246',.62);       // 光が当たる層(上・右寄り)
  draw(.26,-.34,.62,'255,255,255','255,252,245',.5);         // ハイライト
  x.globalCompositeOperation='destination-out';const gb=x.createLinearGradient(0,H*.7,0,H*.84);gb.addColorStop(0,'rgba(0,0,0,0)');gb.addColorStop(1,'rgba(0,0,0,1)');x.fillStyle=gb;x.fillRect(0,H*.7,W,H*.3);  // 平らな底
  const ge=x.createLinearGradient(0,0,W,0);ge.addColorStop(0,'rgba(0,0,0,1)');ge.addColorStop(.12,'rgba(0,0,0,0)');ge.addColorStop(.88,'rgba(0,0,0,0)');ge.addColorStop(1,'rgba(0,0,0,1)');x.fillStyle=ge;x.fillRect(0,0,W,H);
  x.globalCompositeOperation='source-over';const t=new T.CanvasTexture(cv);t.encoding=T.sRGBEncoding;out.push(t)}return out};
E.addClouds=function(scene,cx,cz,count){const texs=E.cumulusTextures(4),R=rng(4242);
 for(let i=0;i<count;i++){const a=R()*6.2832,r=1000+R()*1800,big=R()<.3,w=r*(.34+R()*.3)*(big?1.35:1),m=new T.SpriteMaterial({map:texs[i%4],transparent:true,depthWrite:false,fog:false,opacity:.92});
  const s=new T.Sprite(m);s.position.set(cx+Math.cos(a)*r,250+R()*350+r*.1,cz+Math.sin(a)*r);s.scale.set(w,w*.5,1);s.renderOrder=-5;scene.add(s)}};
/* ---------- 山脈(高さマップのリング地形) ---------- */
/* 山肌シェーダー: 岩の地層・森・雪・凹凸の陰影・空気遠近をピクセル単位で計算 */
const MT_V='varying vec3 vW;varying vec3 vN;void main(){vW=position;vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const MT_F=[
'uniform vec3 uS;uniform float uM;varying vec3 vW;varying vec3 vN;',
'float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
'float ns(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}',
'float fb(vec3 p){float a=.5;float s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p*=2.07;a*=.5;}return s;}',
'void main(){vec3 n=normalize(vN);if(n.y<0.)n=-n;vec3 p=vW*.014;float e=.35;float c=fb(p);',
' vec3 gr=vec3(fb(p+vec3(e,0,0))-c,fb(p+vec3(0,e,0))-c,fb(p+vec3(0,0,e))-c)/e;float h=vW.y/uM;',
' float st=ns(vec3(vW.x*.004,vW.y*.07+c*5.,vW.z*.004));vec3 col=mix(vec3(.27,.25,.23),vec3(.52,.47,.40),st)*(.75+.5*c);',
' float fr=smoothstep(.55,.3,h+(c-.5)*.35)*smoothstep(.45,.75,n.y);float cl=fb(vW*.075);',
' col=mix(col,mix(vec3(.06,.13,.07),vec3(.25,.35,.14),smoothstep(.3,.7,cl)),fr);',
' float sn=0.;col=mix(col,mix(vec3(.08,.15,.09),vec3(.22,.30,.15),smoothstep(.3,.7,cl)),(1.-fr)*smoothstep(.8,.4,h+(c-.5)*.5));',
' vec3 bn=normalize(n-(gr-n*dot(gr,n))*mix(.8,.5,sn));float df=max(dot(bn,uS),0.);',
' col*=vec3(1.25,1.15,.98)*df+vec3(.34,.43,.60)*(.55+.45*bn.y);',
' float d=length(vW.xz-cameraPosition.xz);float hz=(1.-exp(-d*.0003))*(1.-.35*h);col=mix(col,vec3(.66,.77,.91),clamp(hz,0.,.85));',
' gl_FragColor=vec4(col,1.);}'].join('\n');
E.makeMountains=function(cx,cz){const NA=560,NR=44,r0=1700,r1=2750,pos=[],col=[],idx=[],hs=[];
 for(let j=0;j<=NR;j++)for(let i=0;i<=NA;i++){const th=i/NA*Math.PI*2,rr=r0+(r1-r0)*j/NR,x=cx+Math.cos(th)*rr,z=cz+Math.sin(th)*rr;
  const h=E.mountainHeight(x,z,j/NR);hs.push(h);pos.push(x,j?h+3:-40,z)}
 let hmax=1;for(const h of hs)hmax=Math.max(hmax,h);
 for(let j=0;j<=NR;j++)for(let i=0;i<=NA;i++){const k=j*(NA+1)+i,h=hs[k],hn=hs[j<NR?k+NA+1:k-NA-1],hp=hs[i<NA?k+1:k-1],slope=Math.min(1,(Math.abs(hn-h)+Math.abs(hp-h))/260);
  const c=E.mountainColor(h,hmax,slope,vnoise(pos[k*3]*.02,pos[k*3+2]*.02));const x=pos[k*3],z=pos[k*3+2],f=h<hmax*.55?(.72+.5*vnoise(x*.09,z*.09))*(.8+.4*vnoise(x*.022,z*.022)):.88+.24*vnoise(x*.06,z*.06),hz=.12+.3*j/NR;
  col.push(c[0]*f*(1-hz)+.55*hz,c[1]*f*(1-hz)+.68*hz,c[2]*f*(1-hz)+.82*hz)}
 for(let j=0;j<NR;j++)for(let i=0;i<NA;i++){const a=j*(NA+1)+i,b=a+1,c=a+NA+1,d=c+1;idx.push(a,c,b,b,c,d)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
 const m=new T.ShaderMaterial({uniforms:{uS:{value:new T.Vector3(150,115,90).normalize()},uM:{value:hmax}},side:T.DoubleSide,vertexShader:MT_V,fragmentShader:MT_F});
 const me=new T.Mesh(g,m);me.frustumCulled=false;return me};
/* ---------- 芝・路面の繰り返し模様を消す(ワールド座標の低周波ノイズで色むらをつける) ---------- */
E.macro=function(mat,amount,scale){const key='macro'+amount+'_'+scale;
 mat.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;\nfloat mh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\nfloat mn(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mh(i),mh(i+vec2(1.,0.)),f.x),mix(mh(i+vec2(0.,1.)),mh(i+vec2(1.,1.)),f.x),f.y);}')
   .replace('#include <map_fragment>','#include <map_fragment>\nfloat mv=mn(vWP.xz*'+(.011*scale).toFixed(5)+')*.5+mn(vWP.xz*'+(.037*scale).toFixed(5)+')*.32+mn(vWP.xz*'+(.13*scale).toFixed(5)+')*.18;\ndiffuseColor.rgb*=mix(vec3(1.-'+amount.toFixed(3)+'),vec3(1.+'+(amount*.8).toFixed(3)+'),mv);')};
 mat.customProgramCacheKey=()=>key;return mat};
E.init=function(three,renderer){T=three;RR=renderer;E.ready=true};
G.ENV3=E;if(typeof module!=='undefined')module.exports=E;
})(typeof window!=='undefined'?window:globalThis);
