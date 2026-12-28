/* 調整値・能力定義：数値の変更はここから。 */
const GAME_VERSION = '0.3.0';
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
  {id:'rush', name:'猛攻', icon:'⚡', type:'攻撃', cost:4, desc:'連続非撃破攻撃が2回以上のとき、1～3本の手を一時的に+1して攻撃する。'},
  {id:'reduce',name:'減算',icon:'−',type:'攻撃',cost:4,desc:'相手の手から自分の攻撃手の本数を引く（負数は5を足す）。同数なら撃破。'},
  {id:'infight',name:'内紛',icon:'↔',type:'攻撃',cost:5,desc:'相手の両手が生存中、相手の片手にもう片方の本数を加える。'},
  {id:'discharge',name:'放電',icon:'ϟ',type:'攻撃',cost:3,dynamic:'全量3～4',desc:'ストックが3または4のとき、全量を消費して相手の手にその数を加える。'},
  {id:'mutual',name:'相討ち',icon:'✕',type:'攻撃',cost:3,desc:'双方の両手が生存中、自分と相手の手を1つずつ選んで同時に撃破する。'},
  {id:'echo',name:'残像',icon:'◌',type:'攻撃',cost:2,desc:'直前の相手の通常攻撃で生存した手を、その攻撃を受ける前の本数として攻撃に使う。'},
  {id:'sealhand',name:'封手',icon:'⊘',type:'妨害',cost:2,desc:'両手生存の相手に非撃破攻撃。命中した手は次の相手ターンの通常攻撃に使えない。'},
  {id:'decoy',name:'囮',icon:'◎',type:'読み合い',cost:1,desc:'非撃破攻撃し、自分の生存手1つを公開指定。次の相手行動でその手が攻撃対象ならストック+2。'},
  {id:'seal',name:'封印',icon:'▣',type:'妨害',cost:3,desc:'攻撃（撃破可能）し、公開済みの相手のアクティブ能力1つを次の相手ターンだけ使用不可にする。'},
  {id:'pressure',name:'重圧',icon:'↑',type:'妨害',cost:1,desc:'非撃破攻撃。相手が次ターンにアクティブ能力を使う場合、その消費を+1する。'},
  {id:'predict',name:'先読み',icon:'？',type:'読み合い',cost:0,desc:'非撃破攻撃し、次の相手行動（通常攻撃・分配/合わせる・固有能力）を非公開で予想。正解ならストック+3。継続は分配扱い。'},
  {id:'read',name:'読破',icon:'眼',type:'読み合い',cost:0,desc:'自分の両手が生存中、非撃破攻撃し、次に攻撃される自分の手を非公開で予想。正解ならストック+2。'},
  {id:'erosion',name:'侵食',icon:'↓',type:'妨害',cost:2,desc:'相手ストック4以上のとき、非撃破攻撃して相手のストックを1減らす。'},
  {id:'counter',name:'対抗',icon:'↩',type:'資源',cost:0,desc:'相手が直前に固有能力を使っていたとき、非撃破攻撃で通常よりストックを2多く獲得する。'},
  {id:'accel',name:'加速',icon:'≫',type:'常時',cost:0,passive:true,desc:'連続非撃破数0かつストック1以下の通常・蓄撃・対抗の非撃破攻撃で獲得+1。'},
  {id:'alternate',name:'交互',icon:'⇆',type:'常時',cost:0,passive:true,desc:'連続非撃破数1、ストック1以下、前回の通常攻撃と異なる手で通常・蓄撃・対抗の非撃破攻撃を行うと獲得+1。'},
  {id:'even',name:'均衡',icon:'＝',type:'常時',cost:0,passive:true,desc:'自分の両手が同数なら通常・蓄撃・対抗の非撃破攻撃でストック獲得+1。'},
  {id:'laststand',name:'背水',icon:'△',type:'常時',cost:0,passive:true,desc:'自分が片手のみのとき、攻撃系固有能力の消費−1（最低1。無料能力・放電は対象外）。'},
  {id:'revivegain',name:'再起力',icon:'＋',type:'常時',cost:0,passive:true,desc:'ストック1以下で、相手の行動によって自分の手を撃破されたときストック+1。'}
];
const SKILL = Object.fromEntries(SKILLS.map(s=>[s.id,s]));
const ATTACK_SKILLS = new Set(['give','double','power','ambush','recoil','revenge','rush','reduce','infight','discharge','mutual','echo','sealhand','decoy','seal','pressure','predict','read','erosion','counter']);
const PRESETS = [
  {name:'基本戦術', ids:['micro','swap','power'], desc:'調整から一撃を狙う'},
  {name:'奇襲戦術', ids:['ambush','recoil','rush'], desc:'攻撃値を読みづらくする'},
  {name:'資源戦術', ids:['charge','calm','carry'], desc:'ストック獲得と維持'},
  {name:'逆転戦術', ids:['sacrifice','revenge','master'], desc:'片手からの逆転を狙う'},
  {name:'技巧戦術', ids:['flip','give','double'], desc:'手の配置を大胆に操作'},
  {name:'封殺戦術',ids:['seal','sealhand','power'],desc:'相手の切り返しを制限する'},
  {name:'読心戦術',ids:['predict','read','decoy'],desc:'相手の行動を利用する'},
  {name:'猛進戦術',ids:['accel','even','reduce'],desc:'通常攻撃から強力な一撃へ'},
  {name:'背水戦術',ids:['laststand','revivegain','echo'],desc:'片手からの反撃'}
];
