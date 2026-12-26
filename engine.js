/* 純粋な対戦ルール。画面・通信処理から独立。 */
const Engine = (() => {
  const cloneP=p=>({...p,h:[...p.h],kit:[...p.kit],used:{...p.used}});
  const clamp=(n,r)=>Math.max(0,Math.min(r.cap,n));
  const living=h=>h.filter(Boolean).length;
  const used=(p,id)=>p.used[id]||0;
  const cost=(p,id,r=RULES)=>{
    if(id==='ambush')return used(p,id)?SKILL[id].cost:0;
    if(id==='master')return Math.max(1,SKILL[id].cost-used(p,id));
    if(id==='carry')return (living(p.h)===1?r.revive:r.split)+SKILL[id].cost;
    return SKILL[id].cost;
  };
  function start(kits,first=0,r=RULES){
    if(kits.some(k=>k.length!==3||new Set(k).size!==3||k.some(id=>!SKILL[id])))throw Error('編成は異なる3能力が必要');
    return {p:kits.map((kit,i)=>({h:[1,1],stock:i===first?r.firstStock:r.secondStock,streak:0,turns:0,adjust:false,lost:false,kit:[...kit],used:{}})),turn:first,ply:0,winner:null};
  }
  function legal(s,r=RULES){
    if(s.winner!==null)return [];
    const me=s.turn,other=1-me,a=s.p[me],b=s.p[other],A=a.h,B=b.h,out=[];
    const labelHand=i=>i===0?'左':'右';
    const emit=(id,label,kind,fee,mutate,meta={})=>{
      if(fee>a.stock)return;
      const x=cloneP(a),y=cloneP(b);
      x.stock-=fee;x.streak=0;x.adjust=false;x.lost=false;x.turns++;
      if(SKILL[kind])x.used[kind]=used(a,kind)+1;
      mutate(x,y);
      x.stock=clamp(x.stock,r);y.stock=clamp(y.stock,r);
      y.lost=living(y.h)<living(B);
      let winner=null;if(!living(x.h))winner=other;else if(!living(y.h))winner=me;
      const p=[];p[me]=x;p[other]=y;
      out.push({id,label,kind,fee,meta,next:{p,turn:other,ply:s.ply+1,winner}});
    };
    const atk=(i,j,n,kind='attack',fee=0,delta=0)=>{
      const result=(B[j]+n)%5;
      const msg=labelHand(i)+'手 '+A[i]+(n!==A[i]?'（'+n+'扱い）':'')+' → 相手'+labelHand(j)+'手 '+B[j];
      emit(kind+':'+i+':'+j,msg,kind,fee,(x,y)=>{
        y.h[j]=result;x.h[i]+=delta;
        if(kind==='attack'){
          if(result===0)x.stock-=r.killPenalty;
          else{x.stock+=r.gain[a.streak];x.streak=Math.min(2,a.streak+1);}
        }else if(kind==='charge'){x.stock+=r.gain[a.streak]+1;x.streak=Math.min(2,a.streak+1);}
      },{i,j,kill:result===0});
    };
    for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]&&B[j])atk(i,j,A[i]);
    const splits=(kind,fee,keep)=>{
      if(a.adjust||!a.turns)return;
      const total=A[0]+A[1];
      for(let x=1;x<=4;x++){const y=total-x;if(y<1||y>4||x===A[0]&&y===A[1])continue;
        emit(kind+':'+x+':'+y,A.join('・')+' → '+x+'・'+y,kind,fee,p=>{p.h=[x,y];p.adjust=true;if(keep)p.streak=a.streak;});
      }
    };
    splits('split',living(A)===1?r.revive:r.split,false);
    if(!a.adjust&&living(A)===2)for(let i=0;i<2;i++)emit('merge:'+i,labelHand(i)+'手に合わせる → '+((A[0]+A[1])%5),'merge',r.merge,p=>{p.h=[0,0];p.h[i]=(A[0]+A[1])%5;p.adjust=true;});
    for(const id of a.kit){
      const c=cost(a,id,r);if(c>a.stock)continue;
      switch(id){
        case 'micro':
          for(let i=0;i<2;i++)if(A[i])for(const d of [-1,1])if(A[i]+d>=1&&A[i]+d<=4)emit(id+':'+i+':'+d,labelHand(i)+'手を '+(d>0?'+1':'−1'),id,c,p=>p.h[i]+=d);
          if(living(A)===2)for(const d of [-1,1])if(A.every(n=>n+d>=1&&n+d<=4))emit(id+':both:'+d,'両手を '+(d>0?'+1':'−1'),id,c,p=>p.h=p.h.map(n=>n+d));
          break;
        case 'flip':
          for(let i=0;i<2;i++)if(A[i])emit(id+':'+i,labelHand(i)+'手 '+A[i]+' → '+(5-A[i]),id,c,p=>p.h[i]=5-A[i]);break;
        case 'swap':
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]&&B[j]&&A[i]!==B[j])emit(id+':'+i+':'+j,'自分'+labelHand(i)+' '+A[i]+' ⇄ 相手'+labelHand(j)+' '+B[j],id,c,(p,q)=>{p.h[i]=B[j];q.h[j]=A[i];});break;
        case 'give':
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]>=2&&B[j])emit(id+':'+i+':'+j,'自分'+labelHand(i)+' → 相手'+labelHand(j)+'へ1本',id,c,(p,q)=>{p.h[i]--;q.h[j]=(B[j]+1)%5;});break;
        case 'double':
          if(living(A)===2&&living(B)===2)for(let i=0;i<2;i++)emit(id+':'+i,i===0?'左→左・右→右':'左→右・右→左',id,c,(p,q)=>{q.h=[(B[0]+A[i])%5,(B[1]+A[1-i])%5];});break;
        case 'power':case 'rush':
          if(id==='rush'&&a.streak<2)break;
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]>=1&&A[i]<=3&&B[j])atk(i,j,A[i]+1,id,c);break;
        case 'charge':
          if(a.stock!==0)break;
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]===1&&B[j]&&(B[j]+1)%5!==0)atk(i,j,1,id,c);break;
        case 'calm':
          if(a.streak<2||a.stock<1||a.stock>3)break;
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]&&B[j]&&A[i]+B[j]===5)atk(i,j,A[i],id,c);break;
        case 'carry':if(a.streak>0)splits(id,c,true);break;
        case 'ambush':
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]===3&&B[j])atk(i,j,2,id,c);break;
        case 'sacrifice':
          if(!used(a,id)&&living(A)===2&&a.stock<r.cap)for(let i=0;i<2;i++)emit(id+':'+i,labelHand(i)+'手を犠牲にする',id,c,p=>{p.h[i]=0;p.stock+=4;});break;
        case 'recoil':
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]>=2&&A[i]<=3&&B[j])atk(i,j,A[i]+1,id,c,-1);break;
        case 'revenge':
          if(a.lost)for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]>=2&&B[j])atk(i,j,A[i]-1,id,c);break;
        case 'master':
          for(let i=0;i<2;i++)if(A[i])for(let n=1;n<=4;n++)if(n!==A[i])emit(id+':'+i+':'+n,labelHand(i)+'手 '+A[i]+' → '+n,id,c,p=>p.h[i]=n);break;
      }
    }
    return out;
  }
  const apply=(s,id,r=RULES)=>{const m=legal(s,r).find(x=>x.id===id);if(!m)throw Error('不正な行動: '+id);return m.next;};
  const publicView=(s,viewer)=>({...s,p:s.p.map((p,i)=>({...p,h:[...p.h],kit:i===viewer?[...p.kit]:p.kit.filter(id=>used(p,id)),used:{...p.used}}))});
  const key=s=>JSON.stringify([s.turn,...s.p.map(p=>[p.h,p.stock,p.streak,p.adjust,!!p.turns,p.lost,p.kit.map(id=>[id,id==='master'?Math.min(2,used(p,id)):id==='ambush'||id==='sacrifice'?Math.min(1,used(p,id)):0])])]);
  return {start,legal,apply,cost,publicView,key,used,living};
})();
