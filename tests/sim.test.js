/* 物理シミュレーションの自動テスト: node tests/sim.test.js */
const path=require('path');const TRK=require(path.join(__dirname,'../js/track.js'));globalThis.TRK=TRK;
const {Vehicle,ATT}=require(path.join(__dirname,'../js/physics.js'));
let fail=0;const ok=(c,m,d)=>{console.log((c?'PASS ':'FAIL ')+m+(d!==undefined?'  ['+d+']':''));if(!c)fail++};
const K=22,mk=(o,spd=0)=>{const v=new Vehicle(o||{}),p=TRK.TP[K],t=TRK.TT[K];v.reset(p.x,p.z,Math.atan2(t.x,t.z),p.y);v.vx=t.x*spd;v.vz=t.z*spd;return v};
const run=(v,inp,sec,cb)=>{for(let i=0;i<sec*60;i++){const x=typeof inp==='function'?inp(i/60,v):inp;v.step(x,1/60);if(cb)cb(v,i/60);if(!isFinite(v.x+v.yc+v.h)){return false}}return true};
const spd=v=>Math.hypot(v.vx,v.vz),deg=r=>(r*57.2958).toFixed(2);
const leftOf=v0h=>({x:Math.cos(v0h),z:-Math.sin(v0h)}); // 画面左(後ろから見て左)
/* 1. 左右の向き: 左入力(steer=-1)で左に曲がる / 右入力で右 */
for(const[name,st,sign]of[['左',-1,1],['右',1,-1]]){const v=mk({},25),h0=v.h,x0=v.x,z0=v.z;run(v,{thr:.3,steer:st},1.5);
 const L=leftOf(h0),lat=(v.x-x0)*L.x+(v.z-z0)*L.z;ok(lat*sign>2,name+'入力で車は画面'+name+'へ移動',lat.toFixed(1)+'m');ok((v.h-h0)*sign>.05,name+'入力でヨー角が'+name+'方向へ',deg(v.h-h0)+'°')}
/* 2. ロール方向: 左旋回→車体は右へ傾く(右側が沈む=q>0 かつ 右輪の圧縮が大) */
{const v=mk({},40);let qmax=0,cl=0,cr=0;run(v,{thr:.2,steer:-.5},2.5,(v,t)=>{if(t>1.5){qmax=Math.max(qmax,v.q);cl=(v.cc[0]+v.cc[2])/2;cr=(v.cc[1]+v.cc[3])/2}});
 ok(qmax>.005&&cr>cl,'左旋回で右側が沈む(外側ロール)','roll '+deg(qmax)+'° 圧縮 左'+cl.toFixed(3)+' 右'+cr.toFixed(3));ok(qmax<.1,'ロール量が過大でない(<5.7°)',deg(qmax)+'°')}
/* 3. 実車スペック(Porsche 911 Carrera 4S 公式値): 0-100 3.5s / 0-160 7.8s / 0-200 12.0s / 最高速308km/h。平地で測る(ジャンプ台の影響を除く) */
{const ry=TRK.roadY;TRK.roadY=()=>TRK.TP[K].y;const v=mk();const T={};let tt=0;
 for(let i=0;i<60*70;i++){v.step({thr:1},1/60);tt+=1/60;const k=spd(v)*3.6;for(const g of[100,160,200,260])if(!(g in T)&&k>=g)T[g]=tt}
 TRK.roadY=ry;
 ok(Math.abs(T[100]-3.5)<.2,'0-100km/h  公式3.5s',T[100].toFixed(2)+'s');ok(Math.abs(T[160]-7.8)<.4,'0-160km/h  公式7.8s',T[160].toFixed(2)+'s');
 ok(Math.abs(T[200]-12.0)<.6,'0-200km/h  公式12.0s',T[200].toFixed(2)+'s');ok(T[260]>22&&T[260]<27,'0-260km/h  実測約25s',T[260].toFixed(1)+'s');
 ok(spd(v)*3.6>300&&spd(v)*3.6<315,'最高速  公式308km/h',(spd(v)*3.6).toFixed(0)+'km/h')}
{const v=mk({},27.78);let pit=0,d=null;const x0=v.x,z0=v.z;run(v,{brk:1},6,(v)=>{pit=Math.min(pit,v.p);if(d==null&&spd(v)<.3)d=Math.hypot(v.x-x0,v.z-z0)});ok(d>29&&d<36,'100→0km/h制動距離(実測 約31〜33m)',d.toFixed(1)+'m');ok(pit<-.005&&pit>-.08,'ブレーキでノーズダイブ',deg(pit)+'°')}
{const v=mk();run(v,{},1.5);const p0=v.p;let pm=-1;run(v,{thr:1},2,(v)=>{pm=Math.max(pm,v.p-p0)});ok(pm>.002,'加速でスクワット(ノーズアップ)',deg(pm)+'°')}
/* 4. 定常円旋回: 速度30m/sで舵角を増やし、限界横G(平均)と挙動(スピンせず外へ膨らむ=アンダーステア)を確認 */
{let best=0,spun=false;for(const st of[.1,.2,.3,.5,.8,1]){const v=mk({},30);let sum=0,n=0;run(v,(t,v)=>({thr:Math.min(1,Math.max(0,(30-spd(v))*.3)),steer:-st}),6,(v,t)=>{if(t>3){sum+=Math.abs(v.ay);n++}});best=Math.max(best,sum/n/9.81);if(Math.abs(v.v)>spd(v)*.6)spun=true}
 ok(best>.95&&best<1.2,'限界横G(定常) 市販スポーツタイヤ相当',best.toFixed(2)+'G');ok(!spun,'舵を切り込んでも制御不能なスピンにならない(アンダー寄り)')}
