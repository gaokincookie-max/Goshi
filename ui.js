/* 画面、入力、ローカル対戦進行。エンジンへの入力は行動IDのみ。 */
const app=document.getElementById('app'),modal=document.getElementById('modal'),toastEl=document.getElementById('toast');
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
let screen='menu',filter='全て',selected=PRESETS[0].ids.slice(),localFirst=null,level='normal',firstChoice='random',cpuChoice='random';
let intent=null,busy=false,battleFx=null,animationSpeed=1;
let state=null,mode='cpu',matchKits=null,log=[],chosenHand=null,privacy=false,epoch=0,seen=new Map(),cpuTimer=0,lastMessage='',labRunning=false,labEpoch=0;
try{const v=JSON.parse(localStorage.getItem('goshi-kit-v01'));if(Array.isArray(v)&&v.length===3&&new Set(v).size===3&&v.every(id=>SKILL[id]))selected=v;}catch{}
function save(){if(!localFirst&&selected.length===3)try{localStorage.setItem('goshi-kit-v01',JSON.stringify(selected));}catch{}}
function toast(msg){toastEl.textContent=msg;toastEl.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(()=>toastEl.hidden=true,2300);}
function navActive(n){document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===n));}
function closeModal(){modal.hidden=true;modal.innerHTML='';}
function dialog(title,body,closable=true){modal.innerHTML='<section class="dialog" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="dialog-header"><h2>'+esc(title)+'</h2>'+(closable?'<button data-close aria-label="閉じる">×</button>':'')+'</div>'+body+'</section>';modal.hidden=false;if(closable)modal.querySelector('[data-close]').onclick=closeModal;}
function icon(s){return '<span class="skill-icon">'+esc(s.icon)+'</span>';}
function setScreen(n){if(n==='build'&&screen!=='build'&&!localFirst)buildOriginal=selected.slice();screen=n;document.body?.classList.toggle('in-battle',n==='battle');navActive(n);if(n==='menu')renderMenu();if(n==='play')renderPlay();if(n==='build')renderBuild();if(n==='lab')renderLab();if(n==='rules')renderRules();if(n==='online')renderOnline();window.scrollTo(0,0);}
function leave(n='menu'){if(typeof onlineDisconnect==='function')onlineDisconnect();if(screen==='build'&&!localFirst&&buildOriginal)selected=buildOriginal.slice();epoch++;clearTimeout(cpuTimer);privacy=false;busy=false;battleFx=null;intent=null;closeModal();state=null;if(localFirst)selected=localFirst.slice();localFirst=null;labEpoch++;labRunning=false;setScreen(n);}
function askLeave(n){if(mode==='online'&&screen==='battle'&&state&&state.winner===null&&!busy){dialog('対戦から離れますか？','<p>同じブラウザから招待コードで再接続できます。降参する場合は戦闘画面の降参を選んでください。</p><div class="dialog-actions"><button class="secondary" id="stayOnline">戻る</button><button class="primary" id="exitOnline">離れる</button></div>');$('stayOnline').onclick=closeModal;$('exitOnline').onclick=()=>leave(n);return;}if(busy){toast('演出が終わるまでお待ちください');return;}if(screen==='battle'&&state&&state.winner===null){dialog('対戦を終了しますか？','<p>現在の対戦は中断されます。</p><div class="dialog-actions"><button class="secondary" data-close-inner>戻る</button><button class="primary" id="leaveYes">終了する</button></div>');$('leaveYes').onclick=()=>leave(n);modal.querySelector('[data-close-inner]').onclick=closeModal;}else if(screen==='lab'&&labRunning){dialog('研究を中断しますか？','<p>進行中の自動対戦を終了します。</p><div class="dialog-actions"><button class="secondary" id="continueLab">続ける</button><button class="primary" id="leaveYes">中断する</button></div>');$('continueLab').onclick=closeModal;$('leaveYes').onclick=()=>leave(n);}else leave(n);}
function deckSummary(kit=selected){
 return '<div class="deck-preview">'+Array.from({length:3},(_,i)=>{const x=SKILL[kit[i]];return x?'<div class="preview-card">'+icon(x)+'<div><strong>'+x.name+'</strong><small>'+(x.passive?'常時発動':x.dynamic||'消費 '+x.cost)+'</small></div></div>':'<div class="preview-card empty">未選択</div>';}).join('')+'</div>';
}
function renderMenu(){
 app.innerHTML='<div class="wrap menu-wrap"><section class="menu-hero"><div class="hero-symbol"><span class="mark"><i></i><i></i><i></i><i></i><i></i></span></div><div><h1>五指戦</h1><p>3つの能力を選び、相手の両手を撃破せよ。</p></div></section><div class="menu-grid"><button class="menu-tile play-tile" id="menuPlay"><span class="menu-symbol">⚔</span><span><strong>対戦</strong><small>CPU・2人・オンライン</small></span><span class="menu-arrow">→</span></button><button class="menu-tile" id="menuBuild"><span class="menu-symbol">◇</span><span><strong>編成</strong><small>'+SKILLS.length+'能力から3つ選択</small></span><span class="menu-arrow">→</span></button><button class="menu-tile" id="menuLab"><span class="menu-symbol">⌁</span><span><strong>研究</strong><small>CPU同士の対戦と集計</small></span><span class="menu-arrow">→</span></button><button class="menu-tile" id="menuRules"><span class="menu-symbol">?</span><span><strong>ルール</strong><small>遊び方・勝利条件</small></span><span class="menu-arrow">→</span></button></div><section class="panel menu-deck"><div class="section-head"><h2>現在の編成</h2><button class="secondary" id="menuEdit">変更</button></div>'+deckSummary()+'</section></div>';
 $('menuPlay').onclick=()=>setScreen('play');$('menuBuild').onclick=$('menuEdit').onclick=()=>{buildReturn='menu';setScreen('build');};$('menuLab').onclick=()=>setScreen('lab');$('menuRules').onclick=()=>setScreen('rules');
}
let buildReturn='menu',buildOriginal=null;
function renderPlay(){
 const complete=selected.length===3;
 app.innerHTML='<div class="wrap play-wrap"><div class="page-head"><button class="back-btn" id="playBack">← メニュー</button><h1>対戦</h1></div><section class="panel play-deck"><div class="section-head"><h2>使用する編成</h2><button class="secondary" id="playEdit">編成変更</button></div>'+deckSummary()+(complete?'':'<p class="notice">3つの固有能力を選択してください。</p>')+'</section><div class="play-options"><section class="panel play-option"><h2>CPU対戦</h2><div class="settings"><label class="field">先攻<select id="firstSelect"><option value="random">ランダム</option><option value="0">自分</option><option value="1">相手</option></select></label><label class="field">難易度<select id="difficulty"><option value="fast">かんたん</option><option value="normal">標準</option><option value="hard">上級</option></select></label><label class="field">相手編成<select id="cpuSelect"><option value="random">ランダム・非公開</option>'+PRESETS.map((p,i)=>'<option value="'+i+'">'+p.name+'</option>').join('')+'</select></label></div><button class="primary wide" id="startCpu" '+(!complete?'disabled':'')+'>対戦開始</button></section><section class="panel play-option"><h2>2人対戦</h2><p class="muted">同じ端末で交代しながら遊びます。アクティブ能力は初使用まで非公開、常時能力は開始から公開。</p><label class="field">先攻<select id="localFirstSelect"><option value="random">ランダム</option><option value="0">プレイヤー1</option><option value="1">プレイヤー2</option></select></label><button class="secondary wide" id="localBtn" '+(!complete?'disabled':'')+'>プレイヤー2の編成へ</button></section><section class="panel play-option online-play-option"><h2>オンライン対戦</h2><p class="muted">招待コードで友達と対戦。お互いの端末で操作できます。</p><button class="primary wide" id="onlineBtn">オンラインへ</button></section></div></div>';
 $('onlineBtn').onclick=()=>setScreen('online');
 $('playBack').onclick=()=>setScreen('menu');$('playEdit').onclick=()=>{buildReturn='play';setScreen('build');};
 $('firstSelect').value=firstChoice;$('firstSelect').onchange=e=>{firstChoice=e.target.value;$('localFirstSelect').value=firstChoice;};
 $('localFirstSelect').value=firstChoice;$('localFirstSelect').onchange=e=>{firstChoice=e.target.value;$('firstSelect').value=firstChoice;};
 $('difficulty').value=level;$('difficulty').onchange=e=>level=e.target.value;$('cpuSelect').value=cpuChoice;$('cpuSelect').onchange=e=>cpuChoice=e.target.value;
 $('startCpu').onclick=()=>startMatch([selected.slice(),cpuChoice==='random'?AI.sampleKit():PRESETS[Number(cpuChoice)].ids.slice()],'cpu');
 $('localBtn').onclick=()=>{localFirst=selected.slice();selected=PRESETS[1].ids.slice();filter='全て';app.innerHTML='';dialog('プレイヤー2に交代','<div class="privacy"><h2>端末を渡してください</h2><p>プレイヤー1の編成は非公開です。準備ができたら次の編成へ進みます。</p><button class="primary wide" id="nextBuild">プレイヤー2の編成へ</button></div>',false);$('nextBuild').onclick=()=>{closeModal();setScreen('build');};};
}
function renderBuild(){
  navActive('build');const isP2=!!localFirst,types=['全て','攻撃','調整','資源','奇策','妨害','読み合い','常時'];
  const slots=Array.from({length:3},(_,i)=>{const id=selected[i];if(!id)return '<div class="slot empty">未選択 '+(i+1)+'</div>';const s=SKILL[id];return '<div class="slot">'+icon(s)+'<div><strong>'+s.name+'</strong><div class="small muted slot-cost">'+(s.passive?'常時発動':s.dynamic||'消費 '+s.cost)+'</div></div><button class="remove" data-remove="'+id+'" aria-label="'+s.name+'を外す">×</button></div>';}).join('');
  app.innerHTML='<div class="wrap build-wrap"><div class="page-head"><button class="back-btn" id="buildBack">← '+(isP2?'対戦設定':buildReturn==='play'?'対戦':'メニュー')+'</button><h1>'+(isP2?'プレイヤー2の編成':'編成')+'</h1></div><div class="build-layout"><section class="catalog"><div class="section-head"><h2>能力一覧</h2><span class="count">'+selected.length+' / 3</span></div><div class="filters">'+types.map(t=>'<button class="filter '+(t===filter?'on':'')+'" data-filter="'+t+'">'+t+'</button>').join('')+'</div><div class="skill-grid">'+SKILLS.filter(s=>filter==='全て'||s.type===filter).map(s=>'<button class="skill-choice '+(selected.includes(s.id)?'selected':'')+'" data-skill="'+s.id+'" data-type="'+s.type+'" aria-pressed="'+selected.includes(s.id)+'"><div class="choice-top">'+icon(s)+'<span class="cost-badge">'+(s.passive?'常時':s.dynamic||s.cost)+'</span></div><strong>'+s.name+'</strong><p>'+s.desc+'</p><span class="checkmark">✓</span></button>').join('')+'</div></section><aside class="build-side"><section class="panel deck-panel"><div class="section-head"><h2>選択中の能力</h2><span class="count">'+selected.length+' / 3</span></div><div class="slots">'+slots+'</div><div class="hr"></div><div class="section-head" style="margin-bottom:0"><h3>おすすめ編成</h3><button class="filter" id="clearKit">全解除</button></div><div class="preset-list">'+PRESETS.map((p,i)=>'<button data-preset="'+i+'" title="'+esc(p.desc)+'">'+p.name+'</button>').join('')+'</div></section></aside></div><div class="build-footer"><div><strong>選択 '+selected.length+' / 3</strong><small>'+(selected.length===3?'編成を確定できます':'異なる能力を3つ選択')+'</small></div><button class="primary" id="finishBuild" '+(selected.length!==3?'disabled':'')+'>'+(isP2?'対戦開始':'編成を確定')+'</button></div></div>';
  app.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;renderBuild();});
  app.querySelectorAll('[data-skill]').forEach(b=>b.onclick=()=>{const id=b.dataset.skill;if(selected.includes(id))selected=selected.filter(x=>x!==id);else if(selected.length===3){toast('3つ選択済みです。能力を1つ外してください。');return;}else selected.push(id);renderBuild();});
  app.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{selected=selected.filter(x=>x!==b.dataset.remove);renderBuild();});
  $('clearKit').onclick=()=>{selected=[];renderBuild();};app.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{selected=PRESETS[Number(b.dataset.preset)].ids.slice();renderBuild();});
  $('buildBack').onclick=()=>{if(isP2){selected=localFirst.slice();localFirst=null;setScreen('play');}else{if(buildOriginal)selected=buildOriginal.slice();setScreen(buildReturn);}};
  $('finishBuild').onclick=()=>{if(selected.length!==3)return;if(isP2){const k=[localFirst.slice(),selected.slice()];selected=localFirst.slice();localFirst=null;startMatch(k,'local');}else{save();buildOriginal=selected.slice();toast('編成を保存しました');setScreen(buildReturn);}};
}
function startMatch(kits,m,forcedFirst=null){
  epoch++;clearTimeout(cpuTimer);mode=m;matchKits=kits.map(k=>k.slice());const f=forcedFirst??(firstChoice==='random'?Math.floor(Math.random()*2):Number(firstChoice));state=Engine.start(matchKits,f);screen='battle';document.body?.classList.add('in-battle');navActive('');log=[];seen=AI.note(new Map(),state);chosenHand=null;intent=null;busy=false;battleFx=null;privacy=m==='local';lastMessage=(f===0?nameOf(0):nameOf(1))+' が先攻';closeModal();renderBattle();window.scrollTo(0,0);if(privacy)passScreen();else scheduleCpu();
}
const nameOf=i=>mode==='online'?(i===onlineSeat()?'あなた':'相手'):mode==='cpu'?(i===0?'あなた':'CPU'):(i===0?'プレイヤー1':'プレイヤー2');
const handName=j=>j===0?'左手':'右手';
const titleOf=k=>SKILL[k]?.name||({attack:'通常攻撃',split:'分配',merge:'合わせる'}[k]);
const canAct=()=>state&&state.winner===null&&!privacy&&!busy&&(mode==='online'?onlineCanAct():mode==='local'||state.turn===0);
const pairKinds=new Set(['power','charge','calm','ambush','recoil','revenge','rush','swap','give','double','reduce','mutual','echo','sealhand','decoy','seal','pressure','predict','read','erosion','counter']);
const extraKinds=new Set(['decoy','seal','predict','read']);
const enemyKinds=new Set(['infight','discharge']);
const groupName={attack:'通常攻撃',adjust:'分配・合わせる',skill:'固有能力'};
const splitKinds=new Set(['split','carry']);
const movesFor=k=>canAct()?Engine.legal(state).filter(m=>m.kind===k):[];
const parts=m=>m.id.split(':').slice(1);
function sourceMatch(m,j){return m.kind==='double'||splitKinds.has(m.kind)||parts(m)[0]===String(j);}
function pairMove(m,i,j){return m.kind==='double'?Number(parts(m)[0])===(i===j?0:1):parts(m)[0]===String(i)&&parts(m)[1]===String(j);}
function planMoves(){return intent?movesFor(intent.kind):[];}
function selectedMove(){return planMoves().find(m=>m.id===intent?.choiceId);}
function beginIntent(k){
  if(!canAct())return;
  if(intent?.kind===k){cancelIntent();return;}
  const moves=movesFor(k);
  if(!moves.length){
    const p=state.p[state.turn],fee=SKILL[k]?Engine.cost(p,k):k==='merge'?RULES.merge:Engine.living(p.h)===1?RULES.revive:RULES.split;
    const why=p.block===k?'このターンは封印されています。':SKILL[k]?.passive?'常時発動する能力です。':p.stock<fee?'ストック不足（必要 '+fee+' / 現在 '+p.stock+'）':k==='split'||k==='carry'?(!p.turns?'自分の最初のターンは分配できません。':p.adjust?'分配・合わせるの連続使用はできません。':'分配できる組み合わせ・条件がありません。'):k==='merge'?(p.adjust?'分配・合わせるの連続使用はできません。':'両手が生存している必要があります。'):'現在の手・使用回数・連続攻撃などの条件を満たしていません。';
    dialog(titleOf(k),'<p>'+esc(SKILL[k]?.desc||'両手の本数を調整します。')+'</p><p class="notice">'+esc(why)+'</p>');return;
  }
  chosenHand=null;intent={kind:k,source:splitKinds.has(k)?0:null,target:null,choiceId:null};renderBattle();
}
function cancelIntent(){intent=null;chosenHand=null;renderBattle();}
function planCanTap(i,j){
  if(!canAct()||!intent)return false;
  const own=i===state.turn,moves=planMoves(),k=intent.kind;
  if(enemyKinds.has(k))return !own&&moves.some(m=>Number(parts(m)[0])===j);
  if(own)return moves.some(m=>sourceMatch(m,j));
  return pairKinds.has(k)&&intent.source!==null&&moves.some(m=>pairMove(m,intent.source,j));
}
function planTap(i,j){
  if(!planCanTap(i,j))return;
  const k=intent.kind,moves=planMoves();
  if(enemyKinds.has(k)){intent.target=j;intent.choiceId=moves.find(m=>Number(parts(m)[0])===j)?.id||null;}
  else if(i===state.turn){
    intent.source=j;intent.target=null;intent.choiceId=null;
    if(!pairKinds.has(k)&&!splitKinds.has(k)&&!['micro','master'].includes(k))intent.choiceId=moves.find(m=>sourceMatch(m,j))?.id||null;
  }else{
    intent.target=j;intent.choiceId=extraKinds.has(k)?null:moves.find(m=>pairMove(m,intent.source,j))?.id||null;
  }
  renderBattle();
}
function chooseBoth(){if(!intent||intent.kind!=='micro'||!planMoves().some(m=>parts(m)[0]==='both'))return;intent.source='both';intent.choiceId=null;renderBattle();}
function chooseValue(id){if(!planMoves().some(m=>m.id===id))return;intent.choiceId=id;renderBattle();}
function confirmIntent(){
  const m=selectedMove();if(!m)return;
  if(m.next.winner===1-state.turn){
    dialog('自滅します','<p>両手が0本になり、敗北します。実行しますか？</p><div class="dialog-actions"><button class="secondary" id="cancelSelf">戻る</button><button class="primary" id="confirmSelf">実行する</button></div>');
    $('cancelSelf').onclick=closeModal;$('confirmSelf').onclick=()=>{closeModal();commit(m.id);};
  }else return commit(m.id);
}
function skillCard(i,id,available){
  const p=state.p[i],viewer=mode==='online'?onlineSeat():mode==='cpu'?0:(privacy||busy?-1:(state.winner!==null?-1:state.turn)),activeFx=battleFx?.actor===i&&battleFx.kind===id,known=i===viewer||Engine.revealed(p,id)||activeFx,s=SKILL[id];
  if(!known)return '<div class="skill-card hidden-skill" aria-label="未公開能力"><span>?</span></div>';
  const isMine=i===viewer,ready=isMine&&available.some(m=>m.kind===id),fee=Engine.cost(p,id),u=Engine.used(p,id),selectedCard=isMine&&intent?.kind===id,costText=activeFx?'発動中':s.passive?'常時発動':p.block===id?'封印中':id==='sacrifice'&&u?'使用済み':id==='discharge'?'全量 3～4':'消費 '+fee+(id==='ambush'&&!u?' / 初回':'');
  return '<button class="skill-card '+(ready?'ready':isMine&&!s.passive?'locked':'')+(selectedCard?' skill-selected':'')+(s.passive?' passive-card':'')+(p.block===id?' sealed-card':'')+(activeFx?' fx-skill':'')+'" data-card="'+i+':'+id+'" data-type="'+s.type+'" '+(busy?'disabled':'')+'>'+icon(s)+'<div><div class="skill-name">'+s.name+'</div><span class="card-cost">'+costText+'</span></div>'+(u||activeFx||s.passive?'<span class="used-mark">公開</span>':'')+'</button>';
}
function stock(i){
  const p=state.p[i],fx=battleFx,delta=fx&&['result','turn'].includes(fx.phase)?p.stock-fx.old.p[i].stock:0;
  return '<div class="stock-row"><span class="stock-name">ストック</span><div class="stock-units" aria-label="ストック'+p.stock+'">'+Array.from({length:RULES.cap},(_,j)=>'<i class="stock-unit '+(j<p.stock?'on':'')+'"></i>').join('')+'</div><span class="stock-num">'+p.stock+'/'+RULES.cap+(delta?'<b class="stock-delta '+(delta>0?'plus':'minus')+'">'+(delta>0?'+':'')+delta+'</b>':'')+'</span><span class="streak">連続 <b>'+(p.streak===2?'2+':p.streak)+'</b>｜'+(chosenHand!==null&&i===state.turn?'獲得':'基礎')+' <b>+'+(chosenHand!==null&&i===state.turn?Engine.gain(p,chosenHand):RULES.gain[p.streak])+'</b></span></div>';
}
function hand(i,j){
  const viewer=mode==='online'?onlineSeat():mode==='cpu'?0:privacy||busy?-1:state.turn;
  const showEcho=state.p[i].kit.includes('echo')&&(viewer===i||Engine.revealed(state.p[i],'echo'));
  const n=state.p[i].h[j],own=i===state.turn,planning=!!intent,enabled=planning?planCanTap(i,j):canAct()&&(own?n>0&&state.p[i].handlock!==j:n>0&&chosenHand!==null&&state.p[state.turn].handlock!==chosenHand),sel=planning?(own?(intent.source===j||intent.source==='both'||splitKinds.has(intent.kind)&&!!selectedMove()):intent.target===j):own&&chosenHand===j;
  const fx=battleFx,key=i+':'+j,preview=selectedMove()?.next.p[i].h[j]??(!planning&&canAct()&&!own&&n>0&&chosenHand!==null?(n+state.p[state.turn].h[chosenHand])%5:undefined),changed=fx&&['result','turn'].includes(fx.phase)&&fx.old.p[i].h[j]!==n;
  const fxSource=fx&&['source','impact'].includes(fx.phase)&&fx.sources.includes(key),fxHit=fx&&fx.phase==='impact'&&fx.targets.includes(key);
  const classes=['hand',!n?'dead':'',sel?'selected':'',enabled&&!sel?(own?'eligible':'target'):'',fxSource?'fx-source':'',fxHit?'fx-hit':'',changed?'fx-change':'',preview!==undefined&&preview!==n?'has-preview':''].join(' ');
  const indicator=changed?'<span class="hand-change '+(!n?'knockout':'')+'">'+fx.old.p[i].h[j]+' → '+n+(!n?' 撃破':'')+'</span>':preview!==undefined&&preview!==n?'<span class="hand-change preview-change">'+n+' → '+preview+(preview===0?' 撃破':'')+'</span>':fxHit?'<span class="hand-change impact-tag">'+(fx.kind==='swap'?'交換':fx.kind==='give'?'移動':pairKinds.has(fx.kind)||fx.kind==='attack'?'命中':'変化')+'</span>':fxSource?'<span class="hand-change source-tag">'+(fx.kind==='attack'||pairKinds.has(fx.kind)?'発動元':'対象')+'</span>':'';
  return '<button class="'+classes+'" data-hand="'+key+'" '+(!enabled?'disabled':'')+' aria-label="'+nameOf(i)+' '+handName(j)+' '+n+'本" aria-pressed="'+!!sel+'"><div class="fingers" aria-hidden="true">'+Array.from({length:5},(_,k)=>'<i class="'+(k<n?'on':'')+'"></i>').join('')+'</div><div><div class="hand-num">'+n+'</div><div class="hand-caption">'+handName(j)+(!n?' · 撃破':state.p[i].handlock===j?' · 封手':'')+(showEcho&&state.p[i].received?.[0]===j?' · 残像 '+state.p[i].received[1]:'')+'</div></div>'+indicator+'</button>';
}
function side(i,available,isTop){
  const p=state.p[i],viewer=mode==='online'?onlineSeat():mode==='cpu'?0:privacy||busy?-1:state.turn,active=state.winner===null&&(battleFx?.actor??state.turn)===i,head='<div class="side-label"><strong>'+(active?'<i class="active-dot"></i>':'')+nameOf(i)+'</strong><span>'+(isTop?'上側':'下側')+' · '+(active?'行動中':state.winner===i?'勝利':'待機')+'</span></div>',cards='<div class="skill-row">'+p.kit.map(id=>skillCard(i,id,available)).join('')+'</div>',hands='<div class="hands">'+hand(i,0)+hand(i,1)+'</div>';
  const statuses=[p.tax?'重圧：能力コスト+1':'',p.block?'封印：'+SKILL[p.block].name:'',p.pred?(p.pred.kind==='decoy'||viewer===i?SKILL[p.pred.kind].name+'：'+(p.pred.type==='group'?groupName[p.pred.value]:handName(p.pred.value))+'を予想':SKILL[p.pred.kind].name+'：予想中'):''].filter(Boolean);
  const status=statuses.length?'<div class="effect-status">'+statuses.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>':'';
  return '<section class="side '+(isTop?'enemy':'own')+'">'+(isTop?head+cards+stock(i)+status+hands:hands+status+stock(i)+cards+head)+'</section>';
}
function planner(){
  const k=intent.kind,moves=planMoves(),p=state.p[state.turn],m=selectedMove(),src=intent.source;
  let hint='',controls='',desc=SKILL[k]?.desc||(k==='split'?'合計を維持し、両手に振り分けます。':'両手の本数を指定した片手にまとめます。');
  const option=(move,label)=>'<button class="plan-option '+(m?.id===move.id?'on':'')+'" data-plan-value="'+move.id+'" aria-pressed="'+(m?.id===move.id)+'">'+label+'</button>';
  if(enemyKinds.has(k))hint=intent.target===null?'相手の対象手をタップ':'結果を確認して発動';
  else if(extraKinds.has(k)){
    hint=src===null?'① 自分の攻撃手をタップ':intent.target===null?'② 相手の手をタップ':'③ '+(k==='seal'?'封印する公開能力を選択':k==='predict'?'次の行動を予想（非公開）':k==='decoy'?'囮にする自分の手（公開）':'攻撃される自分の手を予想（非公開）');
    if(intent.target!==null)controls='<div class="plan-values">'+moves.filter(q=>pairMove(q,src,intent.target)).map(q=>{const v=parts(q)[2];return option(q,esc(k==='seal'?SKILL[v].name:k==='predict'?groupName[v]:handName(Number(v))));}).join('')+'</div>';
  }
  else if(pairKinds.has(k))hint=src===null?'① 自分の手をタップ':intent.target===null?'② 相手の手をタップ':'③ '+(k==='double'&&m?m.label:'結果を確認して発動');
  else if(k==='micro'){
    hint=src===null?'① 調整する自分の手をタップ':(src==='both'?'両手':handName(src))+'を調整 · 増減を選択';
    const both=moves.some(x=>parts(x)[0]==='both');
    controls='<div class="micro-targets"><button class="plan-option '+(src===0?'on':'')+'" data-plan-self="0" '+(!moves.some(x=>sourceMatch(x,0))?'disabled':'')+'>左手</button><button class="plan-option '+(src===1?'on':'')+'" data-plan-self="1" '+(!moves.some(x=>sourceMatch(x,1))?'disabled':'')+'>右手</button><button class="plan-option '+(src==='both'?'on':'')+'" id="bothHands" '+(!both?'disabled':'')+'>両手</button></div>';
    controls+='<div class="plan-values">'+[-1,1].map(d=>{const x=moves.find(q=>parts(q)[0]===String(src)&&Number(parts(q)[1])===d),label=d===1?'＋1 本':'−1 本';return x?option(x,label):'<button class="plan-option" disabled>'+label+'</button>';}).join('')+'</div>';
  }else if(splitKinds.has(k)||k==='master'){
    hint=splitKinds.has(k)?handName(src)+'の本数を選択（反対側は自動調整）':src===null?'① 変更する自分の手をタップ':handName(src)+'の本数を選択';
    controls='<div class="plan-values">'+[1,2,3,4].map(n=>{const x=moves.find(q=>splitKinds.has(k)?q.next.p[state.turn].h[src]===n:parts(q)[0]===String(src)&&Number(parts(q)[1])===n);return x?option(x,n+' 本'):'<button class="plan-option" disabled>'+n+' 本</button>';}).join('')+'</div>';
  }else hint=src===null?(k==='merge'?'まとめる先の手をタップ':'対象の自分の手をタップ'):'結果を確認して発動';
  const fee=m?.fee??moves[0]?.fee??0;
  const result=m?'<div class="plan-result"><span>自分 '+p.h.join('・')+' → <b>'+m.next.p[state.turn].h.join('・')+'</b></span><span>相手 '+state.p[1-state.turn].h.join('・')+' → <b>'+m.next.p[1-state.turn].h.join('・')+'</b></span><span>ストック '+p.stock+' → <b>'+m.next.p[state.turn].stock+'</b></span></div>':'<div class="plan-result pending">対象を選ぶと変更後の本数を表示します。</div>';
  return '<div class="planner"><div class="plan-heading"><strong>'+titleOf(k)+'</strong><span>消費 '+fee+'</span><button id="cancelPlan" aria-label="キャンセル">×</button></div><div class="plan-desc">'+esc(desc)+'</div><div class="plan-hint">'+hint+'</div>'+controls+result+'<button class="primary plan-confirm" id="confirmPlan" '+(!m?'disabled':'')+'>'+(m?.next.winner===1-state.turn?'自滅して実行':'発動する')+'</button></div>';
}
function fxBanner(){
  const f=battleFx,phase=f.phase;
  const title=phase==='turn'?(state.winner!==null?'対戦終了':nameOf(state.turn)+'のターン'):f.name;
  const sub=phase==='source'?f.label:phase==='impact'?f.label:phase==='result'?(f.killed?'撃破！':'本数・ストックを更新')+(f.predResult?' / '+SKILL[f.predResult.kind].name+(f.predResult.hit?' 的中':' 外れ'):''):state.winner!==null?nameOf(state.winner)+' 勝利':'ターン交代';
  return '<div class="fx-banner '+(SKILL[f.kind]?'special':'')+' phase-'+phase+'" role="status"><div class="fx-kicker">'+(phase==='turn'?'TURN':SKILL[f.kind]?'固有能力発動':nameOf(f.actor))+'</div><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small><div class="fx-steps">'+['source','impact','result','turn'].map((x,i)=>'<i class="'+(['source','impact','result','turn'].indexOf(phase)>=i?'on':'')+'"></i>').join('')+'</div></div>';
}
function renderBattle(){
  if(!state)return;screen='battle';const available=canAct()?Engine.legal(state):[];
  const bottom=mode==='online'?onlineSeat():mode==='local'?(battleFx?.actor??state.turn):0,top=1-bottom;
  const status=state.winner!==null?'対戦終了':privacy?'端末交代':canAct()?nameOf(state.turn)+'のターン':mode==='online'?(!netConnected?'接続待ち…':netSending?'送信中…':'相手のターン'):'CPU 思考中…',hint=chosenHand!==null?'相手の手をタップ（結果表示中）':canAct()?'自分の手をタップ':'';
  const middle=battleFx?fxBanner():intent?planner():'<div class="centerline"><button id="splitBtn" '+(!canAct()?'disabled':'')+' class="'+(available.some(m=>m.kind==='split')?'':'unavailable')+'">分配 '+(Engine.living(state.p[state.turn].h)===1?RULES.revive:RULES.split)+'</button><div class="turn-status"><strong>'+status+'</strong><small>'+hint+'</small></div><button id="mergeBtn" '+(!canAct()?'disabled':'')+' class="'+(available.some(m=>m.kind==='merge')?'':'unavailable')+'">合わせる '+RULES.merge+'</button></div>';
  app.innerHTML='<div class="match-wrap"><div class="match-top"><span>'+(mode==='online'?'オンライン':mode==='cpu'?'CPU対戦':'2人対戦')+' / '+(state.ply+(battleFx&&['result','turn'].includes(battleFx.phase)?0:1))+'手目</span><div class="match-tools"><button id="speedBtn" '+(busy?'disabled':'')+'>演出 '+(animationSpeed===1?'標準':'高速')+'</button>'+(mode==='online'?'<button id="resignMatch" '+(busy||!netConnected?'disabled':'')+'>降参</button>':'')+'<button id="quitMatch">← メニュー</button></div></div><div class="board">'+side(top,available,true)+'<div class="arena-middle">'+middle+'</div>'+side(bottom,available,false)+'</div><div class="eventbar"><span>'+esc(lastMessage)+'</span><button id="logBtn" '+(busy?'disabled':'')+'>対戦履歴</button></div><p class="hint">通常攻撃：自分の手 → 相手の手。能力：カードを選び、光った手・数字をタップ。</p></div>';
  $('quitMatch').onclick=()=>askLeave(mode==='online'?'online':'play');if($('resignMatch'))$('resignMatch').onclick=onlineResign;$('logBtn').onclick=()=>{if(!busy)showLog();};$('speedBtn').onclick=()=>{if(!busy){animationSpeed=animationSpeed===1?.35:1;renderBattle();}};
  if($('splitBtn'))$('splitBtn').onclick=()=>beginIntent('split');if($('mergeBtn'))$('mergeBtn').onclick=()=>beginIntent('merge');
  if($('cancelPlan'))$('cancelPlan').onclick=cancelIntent;if($('confirmPlan'))$('confirmPlan').onclick=confirmIntent;if($('bothHands'))$('bothHands').onclick=chooseBoth;
  app.querySelectorAll('[data-plan-value]').forEach(b=>b.onclick=()=>chooseValue(b.dataset.planValue));
  app.querySelectorAll('[data-plan-self]').forEach(b=>b.onclick=()=>planTap(state.turn,Number(b.dataset.planSelf)));
  app.querySelectorAll('[data-hand]').forEach(b=>b.onclick=()=>{if(!canAct())return;const [i,j]=b.dataset.hand.split(':').map(Number);if(intent){planTap(i,j);return;}if(i===state.turn&&state.p[i].h[j]&&state.p[i].handlock!==j){chosenHand=chosenHand===j?null:j;renderBattle();}else if(i!==state.turn&&chosenHand!==null){const m=available.find(m=>m.kind==='attack'&&m.meta.i===chosenHand&&m.meta.j===j);if(m)commit(m.id);}});
  app.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{if(busy||privacy)return;const [i,id]=b.dataset.card.split(':'),s=SKILL[id];if(canAct()&&Number(i)===state.turn&&!s.passive)beginIntent(id);else dialog(s.name,'<p>'+esc(s.desc)+'</p><p class="muted">'+(s.passive?'試合開始時から公開・常時発動':'消費 '+Engine.cost(state.p[Number(i)],id))+'</p>');});
}
function makeFx(m,old){
  const a=old.turn,b=1-a,k=m.kind,[x,y]=parts(m),all=i=>[i+':0',i+':1'];let sources=[],targets=[];
  if(k==='double'){sources=all(a);targets=all(b);}
  else if(enemyKinds.has(k)){sources=k==='infight'?[b+':'+(1-Number(x))]:[];targets=[b+':'+x];}
  else if(k==='attack'||pairKinds.has(k)){sources=[a+':'+x];targets=[b+':'+y];}
  else if(splitKinds.has(k)){sources=all(a).filter(key=>old.p[a].h[Number(key.at(-1))]>0);targets=all(a);}
  else if(k==='merge'){sources=all(a);targets=[a+':'+x];}
  else{sources=x==='both'?all(a):[a+':'+x];targets=[...sources];}
  return {actor:a,kind:k,name:titleOf(k),label:m.label,predResult:m.meta.predResult,old,phase:'source',sources,targets,killed:Engine.living(m.next.p[b].h)<Engine.living(old.p[b].h)};
}
const waitFx=ms=>animationSpeed===0?Promise.resolve():new Promise(r=>setTimeout(r,ms*animationSpeed));
async function commit(id,fromCpu=false){
  if(mode==='online')return submitOnline(id);
  if(!state||busy||privacy||state.winner!==null||(!fromCpu&&!canAct())||(fromCpu&&(mode!=='cpu'||state.turn!==1)))return;
  const m=Engine.legal(state).find(x=>x.id===id);if(!m)return;
  return animateMove(m,m.next);
}
async function animateMove(m,next){
  const old=state,me=old.turn;
  const e=epoch,valid=()=>e===epoch&&screen==='battle';
  busy=true;intent=null;chosenHand=null;closeModal();battleFx=makeFx(m,old);renderBattle();
  await waitFx(SKILL[m.kind]?560:270);if(!valid())return;
  battleFx.phase='impact';renderBattle();await waitFx(340);if(!valid())return;
  state=next;battleFx.phase='result';const delta=state.p[me].stock-old.p[me].stock,killed=battleFx.killed,kind=battleFx.name,pr=m.meta.predResult;
  const predictionText=pr?' / '+nameOf(1-me)+'の'+SKILL[pr.kind].name+' '+(pr.hit?'的中 +'+pr.reward:'外れ'):'';
  lastMessage=nameOf(me)+'｜'+kind+' '+m.label+(killed?'・撃破':'')+(delta?' / ストック '+(delta>0?'+':'')+delta:'')+predictionText;
  log.push({ply:state.ply,who:nameOf(me),text:kind+' '+m.label+predictionText,kill:killed,delta,board:state.p.map(p=>p.h.join('・')).join(' / ')});
  AI.note(seen,state);
  renderBattle();await waitFx(670);if(!valid())return;
  battleFx.phase='turn';renderBattle();await waitFx(420);if(!valid())return;
  busy=false;battleFx=null;privacy=mode==='local'&&state.winner===null;renderBattle();
  if(state.winner!==null){showResult();return;}
  if(privacy)passScreen();else if(mode!=='online')scheduleCpu();
}

