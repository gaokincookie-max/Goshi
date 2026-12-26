/* 調整値・能力定義：数値の変更はここから。 */
const RULES = {
  cap: 5, firstStock: 0, secondStock: 1, gain: [1,2,3],
  killPenalty: 1, split: 1, revive: 2, merge: 1,
  labLimit: 160
};
const SKILLS = [
  {id:'micro', name:'微調整', icon:'±', type:'調整', cost:2, desc:'生存している片手、または両手を同じ方向に1本増減する。0本・5本にはできない。'},
  {id:'flip', name:'反転', icon:'↺', type:'調整', cost:2, desc:'自分の生存している手を1↔4、2↔3に変える。'},
  {id:'swap', name:'交換', icon:'⇄', type:'調整', cost:3, desc:'自分と相手の生存している手の本数を交換する。'},
  {id:'give', name:'譲渡', icon:'→', type:'攻撃', cost:3, desc:'自分の2本以上の手から相手の生存手へ1本移す。相手が5本になれば撃破。'},
  {id:'double', name:'双撃', icon:'Ⅱ', type:'攻撃', cost:3, desc:'自分の両手で、相手の両手にそれぞれ1回ずつ攻撃する。双方に両手が必要。'},
  {id:'power', name:'強打', icon:'＋', type:'攻撃', cost:5, desc:'1～3本の手で、本数を一時的に+1して攻撃する。'},
  {id:'charge', name:'蓄撃', icon:'✦', type:'資源', cost:0, desc:'ストック0のとき、1本の手による非撃破攻撃で通常より1多くストックを得る。'},
  {id:'calm', name:'残心', icon:'◇', type:'資源', cost:0, desc:'非撃破攻撃が2回以上続き、ストック1～3の場合、撃破攻撃でストックが減らない。'},
  {id:'carry', name:'継続', icon:'∞', type:'資源', cost:1, dynamic:'分配+1', desc:'分配コストに1を追加し、連続非撃破攻撃数を維持する。復活分配にも使用可能。'},
  {id:'ambush', name:'奇襲', icon:'⌁', type:'奇策', cost:5, dynamic:'0→5', desc:'3本の手を2本分として攻撃する。初回無料、2回目以降5消費。'},
  {id:'sacrifice', name:'生贄', icon:'×', type:'奇策', cost:0, dynamic:'0 / 1回', desc:'両手が生存しているとき、自分の片手を撃破してストック4を得る。1試合1回。'},
  {id:'recoil', name:'反動', icon:'↯', type:'攻撃', cost:4, desc:'2～3本の手を一時的に+1して攻撃し、その後、自分の使用した手を1本減らす。'},
  {id:'revenge', name:'報復', icon:'↶', type:'奇策', cost:2, desc:'直前の相手ターンに片手を撃破された場合、残った2～4本の手を一時的に−1して攻撃する。'},
  {id:'master', name:'熟練', icon:'△', type:'奇策', cost:3, dynamic:'3→2→1', desc:'自分の生存手を任意の1～4本に変更。使用ごとにコストが1減り、最低1となる。'},
  {id:'rush', name:'猛攻', icon:'⚡', type:'攻撃', cost:4, desc:'連続非撃破攻撃が2回以上のとき、1～3本の手を一時的に+1して攻撃する。'}
];
const SKILL = Object.fromEntries(SKILLS.map(s=>[s.id,s]));
const PRESETS = [
  {name:'基本戦術', ids:['micro','swap','power'], desc:'調整から一撃を狙う'},
  {name:'奇襲戦術', ids:['ambush','recoil','rush'], desc:'攻撃値を読みづらくする'},
  {name:'資源戦術', ids:['charge','calm','carry'], desc:'ストック獲得と維持'},
  {name:'逆転戦術', ids:['sacrifice','revenge','master'], desc:'片手からの逆転を狙う'},
  {name:'技巧戦術', ids:['flip','give','double'], desc:'手の配置を大胆に操作'}
];
