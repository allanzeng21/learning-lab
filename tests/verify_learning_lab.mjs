import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {spawnSync} from "node:child_process";
const root=new URL("../site/js/",import.meta.url);
const read=name=>readFileSync(new URL(name,root),"utf8");
const source=name=>read(name).replace(/^import .*;$/gm,"").replace(/^export /gm,"").replaceAll("import.meta.url",JSON.stringify(new URL(name,root).href));
for(const file of readdirSync(root).filter(s=>s.endsWith(".js"))){
  const check=spawnSync(process.execPath,["--input-type=module","--check"],{input:read(file),encoding:"utf8"});
  assert.equal(check.status,0,file+": "+check.stderr);
}
const stored={};const storage={getItem:k=>stored[k]??null,setItem:(k,v)=>stored[k]=v};
const progressFactory=new Function("localStorage",source("progress.js")+"\nreturn {progress,today};");
const {progress,today}=progressFactory(storage);
progress.setCode("draft","latest");
assert.equal(progress.getCode("draft"),"latest");
assert.equal(JSON.parse(progress.exportJson()).code.draft,"latest");
progress.setCode("draft","old delayed write");
progress.importJson(JSON.stringify({version:1,passed:{},completed:{},code:{draft:"imported"}}));
await new Promise(r=>setTimeout(r,450));
assert.equal(progress.getCode("draft"),"imported");
progress.setCode("draft","page exit");progress.flushCode();
assert.equal(progressFactory(storage).progress.getCode("draft"),"page exit");
progress.recordRecall("focus:a","again");
assert.equal(progress.recallOf("focus:a").due,today());
progress.recordRecall("focus:a","good");progress.recordRecall("focus:a","good");
assert.equal(progress.recallOf("focus:a").level,0);
progress.recordCoding("b",{passed:false,category:"indexing",firstCheck:true,hintUsed:false});
const {selectPractice}=new Function("progress",source("coding-coach.js")+"\nreturn {selectPractice};")(progress);
assert.deepEqual(selectPractice([{key:"04",problems:[{id:"a"},{id:"b"},{id:"c"}]},{key:"17",problems:[{id:"d"}]}],["04"]).map(x=>x.p.id),["b","a","c"]);
const {collectPractice,buildSet}=new Function("progress","today",source("practice.js")+"\nreturn {collectPractice,buildSet};")(progress,today);
progress.markPassed("p-due");progress.get().reviews["p-due"].due="2020-01-01";
progress.recordAnswer("q-missed",false);
const row={key:"04",lesson:{n:4,title:"x"},problems:[{id:"p-due"},{id:"b"},{id:"p-new"}],questions:["q-missed","q1","q2","q3","q4"].map(id=>({id}))};
const later={key:"05",lesson:{n:5,title:"y"},problems:[{id:"p-later"}],questions:[{id:"q-later"}]};
const picked=collectPractice({rows:[row,later],quizById:new Map([["q-missed",{question:row.questions[0],lesson:row.lesson,key:"04"}]])},["04"],[]);
assert.deepEqual(picked.map(x=>x.id),["p-due","q-missed","b","q1","q2","q3","p-new","q4"]);
assert.deepEqual(buildSet(picked).set.map(x=>x.id),["p-due","q-missed","b","q1","q2","q3","p-new","q4"]);
assert.deepEqual(buildSet(picked,4).set.map(x=>x.id),["p-due","q-missed","q1","q2","q3","q4"]);
progress.setStep("04","lab");
const {diagnose,tutorBrief,lessonConcept}=new Function(source("debug-coach.js")+"\nreturn {diagnose,tutorBrief,lessonConcept};")();
for(const [error,expected] of [["SyntaxError: invalid syntax","syntax"],["NameError: name is not defined","names"],["AttributeError: has no attribute","methods"],["IndexError: out of range","indexing"],["KeyError: x","dictionary"],["TypeError: object has no len()","types"]])assert.equal(diagnose({error}).key,expected);
assert.equal(diagnose({results:[{passed:false,actual:"None"}]}).key,"return");
assert.equal(diagnose({timedOut:true}).key,"timeout");
{
  const md=readFileSync(new URL("../content/lesson04/lesson.md",root),"utf8"),concept=lessonConcept(md);
  assert.equal(concept.title,"Lesson 4 · Strings and lists");
  assert.match(concept.goal,/^turn messy text/);
  assert.ok(concept.topics.includes("Indexing and slicing"));
  const problem={id:"l04-x",title:"Clean a ticker",spec:"Write `clean`."};
  const failed=[{passed:true,name:"ok"},{passed:false,name:"first",actual:"1",expected:"2",message:"Off by one."},{passed:false,name:"second",actual:"3",expected:"4"}];
  const text=tutorBrief(problem,"my attempt",{results:failed},concept);
  for(const part of ["Lesson 4 · Strings and lists","Indexing and slicing","Clean a ticker","Write `clean`.","my attempt","first","Got: 1","Expected: 2","Off by one.","one hint","fresh attempt"])assert.ok(text.includes(part),part);
  assert.ok(!text.includes("second"),"only the first relevant feedback");
  const crash=tutorBrief(problem,"x",{error:"NameError: y",friendly:"Check the spelling.",results:failed},concept);
  assert.ok(crash.includes("NameError: y")&&crash.includes("Check the spelling.")&&!crash.includes("Got: 1"));
  assert.ok(tutorBrief(problem,"x",{timedOut:true}).includes("timed out"),"works without a lesson concept");
  for(const hidden of [[{...problem,hide_expected:true},{}],[problem,{hide_expected:true}]]){
    const brief=tutorBrief(hidden[0],"x",{results:[{passed:false,name:"n",actual:"0",expected:"SECRET",message:"Expected SECRET",...hidden[1]}]},concept);
    assert.ok(!brief.includes("SECRET"));assert.ok(brief.includes("hidden"));
  }
}
assert.ok(!tutorBrief({title:"x",hide_expected:true},"code",{results:[{passed:false,actual:"0",expected:"SECRET"}]}).includes("SECRET"));
// Two open tabs share one storage key. A save in one must not erase the other's work.
{
  const shared={};const disk={getItem:k=>shared[k]??null,setItem:(k,v)=>shared[k]=v};
  const saved=()=>JSON.parse(shared["btcprep:v1"]);
  const seed=progressFactory(disk).progress;
  seed.setCode("keep","old");seed.setCode("cleared","old");seed.flushCode();
  const recallTab=progressFactory(disk).progress,lessonTab=progressFactory(disk).progress;
  lessonTab.setCode("l04-a","attempt");lessonTab.flushCode();
  lessonTab.markPassed("l04-a");lessonTab.toggleFlag("l04-a");lessonTab.clearCode("cleared");
  recallTab.recordRecall("focus:a","good");
  assert.equal(saved().code["l04-a"],"attempt");
  assert.ok(saved().passed["l04-a"]&&saved().flags["l04-a"]&&saved().recall["focus:a"]);
  assert.equal(saved().code.cleared,undefined,"a draft cleared in one tab must stay cleared");
  assert.equal(saved().code.keep,"old");
  recallTab.setCode("l05-b","typing");lessonTab.setScroll("04",900);recallTab.flushCode();
  assert.equal(saved().code["l05-b"],"typing");assert.equal(saved().scroll["04"],900);
  shared["btcprep:v1"]=JSON.stringify({...saved(),steps:{"04":"practice"}});
  lessonTab.setCompleted("04",true);
  assert.equal(saved().steps["04"],"practice","fields from another site version must survive");
  recallTab.importJson(JSON.stringify({version:1,passed:{},completed:{},code:{only:"imported"}}));
  assert.deepEqual(saved().code,{only:"imported"},"import replaces, never merges");
  lessonTab.recordRecall("focus:b","again");
  assert.deepEqual(saved().code,{only:"imported"});assert.deepEqual(saved().passed,{});
  lessonTab.resetAll();recallTab.logActivity();
  assert.deepEqual(saved().code,{},"a reset in one tab must not be undone by another");
}
const exported=progress.exportJson();progress.setCode("draft","stray");progress.resetAll();
await new Promise(r=>setTimeout(r,450));
assert.equal(progress.getCode("draft"),undefined);
assert.equal(progress.codingOf("b"),null);
progress.importJson(exported);assert.equal(progress.codingOf("b").lastCategory,"indexing");assert.equal(progress.getStep("04"),"lab");