function scheduleCpu(){if(mode!=='cpu'||!state||state.turn!==1||state.winner!==null)return;const e=epoch;cpuTimer=setTimeout(()=>{if(e!==epoch||!state||screen!=='battle')return;const m=AI.choose(state,level,seen);if(m)commit(m.id,true);},480);}
function passScreen(){dialog('端末を交代','<div class="privacy"><div class="mark"><i></i><i></i><i></i><i></i><i></i></div><h2>'+nameOf(state.turn)+'のターン</h2><p>相手の未公開能力を見ないように端末を渡してください。</p><button class="primary wide" id="readyPass">準備完了</button></div>',false);$('readyPass').onclick=()=>{privacy=false;closeModal();renderBattle();};}
function showResult(){const w=state.winner;dialog('対戦結果','<div class="result-large">'+(mode==='online'?(w===onlineSeat()?'勝利':'敗北'):mode==='cpu'?(w===0?'勝利':'敗北'):nameOf(w)+' 勝利')+'</div><p class="result-description">'+(mode==='online'&&netRoom?.endedBy==='resign'?'降参により決着':state.ply+'手で決着')+'</p><div class="dialog-actions"><button class="secondary" id="resultLog">対戦履歴</button><button class="secondary" id="resultHome">対戦メニュー</button></div><button class="primary wide" style="margin-top:9px" id="rematch">再戦する</button>',false);$('resultLog').onclick=showLog;$('resultHome').onclick=()=>leave(mode==='online'?'online':'play');$('rematch').onclick=()=>mode==='online'?onlineRematch():startMatch(matchKits,mode);}
function showLog(){dialog('対戦履歴','<div class="log-list">'+(log.length?log.slice().reverse().map(x=>'<div class="log-item"><b>'+x.ply+'手目 · '+esc(x.who)+'</b><div>'+esc(x.text)+(x.kill?'　撃破':'')+'</div><div class="muted">'+esc(x.board)+(x.delta?'　ストック '+(x.delta>0?'+':'')+x.delta:'')+'</div></div>').join(''):'<p>まだ行動していません。</p>')+'</div>'+(state?.winner!==null?'<button class="primary wide" style="margin-top:12px" id="backResult">結果へ戻る</button>':''));if($('backResult'))$('backResult').onclick=showResult;}
function ruleContent(){return '<ol class="rule-list"><li>両者1・1で開始。先攻ストック0、後攻1。相手の両手を0本にすれば勝利。</li><li>自分の生存手で相手の生存手を攻撃し、相手の本数に加える。5以上は5を引く。5なら0（撃破）。</li><li>通常の非撃破攻撃でストック+1→+2→+3。最大5。通常の撃破攻撃は−1（最低0）。</li><li>分配は合計を保ち、両手を1～4本にする。通常1消費、復活2消費。左右の入れ替えは可能。同じ配置は不可。自分の最初のターンは禁止。</li><li>合わせるは両手の合計を片手へ（1消費）。5なら自滅。分配と合わせるは連続で使えない。</li><li>通常の分配・合わせる・撃破・固有能力使用で連続攻撃数はリセット。ただし蓄撃・継続・対抗は例外。常時能力によって獲得量は変化する。固有能力は通常行動の代わりに使用し、特記のない限りストックを獲得・追加減少しない。</li><li>固有能力は3つ選択。アクティブ能力は初使用で相手に公開され、常時能力は試合開始から公開。秘匿予想は次の相手行動まで伏せる。奇襲・熟練・生贄は使用回数に応じて変化。</li><li>同一局面の繰り返しは制限なし。実対戦に手数上限はない。研究モードのみ集計用上限を設ける。</li></ol>';
}
function renderRules(){app.innerHTML='<div class="wrap rules-wrap"><div class="page-head"><button class="back-btn" id="rulesBack">← メニュー</button><h1>ルール</h1></div><section class="panel">'+ruleContent()+'</section></div>';$('rulesBack').onclick=()=>setScreen('menu');}
function showRules(){dialog('対戦ルール',ruleContent());}
let labA='current',labB='random',labN=100,labLevel='normal';
function renderLab(){
  navActive('lab');const opts='<option value="current">現在の編成</option><option value="random">毎試合ランダム</option>'+PRESETS.map((p,i)=>'<option value="'+i+'">'+p.name+'</option>').join('');
  app.innerHTML='<div class="wrap"><div class="page-head"><button class="back-btn" id="labBack">← メニュー</button><h1>対戦研究</h1><p>CPU同士で対戦し、編成やストック経済を比較できます。</p></div><div class="lab-layout"><section class="panel"><h2>対戦設定</h2><div class="lab-setup"><label class="field">編成 A<select id="labA">'+opts+'</select></label><label class="field">編成 B<select id="labB">'+opts+'</select></label><label class="field">探索<select id="labLevel"><option value="normal">標準・3手先（推奨）</option><option value="fast">高速・1手先</option></select></label><label class="field">試合数<select id="labN"><option value="40">40</option><option value="100">100</option><option value="300">300</option></select></label><button class="primary wide" id="labStart">自動対戦を開始</button><button class="secondary wide" id="labStop" disabled>中断</button><div class="lab-progress" id="labStatus">先攻を交互に変更・最大'+RULES.labLimit+'手で未決着として集計。</div></div></section><section class="panel"><h2>現在のルール</h2><table class="rules-table"><tr><td>ストック上限</td><td>'+RULES.cap+'</td></tr><tr><td>非撃破攻撃</td><td>+1 → +2 → +3</td></tr><tr><td>撃破時</td><td>−'+RULES.killPenalty+'</td></tr><tr><td>分配 / 復活 / 合わせる</td><td>'+RULES.split+' / '+RULES.revive+' / '+RULES.merge+'</td></tr><tr><td>固有能力数 / 持込数</td><td>'+SKILLS.length+' / 3</td></tr></table></section></div><section class="panel lab-results"><h2>集計結果</h2><div id="labOutput"><p class="muted small" style="margin-top:12px">自動対戦を開始すると結果が表示されます。</p></div></section></div>';
  $('labBack').onclick=()=>askLeave('menu');$('labA').value=labA;$('labB').value=labB;$('labN').value=labN;$('labLevel').value=labLevel;$('labLevel').onchange=e=>labLevel=e.target.value;$('labA').onchange=e=>labA=e.target.value;$('labB').onchange=e=>labB=e.target.value;$('labN').onchange=e=>labN=Number(e.target.value);$('labStart').onclick=runLab;$('labStop').onclick=()=>{labEpoch++;labRunning=false;setLabBusy(false);$('labStatus').textContent+='（中断）';};
}
function setLabBusy(b){if(!$('labStart'))return;$('labStart').disabled=b;$('labStop').disabled=!b;for(const id of ['labA','labB','labN','labLevel'])$(id).disabled=b;}
function getLabKit(v){return v==='current'?(selected.length===3?selected.slice():PRESETS[0].ids.slice()):v==='random'?AI.sampleKit():PRESETS[Number(v)].ids.slice();}
async function runLab(){
  labRunning=true;const id=++labEpoch,n=labN,counts=[0,0,0];let turns=0,firstWin=0;setLabBusy(true);
  for(let g=0;g<n;g++){
    if(id!==labEpoch||screen!=='lab')return;
    let s=Engine.start([getLabKit(labA),getLabKit(labB)],g%2),vis=new Map();
    for(let t=0;t<RULES.labLimit&&s.winner===null;t++){const m=AI.choose(s,labLevel,vis);s=m.next;AI.note(vis,s);}
    counts[s.winner===null?2:s.winner]++;if(s.winner===g%2)firstWin++;turns+=s.ply;
    if(g%2===0||g===n-1){const done=g+1,$out=$('labOutput');if(!$out)return;$('labStatus').textContent=done+' / '+n+' 試合';$out.innerHTML='<div class="result-grid">'+['編成 A 勝利','編成 B 勝利','未決着'].map((x,i)=>'<div class="metric"><strong>'+counts[i]+'</strong>'+x+'</div>').join('')+'</div><div class="bar">'+counts.map((x,i)=>'<i style="width:'+(x/done*100)+'%;background:'+['var(--mint)','var(--gold)','#718086'][i]+'"></i>').join('')+'</div><p class="small muted">平均 '+(turns/done).toFixed(1)+' 手　／　先攻勝率 '+(firstWin/done*100).toFixed(1)+'%（未決着込み）</p>';await new Promise(r=>setTimeout(r,0));}
  }
  if(id===labEpoch){labRunning=false;setLabBusy(false);$('labStatus').textContent+=' · 完了';}
}
$('homeBtn').onclick=()=>askLeave('menu');document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{if(b.dataset.nav!==screen){if(b.dataset.nav==='build')buildReturn='menu';askLeave(b.dataset.nav);}});
modal.onclick=e=>{if(e.target===modal&&modal.querySelector('[data-close]'))closeModal();};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.querySelector('[data-close]'))closeModal();});
setScreen('menu');
