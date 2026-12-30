/* 純粋な対戦ルール。画面・通信処理から独立。 */
const Engine = (() => {
  const cloneP=p=>({...p,h:[...p.h],kit:[...p.kit],used:{...p.used},pred:p.pred?{...p.pred}:null,received:p.received?[...p.received]:null});
  const clamp=(n,r)=>Math.max(0,Math.min(r.cap,n));
  const living=h=>h.filter(Boolean).length;
  const used=(p,id)=>p.used[id]||0;
  const has=(p,id)=>p.kit.includes(id);
  const revealed=(p,id)=>!!SKILL[id]?.passive||used(p,id)>0;
  const ruleCache=new WeakMap();
  const ruleOf=s=>{const spec=s?.regulation;if(!spec)return RULES;if(!ruleCache.has(spec))ruleCache.set(spec,Regulations.rules(spec));return ruleCache.get(spec);};
  const reviveFee=(p,r=RULES)=>r.reviveCosts?.[Math.min(p.revives||0,r.reviveCosts.length-1)]??r.revive;
  const cost=(p,id,r=RULES)=>{
    let c=id==='reduce'?(r.reduceCost??SKILL[id].cost):id==='recoil'?(r.recoilCost??SKILL[id].cost):SKILL[id].cost;
    if(SKILL[id].passive)return 0;
    if(id==='ambush')c=used(p,id)?c:0;
    if(id==='master')c=Math.max(1,c-used(p,id));
    if(id==='carry')c+=(living(p.h)===1?reviveFee(p,r):r.split);
    if(id==='discharge')c=p.stock;
    if(!r.laststandRebate&&c>0&&id!=='discharge'&&has(p,'laststand')&&living(p.h)===1&&ATTACK_SKILLS.has(id))c=Math.max(1,c-1);
    return c+p.tax;
  };
  const gain=(p,i,r=RULES,bonus=0)=>{
    let n=r.gain[p.streak]+bonus;
    if(has(p,'accel')&&p.streak===0&&p.stock<=1)n++;
    if(has(p,'alternate')&&p.streak===1&&p.stock<=1&&p.lastAtk>=0&&p.lastAtk!==i)n++;
    if(has(p,'even')&&p.h[0]===p.h[1])n++;
    return n;
  };
  function start(kits,first=0,r=RULES){
    if(kits.length!==2||kits.some(k=>k.length!==3||new Set(k).size!==3||k.some(id=>!Object.hasOwn(SKILL,id))))throw Error('編成は異なる3能力が必要');
    return {p:kits.map((kit,i)=>({h:[1,1],stock:i===first?r.firstStock:r.secondStock,streak:0,turns:0,adjust:false,lost:false,kit:[...kit],used:{},block:"",tax:0,handlock:-1,pred:null,received:null,last:"",lastAtk:-1,...(r.escalating?{revives:0}:{})})),turn:first,ply:0,winner:null,...(r.regulation?{regulation:r.regulation}:{}),...(r.breakthrough?{dry:0}:{})};
  }
  function legal(s,r=ruleOf(s)){
    if(s.winner!==null)return [];
    const me=s.turn,other=1-me,a=s.p[me],b=s.p[other],A=a.h,B=b.h,out=[];
    const labelHand=i=>i===0?'左':'右';
    const emit=(id,label,kind,fee,mutate,meta={})=>{
      if(fee>a.stock||a.block===kind)return;
      const x=cloneP(a),y=cloneP(b);
      x.stock-=fee;x.streak=0;x.adjust=false;x.lost=false;x.turns++;
      x.block="";x.tax=0;x.handlock=-1;x.received=null;x.last=kind;
      if(SKILL[kind])x.used[kind]=used(a,kind)+1;
      mutate(x,y);
      if(r.laststandRebate&&has(a,'laststand')&&living(A)===1&&ATTACK_SKILLS.has(kind)&&kind!=='discharge'&&fee-a.tax>=2)x.stock++;
      y.received=(kind==='attack'||kind==='breakthrough')&&meta.j!==undefined&&y.h[meta.j]>0?[meta.j,B[meta.j]]:null;
      y.lost=living(y.h)<living(B);
      if(y.lost&&has(y,'revivegain')&&b.stock<=1)y.stock++;
      if(b.pred){
        const category=kind==='attack'||kind==='breakthrough'?'attack':['split','merge','carry'].includes(kind)?'adjust':'skill';
        const hit=b.pred.type==='group'?category===b.pred.value:
          meta.realJ===b.pred.value||kind==='double';
        if(hit)y.stock+=b.pred.reward;
        meta={...meta,predResult:{hit,kind:b.pred.kind,reward:hit?b.pred.reward:0}};
        y.pred=null;
      }
      x.stock=clamp(x.stock,r);y.stock=clamp(y.stock,r);
      let winner=null;if(!living(x.h))winner=other;else if(!living(y.h))winner=me;
      const p=[];p[me]=x;p[other]=y;
      out.push({id,label,kind,fee,meta,next:{p,turn:other,ply:s.ply+1,winner,...(s.regulation?{regulation:s.regulation}:{}),...(r.breakthrough?{dry:y.lost?0:Math.min(r.breakAfter,(s.dry||0)+1)}:{})}});
    };
    const atk=(i,j,n,kind='attack',fee=0,delta=0,extra=null,nonkill=false,bonus=null)=>{
      if((kind==='attack'||kind==='breakthrough')&&a.handlock===i)return;
      const result=(B[j]+n+10)%5;
      if(nonkill&&!result)return;
      const msg=labelHand(i)+'手 '+A[i]+(kind==='reduce'?'（減算）':n!==A[i]?'（'+n+'扱い）':'')+' → 相手'+labelHand(j)+'手 '+B[j];
      emit(kind+':'+i+':'+j+(extra?.value!==undefined?':'+extra.value:''),msg+(extra?.label?' / '+extra.label:''),kind,fee,(x,y)=>{
        y.h[j]=result;x.h[i]+=delta;
        if(kind==='attack'||kind==='breakthrough'){
          x.lastAtk=i;
          if(result===0)x.stock-=r.killPenalty;
          else{x.stock+=gain(a,i,r);x.streak=Math.min(2,a.streak+1);}
        }else if(kind==='charge'||bonus!==null){x.stock+=gain(a,i,r,kind==='charge'?1:bonus);x.streak=Math.min(2,a.streak+1);}
        extra?.apply(x,y);
      },{i,j,realJ:j,kill:result===0});
    };
    const attacks=(id,c,cond=()=>true,modifier=n=>n,extra=null,nonkill=false,bonus=null)=>{
      for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]&&B[j]&&cond(i,j))
        atk(i,j,modifier(A[i]),id,c,0,typeof extra==='function'?extra(i,j):extra,nonkill,bonus);
    };
    for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]&&B[j])atk(i,j,A[i]);
    if(r.breakthrough&&(s.dry||0)>=r.breakAfter&&a.stock>=r.breakCost)for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]>=1&&A[i]<=3&&B[j]&&A[i]+1+B[j]===5)atk(i,j,A[i]+1,'breakthrough',r.breakCost);
    const splits=(kind,fee,keep)=>{
      if(a.adjust||!a.turns)return;
      const total=A[0]+A[1];
      for(let x=1;x<=4;x++){const y=total-x;if(y<1||y>4||x===A[0]&&y===A[1])continue;
        emit(kind+':'+x+':'+y,A.join('・')+' → '+x+'・'+y,kind,fee,p=>{p.h=[x,y];p.adjust=true;if(r.escalating&&living(A)===1)p.revives=(a.revives||0)+1;if(keep)p.streak=a.streak;});
      }
    };
    splits('split',living(A)===1?reviveFee(a,r):r.split,false);
    if(!a.adjust&&living(A)===2)for(let i=0;i<2;i++)emit('merge:'+i,labelHand(i)+'手に合わせる → '+((A[0]+A[1])%5),'merge',r.merge,p=>{p.h=[0,0];p.h[i]=(A[0]+A[1])%5;p.adjust=true;});
    for(const id of a.kit){
      if(SKILL[id].passive||a.block===id)continue;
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
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]>=2&&B[j])emit(id+':'+i+':'+j,'自分'+labelHand(i)+' → 相手'+labelHand(j)+'へ1本',id,c,(p,q)=>{p.h[i]--;q.h[j]=(B[j]+1)%5;},{i,j,realJ:j});break;
        case 'double':
          if(living(A)===2&&living(B)===2)for(let i=0;i<2;i++)emit(id+':'+i,i===0?'左→左・右→右':'左→右・右→左',id,c,(p,q)=>{q.h=[(B[0]+A[i])%5,(B[1]+A[1-i])%5];});break;
        case 'power':case 'rush':
          if(id==='rush'&&a.streak<2)break;
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]>=1&&A[i]<=3&&B[j])atk(i,j,A[i]+1,id,c);break;
        case 'charge':
          if(a.stock!==0)break;
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]===1&&B[j]&&(B[j]+1)%5!==0)atk(i,j,1,id,c);break;
        case 'calm':
          if(a.streak<2||a.stock<1||a.stock>(r.calmCap??3))break;
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]&&B[j]&&A[i]+B[j]===5)atk(i,j,A[i],id,c,0,r.calmGain?{apply:x=>x.stock++}:null);break;
        case 'carry':if(a.streak>0)splits(id,c,true);break;
        case 'ambush':
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]===3&&B[j])atk(i,j,2,id,c);break;
        case 'sacrifice':
          if(!used(a,id)&&living(A)===2&&a.stock<r.cap)for(let i=0;i<2;i++)emit(id+':'+i,labelHand(i)+'手を犠牲にする',id,c,p=>{p.h[i]=0;p.stock+=4;});break;
        case 'recoil':
          for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]>=2&&A[i]<=3&&B[j])atk(i,j,A[i]+1,id,c,-1);break;
        case 'revenge':
          if(a.lost)for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(A[i]>=2&&B[j])atk(i,j,A[i]-1,id,c);break;
        case 'reduce':attacks(id,c,()=>true,n=>-n);break;
        case 'infight':
          if(living(B)===2)for(let j=0;j<2;j++)emit(id+':'+j,'相手'+labelHand(1-j)+'手 → '+labelHand(j)+'手',id,c,(x,y)=>y.h[j]=(B[0]+B[1])%5,{j,realJ:j});break;
        case 'discharge':
          if(a.stock>=3&&a.stock<=4&&(!r.dischargeHybrid||living(A)===2||a.stock===4))for(let j=0;j<2;j++)if(B[j])emit(id+':'+j,'ストック '+a.stock+' → 相手'+labelHand(j)+'手',id,c,(x,y)=>y.h[j]=(B[j]+a.stock)%5,{j,realJ:j});break;
        case 'mutual':
          if(living(A)===2&&living(B)===2)for(let i=0;i<2;i++)for(let j=0;j<2;j++)emit(id+':'+i+':'+j,'自分'+labelHand(i)+'手・相手'+labelHand(j)+'手を撃破',id,c,(x,y)=>{x.h[i]=0;y.h[j]=0;},{i,j,realJ:j});break;
        case 'echo':
          if(a.received&&A[a.received[0]])for(let j=0;j<2;j++)if(B[j])atk(a.received[0],j,a.received[1],id,c);break;
        case 'sealhand':
          if(living(B)===2)attacks(id,c,()=>true,n=>n,(i,j)=>({value:'lock',apply:(x,y)=>y.handlock=j}),true);break;
        case 'decoy':case 'read':
          if(id==='read'&&living(A)!==2)break;
          for(let k=0;k<2;k++)if(A[k])attacks(id,c,()=>true,n=>n,{value:k,label:id==='decoy'?'囮：'+labelHand(k)+'手':'予想を記録',apply:x=>x.pred={kind:id,type:'hand',value:k,reward:2}},true);break;
        case 'seal':
          for(const k of b.kit.filter(k=>revealed(b,k)&&!SKILL[k].passive))attacks(id,c,()=>true,n=>n,{value:k,label:SKILL[k].name+'を封印',apply:(x,y)=>y.block=k});break;
        case 'pressure':
          attacks(id,c,()=>true,n=>n,{value:'tax',apply:(x,y)=>y.tax=1},true);break;
        case 'predict':
          for(const k of ['attack','adjust','skill'])attacks(id,c,()=>true,n=>n,{value:k,label:'予想を記録',apply:x=>x.pred={kind:id,type:'group',value:k,reward:3}},true);break;
        case 'erosion':
          if(b.stock>=4)attacks(id,c,()=>true,n=>n,{value:'drain',apply:(x,y)=>y.stock--},true);break;
        case 'counter':
          if(SKILL[b.last]&&!SKILL[b.last].passive)attacks(id,c,()=>true,n=>n,null,true,2);break;
        case 'master':
          for(let i=0;i<2;i++)if(A[i])for(let n=1;n<=4;n++)if(n!==A[i])emit(id+':'+i+':'+n,labelHand(i)+'手 '+A[i]+' → '+n,id,c,p=>p.h[i]=n);break;
      }
    }
    return out;
  }
  const apply=(s,id,r=ruleOf(s))=>{const m=legal(s,r).find(x=>x.id===id);if(!m)throw Error('不正な行動: '+id);return m.next;};
  const publicView=(s,viewer)=>({...s,p:s.p.map((p,i)=>({...p,h:[...p.h],kit:i===viewer?[...p.kit]:p.kit.filter(id=>revealed(p,id)),used:{...p.used},pred:i===viewer||p.pred?.kind==='decoy'?p.pred:p.pred?{kind:p.pred.kind}:null}))});
  const key=s=>JSON.stringify([s.turn,...(s.regulation?[s.regulation,s.dry??null]:[]),...s.p.map(p=>[p.h,p.stock,p.streak,p.adjust,!!p.turns,p.lost,p.block,p.tax,p.handlock,p.received,p.pred,p.last,p.lastAtk,...(p.revives!==undefined?[Math.min(p.revives,5)]:[]),p.kit.map(id=>[id,id==='master'?Math.min(2,used(p,id)):Math.min(1,used(p,id))])])]);
  return {start,legal,apply,cost,publicView,key,used,living,revealed,gain,ruleOf,reviveFee};
})();
