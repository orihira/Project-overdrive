/* ai.js — AIドライバー（THREE非依存）
   操舵: 曲率フィードフォワード + 誤差補正(Stanley法) + ヨーレートダンピング / 速度: 先読み曲率と制動距離から目標速度を算出 */
(function(G){
const TRK=G.TRK||require('./track.js'),{N,TP,TT,TN,SP}=TRK;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
const hd=k=>Math.atan2(TT[((k%N)+N)%N].x,TT[((k%N)+N)%N].z),KS=[],KAP=[];
for(let k=0;k<N;k++){const s=wrap(hd(k+3)-hd(k-3))/(6*SP);KS.push(s);KAP.push(Math.abs(s))}
/* c:{x,z,h,r,vx,vz,idx}  P:{lane,ay(横加速度m/s²),brk(制動m/s²),scale}  → {steer(右+),thr,brk,tv(目標速度m/s)} */
function drive(c,P){
 const sp=Math.hypot(c.vx,c.vz),idx=c.idx,pt=TP[idx],nn=TN[idx],lat=(c.x-pt.x)*nn.x+(c.z-pt.z)*nn.z-P.lane;
 const Lf=Math.round(sp*.25/SP)+2,kff=KS[(idx+Lf)%N],eh=wrap(hd(idx+2)-c.h),WB=(c.a||1.49)+(c.b||.96),dmax=c.slim?c.slim(sp):.6/(1+(sp/16)*(sp/16))+.05;
 const dff=kff*(WB+WB*3.6e-4*sp*sp),st=Math.atan(.5*(-lat)/(sp+4)),rdes=sp*KS[idx];
 const K=G.AIK||{ge:.5,gd:.25,gs:0},ge=K.ge/(1+(sp/(K.gs||1e9))*(sp/(K.gs||1e9))),steer=clamp(-(dff+ge*(eh+st)-K.gd*((c.r||0)-rdes))/dmax,-1,1);
 let tv=1e9;for(let j=0;j<=100;j+=(j<20?2:4)){const kap=Math.max(KAP[(idx+j)%N],1e-4),vc=Math.sqrt(P.ay/kap);tv=Math.min(tv,Math.sqrt(vc*vc+2*P.brk*j*SP))}
 tv=Math.min(tv*(P.scale||1),90);
 return{steer,thr:sp<tv?clamp((tv-sp)/4,0,1):0,brk:sp>tv+.5?clamp((sp-tv)/2.5,0,1):0,tv}}
G.AI={drive};if(typeof module!=='undefined')module.exports=G.AI;
})(typeof window!=='undefined'?window:globalThis);