/* 5. 高速直進の安定: 60m/sで微小な舵→収束し発散しない */
{const v=mk({},60);run(v,(t)=>({thr:.2,steer:t<.3?-.15:0}),5);ok(Math.abs(v.r)<.05&&Math.abs(v.v)<1.5,'高速で舵を戻すと直進に戻る','r='+v.r.toFixed(3)+' v='+v.v.toFixed(2))}
/* 6. 旋回中のスロットルオフ(タックイン)でもスピン(ヨー暴走)しない */
{const v=mk({},40);let rmax=0;run(v,(t)=>({thr:t<1.5?.6:0,steer:-.4}),4,(v)=>{rmax=Math.max(rmax,Math.abs(v.r))});ok(rmax<1.2,'リフトオフで暴れない',rmax.toFixed(2)+'rad/s')}
/* 7. サイドブレーキでドリフト(横滑り角が出る) */
{const v=mk({},30);let am=0;run(v,(t)=>({thr:t<1?.5:.8,steer:t<.3?0:-.6,hand:t>.5&&t<1.5}),3.5,(v)=>{am=Math.max(am,Math.abs(Math.atan2(v.v,Math.max(1,v.u))))});ok(am>.25&&am<1.2,'サイドブレーキで横滑り角が出る(15〜70°)',deg(am)+'°')}
/* 7b. ドリフトしにくい: 通常のフルアクセル旋回・リフトオフ・急ブレーキ旋回ではテールが出ない(後輪滑り角が小さい) */
{const v=mk({},30);let mR=0;run(v,(t)=>({thr:t<1?.3:1,steer:-.6}),4,(v,t)=>{if(t>1)mR=Math.max(mR,Math.abs(v.slipR))});ok(mR<.12,'旋回中の全開加速で後輪が流れない(AWD+ESC)',deg(mR)+'°')}
{const v=mk({},40);let mR=0,rm=0;run(v,(t)=>({brk:t<2?1:0,steer:-.5}),2.5,(v)=>{mR=Math.max(mR,Math.abs(v.slipR));rm=Math.max(rm,Math.abs(v.r))});ok(rm<.9,'急ブレーキ+舵でスピンしない(ABS+ESC)','yaw '+rm.toFixed(2)+'rad/s 後輪'+deg(mR)+'°')}
/* 7c. ハンドルの効き: アナログ量に比例して横Gが増える / ブレーキ中も曲がれる / 低速・停車間際でも向きを変えられる */
{const g=s=>{const v=mk({},30);let a=0,n=0;run(v,(t,v)=>({thr:Math.min(1,Math.max(0,(30-spd(v))*.4)),steer:-s}),3,(v,t)=>{if(t>1.5){a+=Math.abs(v.ay);n++}});return a/n/9.81};
 const g1=g(.15),g2=g(.3),g3=g(.6),g4=g(1);ok(g1<g2&&g2<g3&&g3<=g4*1.02&&g1>.2&&g1<.6,'舵の量に応じて横Gが段階的に増える(アナログ操作が効く)',[g1,g2,g3,g4].map(x=>x.toFixed(2)).join(' / ')+'G')}
{const v=mk({},30);let a=0,n=0;run(v,{brk:.5,steer:-.4},1.5,(v,t)=>{if(t>.5){a+=Math.abs(v.ay);n++}});ok(a/n/9.81>.6,'ブレーキ(50%)しながらでも曲がれる(横G>0.6)',(a/n/9.81).toFixed(2)+'G')}
{const v=mk({},2),h0=v.h;run(v,{thr:.6,steer:-1},1.5);ok(Math.abs(v.h-h0)>.5,'低速(2m/s)からでも舵を切ればしっかり向きが変わる',deg(v.h-h0)+'°')}
{const v=mk({},45);const ang=[];run(v,{thr:.3,steer:-1},.6,(v,t)=>{if(Math.abs(t-.1)<.009||Math.abs(t-.2)<.009)ang.push(Math.abs(v.r))});ok(ang[1]>.12,'高速でも切り始めてから0.2秒で旋回(ヨー)が立ち上がる','yaw@0.2s='+ang[1].toFixed(2)+'rad/s')}
/* 8. ジャンプ台: 速度別の滞空と着地の安定（直線区間 idx22〜 に設置） */
TRK.RAMPS.length=0;TRK.addRamp('kick',62,14,1.2);
for(const s of[25,40,60]){const v=mk({},s);let air=0,qa=0,pa=0,hy=0;const y0=TRK.TP[62].y+1.2;
 run(v,{thr:.3},(62-22)*TRK.SP/s+4,(v,t)=>{if(v.airT>.05)air+=1/60;if(v.airT>0)hy=Math.max(hy,v.yc-ATT-TRK.TP[62].y);qa=Math.max(qa,Math.abs(v.q));pa=Math.max(pa,Math.abs(v.p))});
 const good=isFinite(v.yc)&&Math.abs(v.q)<.2&&Math.abs(v.p)<.2&&air>.1;
 ok(good,'ジャンプ '+s+'m/s',`滞空${air.toFixed(2)}s 最大高さ${hy.toFixed(1)}m 最大ロール${deg(qa)}° 最大ピッチ${deg(pa)}° 着地後 ロール${deg(v.q)}° ピッチ${deg(v.p)}° 速度${(spd(v)*3.6).toFixed(0)}km/h`)}
