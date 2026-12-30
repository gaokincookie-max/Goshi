/* 対戦準備と能力詳細で共有する表示。編成自体は規則に依存せず保存。 */
let cpuReg=Regulations.preset(),labReg=Regulations.preset();
function uiRegulation(){
  const where=screen==='deckEdit'?editor?.returnScreen:screen;
  if(where==='battle')return Regulations.normalize(state?.regulation);
  if(where==='cpu')return cpuReg;
  if(where==='local')return localSetup?.regulation||Regulations.preset();
  if(where==='lab')return labReg;
  if(where==='online'&&typeof netRoom!=='undefined'&&netRoom)return Room.regulation(netRoom);
  return Regulations.preset();
}
function regulationSummary(spec){
  spec=Regulations.normalize(spec);
  return '<div class="reg-summary"><span>撃破時 <b>'+(spec.killPenalty?'−1':'増減なし')+'</b></span><span>復活分配 <b>'+esc(Regulations.schedule(spec))+'</b></span><span>突破 <b>'+(spec.breakthrough?'ON（試験）':'OFF')+'</b></span></div>';
}
function regulationPanel(spec,editable=true){
  return '<section class="panel regulation-panel"><div class="section-head"><div><h2>レギュレーション</h2><strong class="reg-name">'+esc(Regulations.name(spec))+'</strong></div><button class="secondary" id="regSettings">'+(editable?'変更':'詳細')+'</button></div>'+regulationSummary(spec)+'</section>';
}
function bindRegulation(spec,apply=null){
  if($('regSettings'))$('regSettings').onclick=()=>showRegulationDialog(spec,apply);
}
function showRegulationDialog(spec,apply=null){
  let draft=Regulations.normalize(spec);
  if(!apply){dialog('レギュレーション詳細','<h3>'+esc(Regulations.name(draft))+'</h3>'+regulationSummary(draft)+'<p class="small muted">復活分配は片手から両手に戻す行動のみ数えます。突破は共通行動で、能力枠を使いません。</p>'+(draft.breakthrough?'<p>'+esc(Regulations.breakthroughDesc)+'</p>':'')+regulationChanges(draft));return;}
  function render(){
    const active=Regulations.baseId(draft);
    const choices=Object.entries(Regulations.PRESET).map(([id,p])=>'<button class="reg-preset '+(id===active?'on':'')+'" data-reg-preset="'+id+'" aria-pressed="'+(id===active)+'"><strong>'+esc(p.name)+'</strong><small>撃破 '+(p.killPenalty?'−1':'0')+' / 復活 '+(id==='standard'?'2 固定':id==='gradual'?'2・2・3・4・5・不可':'2・2・4・5・不可')+'</small></button>').join('');
    const fees=draft.reviveCosts.map((fee,i)=>'<label class="field">'+(i+1)+(i===5?'回目以降':'回目')+'<select data-reg-fee="'+i+'">'+[1,2,3,4,5,6].map(n=>'<option value="'+n+'" '+(n===fee?'selected':'')+'>'+Regulations.feeText(n)+'</option>').join('')+'</select></label>').join('');
    dialog('対戦レギュレーション','<div class="reg-presets">'+choices+'</div><details class="reg-custom" '+(active==='custom'?'open':'')+'><summary>カスタム設定</summary><label class="field">通常撃破攻撃のストック<select id="regPenalty"><option value="1" '+(draft.killPenalty===1?'selected':'')+'>−1（標準）</option><option value="0" '+(draft.killPenalty===0?'selected':'')+'>増減なし</option></select></label><label class="reg-label">復活分配コスト（各プレイヤー別）</label><div class="reg-fees">'+fees+'</div><p class="small muted">後の回が安くならないよう自動調整。不可＝必要6（上限5）。</p></details><label class="reg-toggle"><input type="checkbox" id="regBreak" '+(draft.breakthrough?'checked':'')+'><span><strong>突破（独立した試験ルール）</strong><small>'+esc(Regulations.breakthroughDesc)+'</small></span></label><div class="reg-current"><strong>'+esc(Regulations.name(draft))+'</strong>'+regulationSummary(draft)+regulationChanges(draft)+'</div><div class="dialog-actions"><button class="secondary" id="regCancel">戻る</button><button class="primary" id="regApply">適用する</button></div>');
    modal.querySelectorAll('[data-reg-preset]').forEach(b=>b.onclick=()=>{draft=Regulations.preset(b.dataset.regPreset,draft.breakthrough);render();});
    $('regPenalty').onchange=e=>{draft.killPenalty=Number(e.target.value);render();if(modal.querySelector?.('.reg-custom'))modal.querySelector('.reg-custom').open=true;};
    modal.querySelectorAll('[data-reg-fee]').forEach(b=>b.onchange=e=>{const i=Number(b.dataset.regFee),v=Number(e.target.value);draft.reviveCosts[i]=v;for(let j=i-1;j>=0;j--)draft.reviveCosts[j]=Math.min(draft.reviveCosts[j],v);for(let j=i+1;j<6;j++)draft.reviveCosts[j]=Math.max(draft.reviveCosts[j],v);render();if(modal.querySelector?.('.reg-custom'))modal.querySelector('.reg-custom').open=true;});
    $('regBreak').onchange=e=>{draft.breakthrough=e.target.checked;render();};
    $('regApply').onclick=()=>{closeModal();apply(Regulations.normalize(draft));};$('regCancel').onclick=closeModal;
  }
  render();
}
function regulationChanges(spec){
  const changed=Regulations.affected.filter(id=>Regulations.skill(id,spec).changed).map(id=>SKILL[id].name);
  return '<p class="small muted">'+(changed.length?'能力調整：'+changed.join('・'):'能力効果：標準と同じ')+'</p>';
}
function regulationContext(spec=uiRegulation()){
  return '<div class="reg-context"><span>表示中の効果</span><b>'+esc(Regulations.name(spec))+'</b></div>';
}
function abilityDetail(id,spec=uiRegulation()){
  const s=Regulations.skill(id,spec),base=SKILL[id];if(!s)return '';
  const alternate=Regulations.skill(id,Regulations.preset('gradual'));
  const changed=Regulations.affected.includes(id);
  return '<div class="ability-detail-head">'+icon(s)+'<span class="net-badge">'+esc(s.type)+'</span><span class="cost-badge">'+esc(costLabel(s))+'</span></div>'+regulationContext(spec)+'<h3>現在の効果・発動条件</h3><p class="ability-description">'+esc(s.desc)+'</p>'+(changed?'<div class="reg-compare"><h3>レギュレーション別の効果</h3>'+[[base,'標準'],[alternate,'攻撃促進・攻撃促進強']].map(([x,label])=>'<div class="reg-effect"><div class="section-head"><strong>'+label+'</strong><span class="cost-badge">'+esc(costLabel(x))+'</span></div><p>'+esc(x.desc)+'</p></div>').join('')+'<p class="small muted">カスタムでは撃破ペナルティなしの場合に攻撃促進効果を使用。放電は復活コスト逓増のみでも変更されます。突破だけでは固有能力は変わりません。</p></div>':'<p class="small muted">どのレギュレーションでも効果は共通です。</p>')+'<p class="muted small">'+(s.passive?'パッシブ：試合開始時から相手に公開され、行動権を消費しません。':'アクティブ：発動すると相手に公開され、1ターンを消費します。')+'</p>'+(id==='predict'?'<p class="notice">攻撃を伴う先読みなどの能力も「固有能力」扱いです。撃破攻撃には使用できません。突破は通常攻撃扱いです。</p>':'');
}
