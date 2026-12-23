// 自動更新の入口。中身(html)を1つ持ち、署名が合う新しい中身があれば、次に開いた時からそれで起動する
(async()=>{ const C=/*CFG*/null, DB='pexte-auto-'+C.id, dec=s=>s.replaceAll('<\u0001','<'), base=dec(document.getElementById('base').textContent);
 const log=[]; window.__auto=log; const say=(...a)=>log.push(a.join(' '));
 const open=()=>new Promise((r,j)=>{const q=indexedDB.open(DB,1); q.onupgradeneeded=()=>q.result.createObjectStore('s'); q.onsuccess=()=>r(q.result); q.onerror=()=>j(q.error); q.onblocked=()=>j('blocked'); setTimeout(()=>j('timeout'),4000);});
 let db=null; try{db=await open()}catch(e){say('保存なし',e)}
 const get=k=>new Promise(r=>{if(!db)return r(); const q=db.transaction('s').objectStore('s').get(k); q.onsuccess=()=>r(q.result); q.onerror=()=>r();});
 const put=o=>new Promise((r,j)=>{if(!db)return j('no db'); const t=db.transaction('s','readwrite'),s=t.objectStore('s'); for(const k in o) o[k]===null?s.delete(k):s.put(o[k],k); t.oncomplete=()=>r(); t.onerror=t.onabort=()=>j(t.error);});
 const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''), b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)), sha=async b=>hex(await crypto.subtle.digest('SHA-256',b));
 const signed=async m=>{ if(!m||m.id!==C.id||!Number.isSafeInteger(m.build)||!Number.isSafeInteger(m.size)||m.size>8e7||!/^[0-9a-f]{64}$/.test(m.sha256)) return false; const k=await crypto.subtle.importKey('jwk',C.key,{name:'ECDSA',namedCurve:'P-256'},false,['verify']); return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},k,b64(m.sig),new TextEncoder().encode(['pexte-auto-1',m.id,m.build,m.size,m.sha256].join('|'))); };
 // 保存してある中身も、起動のたびに署名と中身を確かめる
 const usable=async r=>{ try{ if(!r||r.m.build<=C.build||!await signed(r.m)) return false; const b=new Uint8Array(r.body); // iPhone では Blob を保存できないので ArrayBuffer
  return b.length===r.m.size&&await sha(b)===r.m.sha256?new TextDecoder().decode(b):false; }catch(e){return false} };
 // 端末が manual() を呼ぶ版では、install() を押すまで新しい版に切りかえない
 const wait=(await get('manual')), hold=wait!==undefined&&wait===(await get('ran')), okb=await get('ok');
 let cur=C.build, html=base, from='付属'; const bad=(await get('bad'))||0;
 for(const k of ['next','prev']){ const r=await get(k); if(!r||r.m.build===bad) continue; if(k==='next'&&hold&&okb!==r.m.build){ say('インストール待ち',r.m.build); continue; } const t=(await get('try'))||{}; if(t.b===r.m.build&&t.n>=2){ say('起動できない版をやめる',r.m.build); await put({bad:r.m.build,[k]:null,try:null}).catch(()=>{}); continue; } const h=await usable(r); if(h){ html=h; cur=r.m.build; from=k; break; } say('使えない保存',k); }
 if(from!=='付属'){ const t=(await get('try'))||{}; await put({try:{b:cur,n:(t.b===cur?t.n:0)+1}}).catch(()=>{}); }
 await put({ran:cur,ok:cur}).catch(()=>{});
 const api={state:'none',build:0,manual:()=>put({manual:cur}).then(()=>true,()=>false),install:async()=>{ if(api.state!=='ready') return false; try{ await put({ok:api.build}); return true; }catch(e){ return false; } }}; window.PexteAutoUpdate=api;
 const ready=b=>{ api.build=b; api.state='ready'; };
 { const n=await get('next'); if(n&&n.m.build>cur&&n.m.build!==((await get('bad'))||0)&&await usable(n)) ready(n.m.build); }
 const top=Math.max(cur,(await get('bad'))||0); say('起動',cur,from); window.__autoBuild=cur;
 let ok=0; const iv=setInterval(()=>{ let v=false; try{v=scaffolding.vm.runtime.threads.length>0}catch(e){} if(v&&++ok===C.okSec){ clearInterval(iv); put({try:null}).catch(()=>{}); say('起動よし'); } },1000);
 // アプリの中の表示では fetch が動かない事がある。だめなら XMLHttpRequest で取る
 const late=(p,sec)=>new Promise((r,j)=>{ const t=setTimeout(()=>j('時間切れ'),sec*1000); p.then(v=>{clearTimeout(t);r(v)},e=>{clearTimeout(t);j(e)}); });
 const ways={ fetch:async u=>{ const q=await fetch(u,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'}); if(!q.ok) throw 'HTTP '+q.status; return q.arrayBuffer(); },
  xhr:u=>new Promise((r,j)=>{ const x=new XMLHttpRequest(); x.open('GET',u); x.responseType='arraybuffer'; x.onload=()=>x.status===200?r(x.response):j('HTTP '+x.status); x.onerror=()=>j('通信できない'); x.send(); }) };
 let way=null; const load=async(u,sec)=>{ if(way) return late(ways[way](u),sec); let e; for(const w of ['fetch','xhr']) try{ const b=await late(ways[w](u),sec); way=w; say('通信',w); return b; }catch(x){ e=x; say(w+' だめ',String(x).slice(0,60)); } throw e; };
 const check=async()=>{ let at='番号'; try{ const m=JSON.parse(new TextDecoder().decode(await load(C.url+'.json?t='+Date.now(),12))); at='署名'; if(!await signed(m)) return say('署名がちがう'); const have=await get('next'); if(m.build<=top||have&&have.m.build>=m.build) return say('新しい物なし'); at='中身'; if(api.state!=='ready') api.state='downloading'; const b=await load(C.url+'.html?b='+m.build,300); if(b.byteLength!==m.size||await sha(b)!==m.sha256) { if(api.state==='downloading') api.state='error'; return say('中身がちがう'); } at='保存'; const old=await get('next'); await put({next:{m,body:b},...(old&&old.m.build===cur?{prev:old}:{}),try:null}); ready(m.build); say('次に開くと新しい版',m.build); }catch(e){ if(api.state!=='ready') api.state='error'; say('取れない',at,String(e).slice(0,60)); } };
 setTimeout(check,C.delay*1000); document.open(); document.write(html); document.close();
})();
