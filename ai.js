/* CPUは未使用の相手能力を直接参照しない。公開済み能力から候補を仮定して探索。 */
const AI = (() => {
  const pickRandom=(xs,rng=Math.random)=>xs[Math.floor(rng()*xs.length)];
  function sampleKit(known=[],rng=Math.random,hiddenOnly=false){
    const pool=SKILLS.filter(s=>!hiddenOnly||!s.passive).map(s=>s.id).filter(id=>!known.includes(id)),kit=[...known];
    while(kit.length<3){const at=Math.floor(rng()*pool.length);kit.push(pool.splice(at,1)[0]);}return kit;
  }
  const coarse=s=>'tempo:'+JSON.stringify([s.turn,...s.p.map(p=>[p.h.slice().sort(),p.stock,p.streak,Math.min(p.revives??0,5)]),s.dry??0]);
  function note(seen,s){for(const key of [Engine.key(s),coarse(s)])seen.set(key,(seen.get(key)||0)+1);return seen;}
  function score(s,who){
    if(s.winner!==null)return s.winner===who?1000:-1000;
    const a=s.p[who],b=s.p[1-who],r=Engine.ruleOf(s),th=(x,y)=>y.h.filter(n=>n&&x.h.some(m=>m&&m+n===5)).length;
    const situ=p=>(p.pred?.reward||0)*.09-(p.block?.length?.14:0)-p.tax*.16-(p.handlock>=0?.28:0);
    return 2.6*(Engine.living(a.h)-Engine.living(b.h))+.55*(a.stock-b.stock)+.14*(a.streak-b.streak)+.27*(th(a,b)-th(b,a))+situ(a)-situ(b)+(r.escalating ? .25*(Engine.reviveFee(b,r)-Engine.reviveFee(a,r)) : 0);
  }
  function search(s,d,who,alpha,beta,r){
    if(!d||s.winner!==null)return score(s,who)+(s.winner===who?d:s.winner!==null?-d:0);
    const moves=Engine.legal(s,r),max=s.turn===who;
    let best=max?-Infinity:Infinity;
    for(const m of moves){const v=search(m.next,d-1,who,alpha,beta,r);if(max){best=Math.max(best,v);alpha=Math.max(alpha,best);}else{best=Math.min(best,v);beta=Math.min(beta,best);}if(beta<=alpha)break;}
    return best;
  }
  function choose(s,level='normal',seen=new Map(),r=Engine.ruleOf(s),rng=Math.random){
    const who=s.turn,actual=Engine.legal(s,r);if(!actual.length)return null;
    if(level==='random')return pickRandom(actual,rng);
    // A hidden guess is not visible to the opponent, including via its payout.
    const opp=s.p[1-who],masked=opp.pred&&opp.pred.kind!=='decoy';
    const view=masked?{...s,p:s.p.map((p,i)=>i===who?p:{...p,pred:null})}:s;
    const raw=masked?Engine.legal(view,r):actual;
    const known=opp.kit.filter(id=>Engine.revealed(opp,id)),samples=level==='hard'?3:1,depth=level==='hard'?2:level==='fast'?0:2;
    const guesses=Array.from({length:samples},()=>sampleKit(known,rng,true));
    let best=-Infinity,options=[];
    for(const m of raw){
      let v=0;
      for(const kit of guesses){
        const p=m.next.p.map((x,i)=>i===who?x:{...x,kit});
        v+=search({...m.next,p},depth,who,-Infinity,Infinity,r);
      }
      v/=samples;const repeat=seen.get(Engine.key(m.next))||0;
      if(Math.abs(v)<900){v+=.12*score(m.next,who);v-=Math.min(4,repeat)*.55+Math.min(4,seen.get(coarse(m.next))||0)*1.15;v+=m.kind==='attack'?.12:0;v+=m.meta.kill?.1:0;}
      v+=rng()*.02;
      if(v>best){best=v;options=[m];}else if(v===best)options.push(m);
    }
    const chosen=pickRandom(options,rng);return actual.find(m=>m.id===chosen.id);
  }
  return {choose,sampleKit,score,note};
})();
