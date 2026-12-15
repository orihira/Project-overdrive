/* world.js — コース別の景色・分岐・ショールーム */
(function(G){
let T,disc;
function build(three,sc,K,ctx){T=three;const{WALL,TP,TT,TN,N,SP,CO}=K,th=CO.theme;let s=5;const R=()=>(s=(s*16807)%2147483647)/2147483647;
 const tex=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.encoding=T.sRGBEncoding;t.anisotropy=8;return t};
 /* 土手: 高い所のコースが宙に浮かないように地面まで斜面を作る */
 {const soil=new T.MeshStandardMaterial({color:th==='city'?0x55585e:th==='pass'?0x6d6252:0x4f6b33,roughness:1,side:T.DoubleSide});
  for(const d of[-1,1]){const pos=[],ix=[];for(let i=0;i<=N;i++){const p=TP[i%N],n=TN[i%N],a=d*(WALL+.7),b=d*(WALL+1+Math.max(0,p.y)*1.3);pos.push(p.x+n.x*a,p.y-.05,p.z+n.z*a,p.x+n.x*b,-.6,p.z+n.z*b);if(i<N){const q=i*2;ix.push(q,q+2,q+1,q+1,q+2,q+3)}}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();const m=new T.Mesh(g,soil);m.receiveShadow=true;sc.add(m)}}
 /* 建物: 材質ごとに1つの形状へまとめて軽くする */
 const bins=new Map(),o=new T.Object3D();
 function add(geo,mat,x,y,z,ry,sx,sy,sz){const g=geo.toNonIndexed();if(sx){const u=g.attributes.uv,n=g.attributes.normal;for(let i=0;i<u.count;i++){const side=Math.abs(n.getY(i))<.5;if(side)u.setXY(i,u.getX(i)*Math.max(1,Math.round((Math.abs(n.getX(i))>.5?sz:sx)/12)),u.getY(i)*Math.max(1,Math.round(sy/12.8)))}}
  o.position.set(x,y,z);o.rotation.y=ry;o.updateMatrix();g.applyMatrix4(o.matrix);let b=bins.get(mat);if(!b)bins.set(mat,b=[[],[],[]]);for(const v of g.attributes.position.array)b[0].push(v);for(const v of g.attributes.normal.array)b[1].push(v);for(const v of g.attributes.uv.array)b[2].push(v)}
 const box=(m,x,y,z,ry,w,h,d,uv)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,ry,uv?w:0,h,d);
 const night=th==='city';
 function facade(kind){const lit=[];const map=tex(256,256,x=>{const base={glass:'#2c3d52',flat:'#b9aa97',brick:'#7b4a3a',stone:'#b7a98d',shop:'#23262b'}[kind];x.fillStyle=base;x.fillRect(0,0,256,256);
   for(let i=0;i<1800;i++){x.fillStyle=R()<.5?'#0000001c':'#ffffff14';x.fillRect(R()*256,R()*256,kind==='stone'?14:3,kind==='stone'?7:3)}
   for(let r=0;r<4;r++)for(let c=0;c<4;c++){const px=c*64,py=r*64,wx=px+(kind==='glass'?3:kind==='shop'?4:17),wy=py+(kind==='glass'?6:14),ww=kind==='glass'?58:kind==='shop'?56:30,hh=kind==='glass'?48:kind==='shop'?50:38;
    const g=x.createLinearGradient(wx,wy,wx+ww,wy+hh);g.addColorStop(0,'#9dc0dc');g.addColorStop(.45,'#3d5670');g.addColorStop(1,'#16222f');x.fillStyle='#e6e2d8';if(kind!=='glass')x.fillRect(wx-3,wy-3,ww+6,hh+6);x.fillStyle=g;x.fillRect(wx,wy,ww,hh);x.fillStyle='#0008';x.fillRect(wx+ww/2-1,wy,2,hh);x.fillRect(wx,wy,ww,4);
    if(R()<(kind==='shop'?.9:.35))lit.push([wx,wy,ww,hh,R()<.7?'#ffc873':'#cfe6ff']);
    if(kind==='flat'){x.fillStyle='#55504a';x.fillRect(px+6,wy+hh+3,52,7);for(let b=0;b<8;b++)x.fillRect(px+8+b*7,wy+hh-9,2,14)}
    if(kind==='stone'&&R()<.6){x.fillStyle='#4f6b4a';x.fillRect(wx-12,wy,9,hh);x.fillRect(wx+ww+3,wy,9,hh)}}
   if(kind!=='glass')for(let r=0;r<4;r++){x.fillStyle='#0004';x.fillRect(0,r*64+60,256,4)}});
  const m=new T.MeshStandardMaterial({map,roughness:kind==='glass'?.2:.85,metalness:kind==='glass'?.55:.05});
  if(night){m.emissiveMap=tex(256,256,x=>{x.fillStyle='#000';x.fillRect(0,0,256,256);for(const[a,b,w,h,c]of lit){x.fillStyle=c;x.fillRect(a,b,w,h)}});m.emissive.set(0xffffff)}return m}
 const clear=(x,z,r)=>TP.every(p=>(p.x-x)**2+(p.z-z)**2>r*r);
 if(th==='city'||th==='town'){const town=th==='town',mats=(town?['stone','stone','brick','flat']:['glass','flat','brick','glass']).map(facade),shop=facade('shop'),
   trim=new T.MeshStandardMaterial({color:town?0xcfc3a8:0x8d9299,roughness:.8}),roof=new T.MeshStandardMaterial({color:0xa4492f,roughness:.9}),unit=new T.MeshStandardMaterial({color:0x5c626a,roughness:.6,metalness:.4}),
   ads=['CHRONO','NOVA COLA','APEX OIL','VELOCE'].map((t,i)=>new T.MeshBasicMaterial({map:tex(256,96,x=>{x.fillStyle=['#0b1020','#b3122a','#f4f4f2','#10305c'][i];x.fillRect(0,0,256,96);x.fillStyle=i===2?'#c8102e':'#fff';x.font='bold 42px Arial';x.textAlign='center';x.fillText(t,128,62)})}));
  for(const d of town?[1]:[-1,1])for(const row of[0,1])for(let k=0;k<N;){const w=row?22+R()*16:11+R()*11,step=Math.max(2,Math.round((w+1)/SP)),j=(k+(step>>1))%N;k+=step;
    const dp=row?20:11,off=d*(WALL+(row?36:6)+dp/2),p=TP[j],n=TN[j],x=p.x+n.x*off,z=p.z+n.z*off;if(!clear(x,z,WALL+dp*.5+3)||(j<6||j>N-6)&&!row&&town)continue;
    const h=town?(row?12+R()*12:8+R()*8):(row?35+R()*70:12+R()*30),ry=Math.atan2(TT[j].x,TT[j].z),top=p.y+h,m=mats[R()*4|0];
    box(m,x,(top+4.5)/2,z,ry,dp,top-4.5,w,1);box(shop,x,2.25,z,ry,dp+.3,4.5,w+.1,1);box(trim,x,4.6,z,ry,dp+.9,.4,w+.4);box(trim,x,top+.25,z,ry,dp+.8,.5,w+.5);if(p.y>.5)box(trim,x,p.y/2,z,ry,dp+.4,p.y,w+.2);
    if(town){add(new T.ConeGeometry(.72,1,4,1).rotateY(Math.PI/4).scale(dp+1,4,w+.6),roof,x,top+2.4,z,ry)}
    else{box(unit,x+(R()-.5)*4,top+1.4,z+(R()-.5)*4,ry,3,2,4);if(R()<.35)box(m,x,top+4,z,ry,dp*.65,7,w*.65,1);
     if(!row&&R()<.25)box(ads[R()*4|0],x-n.x*d*(dp/2+.3),p.y+h*.7,z-n.z*d*(dp/2+.3),ry,.2,4,Math.min(10,w-1))}}
  if(town){for(const j of[60,150,240]){const p=TP[j%N],n=TN[j%N],x=p.x+n.x*(WALL+34),z=p.z+n.z*(WALL+34);if(!clear(x,z,WALL+8))continue;box(mats[0],x,p.y/2+19,z,0,9,p.y+38,9,1);box(trim,x,p.y+38.5,z,0,11,1,11);for(const a of[-3.5,3.5])for(const b of[-3.5,3.5])box(trim,x+a,p.y+42,z+b,0,1,6,1);add(new T.ConeGeometry(8,10,4).rotateY(Math.PI/4),roof,x,p.y+50,z,0);break}}
 }
 for(const[m,b]of bins){const g=new T.BufferGeometry();['position','normal','uv'].forEach((n,i)=>g.setAttribute(n,new T.Float32BufferAttribute(b[i],i<2?3:2)));const me=new T.Mesh(g,m);me.castShadow=me.receiveShadow=true;sc.add(me)}
 /* 中央分離帯(左側はブースト回復) */
 if(CO.split){const w=new T.MeshStandardMaterial({color:0xd8d8d8}),y=new T.MeshBasicMaterial({color:0xffc400}),gr=new T.MeshBasicMaterial({color:0x19d3ff,transparent:true,opacity:.35});
  for(let k=CO.split[0];k<CO.split[1];k++){const p=TP[k],ry=Math.atan2(TT[k].x,TT[k].z),b=new T.Mesh(new T.BoxGeometry(1.4,1.1,SP+.15),(k/3|0)%2?w:y);b.position.set(p.x,p.y+.55,p.z);b.rotation.y=ry;sc.add(b);
   if(k%6<2){const a=new T.Mesh(new T.BoxGeometry(4,.04,SP*.6),gr);a.position.set(p.x+TN[k].x*6,p.y+.12,p.z+TN[k].z*6);a.rotation.y=ry;sc.add(a)}}}
 if(night){const{R:rr,sky,road}=ctx;sky.visible=false;sc.background=new T.Color(0x060a18);sc.fog.color.set(0x141a30);sc.fog.near=150;sc.fog.far=1400;rr.toneMappingExposure*=.9;
  sc.traverse(a=>{if(a.isDirectionalLight)a.intensity*=.18;if(a.isHemisphereLight||a.isAmbientLight)a.intensity*=.4;const m=a.material;if(m&&m.map===road){m.emissive.set(0x2c1e0e);m.emissiveIntensity=1;m.envMapIntensity=.05}})}
 disc=new T.Mesh(new T.CylinderGeometry(4.2,4.4,.12,48),new T.MeshStandardMaterial({color:0x1a1f29,metalness:.7,roughness:.25}));disc.visible=false;sc.add(disc)}
