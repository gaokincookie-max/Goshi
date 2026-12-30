/* オンラインの純粋な状態遷移。Firebase に依存しないので単体テスト可能。 */
const Room = (() => {
  const VERSION=1;
  const validKit=k=>Array.isArray(k)&&k.length===3&&new Set(k).size===3&&k.every(x=>typeof x==='string'&&Object.hasOwn(SKILL,x));
  const seat=(r,u)=>!r?-1:r.host===u?0:r.guest===u?1:-1;
  const kit=(r,i)=>JSON.parse(i===0?r.hostKit:r.guestKit);
  const game=r=>r?.game&&r.status!=='lobby'?JSON.parse(r.game):null;
  const regulation=r=>Regulations.normalize(r?.game?JSON.parse(r.game).regulation:null);
  const lobbyGame=s=>JSON.stringify({regulation:Regulations.normalize(s)});
  const bump=(r,p)=>({...r,...p,rev:r.rev+1});
  const create=(uid,k,s=Regulations.preset())=>validKit(k)?{v:VERSION,host:uid,guest:'',hostKit:JSON.stringify(k),guestKit:'[]',hostReady:false,guestReady:false,status:'lobby',round:0,rev:0,game:lobbyGame(s),last:'',endedBy:''}:undefined;
  function join(r,uid){
    if(!r||r.v!==VERSION)return;
    if(seat(r,uid)>=0)return r;
    if(r.status!=='lobby'||r.guest)return;
    return bump(r,{guest:uid});
  }
  function edit(r,uid,k){
    const i=seat(r,uid);if(i<0||r.status!=='lobby'||!validKit(k))return;
    return bump(r,i===0?{hostKit:JSON.stringify(k),hostReady:false}:{guestKit:JSON.stringify(k),guestReady:false});
  }
  function settings(r,uid,s){
    if(seat(r,uid)!==0||r.status!=='lobby'||!Regulations.valid(s))return;
    if(Regulations.signature(s)===Regulations.signature(regulation(r)))return;
    return bump(r,{game:lobbyGame(s),hostReady:false,guestReady:false});
  }
  function ready(r,uid,k,value,first,expected){
    const i=seat(r,uid);if(i<0||r.status!=='lobby'||!r.guest||!validKit(k)||expected!==undefined&&expected!==Regulations.signature(regulation(r)))return;
    const n=bump(r,i===0?{hostKit:JSON.stringify(k),hostReady:value}:{guestKit:JSON.stringify(k),guestReady:value});
    if(n.hostReady&&n.guestReady){
      if(!validKit(kit(n,0))||!validKit(kit(n,1)))return;
      n.status='active';n.round++;n.game=JSON.stringify(Engine.start([kit(n,0),kit(n,1)],first===1?1:0,Regulations.rules(regulation(n))));n.last='';n.endedBy='';
    }
    return n;
  }
  function action(r,uid,round,ply,id){
    const i=seat(r,uid),s=game(r);
    if(i<0||r.status!=='active'||r.round!==round||!s||s.turn!==i||s.ply!==ply||s.winner!==null)return;
    const m=Engine.legal(s).find(x=>x.id===id);if(!m)return;
    const next=Engine.apply(s,id);
    return bump(r,{game:JSON.stringify(next),last:JSON.stringify({id,actor:i,ply:next.ply}),status:next.winner===null?'active':'finished',endedBy:next.winner===null?'':'win'});
  }
  function resign(r,uid,round){
    const i=seat(r,uid),s=game(r);if(i<0||r.status!=='active'||r.round!==round||!s)return;
    return bump(r,{status:'finished',game:JSON.stringify({...s,winner:1-i}),endedBy:'resign',last:''});
  }
  function rematch(r,uid,round){
    if(seat(r,uid)<0||r.status!=='finished'||r.round!==round)return;
    return bump(r,{status:'lobby',hostReady:false,guestReady:false,game:lobbyGame(regulation(r)),last:'',endedBy:''});
  }
  return {VERSION,validKit,seat,kit,game,regulation,settings,create,join,edit,ready,action,resign,rematch};
})();
