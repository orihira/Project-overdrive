/* エフェクト(vfx.js)の粒子計算テスト。描画はしない(THREE不要)。 使い方: node tests/vfx.test.js */
const VFX=require('../js/vfx.js');const{Pool,C,S,A}=VFX;
let fail=0;const ok=(c,m,d)=>{console.log((c?'PASS ':'FAIL ')+m+(d!==undefined?'  ['+d+']':''));if(!c)fail++};
const finite=p=>[p.pos,p.vel,p.col,p.par].every(a=>a.every(Number.isFinite));
/* 基本ライフサイクル */
{const p=new Pool(100);for(let i=0;i<250;i++)p.emit(0,1,0,1,2,3,.5,1,2,C.white,C.red,.8,1,0,0,0,0,1);
 ok(p.i===250,'リングバッファ: プール数を超えて発射しても上書きで継続');p.update(.1);ok(p.alive===100&&finite(p),'更新後も全て有限値',p.alive);
 let mx=0;for(let i=0;i<100;i++)mx=Math.max(mx,p.col[i*4+3]);ok(mx<=.8+1e-6,'アルファは初期値を超えない',mx.toFixed(3));
 for(let i=0;i<10;i++)p.update(.1);ok(p.alive===0&&p.col.every((v,i)=>i%4!==3||v===0)&&p.pos.every((v,i)=>i%3!==1||v<-9000),'寿命が尽きたら完全に消える(画面外へ退避・アルファ0)')}
/* 重力・空気抵抗・上昇 */
{const p=new Pool(4);p.emit(0,10,0,0,0,0,5,1,1,C.white,C.white,1,0,0,10,0,0,1);p.emit(0,10,0,0,0,0,5,1,1,C.white,C.white,1,0,0,-3,0,0,1);p.emit(0,0,0,50,0,0,5,1,1,C.white,C.white,1,0,2,0,0,0,1);
 for(let i=0;i<60;i++)p.update(1/60);ok(p.pos[1]<6&&p.pos[4]>10&&p.pos[6]>5&&p.pos[6]<26,'重力で落下/負の重力で上昇/抵抗で減速',[p.pos[1],p.pos[4],p.pos[6]].map(v=>v.toFixed(1)).join(' '))}
/* 伸びる火花 */
{const p=new Pool(4);p.emit(0,0,0,30,0,0,1,.2,.2,C.white,C.white,1,2,0,0,0,.05,1);p.emit(0,0,0,.001,0,0,1,.05,.05,C.white,C.white,1,2,0,0,0,-5,1);p.emit(0,0,0,1,0,0,1,1,1,C.white,C.white,1,0,0,0,0,0,1);p.update(.016);
 ok(p.par[1]>5&&Math.abs(p.par[5]*.05-5)<.01&&p.par[9]===0,'速度比例/固定長/伸ばさない の3種',[p.par[1],p.par[5]*.05,p.par[9]].map(v=>v.toFixed(2)).join(' '))}
/* 各エフェクト */
const count=()=>S.alive+A.alive,step=(sec)=>{for(let i=0;i<Math.round(sec*60);i++){S.update(1/60);A.update(1/60)}};
VFX.explosion(0,0,0,1);step(1/60);ok(A.alive>70&&S.alive>35&&finite(S)&&finite(A),'爆発: 炎・火花・煙・破片が発生',`光${A.alive} 煙${S.alive}`);
step(4.5);ok(count()===0,'爆発の粒子は4.5秒以内に全て消える(残留しない)');
VFX.explosion(0,0,0,2);step(.05);const big=count();step(5);VFX.explosion(0,0,0,.6);step(.05);ok(big>0&&count()>0,'スケール違いでも動作',big+'/'+count());step(5);
VFX.rocketTrail(0,1,0,0,1,100,1/60);step(1/60);ok(A.alive>=4&&S.alive>=2,'ロケット煙: 1フレームで補間しながら複数発生',A.alive+'/'+S.alive);step(4);
VFX.wind(0,0,0,0,1,20,1/60,false);step(1/60);ok(A.alive===0,'風切り線: 低速では出ない');for(let i=0;i<30;i++)VFX.wind(0,0,0,0,1,70,1/60,true);step(1/60);ok(A.alive>20,'風切り線: 高速で出る',A.alive);step(2);
for(const[n,f]of[['launch',()=>VFX.launch(0,1,0,0,1,0,20)],['sparks',()=>VFX.sparks(0,1,0,20,null)],['tireSmoke',()=>VFX.tireSmoke(0,0,0,5,5,.8)],['dust',()=>VFX.dust(0,0,0,5,5,.8)],['landing',()=>VFX.landing(0,0,0,1)],['boostBurst',()=>VFX.boostBurst(0,1,0,0,1)],['boostSpark',()=>{for(let i=0;i<20;i++)VFX.boostSpark(0,1,0,0,1,0,40)}],['backfire',()=>VFX.backfire(0,1,0,0,1,0,20)],['damage',()=>{for(let i=0;i<50;i++)VFX.damage(0,1,0,1,.016)}],['emp',()=>VFX.emp(0,0,0)],['boltTrail',()=>VFX.boltTrail(0,1,0,0,1)],['boltHit',()=>VFX.boltHit(0,1,0)]]){
 const b=count();f();step(1/60);ok(count()>b&&finite(S)&&finite(A),'VFX.'+n+' が粒子を出す・有限値');step(5)}
/* 負荷: 常時2000粒子のフレーム更新時間 */
{for(let i=0;i<4;i++)VFX.explosion(i,0,i,1.5);for(let i=0;i<30;i++)VFX.wind(0,0,0,0,1,80,1/60,true);step(.1);const n=count();const t0=process.hrtime.bigint();for(let i=0;i<60;i++){S.update(1/60);A.update(1/60)}
 const ms=Number(process.hrtime.bigint()-t0)/1e6/60;ok(ms<2,'粒子更新の負荷(同時'+n+'個)が1フレーム2ms未満(Node)',ms.toFixed(3)+'ms')}
console.log(fail?'\n失敗 '+fail+' 件':'\nVFXテスト合格');process.exit(fail?1:0);