let startupFailures=1,packageFailures=1,instances=0;
class WorkerMock {
  constructor(){instances++;this.terminated=false;}
  terminate(){this.terminated=true;}
  postMessage(msg){
    if(msg.type==="run"&&msg.code==="hang")return;
    queueMicrotask(()=>{
      if(this.terminated)return;
      if(msg.type==="init"&&startupFailures-->0){this.onmessage({data:{id:msg.id,ok:false,error:"init failed"}});return;}
      if(msg.type==="packages"&&packageFailures-->0){this.onmessage({data:{id:msg.id,ok:false,error:"package failed"}});return;}
      this.onmessage({data:{id:msg.id,ok:true,result:{stdout:"ok"}}});
    });
  }
}
const timers=(fn,ms)=>setTimeout(fn,ms===5000?10:ms);
const {runPython}=new Function("Worker","setTimeout","clearTimeout",source("runner.js")+"\nreturn {runPython};")(WorkerMock,timers,clearTimeout);
await assert.rejects(runPython("x"),/init failed/);
assert.equal((await runPython("x")).stdout,"ok");
await assert.rejects(runPython("x",{packages:["numpy"]}),/package failed/);
assert.equal((await runPython("x",{packages:["numpy"]})).stdout,"ok");
assert.deepEqual(await runPython("hang"),{timedOut:true});
assert.equal(instances,4,"a timeout restarts Python before the next run");
assert.equal((await runPython("x")).stdout,"ok");
assert.equal(instances,4);
{
  const {makePrices,score,DATASETS,DAYS,TRAIN_DAYS}=new Function(source("backtest-engine.js")+"\nreturn {makePrices,score,DATASETS,DAYS,TRAIN_DAYS};")();
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} is not ${b}`);
  // Lesson 36's worked example: gross +0.0240, costs 0.0025, net +0.0215.
  const moves=[0.01,-0.005,-0.02,0.004,0.01,0.003],prices=moves.reduce((p,r)=>[...p,p.at(-1)*(1+r)],[100]);
  const day=score(prices,[1,1,-1,-1,0,1],5);
  near(day.gross,0.024);near(day.cost,0.0025);near(day.net,0.0215);assert.equal(day.turnover,5);
  // Lesson 36's l36-sharpe example: 5.66.
  const daily=[0.01,-0.005,0.002,0.004,-0.001];
  assert.equal(score(daily.reduce((p,r)=>[...p,p.at(-1)*(1+r)],[1]),daily.map(()=>1),0).sharpe.toFixed(2),"5.66");
  near(score([100,110,99,99],[1,1,1],0).drawdown,0.1);
  assert.equal(score([100,101],[0],5).sharpe,0);
  const pos=Array.from({length:DAYS},(_,i)=>i%3-1);
  for(const kind of Object.keys(DATASETS)){
    const p=makePrices(kind);
    assert.equal(p.length,DAYS+1);assert.deepEqual(p,makePrices(kind));assert.ok(p.every(x=>x>0));
    near(score(p,pos,5,0,TRAIN_DAYS).net+score(p,pos,5,TRAIN_DAYS).net,score(p,pos,5).net);
  }
  assert.deepEqual(makePrices("noise").slice(0,4),[100,102.37,102.78,103.92],"every browser gets the same prices");
}
{
  const {createBook,startingBook,averagePrice,nextOrder}=new Function(source("orderbook-engine.js")+"\nreturn {createBook,startingBook,averagePrice,nextOrder};")();
  const {randomFrom}=new Function(source("backtest-engine.js")+"\nreturn {randomFrom};")();
  const levels=(b,side)=>b.depth(side).map(l=>[l.price,l.qty]),fills=r=>r.trades.map(t=>[t.buy,t.sell,t.price,t.qty]);
  // Lesson 16's demo, line by line.
  const e=startingBook();
  assert.deepEqual([levels(e,"SELL"),levels(e,"BUY")],[[[10005,120],[10010,100]],[[9995,80],[9990,40]]]);
  assert.deepEqual(fills(e.submit("b3","BUY",90,10005)),[["b3","s2",10005,50],["b3","s3",10005,40]]);
  assert.deepEqual(e.depth("SELL")[0].orders,[{id:"s3",qty:30}],"a part-filled order keeps its place");
  assert.deepEqual([e.cancel("s3"),e.cancel("s3")],[true,false]);
  assert.deepEqual(fills(e.submit("m1","SELL",100)),[["b1","m1",9995,80],["b2","m1",9990,20]]);
  const last=e.submit("b4","BUY",120,10010);
  assert.deepEqual([fills(last),last.filled,last.rested,last.dropped],[[["b4","s1",10010,100]],100,20,0]);
  assert.deepEqual([levels(e,"SELL"),levels(e,"BUY")],[[],[[10010,20],[9990,20]]]);
  const swept=e.submit("m2","SELL",50);
  assert.deepEqual([swept.filled,swept.rested,swept.dropped,e.depth("SELL")],[40,0,10,[]],"a market order never rests");
  assert.equal(averagePrice([{price:10005,qty:50},{price:10006,qty:30},{price:10010,qty:20}]),10006.3);
  e.submit("a","BUY",5,100);
  for(const bad of [["a","BUY",1,99],["x","HOLD",1,99],["x","BUY",0,99],["x","BUY",1.5,99],["x","BUY",NaN,99],["x","BUY",1,99.5],["x","BUY",1,0]])assert.throws(()=>e.submit(...bad));
  assert.deepEqual(levels(e,"BUY"),[[100,5]],"a refused order changes nothing");
  // Random orders against a slow engine that rescans every order for each trade.
  const random=randomFrom(16),pick=n=>Math.floor(random()*n),book=createBook();let slow=[];
  for(let i=0;i<4000;i++){
    if(random()<0.2&&slow.length){const o=slow[pick(slow.length)];assert.ok(book.cancel(o.id));slow=slow.filter(x=>x!==o);}
    else{
      const side=pick(2)?"BUY":"SELL",qty=1+pick(30),price=random()<0.2?null:90+pick(21),want=[],sign=side==="BUY"?1:-1;let left=qty;
      while(left){
        const match=slow.filter(o=>o.side!==side&&(price===null||sign*o.price<=sign*price)).sort((a,b)=>sign*(a.price-b.price)||a.seq-b.seq)[0];
        if(!match)break;
        const size=Math.min(left,match.qty);want.push(side==="BUY"?["o"+i,match.id,match.price,size]:[match.id,"o"+i,match.price,size]);
        left-=size;match.qty-=size;slow=slow.filter(o=>o.qty);
      }
      if(left&&price!==null)slow.push({id:"o"+i,side,price,qty:left,seq:i});
      assert.deepEqual(fills(book.submit("o"+i,side,qty,price)),want);
    }
    for(const side of ["BUY","SELL"]){const sign=side==="BUY"?-1:1;
      assert.deepEqual(book.depth(side).flatMap(l=>l.orders.map(o=>[l.price,o.id,o.qty])),slow.filter(o=>o.side===side).sort((a,b)=>sign*(a.price-b.price)||a.seq-b.seq).map(o=>[o.price,o.id,o.qty]));}
  }
  // Simulated traders: repeatable, always valid, never cancel the learner's order, and keep both sides trading.
  const play=()=>{const b=startingBook(),r=randomFrom(16),m={fair:10000,count:0,isMine:id=>id==="y1"},log=[];b.submit("y1","BUY",10,5000);let thin=0;
    for(let i=0;i<2000;i++){const n=nextOrder(b,m,r);if(n.cancel){assert.notEqual(n.cancel,"y1");assert.ok(b.cancel(n.cancel));}else b.submit(...n.order);log.push(n);if(!b.depth("SELL").length||b.depth("BUY").length<2)thin++;assert.ok(b.best("SELL")===null||b.best("BUY")<b.best("SELL"));}
    return {log,thin,size:b.depth("BUY").length+b.depth("SELL").length};};
  const one=play();assert.deepEqual(one,play());assert.ok(one.thin<100,`one side was empty ${one.thin} times`);assert.ok(one.size<60,`${one.size} levels`);
}
console.log("Verified module syntax, draft persistence/import/reset, recall and retry selection, tutoring privacy, and Python startup/package/timeout recovery.");
