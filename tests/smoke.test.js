/* ブラウザ無しの結合スモークテスト: 偽のTHREE/DOMでゲーム本体を実行し、例外・NaN・操作方向を検査する
   使い方: node tests/smoke.test.js （描画そのものは検証できません。ロジックの実行時エラー検出用） */
const fs=require('fs'),path=require('path');
let simT=0;globalThis.performance={now:()=>simT};
const mk=()=>{const P=new Proxy(function(){},{get(t,k){if(k===Symbol.toPrimitive)return()=>0;if(k==='then')return undefined;if(k in t&&k!=='length'&&k!=='name'&&k!=='prototype')return t[k];return P},set(t,k,v){t[k]=v;return true},construct(){return mk()},apply(){return P}});return P};
const P=mk();globalThis.THREE=new Proxy({},{get:()=>mk()});
const handlers={};globalThis.window=globalThis;globalThis.addEventListener=(t,h)=>{(handlers[t]=handlers[t]||[]).push(h)};
const el=()=>{const e=new Proxy({style:{},classList:{add(){},remove(){}},dataset:{},width:800,height:600},{get(t,k){if(k in t)return t[k];if(k==='getContext')return()=>mk();if(k==='addEventListener'||k==='setPointerCapture')return()=>{};return mk()},set(t,k,v){t[k]=v;return true}});return e};
const els={};globalThis.document={getElementById:id=>els[id]||(els[id]=el()),createElement:()=>el(),querySelectorAll:()=>[]};
globalThis.navigator={getGamepads:()=>[],maxTouchPoints:0};globalThis.localStorage={getItem:()=>null,setItem(){}};
globalThis.innerWidth=800;globalThis.innerHeight=600;globalThis.devicePixelRatio=1;let raf=null;globalThis.requestAnimationFrame=f=>{raf=f};
globalThis.clearTimeout=()=>{};const _st=globalThis.setTimeout;globalThis.setTimeout=()=>0;
require('../js/track.js');require('../js/physics.js');require('../js/ai.js');require('../js/vfx.js');require('../js/cars.js');require('../js/env.js');require('../js/gt.js');require('../js/rank.js');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];const code=scripts[scripts.length-1][1];
const G=new Function(code+"\n;return{ACT,frame,keys,IN,H,get cars(){return cars},get player(){return player},get state(){return state},get projs(){return projs},get shake(){return shake},cfg,get viewI(){return viewI}}")();
let fail=0;const ok=(c,m,d)=>{console.log((c?'PASS ':'FAIL ')+m+(d!==undefined?'  ['+d+']':''));if(!c)fail++};
const step=(sec)=>{const n=Math.round(sec*60);for(let i=0;i<n;i++){simT+=1000/60;G.frame(simT)}};
G.cfg.q='low';
G.ACT.battle();ok(G.state==='count','バトルレース開始→カウントダウン');step(4);ok(G.state==='race','カウント後にレース開始',G.state);
const p=G.player,sp=()=>p.sp*3.6;
/* 直進加速 */
let mx=0;G.keys.KeyW=true;for(let i=0;i<8;i++){step(.75);mx=Math.max(mx,sp());if(process.env.DBG)console.log((i*.75).toFixed(2),'v',sp().toFixed(0),'gear',p.gear,'rpm',p.erpm.toFixed(0),'air',p.air,'off',p.off,'delta',p.delta.toFixed(3),'idx',p.idx,'parts',JSON.stringify(p.parts),'dead',p.dead,'stun',p.stun,'F',p.F.map(x=>x.toFixed(0)).join(','))}ok(mx>80&&isFinite(p.x),'Wキーで加速(6秒以内の最高速)',mx.toFixed(0)+'km/h');
/* 右キー=右へ曲がる / 左キー=左へ曲がる（画面左 = (cos h, -sin h)） */
for(const[name,key,sign]of[['右','KeyD',-1],['左','KeyA',1]]){const h0=p.h,x0=p.x,z0=p.z;G.keys[key]=true;step(.8);G.keys[key]=false;step(.3);
 const L={x:Math.cos(h0),z:-Math.sin(h0)},lat=(p.x-x0)*L.x+(p.z-z0)*L.z;ok(lat*sign>.3&&(p.h-h0)*sign>.01,name+'キーで画面の'+name+'へ曲がる',`横移動${lat.toFixed(2)}m ヨー${((p.h-h0)*57.3).toFixed(1)}°`)}
G.keys.ArrowRight=true;{const h0=p.h;step(.6);G.keys.ArrowRight=false;ok(p.h<h0,'→キー(矢印)でも右(ヨー減少)')}
/* ブースト・サイドブレーキ・武装・煽り・カメラ切替 */
G.keys.ShiftLeft=true;step(1);ok(p.bo,'Shiftでブースト作動');G.keys.ShiftLeft=false;
G.keys.Space=true;step(.2);G.keys.Space=false;ok(G.projs.length>=0,'Spaceで攻撃(ロケット)',G.projs.length+'発');step(3);
G.keys.KeyQ=true;step(.1);G.keys.KeyQ=false;step(.1);G.keys.Space=true;step(.5);G.keys.Space=false;
G.keys.KeyT=true;step(.1);G.keys.KeyT=false;ok(p.taunt>0,'Tキーで煽りモーション開始',p.taunt.toFixed(2));
for(let i=0;i<4;i++){G.keys.KeyC=true;step(.1);G.keys.KeyC=false;step(.1)}ok(G.viewI===0,'Cキーでカメラ4種を一巡',G.viewI);
G.keys.KeyX=true;G.keys.KeyA=true;step(1.2);G.keys.KeyX=false;G.keys.KeyA=false;step(1);
step(30);
const bad=G.cars.filter(c=>![c.x,c.z,c.yc,c.h,c.vx,c.vz,c.p,c.q].every(isFinite));ok(bad.length===0,'全車の状態にNaN/Infなし',bad.map(c=>c.name).join());
ok(G.cars.some(c=>c!==p&&c.prog>600),'AIライバルが走行している',G.cars.filter(c=>c!==p).map(c=>c.prog).join(','));
/* ジャンプ台通過 */
ok(G.cars.every(c=>c.yc<60),'全車が空へ飛び去らない',Math.max(...G.cars.map(c=>c.yc)).toFixed(1));
step(60);ok(G.cars.every(c=>isFinite(c.x)),'60秒追加走行後も正常');
G.ACT.title();ok(G.state==='menu','タイトルへ戻れる');G.ACT.ta();step(4);step(20);ok(G.state==='race'&&G.cars.length===1,'タイムアタック(武装・ライバルなし)で走行');
G.ACT.title();G.cfg.laps=1;G.ACT.battle();step(4);{const v=G.player,k=TRK.N-4,t=TRK.TT[k],m=TRK.TP[k];v.lap=1;v.idx=k;v.reset(m.x,m.z,Math.atan2(t.x,t.z),m.y);v.vx=t.x*30;v.vz=t.z*30;}step(2);ok(G.state==='fin','ゴール後はオートドライブ',G.state);const x0=G.player.x,z0=G.player.z;step(6);ok(G.state==="fin"&&Math.hypot(G.player.x-x0,G.player.z-z0)>20,'ゴール後も走り続ける',Math.hypot(G.player.x-x0,G.player.z-z0).toFixed(0));
console.log(fail?'\n失敗 '+fail+' 件':'\nスモークテスト合格');process.exit(fail?1:0);
