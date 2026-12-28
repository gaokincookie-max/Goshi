/* Firebase is loaded only for online play. The offline game requires no network. */
const OnlineTransport = (() => {
  const prefix='goshi-rooms-v1';
  const configured=c=>!!(c&&c.apiKey&&c.projectId&&c.databaseURL&&c.appId);
  let cached=null;
  // Keep a live subscription until the transaction finishes. A one-shot get()
  // does not guarantee a populated transaction cache in the Firebase SDK.
  async function changeWithLiveSnapshot(db,roomRef,fn){
    let stop, latest=null, initialResolve, initialReject;
    const initial=new Promise((resolve,reject)=>{initialResolve=resolve;initialReject=reject;});
    try{
      stop=db.onValue(roomRef,s=>{latest=s.val();initialResolve();},initialReject);
      await initial;
      for(let attempt=0;attempt<3;attempt++){
        let cold=false, calls=0;
        const x=await db.runTransaction(roomRef,r=>{
          // Abort rather than write a guessed room if the SDK cache is cold.
          if(calls++===0 && r===null && latest!==null){cold=true;return undefined;}
          return fn(r);
        },{applyLocally:false});
        if(x.committed || !cold)return {committed:x.committed,room:x.snapshot.val()};
        // Refresh while the listener is still attached, then retry. Never
        // bypass the transaction or overwrite a room using an old snapshot.
        latest=(await db.get(roomRef)).val();
        if(latest===null)return {committed:false,room:null};
      }
      throw Error('ルーム情報の同期に失敗しました。数秒待って再度お試しください。');
    } finally {stop?.();}
  }
  async function firebase(config){
    if(!configured(config))throw Error('Firebase の接続設定がありません。');
    const key=JSON.stringify(config);
    if(cached?.key===key)return cached.transport;
    const base='https://www.gstatic.com/firebasejs/13.5.1/';
    const [app,auth,db]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-database.js')]);
    const name='goshi-'+config.projectId;
    const instance=app.getApps().find(x=>x.name===name)||app.initializeApp(config,name);
    const a=auth.getAuth(instance);
    await a.authStateReady();
    if(!a.currentUser)await auth.signInAnonymously(a);
    const database=db.getDatabase(instance),ref=code=>db.ref(database,prefix+'/v030_'+code);
    const transport={
      uid:a.currentUser.uid,
      async read(code){return (await db.get(ref(code))).val();},
      async change(code,fn){
        return changeWithLiveSnapshot(db,ref(code),fn);
      },
      watch(code,fn,err){return db.onValue(ref(code),s=>fn(s.val()),err);},
      connection(fn){return db.onValue(db.ref(database,'.info/connected'),s=>fn(s.val()===true));}
    };
    cached={key,transport};return transport;
  }
  function local(){
    // Two independent tabs on the same origin only. Not a network service.
    const p='goshi-local-test-v030:',key='goshi-local-uid-v1';
    let uid=sessionStorage.getItem(key);
    if(!uid){uid='local-'+crypto.randomUUID();sessionStorage.setItem(key,uid);}
    const read=code=>JSON.parse(localStorage.getItem(p+code)||'null');
    const channel=new BroadcastChannel('goshi-local-test-v030');
    const change=async(code,fn)=>{
      const apply=()=>{
        const next=fn(read(code));if(next===undefined)return {committed:false,room:read(code)};
        localStorage.setItem(p+code,JSON.stringify(next));channel.postMessage({code});return {committed:true,room:next};
      };
      if(!navigator.locks)throw Error('このブラウザではローカル通信テストを利用できません。');
      return navigator.locks.request(p+code,apply);
    };
    return {uid,read:async code=>read(code),change,watch(code,fn){
      const cb=e=>{if(e.data?.code===code)fn(read(code));};
      channel.addEventListener('message',cb);queueMicrotask(()=>fn(read(code)));
      return ()=>channel.removeEventListener('message',cb);
    },connection(fn){fn(true);return ()=>{};},close(){channel.close();}};
  }
  return {configured,firebase,local,changeWithLiveSnapshot};
})();