/* 9. AIが1周走り切れるか（壁に張り付かない・停止しない・NaNなし） */
{const AI=require(path.join(__dirname,'../js/ai.js'));TRK.defaultRamps();
 for(const[nm,P]of[['標準',{lane:0,ay:7.5,brk:6.5,scale:1}],['攻め',{lane:2,ay:7.8,brk:6.5,scale:1}],['防御',{lane:-3,ay:7,brk:6,scale:1}]]){
  const v=new Vehicle({}),p=TRK.TP[0],t=TRK.TT[0];v.reset(p.x,p.z,Math.atan2(t.x,t.z),p.y);v.idx=0;let lap=0,time=0,wall=0,idxPrev=0,minSp=99,fin=null,lastIdx=0;
  for(let i=0;i<60*340;i++){v.idx=TRK.near(v.x,v.z,v.idx);const d=AI.drive(v,P);v.step(d,1/60);time+=1/60;
   const pt=TRK.TP[v.idx],nn=TRK.TN[v.idx],lat=(v.x-pt.x)*nn.x+(v.z-pt.z)*nn.z;if(Math.abs(lat)>TRK.WALL){wall++;const s2=Math.sign(lat),e=lat-s2*TRK.WALL;v.x-=nn.x*e;v.z-=nn.z*e;v.vx*=.9;v.vz*=.9}
   if(idxPrev>TRK.N*.75&&v.idx<TRK.N*.25){lap++;if(lap==2&&fin==null)fin=time}idxPrev=v.idx;if(time>20)minSp=Math.min(minSp,spd(v));if(!isFinite(v.x)){break}}
  ok(lap>=2&&isFinite(v.x)&&wall<200&&minSp>3,'AI('+nm+')がジャンプ台つきコースを周回できる',`周回数${lap} 1周目到達${fin&&fin.toFixed(1)}s 壁接触フレーム${wall} 最低速度${(minSp*3.6).toFixed(0)}km/h`)}}
console.log(fail?('\n失敗 '+fail+' 件'):'\n全テスト合格');process.exit(fail?1:0);
