/* CPUは未使用の相手能力を直接参照しない。公開済み能力から候補を仮定して探索。 */
const AI = (() => {
  const pickRandom=(xs,rng=Math.random)=>xs[Math.floor(rng()*xs.length)];
  function sampleKit(known=[],rng=Math.random){
    const pool=SKILLS.map(s=>s.id).filter(id=>!known.includes(id)),kit=[...known];
    while(kit.length<3){const at=Math.floor(rng()*pool.length);kit.push(pool.splice(at,1)[0]);}return kit;
  }
  function score(s,who){
    if(s.winner!==null)return s.winner===who?1000:-1000;
    const a=s.p[who],b=s.p[1-who],th=(x,y)=>y.h.filter(n=>n&&x.h.some(m=>m&&m+n===5)).length;
    return 3*(Engine.living(a.h)-Engine.living(b.h))+.52*(a.stock-b.stock)+.13*(a.streak-b.streak)+.18*(th(a,b)-th(b,a));
  }
  function search(s,d,who,alpha,beta,r){
    if(!d||s.winner!==null)return score(s,who)+(s.winner===who?d:s.winner!==null?-d:0);
    const moves=Engine.legal(s,r),max=s.turn===who;
    let best=max?-Infinity:Infinity;
    for(const m of moves){const v=search(m.next,d-1,who,alpha,beta,r);if(max){best=Math.max(best,v);alpha=Math.max(alpha,best);}else{best=Math.min(best,v);beta=Math.min(beta,best);}if(beta<=alpha)break;}
    return best;
  }
  function choose(s,level='normal',seen=new Map(),r=RULES,rng=Math.random){
    const who=s.turn,raw=Engine.legal(s,r);if(!raw.length)return null;
    if(level==='random')return pickRandom(raw,rng);
    const known=Object.keys(s.p[1-who].used),samples=level==='hard'?3:1,depth=level==='hard'?2:level==='fast'?0:1;
    const guesses=Array.from({length:samples},()=>sampleKit(known,rng));
    let best=-Infinity,options=[];
    for(const m of raw){
      let v=0;
      for(const kit of guesses){
        const p=m.next.p.map((x,i)=>i===who?x:{...x,kit});
        v+=search({...m.next,p},depth,who,-Infinity,Infinity,r);
      }
      v/=samples;const repeat=seen.get(Engine.key(m.next))||0;if(Math.abs(v)<900)v-=Math.min(3,repeat)*.85;
      v+=rng()*.02;
      if(v>best){best=v;options=[m];}else if(v===best)options.push(m);
    }
    return pickRandom(options,rng);
  }
  return {choose,sampleKit,score};
})();
