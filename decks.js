/* 端末内の保存編成。対戦ルール・通信から独立。旧単一編成を初回に移行する。 */
const Decks=(()=>{
  const KEY='goshi-decks-v031',LEGACY='goshi-kit-v01';
  const valid=ids=>Array.isArray(ids)&&ids.length===3&&new Set(ids).size===3&&ids.every(id=>typeof id==='string'&&Object.hasOwn(SKILL,id));
  const cleanName=(name,fallback='編成')=>String(name??'').trim().slice(0,32)||fallback;
  const clone=d=>({id:d.id,name:d.name,ids:d.ids.slice()});
  function makeStore(storage){
    let data=null,persisted=true;
    function persist(){
      try{
        if(!storage)throw Error('storage unavailable');
        storage.setItem(KEY,JSON.stringify(data));
        // Older releases continue to see the selected kit.
        storage.setItem(LEGACY,JSON.stringify(data.decks.find(d=>d.id===data.active).ids));
        persisted=true;
      }catch{persisted=false;}
      return persisted;
    }
    try{
      const raw=JSON.parse(storage?.getItem(KEY)||'null');
      if(raw?.version===1&&Array.isArray(raw.decks)){
        const seen=new Set();
        const list=raw.decks.filter(d=>d&&/^deck-\d+$/.test(d.id)&&!seen.has(d.id)&&valid(d.ids)&&seen.add(d.id)).map(d=>({id:d.id,name:cleanName(d.name),ids:d.ids.slice()}));
        if(list.length){
          const max=Math.max(...list.map(d=>Number(d.id.slice(5))));
          data={version:1,active:list.some(d=>d.id===raw.active)?raw.active:list[0].id,next:Math.max(max+1,Number.isSafeInteger(raw.next)?raw.next:1),decks:list};
        }
      }
    }catch{}
    if(!data){
      let ids=PRESETS[0].ids.slice();
      try{const v=JSON.parse(storage?.getItem(LEGACY)||'null');if(valid(v))ids=v.slice();}catch{}
      data={version:1,active:'deck-1',next:2,decks:[{id:'deck-1',name:'編成 1',ids}]};
    }
    persist();
    const get=id=>{const d=data.decks.find(x=>x.id===id);return d?clone(d):null;};
    const active=()=>get(data.active);
    const list=()=>data.decks.map(clone);
    function save(id,name,ids){
      if(!valid(ids))return null;
      const target=id?data.decks.find(d=>d.id===id):null;
      if(id&&!target)return null;
      const d=target||{id:'deck-'+data.next++};
      d.name=cleanName(name,'編成 '+(target?target.id.slice(5):d.id.slice(5)));d.ids=ids.slice();
      if(!target)data.decks.push(d);
      persist();return clone(d);
    }
    function select(id){if(!get(id))return false;data.active=id;persist();return true;}
    function duplicate(id){const d=get(id);if(!d)return null;return save(null,d.name.slice(0,27)+'（コピー）',d.ids);}
    function remove(id){
      if(data.decks.length<=1||!get(id))return false;
      data.decks=data.decks.filter(d=>d.id!==id);
      if(data.active===id)data.active=data.decks[0].id;
      persist();return true;
    }
    return {list,get,active,save,select,duplicate,remove,valid,persisted:()=>persisted,nextName:()=> '編成 '+data.next};
  }
  const store=makeStore((()=>{try{return localStorage;}catch{return null;}})());
  return Object.assign(store,{makeStore});
})();
