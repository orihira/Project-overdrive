/* モデル(GLB)検証: 実ファイルを読み、①構造 ②Garage.make()のリグ組み立て(偽THREE) を検査する。描画そのものは検証できません。
   使い方: node tests/models.test.js */
const fs=require('fs'),path=require('path');
let fail=0;const ok=(c,m,d)=>{console.log((c?'PASS ':'FAIL ')+m+(d!==undefined?'  ['+d+']':''));if(!c)fail++};
function glb(p){const b=fs.readFileSync(p);const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(dv.getUint32(0,true)!==0x46546C67||dv.getUint32(4,true)!==2||dv.getUint32(8,true)!==b.length)throw new Error('GLBヘッダ不正 '+p);
 let off=12,js=null,bin=null;while(off<b.length){const l=dv.getUint32(off,true),t=dv.getUint32(off+4,true);const c=b.subarray(off+8,off+8+l);if(t===0x4E4F534A)js=JSON.parse(c.toString());else if(t===0x004E4942)bin=c;off+=8+l}return{js,bin,size:b.length}}
const M=path.join(__dirname,'../models');
const files={porsche:'porsche.glb',porsche_lo:'porsche_lo.glb',supercar:'supercar.glb',tank:'tank.glb'},G={};
for(const k in files){G[k]=glb(path.join(M,files[k]));const{js,bin}=G[k];
 ok(js.accessors.every(a=>js.bufferViews[a.bufferView].byteOffset+js.bufferViews[a.bufferView].byteLength<=bin.length),k+': バッファ範囲が正しい',(G[k].size/1e6).toFixed(1)+'MB');
 const pos=js.accessors.filter(a=>a.type==='VEC3'&&a.min);ok(pos.every(a=>a.min.concat(a.max).every(Number.isFinite)&&a.max[1]<6&&a.min[1]>-1),k+': 頂点範囲が有限で車サイズ内');
 ok(js.images.every(i=>i.mimeType==='image/jpeg'||i.mimeType==='image/png'),k+': 画像はJPEG/PNGのみ',js.images.length+'枚');
 // 全プリミティブの index が頂点数未満
 let bad=0;for(const m of js.meshes)for(const p of m.primitives){const n=js.accessors[p.attributes.POSITION].count,ia=js.accessors[p.indices],bv=js.bufferViews[ia.bufferView];
  const arr=ia.componentType===5125?new Uint32Array(bin.buffer.slice(bin.byteOffset+bv.byteOffset,bin.byteOffset+bv.byteOffset+bv.byteLength)):new Uint16Array(bin.buffer.slice(bin.byteOffset+bv.byteOffset,bin.byteOffset+bv.byteOffset+bv.byteLength));
  for(let i=0;i<arr.length;i++)if(arr[i]>=n){bad++;break}}ok(bad===0,k+': インデックスが範囲内')}
const names=k=>G[k].js.nodes.map(n=>n.name);
for(const k of['porsche','porsche_lo','supercar'])ok(['body','wheel_FL','wheel_FR','wheel_RL','wheel_RR'].every(n=>names(k).includes(n)),k+': body+4輪ノードがある');
ok(names('tank').includes('turret')&&names('tank').includes('cannon')&&names('tank').filter(n=>/^spin_/.test(n)).length===9,'tank: ターレット・砲身・転輪9個');
const ex=k=>G[k].js.scenes[0].extras;
ok(Math.abs(ex('porsche').wheels.FL.r-.328)<.02&&Math.abs(ex("porsche").wheels.FL.c[2]-ex("porsche").wheels.FR.c[2])<.03,'porsche: 前輪の左右が対称・半径0.33m');
ok(ex('porsche').bbox[1][1]<1.4&&ex('porsche').bbox[0][1]>-.01,'porsche: 地面がy=0・車高1.3m以下',ex('porsche').bbox[1][1].toFixed(2));
ok(G.porsche_lo.size<G.porsche.size/2.5,'porsche LOD は本体の40%未満の容量',(G.porsche_lo.size/1e6).toFixed(1)+'/'+(G.porsche.size/1e6).toFixed(1)+'MB');
ok(G.porsche.js.materials.some(m=>m.name==='paint'),'porsche: 塗装マテリアル(paint)がある(色替え用)');
ok(G.tank.js.images.length<=14&&G.tank.size<12e6,'tank: テクスチャ縮小済み(<12MB)',(G.tank.size/1e6).toFixed(1)+'MB');

