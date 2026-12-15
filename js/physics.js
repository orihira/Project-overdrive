/* physics.js — 車両ダイナミクス（THREE非依存）
   座標: 前=+x, 左=+y(左が正), ヨー角h=左旋回が正。world: 前=(sin h,cos h), 左=(cos h,-sin h)
   入力 steer: 右=+1 / 左=-1（物理側で舵角δ(左が正)=-steer に変換）
   機能: 単軌跡モデル+タイヤ(Pacejka Magic Formula)+摩擦楕円(前後>左右)+荷重移動 / 4輪独立サスペンション(ばね・ダンパー・ARB・バンプストップ)
         ヒーブ・ピッチ・ロールを力で積分 / 空中・着地 / 実測トルクカーブ+多段ギア+自動変速 / AWD前後配分 / ABS風の制動配分 / 低速のキネマティック操舵
   既定値は Porsche 911 Carrera 4S (992) の公式値: 480PS(353kW)/530Nm 7500rpm/車重1,660kg(EU,運転者込み)/PDK8速/AWD
     0-100km/h 3.5s / 0-160km/h 7.8s / 0-200km/h 12.0s / 最高速308km/h (porsche.com)  → tests/sim.test.js が毎回この値を検証する */
(function(G){
const TRK=G.TRK||(typeof require!=='undefined'?require('./track.js'):null);
const g=9.81,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ATT=.62;
const P0={m:1660,Iz:2800,Iy:2500,Ix:760,a:1.49,b:.96,hw:.79,R:.34,hcg:.48,hroll:.42,
 kf:32000,kr:50000,cdf:2700,cdr:4200,karbF:45000,karbR:40000,L0:.727,cmax:.19,kbump:260000,
 gears:[5.00,3.20,2.14,1.72,1.31,1.00,.82,.64],fdr:3.02,idle:800,redline:7500,limit:7650,launch:2200,dnRpm:2400,tqPeak:530,eff:.84,
 mu:1.32,kx:1.05,CdA:.627,ClA:.15,bias:.62,brakeMax:1.26,dsF:.337,tcs:.84,hbMu:.65,hbBrake:.15,esc:7,escB:22,escLo:.14,escW:.13,kF:.97,roll:.024,dLock:.58,srIn:16,srRet:20,shiftTime:.1};
/* 911 Carrera 4S のトルク(530Nm=1.0)。2300-5000rpmで最大トルク、6500rpmで最高出力353kW */
const TQ=[[800,.38],[1200,.62],[1600,.89],[2000,.98],[2300,1],[5000,1],[5600,.996],[6500,.977],[7000,.925],[7500,.84],[7800,.7]];
const torque=r=>{if(r<=TQ[0][0])return TQ[0][1];for(let i=1;i<TQ.length;i++)if(r<=TQ[i][0]){const a=TQ[i-1],b=TQ[i];return a[1]+(b[1]-a[1])*(r-a[0])/(b[0]-a[0])}return TQ[TQ.length-1][1]};
/* タイヤ横力: Magic Formula(正規化)。ピーク≒6.7°、ピーク後は力が落ちる(30°で約8割) */
const MB=10.5,MC=1.5,ME=-1.5,mf=a=>{const x=MB*a;return Math.sin(MC*Math.atan(x-ME*(x-Math.atan(x))))};
class Vehicle{
 constructor(o){Object.assign(this,P0,o);this.x=this.z=this.h=this.vx=this.vz=this.r=0;this.yc=ATT;this.vy=0;this.p=this.pr=this.q=this.qr=0;
  this.delta=0;this.gear=1;this.erpm=this.idle;this.shiftT=0;this.airT=0;this.hint=[-1,-1,-1,-1];this.cp=[.107,.107,.1,.1];this.cc=[0,0,0,0];this.F=[0,0,0,0];
  this.escOn=false;this.u=this.v=0;this.slipF=this.slipR=0;this.spin=false;this.ay=this.ax=0;this.gchg=false}
 reset(x,z,h,y){this.x=x;this.z=z;this.h=h;this.vx=this.vz=this.r=this.vy=this.p=this.pr=this.q=this.qr=0;this.yc=y+ATT;this.delta=0;this.hint=[-1,-1,-1,-1]}
 /* 速度uでの「フルステア」の舵角(rad)。グリップ限界に必要な角度の約1.25倍+余裕。低速はロックいっぱいまで。AIも同じ式を使う */
 slim(u){const L=this.a+this.b;return Math.min(this.dLock,(1.25*L*this.mu*g/(u*u+9)+.055)*(this.sens||1))}
 step(inp,dt,mod){const n=Math.max(1,Math.ceil(dt*180)),h=dt/n;this.gchg=false;for(let i=0;i<n;i++)this.sub(inp,h,mod||{})}
 sub(inp,dt,mod){
  const sh=Math.sin(this.h),ch=Math.cos(this.h),thr=clamp(inp.thr||0,0,1),brk=clamp(inp.brk||0,0,1),hand=!!inp.hand;
  let u=this.vx*sh+this.vz*ch,v=this.vx*ch-this.vz*sh;const au=Math.abs(u),sg=u>=0?1:-1;
  /* --- サスペンション(4輪) --- */
  const X=[this.a,this.a,-this.b,-this.b],Y=[this.hw,-this.hw,this.hw,-this.hw],sp=Math.sin(this.p),sq=Math.sin(this.q),c=this.cc;
  for(let i=0;i<4;i++){const wx=this.x+sh*X[i]+ch*Y[i],wz=this.z+ch*X[i]-sh*Y[i],ry=TRK.roadY(wx,wz,this.hint[i]);this.hint[i]=TRK.lastIdx;c[i]=this.L0-(this.yc+X[i]*sp+Y[i]*sq-ry)}
  const F=this.F,susp=(ci,cp,k,cd)=>{if(ci<=0)return 0;const cv=(ci-Math.max(cp,0))/dt;let f=k*ci+cd*(cv>0?1:1.7)*cv;if(ci>this.cmax)f+=this.kbump*(ci-this.cmax);return Math.max(0,f)};
  const cp=this.cp;
  for(const[i,j,k,cd,ab]of[[0,1,this.kf,this.cdf,this.karbF],[2,3,this.kr,this.cdr,this.karbR]]){
   const arb=ab*(Math.max(c[i],0)-Math.max(c[j],0));F[i]=c[i]>0?Math.max(0,susp(c[i],cp[i],k,cd)+arb):0;F[j]=c[j]>0?Math.max(0,susp(c[j],cp[j],k,cd)-arb):0}
  for(let i=0;i<4;i++)cp[i]=c[i];
  const Ff=F[0]+F[1],Fr=F[2]+F[3],Fsum=Ff+Fr;this.airT=Fsum<50?this.airT+dt:0;
  /* --- エンジン・ギア(PDK風) --- */
  const nG=this.gears.length,gr=this.gears[this.gear-1]*this.fdr,wr=au/this.R*gr*9.5493;
  let rpm=Math.max(wr,thr>0?(this.gear===1&&thr>.3?this.launch:1500):this.idle);rpm=Math.min(rpm,this.limit);
  if(this.shiftT>0)this.shiftT-=dt;
  else if(u>1){const up=thr>.6?this.redline-250:this.redline*.72;
   if(rpm>up&&thr>.25&&this.gear<nG){this.gear++;this.shiftT=this.shiftTime;this.gchg=true}else if(rpm<this.dnRpm&&this.gear>1){this.gear--;this.shiftT=this.shiftTime*.7;this.gchg=true}}
  this.erpm+=(rpm-this.erpm)*Math.min(1,dt*14);
  let tq=this.tqPeak*torque(rpm)*thr*(mod.tq==null?1:mod.tq);if(rpm>this.redline)tq*=Math.max(0,1-(rpm-this.redline)/150);if(this.shiftT>0)tq*=.35;
  let Fe=tq*gr*this.eff/this.R;
  const rev=brk>.1&&u<1&&thr<.05;if(rev)Fe=-brk*this.m*2.5*(u<-12?0:1);
  /* --- タイヤ --- */
  const us=Math.max(au,1.5),fs=clamp(au/3,0,1);
  /* 舵角(左+) */
  const dmax=this.slim(au),tgt=-clamp(inp.steer||0,-1,1)*dmax;this.delta+=(tgt-this.delta)*Math.min(1,dt*(this.sens||1)*(Math.abs(tgt)<Math.abs(this.delta)?this.srRet:this.srIn));
  const dl=this.delta,af=Math.atan2(v+this.a*this.r,us)-dl*sg,ar=Math.atan2(v-this.b*this.r,us);this.slipF=af;this.slipR=ar;
  const sb=1+clamp((this.sens||1)-1,0,2)*.25,mu=this.mu*sb*(mod.mu==null?1:mod.mu),muF=mu*this.kF,muR=hand?mu*this.hbMu:mu;
  const dsF=this.dsF,dsR=1-dsF;
  const lim=hand?.98:this.tcs,Fb=(brk>.1&&!rev&&u>.5)?brk*this.brakeMax*this.m*g:0;
  const absK=hand?.98:Math.max(.3,.92-.5*clamp(Math.abs(this.ay)/(mu*g),0,1)-clamp(Math.abs(dl)*9,0,.4));   // ABS: 制動力は摩擦楕円の92%まで。旋回中(横Gが大きいほど)制動を絞って旋回力を確保
  const axle=(Fz,FL,FR,mx,ds,bshare,rear)=>{const imb=Fz>1?(FL-FR)/Fz:0,fz=Fz*(1-.25*imb*imb),fm=Math.max(1,mx*fz),fmx=fm*this.kx;
   let drv=Fe*ds;const l=fmx*Math.max(.15,Math.min(lim,lim-2.5*(rear?Math.abs(ar):0)));if(drv>l){drv=l;if(rear||ds>0)this.spin=true}else if(drv<-l)drv=-l;
   let bk=Fb*bshare+(rear&&hand?this.hbBrake*this.m*g*(u>.5?1:0):0);bk=Math.min(bk,fmx*absK);
   const fx=drv-bk*sg,sx=clamp(Math.abs(fx)/fmx,0,.98);return{fx,fm,ys:Math.sqrt(1-sx*sx)}};
  this.spin=false;
  const fb=Fsum>100?clamp(Ff/Fsum,.4,.8):this.bias;   // EBD: 制動力は前後の実荷重に比例して配分(荷重移動に追従)
  const A=axle(Ff,F[0],F[1],muF,dsF,fb,false),B=axle(Fr,F[2],F[3],muR,dsR,1-fb,true);
  const tire=(al,fm,ys)=>-fm*ys*mf(al)*fs;
  const Fyf=Ff>1?tire(af,A.fm,A.ys):0,Fyr=Fr>1?tire(ar,B.fm,B.ys):0;
  const Fxf=Ff>1?A.fx:0,Fxr=Fr>1?B.fx:0,cd=Math.cos(dl),sd=Math.sin(dl);
  const rough=mod.off?.05:this.roll,Fres=-sg*(.5*1.225*this.CdA*u*u+rough*this.m*g*(Fsum>50?1:0));
  const Fxb=Fxf*cd-Fyf*sd+Fxr,Fyb=Fyf*cd+Fxf*sd+Fyr;
  const ax=(Fxb+Fres)/this.m+v*this.r,ay=Fyb/this.m-u*this.r;let rd=(this.a*(Fyf*cd+Fxf*sd)-this.b*Fyr-1100*this.r)/this.Iz;
  this.ax=ax;this.ay=ay+u*this.r;
  /* ESC(PSM相当): 後輪の滑りがピークに近づいたら、目標ヨーレートとの差を戻すモーメントと軽い制動を加える。サイドブレーキ中は無効 */
  let escA=0;const gnd=Fsum>400;if(!hand&&this.esc>0&&au>8&&gnd){escA=clamp((Math.abs(ar)-this.escLo*sb)/this.escW,0,1);if(escA>0){const rdes=clamp(u*Math.tan(dl)/(this.a+this.b)/(1+u*u*1.5e-4),-mu*g/au,mu*g/au);this.escOn=true;rd-=this.esc*escA*(this.r-rdes);u-=sg*escA*.12*g*dt}}
  if(!hand&&this.esc>0&&au>6&&gnd){const bet=Math.atan2(v,Math.max(au,2)),eb=clamp((Math.abs(bet)-.12)/.12,0,1);if(eb>0){this.escOn=true;rd+=this.escB*eb*bet;u-=sg*eb*.1*g*dt}}   // 車体の横滑り角が大きいとき、向きを進行方向へ戻す
  u+=ax*dt;v+=ay*dt;this.r+=rd*dt;
  /* 低速: タイヤ横力が立ち上がる前でも舵に応じて向きが変わる(自転車モデル)。壁際・スピン後でも向きを直せる */
  if(au<6&&Math.abs(u)>.3&&(thr>0||brk>0||au>2)){const kin=clamp(1-au/6,0,1),rk=u*Math.tan(dl)/(this.a+this.b);this.r+=(rk-this.r)*kin*Math.min(1,dt*10)}
  if(au<2.5){v*=Math.exp(-8*dt);if(!(thr>0||brk>0))this.r*=Math.exp(-3*dt*(1-au/2.5))}
  this.h+=this.r*dt;const s2=Math.sin(this.h),c2=Math.cos(this.h);this.vx=u*s2+v*c2;this.vz=u*c2-v*s2;this.x+=this.vx*dt;this.z+=this.vz*dt;this.u=u;this.v=v;
  /* --- ヒーブ・ピッチ・ロール（力から積分） --- */
  const Fdn=.5*1.225*this.ClA*u*u;
  let tp=X[0]*F[0]+X[1]*F[1]+X[2]*F[2]+X[3]*F[3]+this.hcg*(Fxf*cd-Fyf*sd+Fxr);
  let tr=Y[0]*F[0]+Y[1]*F[1]+Y[2]*F[2]+Y[3]*F[3]+this.hroll*Fyb;
  if(this.airT>.12){const pt=Math.atan2(this.vy,Math.max(au,5));tp+=-9000*(this.p-pt)-3500*this.pr;tr+=-4000*this.q-900*this.qr}
  this.pr+=tp/this.Iy*dt;this.p+=this.pr*dt;this.qr+=tr/this.Ix*dt;this.q+=this.qr*dt;
  this.vy+=((Fsum-this.m*g-Fdn)/this.m)*dt;this.yc+=this.vy*dt;
  this.p=clamp(this.p,-.9,.9);this.q=clamp(this.q,-.9,.9)}
}
G.Vehicle=Vehicle;G.ATT=ATT;G.VEH_P0=P0;if(typeof module!=='undefined')module.exports={Vehicle,ATT,P0,torque,mf};
})(typeof window!=='undefined'?window:globalThis);
