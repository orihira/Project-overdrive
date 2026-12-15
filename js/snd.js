/* snd.js — 効果音(mp3)。読み込めなければ元の合成音のまま */
(function(G){
const B={},S={start:'mp3',boost:'mp3',brake:'mp3',boom1:'mp3',boom2:'mp3',missile:'mp3',engine:'wav'};
function patch(AU){const init=AU.init,boom=AU.boom,whoosh=AU.whoosh,eng=AU.eng;let src,gn,lb=0,was=0,st='';
 const play=(n,v,r)=>{if(!AU.ctx||!B[n])return false;const s=AU.ctx.createBufferSource(),g=AU.ctx.createGain();s.buffer=B[n];s.playbackRate.value=r||1;g.gain.value=v;s.connect(g);g.connect(AU.m);s.start();return true};
 AU.init=function(){const first=!this.ctx;init.call(this);if(first&&this.ctx)for(const n in S)fetch('snd/'+n+'.'+S[n]).then(r=>r.arrayBuffer()).then(a=>this.ctx.decodeAudioData(a,b=>B[n]=b)).catch(()=>{})};
 AU.boom=function(z){if(!(z>0&&play(Math.random()<.5?'boom1':'boom2',Math.min(1.2,z*.8))))boom.call(this,z)};
 AU.whoosh=function(){if(!play('missile',.8))whoosh.call(this)};
 AU.eng=function(r,on){if(!this.ctx)return;if(!B.engine)return eng.call(this,r,on);
  if(!src){src=this.ctx.createBufferSource();src.buffer=B.engine;src.loop=true;gn=this.ctx.createGain();gn.gain.value=0;src.connect(gn);gn.connect(this.m);src.start();this.g.gain.value=0}
  src.playbackRate.setTargetAtTime(.55+r*.85,this.ctx.currentTime,.05);gn.gain.setTargetAtTime(on?.35+r*.25:0,this.ctx.currentTime,.05)};
 G.SND.tick=(p,state,brk)=>{if(state==='count'&&st!=='count')play('start',.7);st=state;if(state!=='race'){was=0;return}const now=performance.now();
  if(p.bo&&!was)play('boost',.9);was=p.bo;if(brk>.6&&p.sp>25&&now-lb>2500){lb=now;play('brake',.6)}}}
G.SND={patch,tick(){}};
})(window);