function median(c,dt,K){const sp=K.CO.split;if(!sp||c.idx<sp[0]||c.idx>=sp[1])return;const p=K.TP[c.idx],n=K.TN[c.idx],l=(c.x-p.x)*n.x+(c.z-p.z)*n.z;
 if(Math.abs(l)<2){const e=(l<0?-2:2)-l;c.x+=n.x*e;c.z+=n.z*e;const v=c.vx*n.x+c.vz*n.z;c.vx-=n.x*v;c.vz-=n.z*v;c.vx*=.99;c.vz*=.99}if(l>0)c.boostG=Math.min(100,c.boostG+18*dt)}
/* 車種選択: 選んだ車を横でゆっくり回して見せる */
function showroom(cam,p,cars,now,menu){const wide=innerWidth>innerHeight;if(disc)disc.visible=menu;try{document.body.dataset.sr=menu&&wide?'1':''}catch(e){}
 cars.forEach(c=>{if(c!==p)c.mesh.visible=!menu&&c.dead<=0});if(!menu){if(cam.view&&cam.view.enabled){cam.clearViewOffset();cam.updateProjectionMatrix()}return}
 const a=now*.00035;disc.position.set(p.x,p.y+.04,p.z);cam.position.set(p.x+Math.sin(a)*8.2,p.y+2.3,p.z+Math.cos(a)*8.2);cam.lookAt(p.x,p.y+.7,p.z);cam.fov=40;cam.setViewOffset(innerWidth,innerHeight,wide?-innerWidth*.22:0,0,innerWidth,innerHeight);cam.updateProjectionMatrix()}
document.addEventListener('change',e=>{if(e.target.dataset&&e.target.dataset.k==='course'){try{localStorage.setItem('od_course',e.target.value)}catch(_){}location.reload()}});
G.WORLD={build,median,showroom};
})(window);
