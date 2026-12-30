/* メニュー、保存編成、図鑑、対戦準備。戦闘処理は ui.js に分離。 */
const ABILITY_TYPES=['全て','攻撃','調整','資源','奇策','妨害','読み合い','常時'];
const ABILITY_SHORT={
 micro:'生存手を±1本調整',flip:'手の本数を反転',swap:'相手と手の本数を交換',give:'自分から相手へ1本移す',double:'両手で同時攻撃',power:'攻撃値を+1',
 charge:'ストック0から資源獲得',calm:'撃破時の消費ペナルティを回避',carry:'分配後も連続攻撃を維持',ambush:'3本を2本として攻撃',sacrifice:'片手を犠牲に資源獲得',recoil:'強い攻撃と引き換えに自分を減らす',revenge:'被撃破後の反撃',master:'任意の本数に変更',rush:'連続攻撃から強打',
 reduce:'減算で攻撃',infight:'相手の両手を使って攻撃',discharge:'ストック全量で攻撃',mutual:'双方の片手を撃破',echo:'攻撃を受ける前の本数で反撃',
 sealhand:'相手の片手の通常攻撃を封じる',decoy:'攻撃される手を公開指定',seal:'攻撃し相手の能力を封印',pressure:'相手の能力消費を+1',predict:'次の行動の種類を予想',read:'攻撃される自分の手を予想',erosion:'相手のストックを減らす',counter:'相手の能力使用後に資源獲得',
 accel:'低ストック時の攻撃を支援',alternate:'左右の使い分けで資源獲得',even:'両手同数で資源獲得',laststand:'片手時の攻撃系能力を軽減',revivegain:'低ストック時の被撃破を支援'
};
let editor=null,localSetup=null,bookFilter='全て';
const kitEqual=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
const costLabel=s=>s.passive?'常時':s.dynamic||'消費 '+s.cost;
const activeKit=()=>Decks.active().ids;
function syncSelected(){selected=activeKit();}
function storageToast(message){toast(message+(Decks.persisted()?'':'（端末への保存に失敗：このページ内のみ有効）'));}
function pageHead(title,backText,backId){return '<div class="page-head"><button class="back-btn" id="'+backId+'">← '+esc(backText)+'</button><h1>'+esc(title)+'</h1></div>';}
function tile(id,symbol,title,desc,primary=false){return '<button class="menu-tile '+(primary?'play-tile':'')+'" id="'+id+'"><span class="menu-symbol" aria-hidden="true">'+symbol+'</span><span><strong>'+esc(title)+'</strong><small>'+esc(desc)+'</small></span><span class="menu-arrow" aria-hidden="true">→</span></button>';}
function deckSummary(kit=selected){
  return '<div class="deck-preview">'+Array.from({length:3},(_,i)=>{
    const x=Regulations.skill(kit[i],uiRegulation());
    return x?'<div class="preview-card">'+icon(x)+'<div><strong>'+x.name+'</strong><small>'+esc(costLabel(x))+'</small></div></div>':'<div class="preview-card empty">未選択</div>';
  }).join('')+'</div>';
}
function renderMenu(){
  const d=Decks.active();
  app.innerHTML='<div class="wrap menu-wrap"><section class="menu-hero"><div class="hero-symbol"><span class="mark"><i></i><i></i><i></i><i></i><i></i></span></div><div><h1>五指戦</h1><p>3つの能力を選び、相手の両手を撃破せよ。</p></div></section><div class="menu-grid">'+
    tile('menuPlay','⚔','対戦','CPU・2人・オンライン',true)+tile('menuBuild','◇','編成','保存済み編成の作成・編集')+
    tile('menuBook','▤','能力図鑑','全'+SKILLS.length+'能力の詳細')+tile('menuLab','⌁','研究','CPU同士の対戦と集計')+
    '</div><section class="panel menu-deck"><div class="section-head"><div><h2>使用中の編成</h2><p class="muted small deck-name">'+esc(d.name)+'</p></div><button class="secondary" id="menuEdit">変更</button></div>'+deckSummary(d.ids)+'</section><div class="menu-help"><button class="back-btn" id="menuRules">ルール・遊び方 →</button></div></div>';
  $('menuPlay').onclick=()=>setScreen('play');$('menuBuild').onclick=$('menuEdit').onclick=()=>setScreen('build');
  $('menuBook').onclick=()=>{bookFilter='全て';setScreen('book');};$('menuLab').onclick=()=>setScreen('lab');$('menuRules').onclick=()=>setScreen('rules');
}
function renderPlay(){
  app.innerHTML='<div class="wrap play-wrap">'+pageHead('対戦モード','メニュー','playBack')+'<div class="mode-list">'+
    tile('cpuBtn','⚔','CPU対戦','AIを相手に対戦・練習する',true)+tile('localBtn','Ⅱ','ローカル2人対戦','1台の端末を交代で使う')+tile('onlineBtn','◎','オンライン対戦','招待コードで別端末と対戦する')+'</div></div>';
  $('playBack').onclick=()=>setScreen('menu');$('cpuBtn').onclick=()=>setScreen('cpu');
  $('localBtn').onclick=()=>{localSetup={stage:0,first:'random',regulation:Regulations.preset(),kits:[activeKit(),PRESETS[1].ids.slice()],names:[Decks.active().name,PRESETS[1].name]};setScreen('local');};
  $('onlineBtn').onclick=()=>setScreen('online');
}
function kitPanel(title,name,ids,buttonId){
  return '<section class="panel play-deck"><div class="section-head"><div><h2>'+esc(title)+'</h2><p class="muted small deck-name">'+esc(name)+'</p></div><button class="secondary" id="'+buttonId+'">編成選択</button></div>'+deckSummary(ids)+'</section>';
}
function renderCpu(){
  const d=Decks.active();
  app.innerHTML='<div class="wrap play-wrap">'+pageHead('CPU対戦','対戦モード','cpuBack')+regulationPanel(cpuReg)+kitPanel('使用する編成',d.name,d.ids,'playEdit')+
    '<section class="panel single-setup"><h2>対戦設定</h2><div class="settings"><label class="field">先攻<select id="firstSelect"><option value="random">ランダム</option><option value="0">自分</option><option value="1">相手</option></select></label><label class="field">難易度<select id="difficulty"><option value="fast">かんたん</option><option value="normal">標準</option><option value="hard">上級</option></select></label><label class="field">相手編成<select id="cpuSelect"><option value="random">ランダム・非公開</option>'+PRESETS.map((p,i)=>'<option value="'+i+'">'+esc(p.name)+'</option>').join('')+Decks.list().map(d=>'<option value="saved:'+d.id+'">'+esc(d.name)+'</option>').join('')+'</select></label></div><button class="primary wide" id="startCpu">対戦開始</button></section></div>';
  bindRegulation(cpuReg,s=>{cpuReg=s;renderCpu();});
  $('cpuBack').onclick=()=>setScreen('play');$('playEdit').onclick=()=>showDeckPicker({returnScreen:'cpu',apply:deck=>{Decks.select(deck.id);syncSelected();}});
  $('firstSelect').value=firstChoice;$('firstSelect').onchange=e=>firstChoice=e.target.value;
  $('difficulty').value=level;$('difficulty').onchange=e=>level=e.target.value;
  if(cpuChoice.startsWith('saved:')&&!Decks.get(cpuChoice.slice(6)))cpuChoice='random';
  $('cpuSelect').value=cpuChoice;$('cpuSelect').onchange=e=>cpuChoice=e.target.value;
  $('startCpu').onclick=()=>{const opp=cpuChoice==='random'?AI.sampleKit():cpuChoice.startsWith('saved:')?(Decks.get(cpuChoice.slice(6))?.ids||AI.sampleKit()):PRESETS[Number(cpuChoice)].ids.slice();startMatch([activeKit(),opp],'cpu',null,cpuReg);};
}
function renderLocal(){
  if(!localSetup){setScreen('play');return;}
  const i=localSetup.stage,opts=['<option value="random">ランダム</option>','<option value="0">プレイヤー1</option>','<option value="1">プレイヤー2</option>'].join('');
  app.innerHTML='<div class="wrap play-wrap">'+pageHead('ローカル2人対戦','対戦モード','localBack')+'<div class="setup-steps"><span class="'+(!i?'current':'')+'">1　プレイヤー1</span><span class="'+(i?'current':'')+'">2　プレイヤー2</span></div>'+
    regulationPanel(localSetup.regulation,!i)+kitPanel('プレイヤー'+(i+1)+'の編成',localSetup.names[i],localSetup.kits[i],'localEdit')+
    '<section class="panel single-setup">'+(!i?'<label class="field">先攻<select id="localFirstSelect">'+opts+'</select></label>':'<p class="muted small">プレイヤー1の編成は表示されません。</p>')+
    '<button class="primary wide" id="localNext">'+(!i?'プレイヤー2へ交代':'対戦開始')+'</button></section></div>';
  bindRegulation(localSetup.regulation,i?null:s=>{localSetup.regulation=s;renderLocal();});
  $('localBack').onclick=()=>{localSetup=null;setScreen('play');};
  $('localEdit').onclick=()=>showDeckPicker({returnScreen:'local',privatePick:true,apply:d=>{if(localSetup){localSetup.kits[i]=d.ids.slice();localSetup.names[i]=d.name;}}});
  if(!i){$('localFirstSelect').value=localSetup.first;$('localFirstSelect').onchange=e=>localSetup.first=e.target.value;}
  $('localNext').onclick=()=>{
    if(i){const kits=localSetup.kits.map(k=>k.slice()),f=localSetup.first==='random'?Math.floor(Math.random()*2):Number(localSetup.first);const spec=localSetup.regulation;localSetup=null;startMatch(kits,'local',f,spec);return;}
    // The next player sees neither the first player's selected kit nor its saved-deck status.
    app.innerHTML='';dialog('プレイヤー2に交代','<div class="privacy"><h2>端末を渡してください</h2><p>プレイヤー1の編成は非公開です。</p><button class="primary wide" id="nextBuild">準備完了</button></div>',false);
    $('nextBuild').onclick=()=>{closeModal();if(localSetup){localSetup.stage=1;renderLocal();}};
  };
}
function showDeckPicker({returnScreen,apply,privatePick=false,allowPreset=false}){
  const selection={returnScreen,apply,privatePick,allowPreset};
  const cards=Decks.list().map(d=>'<article class="picker-deck"><button class="pick-main" data-pick-deck="'+d.id+'"><strong>'+esc(d.name)+'</strong>'+deckSummary(d.ids)+'</button><button class="secondary small pick-edit" data-pick-edit="'+d.id+'">編集</button></article>').join('');
  const presets=allowPreset||privatePick?'<div class="picker-presets"><h3>おすすめ編成</h3>'+PRESETS.map((d,i)=>'<button class="secondary" data-pick-preset="'+i+'">'+esc(d.name)+'</button>').join('')+'</div>':'';
  dialog('使用する編成を選択',regulationContext()+'<div class="picker-list">'+cards+'</div><button class="secondary wide picker-add" id="pickNew">＋ 新しい編成</button>'+presets);
  const choose=d=>{if(!d)return;closeModal();selection.apply(d);setScreen(returnScreen);};
  modal.querySelectorAll('[data-pick-deck]').forEach(b=>b.onclick=()=>choose(Decks.get(b.dataset.pickDeck)));
  modal.querySelectorAll('[data-pick-edit]').forEach(b=>b.onclick=()=>{closeModal();openDeckEditor(b.dataset.pickEdit,returnScreen,apply);});
  modal.querySelectorAll('[data-pick-preset]').forEach(b=>b.onclick=()=>{const p=PRESETS[Number(b.dataset.pickPreset)];choose({name:p.name,ids:p.ids.slice()});});
  $('pickNew').onclick=()=>{closeModal();openDeckEditor(null,returnScreen,apply);};
}
function renderBuild(){
  const active=Decks.active(),list=Decks.list();
  app.innerHTML='<div class="wrap decks-wrap">'+pageHead('マイ編成','メニュー','buildBack')+'<div class="deck-list-toolbar"><span class="muted small">'+list.length+'編成 · この端末に保存</span><button class="primary" id="newDeck">＋ 新しい編成</button></div><div class="saved-deck-list">'+list.map(d=>
    '<article class="panel saved-deck '+(d.id===active.id?'active-deck':'')+'"><div class="section-head"><h2 class="deck-title">'+esc(d.name)+'</h2>'+(d.id===active.id?'<span class="net-badge ok">使用中</span>':'')+'</div>'+deckSummary(d.ids)+
    '<div class="deck-actions"><button class="primary" data-use-deck="'+d.id+'" '+(d.id===active.id?'disabled':'')+'>'+(d.id===active.id?'使用中':'使用する')+'</button><button class="secondary" data-edit-deck="'+d.id+'">編集</button><button class="secondary" data-more-deck="'+d.id+'" aria-label="'+esc(d.name)+'の管理">⋯</button></div></article>').join('')+'</div></div>';
  $('buildBack').onclick=()=>setScreen('menu');$('newDeck').onclick=()=>openDeckEditor(null,'build');
  app.querySelectorAll('[data-use-deck]').forEach(b=>b.onclick=()=>{if(Decks.select(b.dataset.useDeck)){syncSelected();storageToast('使用する編成を変更しました');renderBuild();}});
  app.querySelectorAll('[data-edit-deck]').forEach(b=>b.onclick=()=>openDeckEditor(b.dataset.editDeck,'build'));
  app.querySelectorAll('[data-more-deck]').forEach(b=>b.onclick=()=>manageDeck(b.dataset.moreDeck));
}
function manageDeck(id){
  const d=Decks.get(id);if(!d)return;
  dialog(d.name,'<label class="field">編成名<input id="renameDeck" maxlength="32" value="'+esc(d.name)+'"></label><div class="deck-manage-actions"><button class="primary wide" id="renameSave">名前を保存</button><button class="secondary wide" id="duplicateDeck">編成を複製</button><button class="secondary wide danger-action" id="deleteDeck" '+(Decks.list().length<=1?'disabled':'')+'>編成を削除</button></div>');
  $('renameSave').onclick=()=>{const name=$('renameDeck').value;if(Decks.save(id,name,d.ids)){syncSelected();closeModal();storageToast('名前を保存しました');renderBuild();}};
  $('duplicateDeck').onclick=()=>{if(Decks.duplicate(id)){closeModal();storageToast('編成を複製しました');renderBuild();}};
  $('deleteDeck').onclick=()=>{
    if(Decks.list().length<=1)return;
    dialog('編成を削除しますか？','<p>'+esc(d.name)+' を削除します。</p><div class="dialog-actions"><button class="secondary" id="cancelDeleteDeck">戻る</button><button class="primary" id="confirmDeleteDeck">削除する</button></div>');
    $('cancelDeleteDeck').onclick=()=>manageDeck(id);$('confirmDeleteDeck').onclick=()=>{if(Decks.remove(id)){syncSelected();closeModal();storageToast('編成を削除しました');renderBuild();}};
  };
}
function openDeckEditor(id,returnScreen='build',apply=null){
  const d=id?Decks.get(id):null;if(id&&!d)return;
  const slots=d?d.ids.slice():[null,null,null],name=d?.name||Decks.nextName();
  editor={id:d?.id||null,name,slots,slot:d?null:0,filter:'全て',returnScreen,apply,original:JSON.stringify([name,slots])};
  setScreen('deckEdit');
}
function editorDirty(){return !!editor&&JSON.stringify([editor.name,editor.slots])!==editor.original;}
function finishDeckEditor(saveChanges){
  if(!editor)return;
  const e=editor;
  if(saveChanges){
    if(!Decks.valid(e.slots))return;
    const d=Decks.save(e.id,e.name,e.slots);if(!d)return;
    syncSelected();e.apply?.(d);syncSelected();storageToast('編成を保存しました');
  }
  editor=null;closeModal();setScreen(e.returnScreen);
}
function discardEditor(onDiscard){
  if(!editorDirty()){onDiscard();return;}
  dialog('編集を破棄しますか？','<p>保存していない変更は失われます。</p><div class="dialog-actions"><button class="secondary" id="keepEditing">編集を続ける</button><button class="primary" id="discardEditing">破棄する</button></div>');
  $('keepEditing').onclick=closeModal;$('discardEditing').onclick=()=>{closeModal();onDiscard();};
}
function filterBar(current){return '<div class="filters compact-filters">'+ABILITY_TYPES.map(t=>'<button class="filter '+(t===current?'on':'')+'" data-filter="'+t+'" aria-pressed="'+(t===current)+'">'+t+'</button>').join('')+'</div>';}
function abilityList(current,editing){
  return '<div class="ability-list">'+SKILLS.filter(s=>current==='全て'||s.type===current).map(base=>{
    const s=Regulations.skill(base.id,uiRegulation());
    const slot=editing?editor.slots.indexOf(s.id):-1;
    return '<article class="ability-row '+(slot>=0?'in-kit':'')+'" data-type="'+s.type+'"><button class="ability-main" '+(editing?'data-skill':'data-book-info')+'="'+s.id+'" '+(editing?'aria-pressed="'+(slot>=0)+'"':'')+'>'+icon(s)+'<span class="ability-text"><strong>'+s.name+(s.changed?'<span class="reg-changed">変更</span>':'')+(slot>=0?'<span class="ability-in-kit"> ✓ 枠'+(slot+1)+'</span>':'')+'</strong><small>'+esc(s.short||ABILITY_SHORT[s.id]||s.type)+'</small></span><span class="cost-badge">'+esc(costLabel(s))+'</span></button>'+'<button class="ability-info" data-info="'+s.id+'" aria-label="'+s.name+'の詳細">詳細</button>'+'</article>';
  }).join('')+'</div>';
}
function showAbilityInfo(id){
  if(!SKILL[id])return;
  dialog(SKILL[id].name,abilityDetail(id));
}
function renderBook(){
  app.innerHTML='<div class="wrap decks-wrap">'+pageHead('能力図鑑','メニュー','bookBack')+regulationContext()+'<div class="section-head"><h2>能力一覧</h2><span class="count">'+SKILLS.length+'種</span></div>'+filterBar(bookFilter)+abilityList(bookFilter,false)+'</div>';
  $('bookBack').onclick=()=>setScreen('menu');
  app.querySelectorAll('[data-book-info]').forEach(b=>b.onclick=()=>showAbilityInfo(b.dataset.bookInfo));
  app.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{bookFilter=b.dataset.filter;renderBook();});
  app.querySelectorAll('[data-info]').forEach(b=>b.onclick=()=>showAbilityInfo(b.dataset.info));
}
function renderDeckEditor(){
  if(!editor){setScreen('build');return;}
  const e=editor,filled=e.slots.filter(Boolean).length;
  const slots=e.slots.map((id,i)=>{
    const s=id?Regulations.skill(id,uiRegulation()):null;
    return '<div class="edit-slot '+(e.slot===i?'edit-slot-target':'')+'"><button class="edit-slot-main" data-edit-slot="'+i+'" aria-pressed="'+(e.slot===i)+'">'+(s?icon(s)+'<strong>'+s.name+'</strong><small>'+esc(costLabel(s))+'</small>':'<span class="empty-slot-plus">＋</span><strong>未選択</strong><small>枠 '+(i+1)+'</small>')+'</button>'+(s?'<button class="edit-slot-remove" data-remove-slot="'+i+'" aria-label="'+s.name+'を外す">×</button>':'')+'</div>';
  }).join('');
  app.innerHTML='<div class="wrap decks-wrap editor-wrap">'+pageHead(e.id?'編成編集':'新しい編成','戻る','editorBack')+regulationContext()+
    '<label class="field editor-name">編成名<input id="editorName" maxlength="32" value="'+esc(e.name)+'" placeholder="編成名"></label><section class="panel editor-selection"><div class="section-head"><h2>選択中の能力</h2><span class="count">'+filled+' / 3</span></div><div class="edit-slots">'+slots+'</div><div class="editor-tools"><p id="slotHint" class="muted small">'+(e.slot===null?'変更したい枠をタップ':(e.slot+1)+'枠目に入れる能力を選択')+'</p><button class="filter" id="editorPresets">おすすめ</button><button class="filter" id="clearKit">全解除</button></div></section>'+
    '<section class="editor-catalog"><div class="section-head"><h2>能力一覧</h2><span class="count">'+SKILLS.length+'種</span></div>'+filterBar(e.filter)+abilityList(e.filter,true)+'</section><div class="build-footer"><div><strong>'+filled+' / 3</strong><small>'+(filled===3?'編成を保存できます':'異なる能力を3つ選択')+'</small></div><button class="primary" id="finishBuild" '+(!Decks.valid(e.slots)?'disabled':'')+'>保存する</button></div></div>';
  $('editorName').oninput=ev=>{e.name=ev.target.value;};
  $('editorBack').onclick=()=>discardEditor(()=>finishDeckEditor(false));
  $('clearKit').onclick=()=>{e.slots=[null,null,null];e.slot=0;renderDeckEditor();};
  $('finishBuild').onclick=()=>finishDeckEditor(true);
  $('editorPresets').onclick=()=>{dialog('おすすめ編成','<div class="preset-picker">'+PRESETS.map((p,i)=>'<button class="secondary preset-choice" data-editor-preset="'+i+'"><strong>'+esc(p.name)+'</strong><small>'+esc(p.desc)+'</small>'+deckSummary(p.ids)+'</button>').join('')+'</div>');modal.querySelectorAll('[data-editor-preset]').forEach(b=>b.onclick=()=>{e.slots=PRESETS[Number(b.dataset.editorPreset)].ids.slice();e.slot=null;closeModal();renderDeckEditor();});};
  app.querySelectorAll('[data-edit-slot]').forEach(b=>b.onclick=()=>{e.slot=Number(b.dataset.editSlot);renderDeckEditor();});
  app.querySelectorAll('[data-remove-slot]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.removeSlot);e.slots[i]=null;e.slot=i;renderDeckEditor();});
  app.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{e.filter=b.dataset.filter;renderDeckEditor();});
  app.querySelectorAll('[data-info]').forEach(b=>b.onclick=()=>showAbilityInfo(b.dataset.info));
  app.querySelectorAll('[data-skill]').forEach(b=>b.onclick=()=>{
    const id=b.dataset.skill,existing=e.slots.indexOf(id);
    if(existing>=0){e.slot=existing;renderDeckEditor();return;}
    if(e.slot===null){toast('先に入れ替える編成枠を選択してください');return;}
    e.slots[e.slot]=id;const empty=e.slots.indexOf(null);e.slot=empty<0?null:empty;renderDeckEditor();
  });
}
