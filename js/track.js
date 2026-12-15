/* track.js — コース定義と路面高さ（THREE非依存。ブラウザ/Node両対応） */
(function(G){
const HW=10,WALL=13;
/* コース一覧。点は [x, z, 高さ] */
const COURSES=[
 {name:'オーバードライブ サーキット',theme:'circuit',p:[[0,0,0.5],[240,0,0.5],[420,30,2],[520,140,4],[520,280,6],[430,380,6],[280,400,4],[160,470,3],[60,560,3],[-100,570,3],[-220,500,5],[-260,360,6],[-200,250,4],[-240,130,2],[-170,25,0.8]]},
 {name:'都心ナイト(分岐あり)',theme:'city',split:[45,120],p:[[0,0,.5],[220,0,.5],[380,0,.5],[470,80,.5],[470,220,.5],[390,300,.5],[220,300,.5],[140,380,.5],[20,440,.5],[-130,420,.5],[-200,320,.5],[-210,160,.5],[-190,40,.5],[-110,0,.5]]},
 {name:'石畳の古都',theme:'town',p:[[0,0,1],[200,0,2],[330,60,6],[340,190,12],[240,260,16],[100,230,14],[0,300,11],[-140,330,8],[-250,240,6],[-250,100,3],[-150,10,1]]},
 {name:'深緑フォレスト',theme:'forest',p:[[0,0,1],[180,0,1],[320,50,3],[330,170,5],[230,240,4],[260,370,6],[180,460,7],[20,440,5],[-60,340,3],[-200,360,4],[-300,260,5],[-270,110,2],[-160,20,1]]},
 {name:'天空の峠',theme:'pass',p:[[0,0,2],[200,0,4],[360,60,12],[430,200,24],[350,320,32],[200,330,28],[90,420,34],[-70,440,26],[-200,360,18],[-190,230,14],[-290,130,8],[-190,10,3]]}];
let CI=0;try{CI=+localStorage.getItem('od_course')||0}catch(e){}
const CO=COURSES[CI]||(CI=0,COURSES[0]);
const CPT=CO.p.map(p=>[p[0],p[2],p[1]]);
const kn=(a,b)=>Math.sqrt(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]));
const l3=(a,b,ta,tb,x)=>{const w=(x-ta)/(tb-ta);return[a[0]+(b[0]-a[0])*w,a[1]+(b[1]-a[1])*w,a[2]+(b[2]-a[2])*w]};
function crp(p0,p1,p2,p3,t){const t1=kn(p0,p1),t2=t1+kn(p1,p2),t3=t2+kn(p2,p3),x=t1+(t2-t1)*t,A1=l3(p0,p1,0,t1,x),A2=l3(p1,p2,t1,t2,x),A3=l3(p2,p3,t2,t3,x);return l3(l3(A1,A2,0,t2,x),l3(A2,A3,t1,t3,x),t1,t2,x)}
const D=[],M=CPT.length,SUB=300;
for(let i=0;i<M;i++)for(let k=0;k<SUB;k++)D.push(crp(CPT[(i+M-1)%M],CPT[i],CPT[(i+1)%M],CPT[(i+2)%M],k/SUB));
const cum=[0];for(let i=1;i<=D.length;i++){const a=D[i-1],b=D[i%D.length];cum.push(cum[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]))}
const LEN=cum[D.length],N=Math.round(LEN/4.68),SP=LEN/N,TP=[],TT=[],TN=[],TY=[];
for(let i=0,j=0;i<N;i++){const s=i*SP;while(cum[j+1]<s)j++;const a=D[j],b=D[(j+1)%D.length],w=(s-cum[j])/(cum[j+1]-cum[j]);TP.push({x:a[0]+(b[0]-a[0])*w,y:a[1]+(b[1]-a[1])*w,z:a[2]+(b[2]-a[2])*w})}
for(let i=0;i<N;i++){const a=TP[(i+N-1)%N],b=TP[(i+1)%N],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);TT.push({x:dx/l,z:dz/l});TN.push({x:dz/l,z:-dx/l});TY.push((b.y-a.y)/l)}
/* ジャンプ台(kick)と丘(crest)。k=開始サンプル番号, len/h=長さ/高さ(m) */
const RAMPS=[];
function addRamp(type,k,len,h){const t=TT[k];RAMPS.push({type,k,len,h,hw:WALL,x:TP[k].x,z:TP[k].z,y:TP[k].y,tx:t.x,tz:t.z,nx:t.z,nz:-t.x})}
function defaultRamps(){RAMPS.length=0;if(CI===0)addRamp('kick',30,14,.7)}
const rampProfile=(r,s)=>r.type==='kick'?r.h*s/r.len:r.h*Math.pow(Math.sin(Math.PI*s/r.len),2);
function rampH(x,z){for(const r of RAMPS){const dx=x-r.x,dz=z-r.z,s=dx*r.tx+dz*r.tz;if(s<0||s>r.len)continue;const w=dx*r.nx+dz*r.nz;if(w>r.hw||w<-r.hw)continue;return rampProfile(r,s)}return 0}
function near(x,z,hint){let b=0,bd=1e18;const s=hint<0?0:hint-12,e=hint<0?N:hint+12;for(let j=s;j<e;j++){const k=(j+N)%N,dx=x-TP[k].x,dz=z-TP[k].z,d=dx*dx+dz*dz;if(d<bd){bd=d;b=k}}return b}
const TRK={COURSES,CI,CO,N,HW,WALL,TP,TT,TN,TY,SP,LEN,RAMPS,addRamp,defaultRamps,rampProfile,rampH,near,lastIdx:0,
 baseY(x,z,hint){const k=near(x,z,hint),p=TP[k],t=TT[k],s=(x-p.x)*t.x+(z-p.z)*t.z;if(s>=0){const q=TP[(k+1)%N];return p.y+(q.y-p.y)*Math.min(1,s/SP)}const q=TP[(k+N-1)%N];return p.y+(q.y-p.y)*Math.min(1,-s/SP)},
 roadY(x,z,hint){const k=near(x,z,hint);TRK.lastIdx=k;return TRK.baseY(x,z,k)+rampH(x,z)}};
defaultRamps();G.TRK=TRK;if(typeof module!=='undefined')module.exports=TRK;
})(typeof window!=='undefined'?window:globalThis);