/* ---- 偽THREE ---- */
class V3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}set(x,y,z){this.x=x;this.y=y;this.z=z;return this}copy(v){return this.set(v.x,v.y,v.z)}setScalar(s){return this.set(s,s,s)}}
class O3{constructor(){this.children=[];this.parent=null;this.position=new V3();this.rotation={x:0,y:0,z:0,order:'XYZ'};this.scale=new V3(1,1,1);this.name='';this.userData={};this.visible=true}
 add(...o){o.forEach(c=>{if(c.parent)c.parent.remove(c);c.parent=this;this.children.push(c)});return this}
 remove(c){const i=this.children.indexOf(c);if(i>=0){this.children.splice(i,1);c.parent=null}return this}
 traverse(f){f(this);this.children.slice().forEach(c=>c.traverse(f))}
 getObjectByName(n){if(this.name===n)return this;for(const c of this.children){const r=c.getObjectByName(n);if(r)return r}}
 clone(){const o=new this.constructor();o.name=this.name;o.position.copy(this.position);o.userData=JSON.parse(JSON.stringify(this.userData));if(this.material)o.material=this.material;o.isMesh=this.isMesh;this.children.forEach(c=>o.add(c.clone()));return o}}
class Mat{constructor(o){Object.assign(this,o);this.color=this.color&&this.color.setRGB?this.color:new Col()}clone(){const m=new Mat(this);m.color=new Col();return m}}
class Col{constructor(){this.r=this.g=this.b=1}setRGB(){return this}copy(){return this}convertSRGBToLinear(){return this}}
class Mesh extends O3{constructor(g,m){super();this.isMesh=true;this.material=m;this.geometry=g}}
class geo{rotateX(){}translate(){}}
globalThis.THREE={Group:O3,Mesh,Sprite:class extends O3{constructor(m){super();this.material=m}},SpriteMaterial:Mat,Color:Col,MeshPhysicalMaterial:Mat,MeshStandardMaterial:Mat,ShaderMaterial:Mat,
 CylinderGeometry:geo,SphereGeometry:geo,DoubleSide:2,FrontSide:0,AdditiveBlending:2};
globalThis.window=globalThis;
require('../js/vfx.js');VFX.glowTex={};require('../js/cars.js');
function fakeScene(js){const mk=i=>{const n=js.nodes[i];let o;if(n.mesh!=null){o=new Mesh({},new Mat({name:js.materials[js.meshes[n.mesh].primitives[0].material].name}))}else o=new O3();o.name=n.name;if(n.translation)o.position.set(...n.translation);o.userData=Object.assign({},n.extras);(n.children||[]).forEach(c=>o.add(mk(c)));return o};
 const s=new O3();js.scenes[0].nodes.forEach(i=>s.add(mk(i)));return s}
for(const k in files)Garage.store[k]=fakeScene(G[k].js);
const env={};Garage._prep(env);
for(const id of['porsche','supercar','tank']){const r=Garage.make(id,{col:0xf43f5e,lod:false});ok(!!r,id+': Garage.make でリグを組み立てられる');if(!r)continue;
 ok(r.wh.length===4&&r.pv.length===4&&r.fp.length===2&&r.wy.length===4,id+': 4輪・前輪2のリグ構造');
 ok(r.fl.length===2&&r.sh&&r.g&&r.def&&typeof r.tl.color.setHex==='function'&&r.hand,id+': 炎2本・シールド・互換用フィールドが揃う');
 if(id!=='tank'){ok(r.wy.every(y=>Math.abs(y-.33)<.06||Math.abs(y-.36)<.06),id+': 車輪の静止高さが半径に一致',r.wy.map(y=>y.toFixed(2)).join(','));ok(r.wh.every(w=>w.children.length>0)&&r.pv.every(p=>p.children.length===1),id+': 車輪メッシュが付け替えられている')}
 else{ok(r.spin.length===9&&r.turret&&r.cannon&&r.cannon0>0,'tank: 転輪9・砲塔・砲身リグ',r.spin.length)}}
const p=Garage.make('porsche',{col:0xf43f5e,lod:true});ok(!!p,'porsche: LOD版でも組み立てられる');
ok(Garage.make('nothing',{})===null,'未知のIDは null(→標準の車へフォールバック)');
console.log(fail?'\n失敗 '+fail+' 件':'\nモデルテスト合格');process.exit(fail?1:0);
