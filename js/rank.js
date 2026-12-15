/* rank.js — ラップの世界ランク。server.py が無ければ端末内ランキングになる */
(function(G){
const KEY='od_rank',local=()=>{try{return JSON.parse(localStorage.getItem(KEY))||[]}catch(e){return[]}};
const name=()=>{try{return localStorage.getItem('od_name')||'PLAYER'}catch(e){return'PLAYER'}};
const esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const fm=t=>Math.floor(t/60)+':'+(t%60).toFixed(3).padStart(6,'0');
async function add(time,car,sens){const e={name:name(),time,car,sens,course:G.TRK.CI};
 try{const r=local(),o=r.find(x=>x.name===e.name&&(x.course||0)===e.course);if(!o||time<o.time){localStorage.setItem(KEY,JSON.stringify([...r.filter(x=>x!==o),e].sort((a,b)=>a.time-b.time).slice(0,100)))}}catch(_){}
 try{await fetch('api/ranking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(e)})}catch(_){}}
async function show(M){M.className='';M.innerHTML='<h1>読み込み中…</h1>';let r,on=true;
 try{const q=await fetch('api/ranking');if(!q.ok)throw 0;r=await q.json()}catch(_){r=local();on=false}r=r.filter(x=>(x.course||0)===G.TRK.CI);
 M.innerHTML='<h1>'+(on?'世界ランク':'ランキング')+'</h1><div class="s">'+G.TRK.CO.name+' ベストラップ '+(on?'':'（サーバー未接続: この端末の記録のみ）')+'</div><div class="s">名前 <input id="rn" maxlength="12" value="'+esc(name())+'"></div><div class="rk"><table><tr><th>順位</th><th>名前</th><th>タイム</th><th>車</th><th>感度</th></tr>'+(r.length?r.slice(0,100).map((x,i)=>'<tr class="'+(x.name===name()?'me':'')+'"><td>'+(i+1)+'</td><td>'+esc(x.name)+'</td><td>'+fm(+x.time)+'</td><td>'+esc(x.car)+'</td><td>'+(+x.sens)+'%</td></tr>').join(''):'<tr><td colspan="5">まだ記録がない</td></tr>')+'</table></div><button data-a="title">戻る</button>';
 M.querySelector('#rn').oninput=e=>{try{localStorage.setItem('od_name',e.target.value.trim())}catch(_){}}}
G.RANK={add,show};
})(window);
