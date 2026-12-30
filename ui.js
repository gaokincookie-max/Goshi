/* 画面、入力、ローカル対戦進行。エンジンへの入力は行動IDのみ。 */
const app=document.getElementById('app'),modal=document.getElementById('modal'),toastEl=document.getElementById('toast');
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
let screen='menu',selected=Decks.active().ids,level='normal',firstChoice='random',cpuChoice='random';
let intent=null,busy=false,battleFx=null,animationSpeed=1;
let state=null,mode='cpu',matchKits=null,log=[],chosenHand=null,privacy=false,epoch=0,seen=new Map(),cpuTimer=0,lastMessage='',labRunning=false,labEpoch=0;
function toast(msg){toastEl.textContent=msg;toastEl.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(()=>toastEl.hidden=true,2300);}
function navActive(n){document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===n));}
function closeModal(){modal.hidden=true;modal.innerHTML='';}
function dialog(title,body,closable=true){modal.innerHTML='<section class="dialog" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="dialog-header"><h2>'+esc(title)+'</h2>'+(closable?'<button data-close aria-label="閉じる">×</button>':'')+'</div>'+body+'</section>';modal.hidden=false;if(closable)modal.querySelector('[data-close]').onclick=closeModal;}
function icon(s){return '<span class="skill-icon">'+esc(s.icon)+'</span>';}
function setScreen(n){screen=n;document.body?.classList.toggle('in-battle',n==='battle');navActive(['cpu','local','online'].includes(n)?'play':n==='deckEdit'?'build':n);const render={menu:renderMenu,play:renderPlay,cpu:renderCpu,local:renderLocal,build:renderBuild,deckEdit:renderDeckEditor,book:renderBook,lab:renderLab,rules:renderRules,online:typeof renderOnline==='function'?renderOnline:null};render[n]?.();window.scrollTo(0,0);}
function leave(n='menu'){if(typeof onlineDisconnect==='function')onlineDisconnect();editor=null;localSetup=null;syncSelected();epoch++;clearTimeout(cpuTimer);privacy=false;busy=false;battleFx=null;intent=null;closeModal();state=null;labEpoch++;labRunning=false;setScreen(n);}
function askLeave(n){if(screen==='deckEdit'&&editor){discardEditor(()=>leave(n));return;}if(mode==='online'&&screen==='battle'&&state&&state.winner===null&&!busy){dialog('対戦から離れますか？','<p>同じブラウザから招待コードで再接続できます。降参する場合は戦闘画面の降参を選んでください。</p><div class="dialog-actions"><button class="secondary" id="stayOnline">戻る</button><button class="primary" id="exitOnline">離れる</button></div>');$('stayOnline').onclick=closeModal;$('exitOnline').onclick=()=>leave(n);return;}if(busy){toast('演出が終わるまでお待ちください');return;}if(screen==='battle'&&state&&state.winner===null){dialog('対戦を終了しますか？','<p>現在の対戦は中断されます。</p><div class="dialog-actions"><button class="secondary" data-close-inner>戻る</button><button class="primary" id="leaveYes">終了する</button></div>');$('leaveYes').onclick=()=>leave(n);modal.querySelector('[data-close-inner]').onclick=closeModal;}else if(screen==='lab'&&labRunning){dialog('研究を中断しますか？','<p>進行中の自動対戦を終了します。</p><div class="dialog-actions"><button class="secondary" id="continueLab">続ける</button><button class="primary" id="leaveYes">中断する</button></div>');$('continueLab').onclick=closeModal;$('leaveYes').onclick=()=>leave(n);}else leave(n);}
function startMatch(kits,m,forcedFirst=null,spec=Regulations.preset()){
  epoch++;clearTimeout(cpuTimer);mode=m;matchKits=kits.map(k=>k.slice());const f=forcedFirst??(firstChoice==='random'?Math.floor(Math.random()*2):Number(firstChoice));state=Engine.start(matchKits,f,Regulations.rules(spec));screen='battle';document.body?.classList.add('in-battle');navActive('');log=[];seen=AI.note(new Map(),state);chosenHand=null;intent=null;busy=false;battleFx=null;privacy=m==='local';lastMessage=(f===0?nameOf(0):nameOf(1))+' が先攻';closeModal();renderBattle();window.scrollTo(0,0);if(privacy)passScreen();else scheduleCpu();
}
const nameOf=i=>mode==='online'?(i===onlineSeat()?'あなた':'相手'):mode==='cpu'?(i===0?'あなた':'CPU'):(i===0?'プレイヤー1':'プレイヤー2');
const handName=j=>j===0?'左手':'右手';
const titleOf=k=>SKILL[k]?.name||({attack:'通常攻撃',breakthrough:'突破',split:'分配',merge:'合わせる'}[k]);
const canAct=()=>state&&state.winner===null&&!privacy&&!busy&&(mode==='online'?onlineCanAct():mode==='local'||state.turn===0);
const pairKinds=new Set(['breakthrough','power','charge','calm','ambush','recoil','revenge','rush','swap','give','double','reduce','mutual','echo','sealhand','decoy','seal','pressure','predict','read','erosion','counter']);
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
    const p=state.p[state.turn],r=Engine.ruleOf(state),fee=SKILL[k]?Engine.cost(p,k,r):k==='breakthrough'?r.breakCost:k==='merge'?r.merge:Engine.living(p.h)===1?Engine.reviveFee(p,r):r.split;
    const opponent=state.p[1-state.turn],noNonKill=!p.h.some(a=>a>0&&opponent.h.some(b=>b>0&&(a+b)%5!==0));
    const specific=(['predict','read','charge','decoy','pressure','sealhand','erosion','counter'].includes(k)&&noNonKill)?'撃破せずに攻撃できる手がありません。':k==='read'&&Engine.living(p.h)<2?'両手が生存している必要があります。':k==='sealhand'&&Engine.living(opponent.h)<2?'相手の両手が生存している必要があります。':k==='erosion'&&opponent.stock<4?'相手のストックが4以上のときに使用できます。':k==='charge'&&p.stock!==0?'ストック0のときに使用できます。':k==='discharge'&&r.dischargeHybrid&&Engine.living(p.h)===1&&p.stock!==4?'片手時はストック4でのみ使用できます。':k==='discharge'&&![3,4].includes(p.stock)?'ストックが3または4のときに使用できます。':k==='seal'&&!opponent.kit.some(id=>!SKILL[id].passive&&Engine.revealed(opponent,id))?'相手が公開済みのアクティブ能力を持っていません。':null;
    const why=k==='breakthrough'&&(!r.breakthrough||(state.dry||0)<r.breakAfter)?'撃破のない行動が12手続くと解禁されます。':k==='breakthrough'&&p.stock>=fee?'1～3本の手で+1して撃破できる相手の手が必要です。':p.block===k?'このターンは封印されています。':SKILL[k]?.passive?'常時発動する能力です。':p.stock<fee?'ストック不足（必要 '+fee+' / 現在 '+p.stock+'）':k==='split'||k==='carry'?(!p.turns?'自分の最初のターンは分配できません。':p.adjust?'分配・合わせるの連続使用はできません。':'分配できる組み合わせ・条件がありません。'):k==='merge'?(p.adjust?'分配・合わせるの連続使用はできません。':'両手が生存している必要があります。'):specific||'現在の手・使用回数・連続攻撃などの条件を満たしていません。';
    dialog(titleOf(k),'<p class="notice">'+esc(why)+'</p>'+(SKILL[k]?abilityDetail(k,state.regulation):'<p>'+esc(k==='breakthrough'?Regulations.breakthroughDesc:'両手の本数を調整します。')+'</p>'));return;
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
  const p=state.p[i],viewer=mode==='online'?onlineSeat():mode==='cpu'?0:(privacy||busy?-1:(state.winner!==null?-1:state.turn)),activeFx=battleFx?.actor===i&&battleFx.kind===id,known=i===viewer||Engine.revealed(p,id)||activeFx,s=Regulations.skill(id,state.regulation);
  if(!known)return '<div class="skill-card hidden-skill" aria-label="未公開能力"><span>?</span></div>';
  const isMine=i===viewer,ready=isMine&&available.some(m=>m.kind===id),fee=Engine.cost(p,id,Engine.ruleOf(state)),u=Engine.used(p,id),selectedCard=isMine&&intent?.kind===id,costText=activeFx?'発動中':s.passive?'常時発動':p.block===id?'封印中':id==='sacrifice'&&u?'使用済み':id==='discharge'?(Engine.ruleOf(state).dischargeHybrid&&Engine.living(p.h)===1?'全量 4':'全量 3～4'):'消費 '+fee+(id==='ambush'&&!u?' / 初回':'');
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
  const statuses=[Engine.ruleOf(state).escalating?'復活 '+(p.revives||0)+'回｜次回 '+Regulations.feeText(Engine.reviveFee(p,Engine.ruleOf(state))):'',p.tax?'重圧：能力コスト+1':'',p.block?'封印：'+SKILL[p.block].name:'',p.pred?(p.pred.kind==='decoy'||viewer===i?SKILL[p.pred.kind].name+'：'+(p.pred.type==='group'?groupName[p.pred.value]:handName(p.pred.value))+'を予想':SKILL[p.pred.kind].name+'：予想中'):''].filter(Boolean);
  const status=statuses.length?'<div class="effect-status">'+statuses.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>':'';
  return '<section class="side '+(isTop?'enemy':'own')+'">'+(isTop?head+cards+stock(i)+status+hands:hands+status+stock(i)+cards+head)+'</section>';
}
function planner(){
  const k=intent.kind,moves=planMoves(),p=state.p[state.turn],m=selectedMove(),src=intent.source;
  let hint='',controls='',desc=Regulations.skill(k,state.regulation)?.desc||(k==='breakthrough'?Regulations.breakthroughDesc:k==='split'?'合計を維持し、両手に振り分けます。':'両手の本数を指定した片手にまとめます。');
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
  return '<div class="planner"><div class="plan-heading"><strong>'+titleOf(k)+'</strong><span>消費 '+fee+'</span>'+(SKILL[k]?'<button id="planInfo" class="plan-info" aria-label="能力詳細">詳細</button>':'')+'<button id="cancelPlan" aria-label="キャンセル">×</button></div><div class="plan-desc">'+esc(desc)+'</div><div class="plan-hint">'+hint+'</div>'+controls+result+'<button class="primary plan-confirm" id="confirmPlan" '+(!m?'disabled':'')+'>'+(m?.next.winner===1-state.turn?'自滅して実行':'発動する')+'</button></div>';
}
function fxBanner(){
  const f=battleFx,phase=f.phase;
  const title=phase==='turn'?(state.winner!==null?'対戦終了':nameOf(state.turn)+'のターン'):f.name;
  const sub=phase==='source'?f.label:phase==='impact'?f.label:phase==='result'?(f.killed?'撃破！':'本数・ストックを更新')+(f.predResult?' / '+nameOf(1-f.actor)+'の'+SKILL[f.predResult.kind].name+(f.predResult.hit?' 的中':' 外れ'):''):state.winner!==null?nameOf(state.winner)+' 勝利':'ターン交代';
  return '<div class="fx-banner '+(SKILL[f.kind]||f.kind==='breakthrough'?'special':'')+' phase-'+phase+'" role="status"><div class="fx-kicker">'+(phase==='turn'?'TURN':SKILL[f.kind]?'固有能力発動':f.kind==='breakthrough'?'試験ルール発動':nameOf(f.actor))+'</div><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small><div class="fx-steps">'+['source','impact','result','turn'].map((x,i)=>'<i class="'+(['source','impact','result','turn'].indexOf(phase)>=i?'on':'')+'"></i>').join('')+'</div></div>';
}
function renderBattle(){
  if(!state)return;screen='battle';const available=canAct()?Engine.legal(state):[];
  const r=Engine.ruleOf(state),splitFee=Engine.living(state.p[state.turn].h)===1?Engine.reviveFee(state.p[state.turn],r):r.split;
  const bottom=mode==='online'?onlineSeat():mode==='local'?(battleFx?.actor??state.turn):0,top=1-bottom;
  const status=state.winner!==null?'対戦終了':privacy?'端末交代':canAct()?nameOf(state.turn)+'のターン':mode==='online'?(!netConnected?'接続待ち…':netSending?'送信中…':'相手のターン'):'CPU 思考中…',hint=chosenHand!==null?'相手の手をタップ（結果表示中）':canAct()?'自分の手をタップ':'';
  const middle=battleFx?fxBanner():intent?planner():'<div class="centerline"><button id="splitBtn" '+(!canAct()?'disabled':'')+' class="'+(available.some(m=>m.kind==='split')?'':'unavailable')+'">分配 '+Regulations.feeText(splitFee)+'</button><div class="turn-status"><strong>'+status+'</strong><small>'+hint+'</small></div><button id="mergeBtn" '+(!canAct()?'disabled':'')+' class="'+(available.some(m=>m.kind==='merge')?'':'unavailable')+'">合わせる '+RULES.merge+'</button></div>';
  const breakthrough=r.breakthrough&&!battleFx&&!intent?'<div class="break-row"><span>突破 <b>'+Math.min(state.dry||0,r.breakAfter)+' / '+r.breakAfter+'</b> 撃破なし</span><button class="secondary break-btn '+(available.some(m=>m.kind==='breakthrough')?'break-ready':'')+'" id="breakBtn" '+(!canAct()?'disabled':'')+'>'+(state.dry>=r.breakAfter?'突破 5':'未解禁')+'</button></div>':'';
  app.innerHTML='<div class="match-wrap"><div class="match-top"><span>'+(mode==='online'?'オンライン':mode==='cpu'?'CPU対戦':'2人対戦')+' / '+(state.ply+(battleFx&&['result','turn'].includes(battleFx.phase)?0:1))+'手目</span><div class="match-tools"><button id="speedBtn" '+(busy?'disabled':'')+'>演出 '+(animationSpeed===1?'標準':'高速')+'</button>'+(mode==='online'?'<button id="resignMatch" '+(busy||!netConnected?'disabled':'')+'>降参</button>':'')+'<button id="quitMatch">← メニュー</button></div></div><div class="battle-reg"><button id="battleReg" '+(busy||privacy?'disabled':'')+'>'+esc(Regulations.name(state.regulation))+' · 詳細</button></div><div class="board">'+side(top,available,true)+'<div class="arena-middle">'+middle+breakthrough+'</div>'+side(bottom,available,false)+'</div><div class="eventbar"><span>'+esc(lastMessage)+'</span><button id="logBtn" '+(busy?'disabled':'')+'>対戦履歴</button></div><p class="hint">通常攻撃：自分の手 → 相手の手。能力：カードを選び、光った手・数字をタップ。</p></div>';
  $('quitMatch').onclick=()=>askLeave(mode==='online'?'online':'play');if($('resignMatch'))$('resignMatch').onclick=onlineResign;$('logBtn').onclick=()=>{if(!busy)showLog();};$('speedBtn').onclick=()=>{if(!busy){animationSpeed=animationSpeed===1?.35:1;renderBattle();}};
  $('battleReg').onclick=()=>showRegulationDialog(state.regulation);if($('breakBtn'))$('breakBtn').onclick=()=>beginIntent('breakthrough');if($('planInfo'))$('planInfo').onclick=()=>showAbilityInfo(intent.kind);
  if($('splitBtn'))$('splitBtn').onclick=()=>beginIntent('split');if($('mergeBtn'))$('mergeBtn').onclick=()=>beginIntent('merge');
  if($('cancelPlan'))$('cancelPlan').onclick=cancelIntent;if($('confirmPlan'))$('confirmPlan').onclick=confirmIntent;if($('bothHands'))$('bothHands').onclick=chooseBoth;
  app.querySelectorAll('[data-plan-value]').forEach(b=>b.onclick=()=>chooseValue(b.dataset.planValue));
  app.querySelectorAll('[data-plan-self]').forEach(b=>b.onclick=()=>planTap(state.turn,Number(b.dataset.planSelf)));
  app.querySelectorAll('[data-hand]').forEach(b=>b.onclick=()=>{if(!canAct())return;const [i,j]=b.dataset.hand.split(':').map(Number);if(intent){planTap(i,j);return;}if(i===state.turn&&state.p[i].h[j]&&state.p[i].handlock!==j){chosenHand=chosenHand===j?null:j;renderBattle();}else if(i!==state.turn&&chosenHand!==null){const m=available.find(m=>m.kind==='attack'&&m.meta.i===chosenHand&&m.meta.j===j);if(m)commit(m.id);}});
  app.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{if(busy||privacy)return;const [i,id]=b.dataset.card.split(':'),s=Regulations.skill(id,state.regulation);if(canAct()&&Number(i)===state.turn&&!s.passive)beginIntent(id);else showAbilityInfo(id);});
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
function showResult(){const w=state.winner;dialog('対戦結果','<div class="result-large">'+(mode==='online'?(w===onlineSeat()?'勝利':'敗北'):mode==='cpu'?(w===0?'勝利':'敗北'):nameOf(w)+' 勝利')+'</div><p class="result-description">'+(mode==='online'&&netRoom?.endedBy==='resign'?'降参により決着':state.ply+'手で決着')+'</p><div class="dialog-actions"><button class="secondary" id="resultLog">対戦履歴</button><button class="secondary" id="resultHome">対戦メニュー</button></div><button class="primary wide" style="margin-top:9px" id="rematch">再戦する</button>',false);$('resultLog').onclick=showLog;$('resultHome').onclick=()=>leave(mode==='online'?'online':'play');$('rematch').onclick=()=>mode==='online'?onlineRematch():startMatch(matchKits,mode,null,state.regulation);}
function showLog(){dialog('対戦履歴','<div class="log-list">'+(log.length?log.slice().reverse().map(x=>'<div class="log-item"><b>'+x.ply+'手目 · '+esc(x.who)+'</b><div>'+esc(x.text)+(x.kill?'　撃破':'')+'</div><div class="muted">'+esc(x.board)+(x.delta?'　ストック '+(x.delta>0?'+':'')+x.delta:'')+'</div></div>').join(''):'<p>まだ行動していません。</p>')+'</div>'+(state?.winner!==null?'<button class="primary wide" style="margin-top:12px" id="backResult">結果へ戻る</button>':''));if($('backResult'))$('backResult').onclick=showResult;}
function ruleContent(){return '<p class="small muted">標準レギュレーション。対戦準備・オンラインロビー・研究で攻撃促進系やカスタムに変更でき、突破を独立して有効化できます。</p><ol class="rule-list"><li>両者1・1で開始。先攻ストック0、後攻1。相手の両手を0本にすれば勝利。</li><li>自分の生存手で相手の生存手を攻撃し、相手の本数に加える。5以上は5を引く。5なら0（撃破）。</li><li>通常の非撃破攻撃でストック+1→+2→+3。最大5。通常の撃破攻撃は−1（最低0）。</li><li>分配は合計を保ち、両手を1～4本にする。通常1消費、復活2消費。左右の入れ替えは可能。同じ配置は不可。自分の最初のターンは禁止。</li><li>合わせるは両手の合計を片手へ（1消費）。5なら自滅。分配と合わせるは連続で使えない。</li><li>通常の分配・合わせる・撃破・固有能力使用で連続攻撃数はリセット。ただし蓄撃・継続・対抗は例外。常時能力によって獲得量は変化する。固有能力は通常行動の代わりに使用し、特記のない限りストックを獲得・追加減少しない。</li><li>固有能力は3つ選択。アクティブ能力は初使用で相手に公開され、常時能力は試合開始から公開。秘匿予想は次の相手行動まで伏せる。奇襲・熟練・生贄は使用回数に応じて変化。</li><li>同一局面の繰り返しは制限なし。実対戦に手数上限はない。研究モードのみ集計用上限を設ける。</li></ol>';
}
function renderRules(){app.innerHTML='<div class="wrap rules-wrap"><div class="page-head"><button class="back-btn" id="rulesBack">← メニュー</button><h1>ルール</h1></div><section class="panel">'+ruleContent()+'</section></div>';$('rulesBack').onclick=()=>setScreen('menu');}
function showRules(){dialog('対戦ルール',ruleContent());}
let labA='current',labB='random',labN=100,labLevel='normal';
function renderLab(){
  navActive('lab');if(labA.startsWith('saved:')&&!Decks.get(labA.slice(6)))labA='current';if(labB.startsWith('saved:')&&!Decks.get(labB.slice(6)))labB='random';const r=Regulations.rules(labReg),opts='<option value="current">現在の編成</option><option value="random">毎試合ランダム</option>'+PRESETS.map((p,i)=>'<option value="'+i+'">'+esc(p.name)+'</option>').join('')+Decks.list().map(d=>'<option value="saved:'+d.id+'">'+esc(d.name)+'</option>').join('');
  app.innerHTML='<div class="wrap"><div class="page-head"><button class="back-btn" id="labBack">← メニュー</button><h1>対戦研究</h1><p>CPU同士で対戦し、編成やストック経済を比較できます。</p></div>'+regulationPanel(labReg,!labRunning)+'<div class="lab-layout"><section class="panel"><h2>対戦設定</h2><div class="lab-setup"><label class="field">編成 A<select id="labA">'+opts+'</select></label><label class="field">編成 B<select id="labB">'+opts+'</select></label><label class="field">探索<select id="labLevel"><option value="normal">標準・3手先（推奨）</option><option value="fast">高速・1手先</option></select></label><label class="field">試合数<select id="labN"><option value="40">40</option><option value="100">100</option><option value="300">300</option></select></label><button class="primary wide" id="labStart">自動対戦を開始</button><button class="secondary wide" id="labStop" disabled>中断</button><div class="lab-progress" id="labStatus">先攻を交互に変更・最大'+RULES.labLimit+'手で未決着として集計。</div></div></section><section class="panel"><h2>現在のルール</h2><table class="rules-table"><tr><td>ストック上限</td><td>'+RULES.cap+'</td></tr><tr><td>非撃破攻撃</td><td>+1 → +2 → +3</td></tr><tr><td>撃破時</td><td>'+(r.killPenalty?'−1':'増減なし')+'</td></tr><tr><td>分配 / 復活 / 合わせる</td><td>'+r.split+' / '+esc(Regulations.schedule(labReg))+' / '+r.merge+'</td></tr><tr><td>固有能力数 / 持込数</td><td>'+SKILLS.length+' / 3</td></tr></table></section></div><section class="panel lab-results"><h2>集計結果</h2><div id="labOutput"><p class="muted small" style="margin-top:12px">自動対戦を開始すると結果が表示されます。</p></div></section></div>';
  bindRegulation(labReg,s=>{if(!labRunning){labReg=s;renderLab();}});
  $('labBack').onclick=()=>askLeave('menu');$('labA').value=labA;$('labB').value=labB;$('labN').value=labN;$('labLevel').value=labLevel;$('labLevel').onchange=e=>labLevel=e.target.value;$('labA').onchange=e=>labA=e.target.value;$('labB').onchange=e=>labB=e.target.value;$('labN').onchange=e=>labN=Number(e.target.value);$('labStart').onclick=runLab;$('labStop').onclick=()=>{labEpoch++;labRunning=false;setLabBusy(false);$('labStatus').textContent+='（中断）';};
}
function setLabBusy(b){if(!$('labStart'))return;$('labStart').disabled=b;$('labStop').disabled=!b;for(const id of ['labA','labB','labN','labLevel','regSettings'])$(id).disabled=b;}
function getLabKit(v){return v==='current'?activeKit():v==='random'?AI.sampleKit():v.startsWith('saved:')?(Decks.get(v.slice(6))?.ids||activeKit()):PRESETS[Number(v)].ids.slice();}
async function runLab(){
  labRunning=true;const id=++labEpoch,n=labN,spec=Regulations.normalize(labReg),r=Regulations.rules(spec),counts=[0,0,0];let turns=0,firstWin=0,long=0,revives=0,breaks=0;setLabBusy(true);
  for(let g=0;g<n;g++){
    if(id!==labEpoch||screen!=='lab')return;
    let s=Engine.start([getLabKit(labA),getLabKit(labB)],g%2,r),vis=new Map();
    for(let t=0;t<RULES.labLimit&&s.winner===null;t++){const m=AI.choose(s,labLevel,vis);if(m.kind==='breakthrough')breaks++;if(['split','carry'].includes(m.kind)&&Engine.living(s.p[s.turn].h)===1)revives++;s=m.next;AI.note(vis,s);}
    counts[s.winner===null?2:s.winner]++;if(s.winner===g%2)firstWin++;turns+=s.ply;if(s.ply>=60)long++;
    if(g%2===0||g===n-1){const done=g+1,$out=$('labOutput');if(!$out)return;$('labStatus').textContent=done+' / '+n+' 試合';$out.innerHTML='<p class="small muted">'+esc(Regulations.name(spec))+'</p><div class="result-grid">'+['編成 A 勝利','編成 B 勝利','未決着'].map((x,i)=>'<div class="metric"><strong>'+counts[i]+'</strong>'+x+'</div>').join('')+'</div><div class="bar">'+counts.map((x,i)=>'<i style="width:'+(x/done*100)+'%;background:'+['var(--mint)','var(--gold)','#718086'][i]+'"></i>').join('')+'</div><p class="small muted">平均 '+(turns/done).toFixed(1)+' 手　／　先攻勝率 '+(firstWin/done*100).toFixed(1)+'%（未決着込み）</p><p class="small muted">60手以上 '+(long/done*100).toFixed(1)+'% · 復活分配 '+(revives/done).toFixed(1)+'回/試合'+(spec.breakthrough?' · 突破 '+breaks+'回（合計）':'')+'</p>';await new Promise(r=>setTimeout(r,0));}
  }
  if(id===labEpoch){labRunning=false;setLabBusy(false);$('labStatus').textContent+=' · 完了';}
}
$('homeBtn').onclick=()=>askLeave('menu');document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{if(b.dataset.nav!==screen)askLeave(b.dataset.nav);});
modal.onclick=e=>{if(e.target===modal&&modal.querySelector('[data-close]'))closeModal();};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.querySelector('[data-close]'))closeModal();});
setScreen('menu');
