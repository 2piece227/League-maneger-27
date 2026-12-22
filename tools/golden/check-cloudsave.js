// 계정 세이브 시험: node tools/golden/check-cloudsave.js <저장소 경로> <next.html|index.html> <포트> [예전 worker.js 경로]
//   miniflare 4가 필요하다: D=<miniflare를 설치한 mf 폴더의 위 폴더> (npm i miniflare@4 를 $D/mf에서)
// 두 기기(브라우저 컨텍스트 2개) + 진짜 worker.js(miniflare R2)로 계정 세이브 시험. 인자: 저장소 · 페이지 · 포트 · 서버(new|worker.js 경로)
const [,,root,page,port,wk]=process.argv,fs=require('fs'),http=require('http'),path=require('path');const {chromium}=require('playwright');
(async()=>{
 const {Miniflare,Response}=await import(process.env.D+'/mf/node_modules/miniflare/dist/src/index.js').then(m=>m.default?{...m.default,...m}:m);
 const mf=new Miniflare({modules:true,script:fs.readFileSync(wk||root+'/worker.js','utf8'),compatibilityDate:'2026-06-01',r2Buckets:['SAVES'],durableObjects:{ROOM:'Room',PRESENCE:'Presence'},outboundService:r=>{const t=(r.headers.get('Authorization')||'').slice(7);return new Response(JSON.stringify({id:t}),{status:t?200:401})}});
 let puts=0,down=false,lose=false;const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
 http.createServer(async(q,s)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(u.startsWith('/api/save')){const c=[];for await(const x of q)c.push(x);if(down){s.destroy();return}const h={...q.headers};delete h.connection;delete h.host;const b=Buffer.concat(c);const r=await mf.dispatchFetch('http://x'+q.url,{method:q.method,headers:h,body:b.length?b:undefined});if(q.method=='PUT')puts++;const o=Buffer.from(await r.arrayBuffer());if(lose&&q.method=='PUT'){s.destroy();return}const H={};r.headers.forEach((v,k)=>{if(!/length|encoding/.test(k))H[k]=v});s.writeHead(r.status,H);return s.end(o)}
  const f=path.join(root,u=='/'?page:u);fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});s.end(d)})}).listen(+port);
 const br=await chromium.launch();const errs=[];
 const dev=async(n,skew)=>{const c=await br.newContext({viewport:{width:390,height:844}});await c.route(u=>u.hostname!='localhost',r=>r.abort());const p=await c.newPage();p.on('pageerror',e=>errs.push(n+': '+e.message));
  p.boot=async()=>{await p.goto(`http://localhost:${port}/${page}`,{waitUntil:'load'});await p.waitForFunction(()=>typeof CloudSave!='undefined'&&typeof App!='undefined'&&BigStore.ok!==undefined,null,{timeout:30000});await p.waitForTimeout(1200);
   await p.evaluate(([port,skew])=>{Object.assign(Cloud,{on:()=>true,member:()=>true,user:()=>({id:'user-1'}),session:{user:{id:'user-1'}},ready:true,sb:async()=>({auth:{getSession:async()=>({data:{session:{access_token:'user-1',user:{id:'user-1'}}}})}})});CloudSave.base=()=>`http://localhost:${port}/api/save`;CloudSave.ns=()=>'dev';
    window.mk=(cid,day,tag='main')=>{const k=cid==='fz'?SaveSystem.FZ:SaveSystem.ckey(cid,tag);SaveSystem.put(k,{version:1,savedAt:(()=>{const D0=Date,n=Date.now()+skew;const M=SaveSystem.metas(),t=Object.keys(M).filter(x=>x.startsWith(cid==='fz'?SaveSystem.FZ:SaveSystem.ckey(cid,''))).map(x=>M[x].savedAt).sort().pop()||'';const i=new Date(n).toISOString();return t>=i?new Date(Date.parse(t)+1).toISOString():i})(),date:day,label:'시험 · T1',fantasy:cid==='fz',team:{short:'T1'},state:{cid,day,fantasy:cid==='fz'}});return k};
    window.day=cid=>{const k=cid==='fz'?SaveSystem.fantasy()&&SaveSystem.FZ:(SaveSystem.careers().find(c=>c.cid===cid)||{last:{}}).last.k;const d=k&&Store.get(k);return d&&d.state.day};
    window.push=async()=>{const P=Object.entries(CloudSave._pend);let r=[];for(const[s,k]of P){delete CloudSave._pend[s];clearTimeout(CloudSave._timer[s]);r.push(await CloudSave.up(k).then(x=>x,e=>e.message))}return r.join()};
    window.modal=()=>document.querySelector('#modal-root .modal-head')?.textContent||'';window.pick=t=>[...document.querySelectorAll('#modal-root .modal-foot button')].find(b=>b.textContent.includes(t)).click()},[port,skew])};await p.boot();return p};
 let bad=0;const ok=(c,t,x)=>{if(!c)bad++;console.log((c?'통과 ':'실패 ')+t+(c?'':' → '+JSON.stringify(x)))};const e=(p,f,a)=>p.evaluate(f,a);const w=ms=>new Promise(r=>setTimeout(r,ms));
 const [A,B]=await Promise.all([dev('A',0),dev('B',-3*864e5)]);   // B는 시계가 3일 늦다
 try{
 await e(A,()=>CloudSave.sync());await e(A,()=>mk('c1','d1'));let r=await e(A,()=>push());ok(r==='true','A가 처음 올림',r);
 await e(B,()=>CloudSave.sync());ok(await e(B,()=>day('c1'))==='d1','B가 받음',await e(B,()=>day('c1')));
 if(!wk){
 await e(B,()=>mk('c1','d2'));r=await e(B,()=>push());ok(r==='true','시계 늦은 B가 이어서 올림',r);
 await e(A,()=>CloudSave.sync());ok(await e(A,()=>day('c1'))==='d2','A가 시계 늦은 B의 진행을 받음',await e(A,()=>day('c1')));
 let n=puts;await e(A,()=>CloudSave.sync());await e(B,()=>CloudSave.sync());ok(puts===n,'바뀐 것이 없으면 안 올림',puts-n);
 await e(A,()=>mk('c1','d3a'));await e(A,()=>push());await e(B,()=>mk('c1','d3b'));r=await e(B,()=>push());ok(r==='conflict'&&(await e(B,()=>modal())).includes('다른 기기'),'양쪽 진행: B에게 묻는다',[r,await e(B,()=>modal())]);
 await B.screenshot({path:process.env.D+'/cs-'+port+'.png'});ok(await e(B,()=>document.documentElement.scrollWidth<=innerWidth),'묻는 창 휴대폰 폭');
 await e(B,()=>CloudSave.sync());ok(await e(B,()=>day('c1'))==='d3b','고르기 전에는 그대로');
 await e(B,()=>pick('계정 것'));await w(500);ok(await e(B,()=>day('c1'))==='d3a','계정 것 고름',await e(B,()=>day('c1')));
 await e(B,()=>mk('c1','d4b'));await e(B,()=>push());await e(A,()=>mk('c1','d4a'));r=await e(A,()=>push());await e(A,()=>pick('이 기기'));await w(500);await e(B,()=>CloudSave.sync());ok(r==='conflict'&&await e(B,()=>day('c1'))==='d4a','이 기기 것 고름 → B도 받음',[r,await e(B,()=>day('c1'))]);
 // 다른 칸(자동 저장)이 더 늦은 시각일 때
 await e(A,()=>mk('c1','d5','auto'));await e(A,()=>push());await e(B,()=>CloudSave.sync());await e(B,()=>mk('c1','d6'));await e(B,()=>push());await e(A,()=>CloudSave.sync());ok(await e(A,()=>day('c1'))==='d6','받은 것이 이어하기에 뜬다',await e(A,()=>day('c1')));
 // 끊김: 못 올린 진행이 남아 있다가 다음에 올라간다
 down=true;await e(A,()=>mk('c1','d7'));r=await e(A,()=>push());down=false;await A.boot();await e(A,()=>CloudSave.sync());await e(B,()=>CloudSave.sync());ok(await e(B,()=>day('c1'))==='d7','끊겨서 못 올린 것이 새로고침 뒤 올라감',[r,await e(B,()=>day('c1'))]);
 // 올렸는데 답을 못 받음 → 묻지 않고 이어진다
 await e(A,()=>mk('c1','d8'));lose=true;r=await e(A,()=>push());lose=false;await e(A,()=>mk('c1','d9'));const r2=await e(A,()=>push());ok(r!=='true'&&r2==='true'&&!await e(A,()=>modal()),'답을 못 받은 올리기는 묻지 않는다',[r,r2]);
 // 동시에
 await e(B,()=>CloudSave.sync());await Promise.all([e(A,()=>mk('c1','xa')),e(B,()=>mk('c1','xb'))]);const z=await Promise.all([e(A,()=>push()),e(B,()=>push())]);ok(z.filter(x=>x==='true').length===1&&z.includes('conflict'),'동시에 올리면 하나만',z);
 const L=z[0]==='conflict'?A:B;await e(L,()=>pick('계정 것'));await w(500);ok(await e(A,()=>day('c1'))===await e(B,()=>day('c1')),'고른 뒤 둘이 같다');
 // 판타지: 새로 시작(지우고 새로)
 await e(A,()=>mk('fz','f1'));await e(A,()=>push());await e(B,()=>CloudSave.sync());await e(A,()=>{SaveSystem.dropFantasy();mk('fz','f2')});r=await e(A,()=>push());ok(r==='true'&&!await e(A,()=>modal()),'새 판타지는 묻지 않고 올림',r);await e(B,()=>CloudSave.sync());ok(await e(B,()=>day('fz'))==='f2','B도 새 판타지',await e(B,()=>day('fz')));
 // 지우기
 await e(A,()=>SaveSystem.removeCareer('c1'));await w(400);await e(B,()=>CloudSave.sync());const l=await e(B,()=>CloudSave.list().then(x=>x.map(s=>s.slot).join()));ok(l==='fz','지운 커리어를 B가 되살리지 않는다',l);
 // 번호가 없던 예전 유저: 같으면 번호만 받고, 이 기기가 더 최근이면 올리고, 계정이 더 최근이면 받는다
 await e(A,()=>mk('c2','m1'));await e(A,()=>push());await e(B,()=>CloudSave.sync());await e(A,()=>localStorage.removeItem('lm27.cloudRev'));let q=puts;await e(A,()=>CloudSave.sync());ok(puts===q&&await e(A,()=>!!CloudSave.rec('c-c2').rev),'예전 유저: 같으면 번호만');
 await e(A,()=>{localStorage.removeItem('lm27.cloudRev');mk('c2','m2')});await e(A,()=>CloudSave.sync());await e(B,()=>CloudSave.sync());ok(await e(B,()=>day('c2'))==='m2'&&!await e(A,()=>modal()),'예전 유저: 이 기기가 최근이면 올림',await e(B,()=>day('c2')));
 await e(A,()=>mk('c2','m3'));await e(A,()=>push());await e(B,()=>{localStorage.removeItem('lm27.cloudRev')});await e(B,()=>CloudSave.sync());ok(await e(B,()=>day('c2'))==='m3'&&!await e(B,()=>modal()),'예전 유저: 계정이 최근이면 받음',await e(B,()=>day('c2')));
 await e(A,()=>SaveSystem.removeCareer('c2'));await w(300);
 // 하고 있는 판: 다른 기기가 먼저 저장 → 묻고, 계정 것을 고르면 그 저장으로 다시 들어간다
 await e(A,()=>{App.careerActive=true;App.state.fantasy=true});await e(B,()=>mk('fz','f3'));await e(B,()=>push());await e(A,()=>CloudSave.sync());ok((await e(A,()=>modal())).includes('다른 기기')&&await e(A,()=>Store.get(SaveSystem.FZ).state.day)==='f2','하고 있는 판은 바로 바꾸지 않고 묻는다');
 await e(A,()=>{SaveSystem.restart=p=>{window._re=[p.state.day,App.careerActive]};pick('계정 것')});await w(500);r=await e(A,()=>window._re);ok(r&&r[0]==='f3'&&r[1]===false,'계정 것으로 다시 들어감',r);
 }else{ // 라이브의 지금 서버(번호 없음)
 await w(20);await e(A,()=>mk('c1','d2'));r=await e(A,()=>push());await e(B,()=>CloudSave.sync());ok(r==='true'&&await e(B,()=>day('c1'))==='d2'&&!await e(A,()=>localStorage.getItem('lm27.cloudRev')),'예전 서버: 예전처럼 최근 것',[r,await e(B,()=>day('c1'))]);
 }}catch(x){bad++;console.log('멈춤',x.message.slice(0,400))}
 console.log('페이지 오류',errs.length,errs.slice(0,3));console.log(bad?'실패 '+bad:'모두 통과');await br.close();await mf.dispose();process.exit(0)})();
