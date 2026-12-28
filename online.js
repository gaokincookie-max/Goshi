/* Online lobby and match synchronization. UI uses the existing engine/animation. */
let net=null,netTransport=null,netConnected=false,netSending=false,netRequest=0,netRound=0,netAppliedRev=-1,netDraining=false,netQueue=[],netUnwatch=null,netUnconnect=null,netPending=false,netRoom=null,netKit=null,netBackend='firebase',netEdit=false,netFilter='全て';
const onlineSeat=()=>net&&netRoom?Room.seat(netRoom,netTransport.uid):-1;
const onlineCanAct=()=>!!(net&&netConnected&&!netSending&&!netDraining&&state?.turn===onlineSeat());
function onlineConfig(){
  try{const saved=JSON.parse(localStorage.getItem('goshi-firebase-config-v1')||'null');if(OnlineTransport.configured(saved))return saved;}catch{}
  return GOSHI_FIREBASE_CONFIG;
}
function onlineDisconnect(){
  netRequest++;netUnwatch?.();netUnconnect?.();netUnwatch=netUnconnect=null;
  netTransport?.close?.();netTransport=null;net=null;netRoom=null;netKit=null;netConnected=false;netSending=false;netPending=false;netQueue=[];netDraining=false;netAppliedRev=-1;netRound=0;netEdit=false;
}
function onlineError(e){
  const denied=/permission.denied/i.test(String(e?.code||'')+' '+String(e?.message||''));
  const message=denied?'Firebase のアクセスが拒否されました。ルールと匿名認証を確認してください。':(e?.message||'通信に失敗しました。');
  toast(message);const status=$('netStatus');if(status){status.textContent=message;status.setAttribute?.('role','alert');}
}
function joinProblem(r,uid){
  if(!r)return 'ルームが見つかりません。両端末のバージョンと招待コードを確認してください。';
  if(r.v!==Room.VERSION)return 'ゲームのバージョンが異なります。';
  if(Room.seat(r,uid)>=0)return '';
  if(r.guest)return 'このルームは満員です。ホストに新しいルームを作成してもらってください。';
  if(r.status!=='lobby')return 'このルームは対戦中または終了済みです。新しいルームに参加してください。';
  return '';
}
function renderOnline(){
  if(net&&netRoom){renderRoom();return;}
  const ready=OnlineTransport.configured(onlineConfig());
  let last='';try{last=localStorage.getItem('goshi-last-room-v030-'+netBackend)||'';}catch{}
  app.innerHTML='<div class="wrap online-wrap"><div class="page-head"><button class="back-btn" id="onlineBack">← 対戦</button><h1>オンライン対戦</h1></div><div class="panel online-setup"><div class="section-head"><h2>接続方法</h2><span class="net-badge '+(ready?'ok':'')+'">'+(ready?'Firebase 設定済み':'Firebase 未設定')+'</span></div><div class="online-mode"><button id="firebaseMode" class="'+(netBackend==='firebase'?'chosen':'')+'">オンライン</button><button id="localMode" class="'+(netBackend==='local'?'chosen':'')+'">2タブ通信テスト</button></div><p class="muted small">'+(netBackend==='firebase'?'別端末と対戦します。Firebase 設定が必要です。':'同じブラウザ・同じURLの別タブだけで動作します。別端末では接続できません。')+'</p>'+(netBackend==='firebase'?'<button class="secondary" id="netConfig">Firebase 接続設定</button>':'')+'</div><section class="panel online-setup"><h2>ルーム作成・参加</h2><button class="primary wide" id="createRoom" '+(netPending||netBackend==='firebase'&&!ready?'disabled':'')+'>ルームを作成</button><label class="field">招待コード<input id="roomCode" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="8文字のコード" value="'+esc(last)+'"></label><button class="secondary wide" id="joinRoom" '+(netPending||netBackend==='firebase'&&!ready?'disabled':'')+'>参加 / 再接続</button><p class="small muted" id="netStatus">'+(netPending?'接続中…':'両端末で v0.3.0 と同じ接続方法を確認してください。')+'</p></section></div>';
  $('onlineBack').onclick=()=>leave('play');
  $('firebaseMode').onclick=()=>{if(!netPending){netBackend='firebase';renderOnline();}};
  $('localMode').onclick=()=>{if(!netPending){netBackend='local';renderOnline();}};
  if($('netConfig'))$('netConfig').onclick=showNetConfig;
  $('createRoom').onclick=()=>connectRoom(true);
  $('joinRoom').onclick=()=>connectRoom(false,$('roomCode').value);
}
function showNetConfig(){
  dialog('Firebase 接続設定','<p>Firebase のウェブアプリ設定（JSON形式）を入力します。管理者鍵は入力しないでください。</p><textarea id="configJson" class="config-json" spellcheck="false">'+esc(JSON.stringify(onlineConfig(),null,2))+'</textarea><div class="dialog-actions"><button class="secondary" id="clearConfig">設定を初期化</button><button class="primary" id="saveConfig">保存</button></div>');
  $('clearConfig').onclick=()=>{localStorage.removeItem('goshi-firebase-config-v1');closeModal();renderOnline();};
  $('saveConfig').onclick=()=>{try{const c=JSON.parse($('configJson').value);if(!OnlineTransport.configured(c))throw Error('apiKey・projectId・databaseURL・appId が必要です');localStorage.setItem('goshi-firebase-config-v1',JSON.stringify(c));closeModal();renderOnline();}catch(e){toast(e.message);}};
}
function roomCode(){
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',a=new Uint8Array(8);crypto.getRandomValues(a);return Array.from(a,x=>alphabet[x%alphabet.length]).join('');
}
async function connectRoom(create,code=''){
  if(netPending)return;
  code=code.trim().toUpperCase();
  if(!create&&!/^[A-Z2-9]{8}$/.test(code)){toast('招待コードを8文字入力してください');return;}
  if(create&&!Room.validKit(selected)){toast('能力を3つ選択してください');return;}
  const ticket=++netRequest;netPending=true;renderOnline();
  let t;
  try{
    t=netBackend==='local'?OnlineTransport.local():await OnlineTransport.firebase(onlineConfig());
    if(ticket!==netRequest||screen!=='online'){t.close?.();return;}
    let result;
    if(create){
      for(let tries=0;tries<5;tries++){code=roomCode();result=await t.change(code,r=>r?undefined:Room.create(t.uid,selected));if(result.committed)break;}
    }else{
      const prior=await t.read(code);
      const problem=joinProblem(prior,t.uid);if(problem)throw Error(problem);
      if(Room.seat(prior,t.uid)>=0)result={committed:true,room:prior};
      else result=await t.change(code,r=>Room.seat(r,t.uid)>=0?undefined:Room.join(r,t.uid));
    }
    if(ticket!==netRequest||screen!=='online'){t.close?.();return;}
    if(!result?.committed||!result.room||Room.seat(result.room,t.uid)<0){
      if(create)throw Error('ルームの作成に失敗しました。再度お試しください。');
      // Read again for a meaningful diagnosis; an aborted transaction is not proof of a full room.
      const current=await t.read(code);
      const problem=joinProblem(current,t.uid);
      if(problem)throw Error(problem);
      if(Room.seat(current,t.uid)>=0)result={committed:true,room:current};
      else throw Error('空席はありますが、参加情報の同期に失敗しました。再度参加してください。');
    }
    if(ticket!==netRequest||screen!=='online'){t.close?.();return;}
    netTransport=t;net={code,backend:netBackend};netPending=false;netConnected=false;netEdit=false;netFilter='全て';netRoom=result.room;netAppliedRev=-1;netRound=0;netQueue=[];netKit=Room.kit(result.room,Room.seat(result.room,t.uid));if(!Room.validKit(netKit))netKit=selected.slice();
    try{localStorage.setItem('goshi-last-room-v030-'+netBackend,code);}catch{}
    netUnconnect=t.connection(v=>{if(ticket!==netRequest)return;netConnected=v;if(screen==='online')renderRoom();else if(screen==='battle'&&!busy&&!netDraining)renderBattle();});
    netUnwatch=t.watch(code,r=>{if(ticket===netRequest)receiveRoom(r);},e=>{if(ticket===netRequest)onlineError(e);});
    receiveRoom(result.room);
  }catch(e){if(ticket===netRequest){netPending=false;t?.close?.();renderOnline();if(!create&&$('roomCode'))$('roomCode').value=code;onlineError(e);}}
}
function renderRoom(){
  if(!net||!netRoom)return;
  const i=onlineSeat(),r=netRoom;if(i<0)return;
  if(r.status!=='lobby')return;
  const myReady=i===0?r.hostReady:r.guestReady;
  if(myReady){netKit=Room.kit(r,i);netEdit=false;}
  app.innerHTML='<div class="wrap online-wrap"><div class="page-head"><button class="back-btn" id="roomBack">← オンラインメニュー</button><h1>対戦ロビー</h1></div><section class="panel online-setup"><div class="section-head"><h2>招待コード</h2><span class="net-badge '+(netConnected?'ok':'')+'">'+(netConnected?'接続中':'再接続待ち')+'</span></div><div class="room-code">'+esc(net.code)+'</div><button class="secondary wide" id="copyRoom">コードをコピー</button><p class="small muted">'+(net.backend==='local'?'2タブ通信テスト':'友達にコードを共有してください。')+'</p></section><section class="panel online-setup"><h2>参加者 '+(r.guest?'2':'1')+' / 2</h2>'+[0,1].map(j=>'<div class="room-player"><div><strong>'+(j===i?'あなた':j===0?'ホスト':'ゲスト')+'</strong><small>'+(j===0?'プレイヤー1':'プレイヤー2')+'</small></div><span class="net-badge '+((j===0?r.hostReady:r.guestReady)?'ok':'')+'">'+(j===1&&!r.guest?'参加待ち':(j===0?r.hostReady:r.guestReady)?'準備完了':'編成中')+'</span></div>').join('')+'</section><section class="panel online-setup"><h2>自分の編成</h2>'+deckSummary(netKit)+'<button class="secondary wide" id="editOnlineKit" '+(myReady||netSending?'disabled':'')+'>'+(netEdit?'編成一覧を閉じる':'編成を変更')+'</button>'+(netEdit?'<div class="filters online-filters">'+['全て','攻撃','調整','資源','奇策','妨害','読み合い','常時'].map(t=>'<button class="filter '+(netFilter===t?'on':'')+'" data-net-filter="'+t+'">'+t+'</button>').join('')+'</div>':'')+'<div class="online-kit-grid" '+(!netEdit?'hidden':'')+'>'+SKILLS.filter(s=>netFilter==='全て'||s.type===netFilter||netKit.includes(s.id)).map(s=>'<button class="online-kit-option '+(netKit.includes(s.id)?'chosen':'')+'" data-online-skill="'+s.id+'" '+(myReady||netSending?'disabled':'')+'>'+icon(s)+'<span><strong>'+s.name+(s.passive?' · 常時':' · '+(s.dynamic||'消費 '+s.cost))+'</strong><small>'+esc(s.desc)+'</small></span></button>').join('')+'</div><p class="small muted">能力を3つ選びます。相手の編成は試合開始まで表示されません。常時能力のみ開始時に公開。</p><button class="primary wide" id="roomReady" '+(!netConnected||netSending||!r.guest||!Room.validKit(netKit)?'disabled':'')+'>'+(myReady?'準備を取り消す':'準備完了')+'</button></section></div>';
  $('roomBack').onclick=()=>leave('online');
  $('copyRoom').onclick=async()=>{try{await navigator.clipboard.writeText(net.code);toast('招待コードをコピーしました');}catch{toast('招待コード：'+net.code);}};
  app.querySelectorAll('[data-net-filter]').forEach(b=>b.onclick=()=>{netFilter=b.dataset.netFilter;renderRoom();});
  app.querySelectorAll('[data-online-skill]').forEach(b=>b.onclick=()=>{if(myReady||netSending)return;const id=b.dataset.onlineSkill;if(netKit.includes(id))netKit=netKit.filter(x=>x!==id);else if(netKit.length<3)netKit=[...netKit,id];else{toast('能力を1つ外してから選択してください');return;}renderRoom();});
  $('editOnlineKit').onclick=()=>{if(!myReady&&!netSending){netEdit=!netEdit;renderRoom();}};
  $('roomReady').onclick=()=>{const k=netKit.slice(),first=Math.random()<.5?0:1,uid=netTransport.uid;netChange(r=>Room.ready(r,uid,k,!myReady,first));};
}
async function netChange(fn){
  if(!net||!netConnected||netSending)return;
  const ticket=netRequest,t=netTransport,code=net.code;netSending=true;
  if(screen==='online')renderRoom();else if(screen==='battle'&&!busy){intent=null;chosenHand=null;renderBattle();}
  try{
    const result=await t.change(code,fn);
    if(ticket!==netRequest)return;
    if(!result.committed){toast('状態が更新されました。もう一度操作してください。');}
    if(result.room)receiveRoom(result.room);
  }catch(e){if(ticket===netRequest)onlineError(e);}
  finally{if(ticket===netRequest){netSending=false;if(screen==='online')renderRoom();else if(screen==='battle'&&!busy&&!netDraining)renderBattle();}}
}
function submitOnline(id){
  if(!canAct())return;
  const round=netRound,ply=state.ply,uid=netTransport.uid;
  return netChange(r=>Room.action(r,uid,round,ply,id));
}
function onlineResign(){
  if(!net||!netConnected||netSending||busy||state.winner!==null)return;
  dialog('降参しますか？','<p>この対戦は相手の勝利になります。</p><div class="dialog-actions"><button class="secondary" id="noResign">戻る</button><button class="primary" id="yesResign">降参する</button></div>');
  $('noResign').onclick=closeModal;$('yesResign').onclick=()=>{closeModal();const uid=netTransport.uid,round=netRound;netChange(r=>Room.resign(r,uid,round));};
}
function onlineRematch(){
  const uid=netTransport.uid,round=netRound;return netChange(r=>Room.rematch(r,uid,round));
}
function receiveRoom(r){
  if(!net)return;
  if(!r||Room.seat(r,netTransport.uid)<0){toast('ルームが終了しました');leave('online');return;}
  if(r.rev<=netAppliedRev||netQueue.some(x=>x.rev===r.rev))return;
  netQueue.push(r);netQueue.sort((a,b)=>a.rev-b.rev);drainRoom();
}
async function drainRoom(){
  if(netDraining||!net)return;
  netDraining=true;
  const ticket=netRequest;
  try{
    while(netQueue.length&&ticket===netRequest){
      const r=netQueue.shift();if(r.rev<=netAppliedRev)continue;
      netAppliedRev=r.rev;netRoom=r;
      if(r.status==='lobby'){
        if(screen!=='online'){epoch++;busy=false;state=null;battleFx=null;intent=null;closeModal();setScreen('online');}
        const k=Room.kit(r,onlineSeat());if(!Room.validKit(netKit)&&Room.validKit(k))netKit=k;
        renderRoom();continue;
      }
      const next=Room.game(r);if(!next)continue;
      if(mode!=='online'||screen!=='battle'||netRound!==r.round||!state){
        epoch++;clearTimeout(cpuTimer);mode='online';netRound=r.round;state=next;log=[];seen=new Map();busy=false;privacy=false;intent=null;chosenHand=null;battleFx=null;screen='battle';document.body?.classList.add('in-battle');navActive('');closeModal();lastMessage=next.ply?'対戦に再接続しました':nameOf(next.turn)+' が先攻';renderBattle();window.scrollTo(0,0);
        if(next.winner!==null)showResult();continue;
      }
      if(next.ply===state.ply+1&&r.last){
        const event=JSON.parse(r.last),m=Engine.legal(state).find(a=>a.id===event.id);
        if(m&&event.actor===state.turn&&event.ply===next.ply&&JSON.stringify(m.next)===JSON.stringify(next)){
          await animateMove(m,next);continue;
        }
      }
      // Reconnect / missed events / surrender: authoritative snapshot supersedes local state.
      if(next.ply!==state.ply||next.winner!==state.winner){
        state=next;intent=null;chosenHand=null;busy=false;battleFx=null;closeModal();
        lastMessage=r.endedBy==='resign'?nameOf(1-next.winner)+' が降参':'盤面を再同期しました';renderBattle();if(state.winner!==null)showResult();
      }
    }
  }catch(e){onlineError(e);}
  finally{if(ticket===netRequest){netDraining=false;if(screen==='battle'&&!busy)renderBattle();else if(screen==='online')renderRoom();}}
}
