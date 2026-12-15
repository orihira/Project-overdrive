/* 環境(env.js)のテスト: ノイズの性質・山の地形・シェーダー文字列の簡易リント。描画そのものは検証できません。 node tests/env.test.js */
const E=require('../js/env.js');const fs=require('fs');
let fail=0;const ok=(c,m,d)=>{console.log((c?'PASS ':'FAIL ')+m+(d!==undefined?'  ['+d+']':''));if(!c)fail++};
/* fbm: 0..1・決定的・タイルしても継ぎ目がない(端のピクセル差が内部の隣接差と同程度) */
{const N=128,f=E.field(N,4,4,1,.5),g=E.field(N,4,4,1,.5);let mn=1,mx=0,mean=0;for(const v of f){mn=Math.min(mn,v);mx=Math.max(mx,v);mean+=v}mean/=f.length;
 ok(mn>=0&&mx<=1&&mean>.35&&mean<.65,'fbmの値域とバランス',`min${mn.toFixed(2)} max${mx.toFixed(2)} mean${mean.toFixed(2)}`);
 ok(f.every((v,i)=>v===g[i]),'同じシードで同じ結果(決定的)');
 let seam=0,inner=0,n=0;for(let y=0;y<N;y++){seam+=Math.abs(f[y*N]-f[y*N+N-1]);for(let x=1;x<N;x++){inner+=Math.abs(f[y*N+x]-f[y*N+x-1]);n++}seam;}
 ok(seam/N<=inner/n*1.8,'タイル境界に段差がない(周期ノイズ)','継ぎ目'+(seam/N).toFixed(4)+' 内部'+(inner/n).toFixed(4))}
/* 山: 高さは有限・非負・リングの内縁/外縁で低い・標高で色が変わる */
{let mx=0,bad=0;for(let i=0;i<4000;i++){const th=i/4000*6.283,t=(i%10)/10,h=E.mountainHeight(200+Math.cos(th)*(1700+t*1000),550+Math.sin(th)*(1700+t*1000),t);if(!(h>=0&&isFinite(h)))bad++;mx=Math.max(mx,h)}
 ok(bad===0&&mx>250&&mx<1000,'山の高さが妥当(最高250〜1000m)',mx.toFixed(0)+'m');
 ok(E.mountainHeight(1700,550,0)<5&&E.mountainHeight(2750,550,1)<5,'リングの縁は地面に接続している');
 const lo=E.mountainColor(30,600,.1,.5),hi=E.mountainColor(560,600,.1,.5);ok(lo[1]>lo[0]&&hi[0]>.8&&hi[2]>.8,'低地は緑・高地は雪色',`低${lo.map(v=>v.toFixed(2))} 高${hi.map(v=>v.toFixed(2))}`);
 ok([lo,hi,E.mountainColor(300,600,1,0)].every(c=>c.every(v=>v>=0&&v<1.3&&isFinite(v))),'色が有限')}
/* リントの自己テスト: 整数混入を実際に検出できること */
{const lint=t=>[...t.replace(/for\(int i=0;i<\d+;i\+\+\)/g,'for(;;)').matchAll(/(?<![\w.]|e-|e\+)\d+(?![\w.])/g)].map(m=>m[0]);
 ok(lint('float a=2*x;').length===1&&lint('float a=2.*x+1e-5+.5+1.;vec2(0.,1.)').length===0&&lint('for(int i=0;i<5;i++){}').length===0,'GLSLリント自体が整数混入を検出できる')}
/* シェーダー簡易リント(GLSL ES 1.0): 整数リテラルの混入・括弧の対応・for文の定数上限 */
{const src=fs.readFileSync(__dirname+'/../js/env.js','utf8')+fs.readFileSync(__dirname+'/../js/vfx.js','utf8');
 const defs=[...src.matchAll(/const ([A-Z_]+)=((?:'[^\n]*'\+?\n?)+);/g)].filter(m=>/_V$|_F$|^VERT$|^FRAG$|^FV$|^FF$|^SV$|^SF$|^RV$|^RF$/.test(m[1]));
 ok(defs.length>=8,'シェーダー文字列を検出',defs.map(d=>d[1]).join(','));
 for(const d of defs){const code=eval(d[2].replace(/\n/g,''));let t=code.replace(/#include <[^>]+>/g,'').replace(/for\(int i=0;i<\d+;i\+\+\)/g,'for(;;)');
  const ints=[...t.matchAll(/(?<![\w.]|e-|e\+)\d+(?![\w.])/g)].map(m=>m[0]);
  const bal=['()','{}','[]'].every(p=>(t.split(p[0]).length-1)===(t.split(p[1]).length-1));
  ok(ints.length===0&&bal,'GLSL '+d[1]+': 整数リテラルなし・括弧対応',ints.length?'整数:'+ints.join(','):'')}}
console.log(fail?'\n失敗 '+fail+' 件':'\n環境テスト合格');process.exit(fail?1:0);
