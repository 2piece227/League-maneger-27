// 모든 챔피언을 강제로 출전시켜 옛 엔진 ↔ 새 엔진 비교 (정답지에 안 나온 챔피언까지): node tools/golden/check-champs.js [판 수=72] [--nospec]
//   --nospec: 스킬 명세(Kit3)를 모두 빼고 — 명세 없는 새 챔피언이 나왔을 때의 예비 경로를 본다
//   네 조각으로 나눠 동시에 돈다 (72판 약 1분)
const NOSPEC=process.argv.includes('--nospec');
if(!process.env.SWEEP){const {spawn}=require('child_process'),N=+process.argv.slice(2).find(x=>/^\d+$/.test(x))||72,K=4;Promise.all([...Array(K).keys()].map(k=>new Promise(ok=>{let t='';const c=spawn(process.execPath,[__filename,k,K,N,...(NOSPEC?['--nospec']:[])],{env:{...process.env,SWEEP:1}});c.stdout.on('data',d=>t+=d);c.stderr.on('data',d=>t+=d);c.on('close',()=>{try{ok(JSON.parse(t.trim().split('\n').pop()))}catch(e){console.error(t.slice(0,2000));process.exit(1)}})}))).then(L=>{const seen=new Set(L.flatMap(x=>x.seen)),bad=L.flatMap(x=>x.다름),same=L.reduce((s,x)=>s+x.같음,0);console.log(`챔피언 ${seen.size}명 출전 · 같음 ${same}/${same+bad.length}${NOSPEC?' · 명세 없이':''}`);bad.slice(0,8).forEach(b=>console.log(' 다름',b.join(' | ')));process.exit(bad.length?1:0)});return}
const R=__dirname+'/';const NE=require(R+'node-engine.js'),G=require(R+'v3-golden.json');const [k,K,N]=process.argv.slice(2).map(Number);
const cut=s=>s.replace(/\['B', 'R'\]\.forEach\(k => \{ const I = input\.sides\[k\][^\n]*\n/,'\n');
(async()=>{const o=await NE.load({}),n=await NE.load({next:['engine']});const src=cut(NE.makeRun.toString());if(src===NE.makeRun.toString())throw 'cut';const mk=new Function('return '+src)();const ro=mk(o.ctx),rn=mk(n.ctx);
const L=o.ctx.Champions.list.map(c=>c.id).sort(),roles=['TOP','JGL','MID','BOT','SUP'];const main=c=>{const x=o.ctx.Stats.champs[o.ctx.Stats.name(c)];const r=x&&x.roles||{};return roles.slice().sort((a,b)=>((r[b]||{}).g||0)-((r[a]||{}).g||0))};
if(NOSPEC)for(const X of [o,n])for(const c of Object.keys(X.ctx.Kit3.S))delete X.ctx.Kit3.S[c];const seen=new Set();let same=0;const bad=[],err=[];
for(let i=k;i<N;i+=K){const inp=JSON.parse(JSON.stringify(G.games[(i*7)%G.games.length].input));inp.id='sweep'+i;
 // 10명씩 차례로, 바퀴마다 섞는 간격을 바꿔 조합 · 진영이 달라지게
 const lap=Math.floor(i*10/L.length),step=[1,7,11,17,23,29,31][lap%7],picks=[];for(let j=0;picks.length<10;j++){const c=L[((i*10+j)*step+lap*3)%L.length];if(!picks.includes(c))picks.push(c);}
 const slots=inp.players.map((p,x)=>x),left=picks.slice();
 for(const x of slots){const p=inp.players[x];left.sort((a,b)=>main(a).indexOf(p.role)-main(b).indexOf(p.role));const c=left.shift();const s=inp.sides[p.side];s.picks[s.picks.indexOf(p.c)]='#'+c;p.c=c;seen.add(c);}
 for(const s of ['B','R'])inp.sides[s].picks=inp.sides[s].picks.map(c=>c.replace('#',''));
 let a,b;try{a=JSON.stringify(ro(inp))}catch(e){a='ERR '+e.message}try{b=JSON.stringify(rn(inp))}catch(e){b='ERR '+e.message;}
 if(b.startsWith('ERR')||a.startsWith('ERR'))err.push([i,a.slice(0,90),b.slice(0,90)]);if(a===b)same++;else bad.push([i,picks.join(' '),a.slice(0,70),b.slice(0,70)]);}
const E=n.ctx,nospec=L.filter(c=>!E.Kit3.S[c]);
console.log(JSON.stringify({조각:k,같음:same,다름:bad,오류:err,챔피언:seen.size,전체:L.length,명세없음:nospec,seen:[...seen]}));})().catch(e=>{console.error(e);process.exit(1)});
