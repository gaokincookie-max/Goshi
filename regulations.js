/* 規則の唯一の定義。保存・通信するのは数値と突破の可否のみ。 */
const Regulations=(()=>{
  const PRESET={
    standard:{name:'標準',killPenalty:1,reviveCosts:[2,2,2,2,2,2]},
    gradual:{name:'攻撃促進',killPenalty:0,reviveCosts:[2,2,3,4,5,6]},
    sharp:{name:'攻撃促進・強',killPenalty:0,reviveCosts:[2,2,4,5,6,6]}
  };
  const valid=s=>!!s&&[0,1].includes(s.killPenalty)&&typeof s.breakthrough==='boolean'&&Array.isArray(s.reviveCosts)&&s.reviveCosts.length===6&&s.reviveCosts.every((x,i)=>Number.isInteger(x)&&x>=1&&x<=6&&(!i||x>=s.reviveCosts[i-1]));
  const preset=(id='standard',breakthrough=false)=>{const p=PRESET[id]||PRESET.standard;return {killPenalty:p.killPenalty,reviveCosts:p.reviveCosts.slice(),breakthrough:!!breakthrough};};
  const normalize=s=>valid(s)?{killPenalty:s.killPenalty,reviveCosts:s.reviveCosts.slice(),breakthrough:s.breakthrough}:preset();
  const signature=s=>JSON.stringify(normalize(s));
  const baseId=s=>Object.keys(PRESET).find(k=>{const p=preset(k,!!s?.breakthrough);return signature(p)===signature(s);})||'custom';
  const name=s=>{s=normalize(s);return (PRESET[baseId(s)]?.name||'カスタム')+(s.breakthrough?' ＋ 突破':'');};
  const rules=s=>{s=normalize(s);const aggressive=s.killPenalty===0,escalating=s.reviveCosts.some(x=>x!==s.reviveCosts[0]);return {...RULES,regulation:s,killPenalty:s.killPenalty,reviveCosts:s.reviveCosts,escalating,calmGain:aggressive,calmCap:aggressive?4:3,reduceCost:aggressive?5:4,recoilCost:aggressive?5:4,laststandRebate:aggressive,dischargeHybrid:aggressive||escalating,breakthrough:s.breakthrough,breakAfter:12,breakCost:5};};
  const feeText=n=>n>RULES.cap?'不可':String(n);
  const schedule=s=>{const a=normalize(s).reviveCosts;return a.every(x=>x===a[0])?feeText(a[0])+'（固定）':a.map(feeText).join(' → ')+'（6回目以降固定）';};
  const affected=['calm','reduce','recoil','discharge','laststand'];
  function skill(id,s){
    const base=SKILL[id];if(!base)return;
    const r=rules(s);
    if(id==='calm'&&r.calmGain)return {...base,changed:true,desc:'非撃破攻撃が2回以上続き、ストック1～4の場合、撃破攻撃でストック+1。連続数はリセット。',short:'連続攻撃後、撃破でストック+1'};
    if(id==='reduce'&&r.calmGain)return {...base,changed:true,cost:r.reduceCost};
    if(id==='recoil'&&r.calmGain)return {...base,changed:true,cost:r.recoilCost};
    if(id==='discharge'&&r.dischargeHybrid)return {...base,changed:true,dynamic:'両手3～4 / 片手4',desc:'両手生存時はストック3または4、片手時は4のみ。全量消費し、相手の生存手にその数を加える。',short:'両手3～4 / 片手4で全量攻撃'};
    if(id==='laststand'&&r.laststandRebate)return {...base,changed:true,desc:'発動前に自分が片手のみで、本体消費2以上の攻撃系固有能力を正規コストで発動した後、ストック+1。放電・無料・本体消費1は対象外（重圧の増分は判定に含めない）。',short:'片手時、攻撃系能力発動後に+1'};
    return base;
  }
  const breakthroughDesc='直近12手の間、相手の手を撃破する行動がなければ解禁。ストック5を使い、1～3本の手を一時的に+1して攻撃（撃破できる対象のみ）。通常攻撃扱い。撃破で蓄積リセット。';
  return {PRESET,valid,preset,normalize,signature,baseId,name,rules,feeText,schedule,skill,affected,breakthroughDesc};
})();
