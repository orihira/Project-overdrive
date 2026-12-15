/* cars.js — 車モデル(GLB)の読み込みと、ゲーム用の「リグ」(車体/4輪/サスペンション/炎/シールド)の組み立て
   models/*.glb は tools/convert.py で作った軽量版(Y上・前=+Z・左=+X・地面y=0)。
   読み込みに失敗した場合は Garage.make() が null を返し、index.html側が従来の手続き型の車に切り替える。 */
(function(G){
'use strict';
const ATT=.62;
/* 各車の設定。座標は車体ローカル(地面y=0, 前=+z, 左=+x)。運転席は右側(-x)。 */
const DEFS={
 porsche:{label:'PORSCHE 911',desc:'実車スペック準拠 / 塗装色を選べる',file:'models/porsche.glb',lo:'models/porsche_lo.glb',paint:true,wr:.328,
  hood:[0,1.02,.9],eye:[-.38,1.08,-.1],hand:[-.62,.86,-.15],sh:[0,.7,0,3.1],muz:3.3,
  ex:[[-.46,.27,-2.17],[.46,.27,-2.17]],tl:[[-.6,.62,-2.2],[.6,.62,-2.2]],fl:{len:2.5,r:.15},phys:null,armor:1},
 supercar:{label:'SUPER CAR',desc:'性能はポルシェと同一(見た目違い)',file:'models/supercar.glb',wr:.355,
  hood:[0,.98,.95],eye:[-.34,.98,-.1],hand:[-.78,.8,-.1],sh:[0,.65,0,3.2],muz:3.2,
  ex:[[-.5,.52,-2.02],[.5,.52,-2.02]],tl:[[-.72,.66,-2.0],[.72,.66,-2.0]],fl:{len:2.6,r:.16},phys:null,armor:1},
 tank:{label:'COLD WAR TANK',desc:'重装甲・低速 / 砲塔が敵を追う',file:'models/tank.glb',tank:true,wr:.24,
  hood:[0,2.35,.8],eye:[0,2.15,-.25],hand:[-.35,1.95,-.35],sh:[0,1.4,0,4.1],muz:4.6,
  ex:[[-.65,1.0,-2.45],[.65,1.0,-2.45]],tl:[],fl:{len:2.8,r:.2},armor:.55,
  /* 戦車だけは実車準拠ではなくゲーム用の重戦車設定(重く・遅く・高重心・グリップ低め) */
  phys:{m:2600,Iz:5200,Iy:4600,Ix:1500,a:1.45,b:1.45,hw:1.0,hcg:.75,hroll:.55,kf:66000,kr:66000,cdf:5400,cdr:5400,karbF:66000,karbR:66000,tqPeak:360,CdA:1.5,ClA:0,mu:1.05,kx:1.0,dsF:.5,tcs:.8,brakeMax:.95,bias:.6,dLock:.5,srIn:9,srRet:12,eff:.84}}};

const Garage={defs:DEFS,store:{},done:0,total:0,ready:false,failed:false,
 /* env: 反射用キューブマップ。onProg(done,total) / onDone() */
 load(env,lowQ,onProg,onDone){
  const fin=()=>{if(this.ready)return;this.ready=true;try{this._prep(env)}catch(e){console.warn('model prep',e)}onDone&&onDone()};
  if(typeof THREE==='undefined'||!THREE.GLTFLoader){this.failed=true;fin();return}
  const jobs=[];for(const id in DEFS){const d=DEFS[id];if(!lowQ||!d.lo)jobs.push([id,d.file]);if(d.lo)jobs.push([id+'_lo',d.lo])}
  this.total=jobs.length;const L=new THREE.GLTFLoader();
  const step=()=>{this.done++;onProg&&onProg(this.done,this.total);if(this.done>=this.total)fin()};
  jobs.forEach(([k,url])=>L.load(url,g=>{this.store[k]=g.scene;step()},undefined,e=>{console.warn('GLB load failed',url,e);this.failed=true;step()}));
  setTimeout(fin,60000)},
 _prep(env){for(const k in this.store){this.store[k].traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=false;const m=o.material,n=m.name;
   const env1=(mm,i)=>{mm.envMap=env;mm.envMapIntensity=i;mm.needsUpdate=true;return mm};
   if(n==='paint'){o.material=new THREE.MeshPhysicalMaterial({name:'paint',color:0xffffff,metalness:.55,roughness:.3,clearcoat:1,clearcoatRoughness:.04,envMap:env,envMapIntensity:1.2,side:THREE.DoubleSide})}
   else if(n==='window'||n==='glass'){o.material=new THREE.MeshPhysicalMaterial({name:n,color:0x05090d,metalness:.9,roughness:.05,transparent:true,opacity:n==='glass'?.55:.88,envMap:env,envMapIntensity:1.5,depthWrite:false,side:THREE.DoubleSide});o.renderOrder=2}
   else if(n==='lights'){m.depthWrite=false;env1(m,1.2);o.renderOrder=2}
   else if(n==='tex_shiny'){m.emissiveIntensity=1.6;env1(m,.8)}
   else if(n==='silver'||n==='Material.001'){env1(m,1.2)}
   else env1(m,.75)})}},
 has(id){return !!(this.store[id]||this.store[id+'_lo'])},
 stat(id){const d=DEFS[id];return d?{phys:d.phys,armor:d.armor}:{phys:null,armor:1}},
 make(id,o){o=o||{};const d=DEFS[id];if(!d)return null;
  const src=(o.lod&&this.store[id+'_lo'])||this.store[id]||this.store[id+'_lo'];if(!src)return null;
  try{return this._build(d,src,o)}catch(e){console.warn('model build failed',id,e);return null}},
 _build(d,src,o){
  const outer=new THREE.Group();outer.rotation.order='YXZ';const g=new THREE.Group();g.position.y=-ATT;outer.add(g);
  const root=src.clone(true);
  if(d.paint&&o.col!=null){const c=new THREE.Color(o.col).convertSRGBToLinear();root.traverse(m=>{if(m.isMesh&&m.material&&m.material.name==='paint'){m.material=m.material.clone();m.material.color.copy(c)}})}
  const take=n=>{const k=root.getObjectByName(n);if(k&&k.parent)k.parent.remove(k);return k};
  outer.wh=[];outer.pv=[];outer.fp=[];outer.wy=[];outer.wr=d.wr;outer.spin=null;
  if(d.tank){
   for(let i=0;i<4;i++){outer.wh.push(new THREE.Group());outer.pv.push(new THREE.Group());outer.wy.push(0)}outer.fp=[outer.pv[0],outer.pv[1]];
   outer.spin=[];root.traverse(n=>{if(/^spin_\d+$/.test(n.name))outer.spin.push({o:n,r:(n.userData&&n.userData.r)||.24})});
   outer.turret=root.getObjectByName('turret')||null;outer.cannon=root.getObjectByName('cannon')||null;outer.cannon0=outer.cannon?outer.cannon.position.z:0}
  else ['FR','FL','RR','RL'].forEach((k,i)=>{const w=take('wheel_'+k);if(!w){outer.wh.push(new THREE.Group());outer.pv.push(new THREE.Group());outer.wy.push(.33);return}
   const piv=new THREE.Group();piv.position.copy(w.position);const r=w.userData&&w.userData.r;if(r)outer.wr=r;w.position.set(0,0,0);const sp=new THREE.Group();sp.add(w);piv.add(sp);g.add(piv);
   outer.pv.push(piv);outer.wh.push(sp);outer.wy.push(piv.position.y);if(i<2)outer.fp.push(piv)});
  g.add(root);
  /* 車体ローカルの原点=物理上の重心。モデルの車軸中心が重心と一致しないので、前後車軸が物理の車軸位置(+a / -b)に来るよう平行移動する */
  outer.zs=0;if(!d.tank&&G.VEH_P0&&outer.pv[0]&&outer.pv[2]){const zf=outer.pv[0].position.z,zr=outer.pv[2].position.z;outer.zs=((G.VEH_P0.a-zf)+(-G.VEH_P0.b-zr))/2;g.position.z=outer.zs}
  outer.tl={color:{setHex(){}}};outer.sw={rotation:{z:0}};outer.drv=new THREE.Group();g.add(outer.drv);
  outer.tg=(d.tl||[]).map(p=>{const s=VFX.sprite([1,.12,.08],1.6,.0);s.position.set(p[0],p[1],p[2]);s.visible=false;g.add(s);return s});
  const sh=VFX.makeShield(d.sh[3]);sh.position.set(d.sh[0],d.sh[1],d.sh[2]);sh.visible=false;g.add(sh);outer.sh=sh;
  outer.fl=d.ex.map(p=>{const f=VFX.makeFlame(d.fl);f.position.set(p[0],p[1],p[2]);f.visible=false;g.add(f);return f});
  outer.exh=d.ex;if(typeof makeHand==='function'){const h=makeHand();h.position.set(d.hand[0],d.hand[1],d.hand[2]);g.add(h);outer.hand=h}else outer.hand={visible:false,rotation:{z:0},position:{y:0}};
  outer.hy=d.hand[1];outer.def=d;outer.g=g;outer.model=true;return outer}};
G.Garage=Garage;G.CARDEFS=DEFS;if(typeof module!=='undefined')module.exports={Garage,DEFS};
})(typeof window!=='undefined'?window:globalThis);
