import assert from "node:assert/strict";
import fs,{readFileSync,readdirSync} from "node:fs";
import os from "node:os";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {ENGINE_SOURCE,firstMismatch,loadEngine,pythonAnswers,script,siteAnswers} from "./compare_engine.mjs";
const root=new URL("../site/js/",import.meta.url);
const read=name=>readFileSync(new URL(name,root),"utf8");
const source=name=>read(name).replace(/^import .*;$/gm,"").replace(/^export /gm,"").replaceAll("import.meta.url",JSON.stringify(new URL(name,root).href));
for(const file of readdirSync(root).filter(s=>s.endsWith(".js"))){
  const check=spawnSync(process.execPath,["--input-type=module","--check"],{input:read(file),encoding:"utf8"});
  assert.equal(check.status,0,file+": "+check.stderr);
}
const stored={};const storage={getItem:k=>stored[k]??null,setItem:(k,v)=>stored[k]=v};
const progressModule=new Function("localStorage","Date","globalThis","setTimeout","clearTimeout","Math",source("progress.js")+"\nreturn {progress,today};");
const progressFactory=(storage,clock=Date,page={},timers=globalThis)=>progressModule(storage,clock,page,timers.setTimeout,timers.clearTimeout,timers.Math);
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
const masteryOf=progress=>new Function("progress",source("mastery.js")+"\nreturn {PREREQS,practiceOf,problemState,lessonEvidence,isStuck,reasonFor,recommend};")(progress);
const coachOf=(progress,m)=>new Function("progress","practiceOf","problemState","reasonFor","recommend",source("coding-coach.js")+"\nreturn {selectPractice};")(progress,m.practiceOf,m.problemState,m.reasonFor,m.recommend);
const {selectPractice}=coachOf(progress,masteryOf(progress));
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

// Mastery: what counts as evidence, and what the evidence recommends.
{
  let now;const at=iso=>{now=Date.parse(iso);};
  class Clock extends Date{constructor(...a){a.length?super(...a):super(now);}static now(){return now;}}
  at("2026-12-28T20:00:00Z");
  const fresh=data=>{
    const disk={"btcprep:v1":JSON.stringify({version:1,passed:{},completed:{},code:{},...data})};
    const lib=progressFactory({getItem:k=>disk[k]??null,setItem:(k,v)=>disk[k]=v},Clock);
    const m=masteryOf(lib.progress);
    return {p:lib.progress,today:lib.today,m,...coachOf(lib.progress,m),saved:()=>JSON.parse(disk["btcprep:v1"]),tab:()=>openTab(disk),reload:()=>fresh(JSON.parse(disk["btcprep:v1"]))};
  };
  const openTab=disk=>{
    const lib=progressFactory({getItem:k=>disk[k]??null,setItem:(k,v)=>disk[k]=v},Clock);
    return {p:lib.progress,m:masteryOf(lib.progress)};
  };
  // The same calls, in the same order, as problemCard makes for one Check.
  const check=(t,id,passed,{first=true,fresh=false,category="logic"}={})=>{
    const hint=t.p.hintOpened(id,{fresh});
    if(first&&fresh)t.p.recordReview(id,passed&&!hint);
    t.p.recordCoding(id,{passed,category,firstCheck:first,hintUsed:hint,fresh});
    if(passed)t.p.markPassed(id);
    return t.m.problemState(id);
  };
  const later=()=>{now+=2*864e5;}; // the review day has come
  const old="2026-11-01T12:00:00.000Z";

  let t=fresh({});
  assert.equal(t.m.problemState("a"),"new");
  assert.equal(check(t,"a",false),"retry","a wrong answer asks for a retry");
  assert.equal(check(t,"a",false,{first:false}),"retry");
  assert.equal(t.p.codingOf("a").misses,2);
  t=t.reload();
  assert.equal(check(t,"a",true),"assisted","failed Checks still count after a page reload");
  assert.equal(t.p.codingOf("a").firstPasses,0);assert.equal(t.p.codingOf("a").misses,0);
  for(let i=0;i<3;i++)assert.equal(check(t,"a",true),"assisted","checking the same draft again is not evidence");
  assert.equal(t.p.codingOf("a").firstPasses,0);

  t=fresh({});t.p.recordHint("h");
  assert.equal(t.p.codingOf("h"),null,"opening a hint is not an attempt");assert.equal(t.m.problemState("h"),"new");
  t=t.reload();
  assert.equal(check(t,"h",true),"assisted","a hint still counts after a page reload");
  assert.equal(t.p.hintOpened("h"),false,"a pass closes the hint");
  assert.equal(check(t,"h",true,{fresh:true}),"assisted","solving it again the same day does not show mastery");
  later();
  assert.equal(check(t,"h",true,{fresh:true}),"shown","a later clean solve does");
  assert.equal(check(t,"h",false,{fresh:true}),"retry");
  assert.equal(check(t,"h",true,{first:false,fresh:true}),"assisted","mastery is lost on a miss and must be shown again");
  later();t.p.recordHint("h");
  assert.equal(check(t,"h",true,{fresh:true}),"assisted","a hint on the review day blocks it");

  t=fresh({});
  assert.equal(check(t,"c",true),"passed","an unaided first pass is not mastery yet");
  assert.equal(t.p.codingOf("c").firstPasses,1);
  t.p.setCompleted("04",true);
  assert.equal(t.m.problemState("c"),"passed","completing a lesson adds no evidence");
  assert.deepEqual(t.m.lessonEvidence([{id:"c"},{id:"d"}]),{total:2,passed:1,shown:0});
  later();assert.equal(check(t,"c",true,{fresh:true}),"shown","a due retry in the coach counts too");
  assert.equal(t.p.reviewOf("c").level,1);

  // Saves from before this evidence existed: nothing is rewritten, and nothing is overstated.
  const legacy={passed:{p1:old,p2:old,p3:old,p4:old,p5:old},completed:{"04":old},code:{p1:"draft"},
    reviews:{p2:{level:2,due:"2099-01-01",last:"2026-11-20"}},
    coding:{p3:{attempts:3,failures:2,firstPasses:0,lastPassed:true,lastCategory:"passed",last:old},p4:{attempts:2,failures:1,firstPasses:1,lastPassed:false,lastCategory:"syntax",last:old},p5:{attempts:1,failures:0,firstPasses:1,lastPassed:true,lastCategory:"passed",last:old}}};
  t=fresh(legacy);
  assert.deepEqual(["p1","p2","p3","p4","p5"].map(t.m.problemState),["passed","shown","assisted","retry","passed"]);
  assert.equal(t.m.reasonFor("p4","04"),"Last Check failed (syntax)");
  assert.deepEqual(t.saved().coding,legacy.coding,"reading old progress must not rewrite it");
  assert.equal(check(t,"p4",true),"passed","an earlier clean pass is not turned into a helped one");
  check(t,"p3",false,{category:"indexing"});
  assert.deepEqual([t.p.codingOf("p3").attempts,t.p.codingOf("p3").failures,t.p.codingOf("p3").helped],[4,3,true]);
  const copy=fresh({});copy.p.importJson(t.p.exportJson());
  assert.deepEqual(copy.p.get().coding,t.p.get().coding,"the evidence survives export and import");
  assert.equal(copy.p.getCode("p1"),"draft");
  copy.p.importJson(JSON.stringify({version:1,passed:{x:old},completed:{},code:{}}));
  assert.equal(copy.m.problemState("x"),"passed");
  t=fresh({coding:{bad:"text",worse:{attempts:"3"},none:null}});
  assert.deepEqual(["bad","worse","none"].map(t.m.problemState),["new","new","new"]);t.p.recordHint("bad");check(t,"bad",false);
  assert.equal(t.p.codingOf("bad").attempts,1);

  // Day boundaries and time zones. A new calendar day is not enough: it can arrive two minutes later.
  const zone=process.env.TZ, solveAgain=(first,again,z1="America/Los_Angeles",z2=z1)=>{
    process.env.TZ=z1;at(first);const u=fresh({});check(u,"a",true);
    process.env.TZ=z2;at(again);return check(u.reload(),"a",true,{fresh:true});
  };
  for(const [want,why,...args] of [
    ["passed","two minutes, across midnight","2026-12-28T23:59:00-08:00","2026-12-29T00:01:00-08:00"],
    ["passed","5 h 59 min, across midnight","2026-12-28T23:00:00-08:00","2026-12-29T04:59:00-08:00"],
    ["shown","6 h, across midnight","2026-12-28T23:00:00-08:00","2026-12-29T05:00:00-08:00"],
    ["passed","15 h, same day","2026-12-28T08:00:00-08:00","2026-12-28T23:00:00-08:00"],
    ["passed","5 min, zone moved a day ahead","2026-12-28T20:00:00-08:00","2026-12-28T20:05:00-08:00","America/Los_Angeles","Pacific/Guam"],
    ["passed","5 min, zone moved a day back","2026-12-29T09:00:00+10:00","2026-12-29T09:05:00+10:00","Pacific/Guam","America/Los_Angeles"],
    ["passed","same date again after flying east to west","2026-12-29T09:00:00+10:00","2026-12-28T22:00:00-08:00","Pacific/Guam","America/Los_Angeles"],
    ["shown","two days on, after that flight","2026-12-29T09:00:00+10:00","2026-12-30T09:00:00-08:00","Pacific/Guam","America/Los_Angeles"],
    ["passed","30 min, across midnight and the spring clock change","2027-03-13T23:45:00-08:00","2027-03-14T00:15:00-08:00"],
    ["shown","next morning, across the spring clock change","2027-03-13T20:00:00-08:00","2027-03-14T09:00:00-07:00"],
    ["passed","clock set back","2026-12-28T12:00:00-08:00","2026-12-20T12:00:00-08:00"],
  ])assert.equal(solveAgain(...args),want,why);
  process.env.TZ="America/Los_Angeles";
  at("2026-12-28T12:00:00-08:00");t=fresh({});check(t,"a",true);
  at("2027-01-05T23:55:00-08:00");t.p.recordHint("a");at("2027-01-06T00:05:00-08:00");
  assert.equal(check(t,"a",true,{fresh:true}),"assisted","a hint ten minutes ago still counts after midnight");
  at("2027-01-10T10:00:00-08:00");check(t,"a",true);at("2027-01-10T10:05:00-08:00");
  assert.deepEqual(t.p.dueReviews(["a"]),[],"checking the saved draft puts the review off until another day");
  assert.equal(check(t,"a",true,{fresh:true}),"assisted");
  at("2027-01-11T10:00:00-08:00");assert.equal(check(t,"a",true,{fresh:true}),"shown");
  for(let i=0;i<5;i++)check(t,"a",true,{fresh:true});
  assert.equal(t.p.reviewOf("a").level,1,"repeats the same day climb no further");
  at("2027-01-20T08:00:00-08:00");t.p.recordHint("a");check(t,"b",true);at("2027-01-25T08:00:00-08:00");check(t,"b",true);t.p.recordHint("a");
  at("2027-01-25T18:00:00-08:00");
  assert.equal(t.p.hintOpened("a",{fresh:true}),true,"a hint this morning counts this evening");
  assert.equal(check(t,"b",true,{fresh:true}),"passed","so does a Check this morning");
  at("2027-01-27T08:00:00-08:00");
  assert.equal(t.p.hintOpened("a",{fresh:true}),false,"a hint from two days ago does not");assert.equal(t.p.hintOpened("a"),true);
  if(zone===undefined)delete process.env.TZ;else process.env.TZ=zone;

  // Two tabs that have not heard from each other. Each write must start from what is saved.
  at("2026-12-28T20:00:00Z");
  t=fresh({});let other=t.tab();
  check(t,"r",false);
  assert.equal(check(other,"r",true),"assisted","a miss in the other tab counts");assert.equal(other.p.codingOf("r").attempts,2);
  t=fresh({});other=t.tab();t.p.recordHint("r");assert.equal(check(other,"r",true),"assisted","so does its hint");
  t=fresh({});check(t,"r",true);now+=4*864e5;t=t.reload();other=t.tab();
  assert.equal(check(t,"r",true,{fresh:true}),"shown");check(other,"r",true,{fresh:true});
  assert.equal(other.p.reviewOf("r").level,1,"one due review is worth one level, however many tabs");
  t=fresh({});check(t,"r",true);now+=4*864e5;t=t.reload();other=t.tab();
  check(t,"r",false,{fresh:true});
  assert.notEqual(check(other,"r",true,{fresh:true}),"shown","a miss in one tab isn't erased by a solve in the other");
  t=fresh({});other=t.tab();const third=t.tab();check(t,"r",true);now+=4*864e5;check(t,"r",true,{fresh:true});
  const passedAt=t.saved().passed.r;other.p.markPassed("r");third.p.setCompleted("04",true);
  assert.deepEqual([t.saved().reviews.r.level,t.saved().passed.r===passedAt],[1,true],"a stale tab must not restart a problem's history");
  t=fresh({});other=t.tab();for(let i=0;i<20;i++)check(i%2?t:other,"r",false,{first:false});
  t.p.recordAnswer("q",false);other.p.recordAnswer("q",true);
  assert.deepEqual([t.saved().coding.r.attempts,t.saved().coding.r.misses,t.saved().quiz.q.right,t.saved().quiz.q.wrong],[20,20,1,1],"no attempt is lost");

  // Made-up exports in the shape each version of the site really saved.
  const day=n=>`2026-12-${String(n).padStart(2,"0")}T18:30:00.000Z`, P=["l01-a","l02-a","l03-a","l04-a","l05-a"];
  const first={version:1,passed:Object.fromEntries(P.map((id,i)=>[id,day(i+1)])),completed:{"01":day(1),"02":day(2),"03":day(3)},
    code:{"l04-a":"def f(x):\n    return x\n","scratch-04":"print('π €')"},drills:[{date:"2026-12-01",zetamac1:31}],drillAnswers:{"04":{zetamac:{},items:{}}}};
  const revamp={...first,drills:[],drillAnswers:{},activity:{"2026-12-01":4,"2026-12-05":2},scroll:{"04":820},quiz:{"q04-1":{right:2,wrong:1,last:day(4),ok:true}},mistakes:{"q04-2":day(4)},flags:{"l05-a":day(5)},
    reviews:{"l01-a":{level:3,due:"2027-01-10",last:"2026-12-25"},"l02-a":{level:0,due:"2026-12-27",last:"2026-12-26"},"l04-a":{level:0,due:"2026-12-05",last:"2026-12-04"}}};
  const live={...revamp,steps:{"04":"practice"},recall:{"focus:a":{level:1,due:"2026-12-30",last:"2026-12-27",rating:"good",attempts:3}},exportedAt:day(27),
    coding:{"l04-a":{attempts:6,failures:4,firstPasses:0,lastPassed:true,lastCategory:"passed",last:day(4)},"l05-a":{attempts:1,failures:0,firstPasses:1,lastPassed:true,lastCategory:"passed",last:day(5)},
      "l05-b":{attempts:2,failures:2,firstPasses:0,lastPassed:false,lastCategory:"dictionary",last:day(6)},"bridge-np-mask":{attempts:1,failures:0,firstPasses:1,lastPassed:true,lastCategory:"passed",last:day(6)}}};
  const kept=["passed","completed","code","reviews","activity","scroll","steps","quiz","mistakes","flags","recall","coding"];
  for(const [name,save,states] of [["first",first,["passed","passed","passed","passed","passed","new"]],["revamp",revamp,["shown","passed","passed","passed","passed","new"]],["live",live,["shown","passed","passed","assisted","passed","retry"]]]){
    at("2026-12-28T20:00:00Z");
    t=fresh({});t.p.importJson(JSON.stringify(save));
    for(const k of kept)assert.deepEqual(t.saved()[k],save[k]||{},`${name}: import keeps ${k}`);
    assert.deepEqual([...P,"l05-b"].map(t.m.problemState),states,name);
    const again=fresh({});again.p.importJson(t.p.exportJson());
    for(const k of kept)assert.deepEqual(again.p.get()[k],t.p.get()[k],`${name}: export and import keep ${k}`);
    const opened=fresh(save).p.get();
    for(const k of kept.filter(k=>k!=="activity"))assert.deepEqual(opened[k],save[k]||{},`${name}: opening the site keeps ${k}`);
    // A session on top of it changes only what was worked on.
    check(again,"l03-a",true,{fresh:true});check(again,"l02-a",false,{fresh:true});
    for(const id of ["l01-a","l04-a","l05-a"]){assert.deepEqual(again.p.get().reviews[id],save.reviews?.[id]);assert.deepEqual(again.p.get().coding[id],save.coding?.[id]);}
    assert.deepEqual(again.p.get().passed,save.passed);assert.deepEqual(again.p.get().code,save.code);
    assert.equal(again.m.problemState("l03-a"),"shown");assert.equal(again.m.problemState("l02-a"),"retry");
  }
  // One bad value can neither break the page nor count as mastery.
  t=fresh({});t.p.importJson(JSON.stringify({...live,reviews:{"l01-a":"3","l02-a":null,"l03-a":{level:"9",due:"soon"},"l04-a":{level:99,due:"2026-12-01"},"zz":{level:4,due:"2026-12-01"}},passed:{...live.passed,"l05-a":"not a date"}}));
  assert.deepEqual([...P,"zz"].map(t.m.problemState),["passed","passed","passed","assisted","passed","new"]);
  assert.deepEqual(t.p.dueReviews(P),P,"they stay reviewable");
  const before=JSON.stringify(t.saved());
  for(const bad of ["","{}","[]",'{"version":2}','{"version":1,"passed":[],"completed":{},"code":{}}',before.slice(0,-9)])assert.throws(()=>t.p.importJson(bad));
  assert.equal(JSON.stringify(t.saved()),before,"a refused import changes nothing");

  // Recommendations. Lesson 05 builds on 04 only; 04a and 05 both feed 05a.
  const rows=["04","04a","05","05a"].map(key=>({key,lesson:{n:parseInt(key),title:key},problems:[1,2].map(i=>({id:`l${key}-${i}`,title:`${key}.${i}`})).concat({id:`l${key}-b`,section:"bonus"})}));
  const ids=r=>r&&r.items.map(x=>x.p.id);
  const solid=Object.fromEntries(rows.flatMap(r=>r.problems).map(p=>[p.id,old]));
  t=fresh({passed:solid,completed:{"04":old,"04a":old}});
  assert.equal(t.m.recommend(rows,"05"),null,"older passed work is not second-guessed");
  t=fresh({completed:{"04":old}});
  assert.deepEqual(ids(t.m.recommend(rows,"05")),["l04-1","l04-2"],"complete without passes is a gap; bonus is optional");
  assert.match(t.m.reasonFor("l04-1","04"),/marked complete/);
  t=fresh({passed:solid});check(t,"l04a-1",false);
  assert.equal(t.m.recommend(rows,"05"),null,"a miss outside the prerequisites doesn't hold up the next lesson");
  assert.deepEqual(ids(t.m.recommend(rows,"05a")),["l04a-1"]);
  assert.equal(t.selectPractice(rows,["04","04a","05"],{nextKey:"05"})[0].p.id,"l04a-1","the coach still offers it");
  t=fresh({});check(t,"l04-1",false);check(t,"l04-1",true,{first:false});
  assert.equal(t.m.recommend(rows,"05"),null,"helped today: wait for tomorrow");
  later();assert.deepEqual(ids(t.m.recommend(rows,"05")),["l04-1"]);
  t=fresh({passed:{"l04-1":old,"l04-2":old},completed:{"04":old}});
  for(let i=0;i<2;i++)check(t,"l05-1",false,{first:!i});
  assert.equal(t.m.recommend(rows,"05"),null);
  check(t,"l05-1",false,{first:false});
  const stuck=t.m.recommend(rows,"05");
  assert.equal(stuck.stuck.id,"l05-1");assert.deepEqual(ids(stuck),["l04-1","l04-2"]);
  assert.deepEqual(t.selectPractice(rows,["04","05"],{nextKey:"05"}).map(x=>x.p.id),["l04-1","l04-2","l05-1"],"rebuild the earlier skill, then retry");
  t=fresh({});for(let i=0;i<3;i++)check(t,"l04-1",false,{first:!i});
  assert.deepEqual([ids(t.m.recommend(rows,"04")),t.m.recommend(rows,"04").stuck.id],[[],"l04-1"],"stuck with nothing earlier to rebuild");
  assert.deepEqual(ids(t.m.recommend(rows,null)),["l04-1"],"a finished path still points at misses");

  // The prerequisite map has to match the study path in app.js.
  const {PREREQS}=t.m, path=[...read("app.js").match(/const UNITS = \[([\s\S]*?)\n\];/)[1].matchAll(/ids: (\[.*?\])/g)].flatMap(x=>JSON.parse(x[1]));
  const deferred=JSON.parse(read("app.js").match(/DEFERRED = new Set\((.*?)\)/)[1]);
  assert.equal(path.length,50);
  assert.deepEqual(Object.keys(PREREQS).sort(),path.filter(k=>!deferred.includes(k)).sort());
  for(const [key,before] of Object.entries(PREREQS))for(const k of before)assert.ok(k in PREREQS&&path.indexOf(k)<path.indexOf(key),`${k} must come before ${key}`);
}

// Tabs in separate processes: each sees the others' saves late and may overwrite them. Nothing here
// assumes how late. Once the mail is delivered, every tab must agree and no save may be missing.
{
  const old="2026-11-01T12:00:00.000Z";
  const browser=({seed=1,start}={})=>{
    let disk=start??null,r=seed,now=0,ids=0;const tabs=[],mail=[],timers=new Map(),start0=new Date(2026,11,15,12).getTime();
    class Clock extends Date{constructor(...a){a.length?super(...a):super(start0+now);}static now(){return start0+now;}}
    const random=n=>{r=(r*1103515245+12345)%2147483648;return Math.floor(r/65536)%n;};
    // Saves arrive in one order. A tab with a save of its own on the way keeps seeing that one.
    const deliver=()=>{const {from,value}=mail.shift();disk=value;for(const t of tabs)if(t!==from){if(!mail.some(m=>m.from===t))t.view=value;t.heard.forEach(fn=>fn({key:"btcprep:v1",newValue:value}));}};
    // Each step takes 0 to 9 ms: a save arrives, or the timers that are due run.
    const step=()=>{
      now+=random(10);const [id,next]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0]||[];
      if(next&&(next.at<=now||!mail.length)){now=Math.max(now,next.at);timers.delete(id);next.fn();}
      else if(mail.length)deliver();
    };
    const open=(factory=progressFactory)=>{
      const t={view:disk,heard:[],hide:[]},clock={
        setTimeout:(fn,ms)=>{timers.set(++ids,{at:now+ms,fn,t});return ids;},clearTimeout:id=>timers.delete(id),
        Math:Object.create(Math,{random:{value:()=>random(32768)/32768+random(32768)/2**30}})};
      const page={addEventListener:(type,fn)=>(type==="storage"?t.heard:t.hide).push(fn)};
      t.p=factory({getItem:()=>t.view,setItem:(_,v)=>{if(t.full)throw new Error("quota");t.view=v;mail.push({from:t,value:v});}},Clock,page,clock).progress;
      t.close=()=>{t.hide.forEach(fn=>fn());tabs.splice(tabs.indexOf(t),1);for(const [id,x] of timers)if(x.t===t)timers.delete(id);};
      tabs.push(t);return t;
    };
    const settle=()=>{
      let steps=0;while(mail.length||timers.size){step();assert.ok(++steps<2000,"tabs must stop correcting each other");}
      for(const t of tabs)assert.equal(t.view,disk,"every tab sees the same save");
      return JSON.parse(disk);
    };
    return {open,step,settle,random,mail};
  };
  let overlaps=0,back=0;
  for(let seed=1;seed<=300;seed++){
    const b=browser({seed}),tabs=Array.from({length:2+seed%3},()=>b.open()),want={coding:new Set(),code:new Set(),recall:new Set(),flags:new Set(),passed:new Set()};
    tabs[0].p.logActivity();b.settle();let acts=1;
    for(let i=0;i<60;i++){
      const {p}=tabs[b.random(tabs.length)],id="x"+i;
      [()=>{p.recordCoding(id,{passed:false});want.coding.add(id);acts++;},()=>{p.setCode(id,"draft "+i);p.setScroll("04",i);want.code.add(id);},()=>{p.recordRecall(id,"good");want.recall.add(id);acts++;},
        ()=>{const gone=[...want.flags].find(x=>p.isFlagged(x));if(gone&&b.random(2)){p.toggleFlag(gone);want.flags.delete(gone);}else{p.toggleFlag(id);want.flags.add(id);}},()=>{p.markPassed(id);want.passed.add(id);acts++;}][b.random(5)]();
      if(b.mail.length>1)overlaps++;
      for(let k=b.random(4);k--;)b.step();
    }
    const s=b.settle();
    for(const k in want)assert.deepEqual([...want[k]].filter(x=>!(x in s[k])),[],`seed ${seed}: ${k} lost`);
    for(const k in want)back+=Object.keys(s[k]).filter(x=>!want[k].has(x)).length;
    assert.equal(s.activity["2026-12-15"],acts,`seed ${seed}: activity`);
    for(const t of tabs)for(const k in want)assert.deepEqual(t.p.get()[k],s[k],"memory matches storage");
  }
  assert.ok(overlaps>2000,"the runs must really overlap");
  // Known limit: with three or more tabs, a removal can be undone by the tab that added the item.
  assert.ok(back<=2,`${back} removals came back`);

  // Known limit: one item changed again and again in different tabs, milliseconds apart. An older
  // version can win or a removal can come back, but rarely, and the tabs still agree.
  {
    let back=0,older=0;
    for(let seed=1;seed<=600;seed++){
      const b=browser({seed}),tabs=Array.from({length:2+seed%3},()=>b.open()),flags=new Set();let v=0;
      for(let i=0;i<60;i++){
        const {p}=tabs[b.random(tabs.length)],what=b.random(4),gone=[...flags].find(x=>p.isFlagged(x));
        if(what===0)p.recordHint("n"+i);
        else if(what===1){p.toggleFlag(gone||"x"+i);gone?flags.delete(gone):flags.add("x"+i);}
        else if((p.getCode("e")||"v0")==="v"+v){p.setCode("e","v"+(++v));p.setScroll("04",i);}
        for(let k=b.random(4);k--;)b.step();
      }
      const s=b.settle();back+=Object.keys(s.flags).filter(x=>!flags.has(x)).length;older+=(s.code.e||"v0")!=="v"+v;
      assert.deepEqual([...flags].filter(x=>!(x in s.flags)),[],"nothing vanishes");
    }
    assert.ok(back<=2&&older<=12,`${back} removals came back, ${older} older versions won`);
  }
  // The smallest case: both tabs save before either has heard of the other.
  {
    const b=browser(),x=b.open(),y=b.open();x.p.setCode("a","draft a");x.p.setScroll("04",1);y.p.recordCoding("b",{passed:false});
    x.p.cancelPendingSaves();const s=b.settle();assert.equal(s.code.a,"draft a");assert.ok(s.coding.b);
    assert.deepEqual(Object.keys(s.sync.tabs).length,2);
    assert.ok(!("sync" in JSON.parse(x.p.exportJson()))&&!("sync" in x.p.get()),"exports and state stay clean");
    // The same item changed in both at once: one version wins, and it is the same one in both tabs.
    x.p.setCode("same","from x");x.p.setScroll("04",2);y.p.setCode("same","from y");y.p.setScroll("04",3);x.p.cancelPendingSaves();y.p.cancelPendingSaves();
    const both=b.settle();assert.ok(["from x","from y"].includes(both.code.same));assert.equal(x.p.getCode("same"),y.p.getCode("same"));
    const later=b.open();assert.ok(!("sync" in JSON.parse(later.p.exportJson())));
    // An edit beats a deletion made at the same moment, whichever came first.
    for(const [one,two,text] of [[x,y,"edit 1"],[y,x,"edit 2"]]){one.p.clearCode("same");two.p.setCode("same",text);two.p.setScroll("04",4);assert.equal(b.settle().code.same,text);}
    // Deleting is a change too.
    x.p.clearCode("a");y.p.toggleFlag("f");assert.equal(b.settle().code.a,undefined);assert.ok(b.settle().flags.f);
  }
  // Import and reset replace everything, even when another tab saves over them without knowing.
  const imported=JSON.stringify({version:1,passed:{new:old},completed:{},code:{only:"imported"}});
  for(const act of ["import","reset"])for(const first of [true,false]){
    const b=browser(),one=b.open(),two=b.open(),replace=()=>act==="import"?one.p.importJson(imported):one.p.resetAll(),want=act==="import"?{only:"imported"}:{};
    one.p.recordCoding("old",{passed:false});two.p.setCode("old","draft");two.p.flushCode();b.settle();
    if(first)two.p.recordCoding("unaware",{passed:false});
    replace();
    if(!first)two.p.recordCoding("unaware",{passed:false});
    one.p.recordHint("mine");
    let s=b.settle();assert.deepEqual([Object.keys(s.coding),s.code],[["mine"],want],act);assert.deepEqual(two.p.get().code,want);
    two.p.recordCoding("after",{passed:false});one.p.toggleFlag("f");s=b.settle();
    assert.deepEqual([Object.keys(s.coding).sort(),Object.keys(s.flags),s.code],[["after","mine"],["f"],want],act+", then work in both");
    one.full=true;const before=one.view;assert.throws(replace,/quota/);assert.equal(one.view,before);
    assert.ok(one.p.codingOf("after"),"a refused "+act+" changes nothing");one.full=false;
    one.p.toggleFlag("g");assert.ok(b.settle().coding.after);
  }
  {
    const b=browser(),x=b.open(),y=b.open();x.p.importJson(imported);y.p.resetAll();const s=b.settle();
    assert.ok([JSON.stringify({}),JSON.stringify({only:"imported"})].includes(JSON.stringify(s.code)),"import against reset: one wins whole");
    assert.deepEqual(x.p.get().code,y.p.get().code);
  }
  // Older saves gain only the sync field; a damaged one is ignored; a tab that closes has already saved.
  {
    const save={version:1,passed:{a:old},completed:{"04":old},code:{a:"draft"},activity:{"2026-11-01":1},notes:{from:"a later version"}};
    for(const sync of [undefined,"x",{n:"1"},{n:3,tabs:[],epoch:[0,""]},{n:3,tabs:{},epoch:"9"}]){
      const b=browser({start:JSON.stringify({...save,sync})}),x=b.open(),y=b.open();x.p.recordHint("h");y.p.setCode("z","last words");y.close();
      const s=b.settle();for(const k in save)if(k!=="code")assert.deepEqual(s[k],save[k],k);assert.deepEqual(s.code,{a:"draft",z:"last words"});assert.ok(s.coding.h);
    }
  }
  // A tab still running the previous version saves over new work and keeps the old numbers.
  {
    const b=browser(),x=b.open(),older=b.open();x.p.recordCoding("a",{passed:false});b.settle();
    const text=JSON.parse(older.view);text.flags.older=old;x.p.setCode("a","draft");x.p.recordHint("a");
    older.view=JSON.stringify(text);b.mail.push({from:older,value:older.view});
    const s=b.settle();assert.ok(s.flags.older);assert.equal(s.code.a,"draft");assert.ok(s.coding.a.hinted);
  }
  // Resetting reloads the page at once. The other tab must not bring the old progress back.
  {
    const b=browser(),x=b.open(),y=b.open();x.p.setCode("a","old");x.p.flushCode();b.settle();
    x.p.resetAll();y.p.recordHint("late");x.close();
    let s=b.settle();assert.deepEqual([s.code,s.coding],[{},{}],"the reset stands");
    // Again from the same tab, twice in a row.
    const z=b.open();z.p.recordHint("new");b.settle();z.p.resetAll();z.p.recordHint("newer");b.settle();
    y.p.recordHint("late");z.p.resetAll();s=b.settle();assert.deepEqual(s.coding,{});
    z.p.resetAll();y.p.recordHint("later");s=b.settle();assert.deepEqual([s.coding,y.p.get().coding],[{},{}]);
  }
  // A tab that closes just after noticing its save was overwritten repairs it on the way out.
  {
    const b=browser(),x=b.open(),y=b.open();x.p.recordHint("x");y.p.recordHint("y");
    while(b.mail.length)b.step();x.close();assert.deepEqual(Object.keys(b.settle().coding).sort(),["x","y"]);
  }
  // Two tabs that both rebuild the study calendar of a very old save must not double it.
  {
    const b=browser({start:JSON.stringify({version:1,passed:{a:old},completed:{},code:{}})}),x=b.open(),y=b.open();
    x.p.setScroll("04",1);y.p.setScroll("05",1);assert.deepEqual(Object.values(b.settle().activity),[1]);
  }
  // Hundreds of tabs over time don't pile up in the save, and a long-quiet tab doesn't undo newer work.
  {
    const b=browser(),quiet=b.open();quiet.p.setCode("q","first");quiet.p.flushCode();b.settle();
    for(let i=0;i<120;i++){const t=b.open();for(let k=0;k<10;k++)t.p.setScroll("04",i*10+k);if(i===60){t.p.setCode("q","edited later");t.p.flushCode();}t.close();b.settle();}
    quiet.p.recordHint("back");const s=b.settle();assert.equal(s.code.q,"edited later");assert.ok(s.coding.back);assert.ok(Object.keys(s.sync.tabs).length<=52);
  }
}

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
assert.deepEqual(await runPython("hang"),{ timedOut: true, seconds: 5 });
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
// Order book: the lessons' own published results, then random orders against a plain second version.
{
  const {createBook,OPENING,randomFrom,nextAction}=new Function(source("orderbook-engine.js")+"\nreturn {createBook,OPENING,randomFrom,nextAction};")();
  const fills=r=>r.trades.map(t=>[t.restingId,t.price,t.qty]),depth=(b,side)=>b.depth(side).map(l=>[l.price,l.qty]);
  // Lesson 16's demo.
  const e=createBook();
  for(const o of [["s1","SELL",100,10010],["s2","SELL",50,10005],["s3","SELL",70,10005],["b1","BUY",80,9995],["b2","BUY",40,9990]])assert.deepEqual(e.submit(...o).trades,[]);
  assert.deepEqual(depth(e,"SELL"),[[10005,120],[10010,100]]);assert.equal(e.ahead("s3"),50);
  assert.deepEqual(fills(e.submit("b3","BUY",90,10005)),[["s2",10005,50],["s3",10005,40]]);
  assert.deepEqual([e.get("s3").qty,e.get("s3").size,e.ahead("s3")],[30,70,0],"a partly filled order keeps its place");
  assert.deepEqual([e.cancel("s3"),e.cancel("s3")],[true,false]);
  assert.deepEqual(fills(e.submit("m1","SELL",100)),[["b1",9995,80],["b2",9990,20]]);
  assert.deepEqual(fills(e.submit("b4","BUY",120,10010)),[["s1",10010,100]]);
  assert.deepEqual([depth(e,"SELL"),depth(e,"BUY")],[[],[[10010,20],[9990,20]]]);assert.equal(e.top(),null);
  // A market order's remainder is dropped, a trade happens at the resting price, bad input changes nothing.
  const m=e.submit("m2","SELL",50);assert.deepEqual([m.filled,m.rested,m.dropped,e.orders()],[40,0,10,[]]);
  e.submit("s","SELL",10,100);assert.deepEqual(fills(e.submit("b","BUY",4,105)),[["s",100,4]]);
  for(const bad of [["x","HOLD",1,1],["x","BUY",0,1],["x","BUY",1.5,1],["x","BUY",1,0.5],["s","BUY",1,1]])assert.throws(()=>e.submit(...bad));
  assert.deepEqual(depth(e,"SELL"),[[100,6]]);
  // Lesson 25's recorded stream: 842 trades, volume 17,450, and the last book.
  const r=createBook();let trades=0,volume=0,two=0,spread=0,widest=0;
  for(const line of read("../content/lesson25/book_stream.csv").trim().split(/\r?\n/).slice(1)){
    const [type,id,side,qty,price]=line.split(",");
    if(type==="CANCEL")r.cancel(id);
    else{const x=r.submit(id,side,+qty,type==="LIMIT"?+price:null);trades+=x.trades.length;volume+=x.filled;}
    const top=r.top();if(top){two++;spread+=top.spread;widest=Math.max(widest,top.spread);}
  }
  assert.deepEqual([trades,volume,two,(spread/two).toFixed(2),widest],[842,17450,1999,"3.93",25]);
  assert.deepEqual([r.depth("BUY")[0].price,r.depth("SELL")[0].price,r.top().micro.toFixed(2)],[10010,10035,"10032.22"]);
  // Simulated traders: repeatable, never cancel the learner's orders, and keep a readable two-sided book.
  const play=seed=>{
    const b=createBook(),random=randomFrom(seed),log=[];OPENING.forEach(o=>b.submit(...o));b.submit("Y1","BUY",50,1);
    const seen={cancel:0,market:0,partial:0,rest:0,sweep:0};let plain=b.orders();
    for(let i=0;i<400;i++){
      const a=nextAction(b,random);log.push(a);
      if(a.cancel){assert.notEqual(a.cancel,"Y1");assert.ok(b.cancel(a.cancel));plain=plain.filter(o=>o.id!==a.cancel);seen.cancel++;continue;}
      const got=b.submit("T"+i,a.side,a.qty,a.price),buy=a.side==="BUY",want=[];let left=a.qty;
      // One unit at a time: always the best-priced, then earliest, order it may trade with.
      while(left){
        let best=null;for(const o of plain)if(o.side!==a.side&&(a.price===null||(buy?o.price<=a.price:o.price>=a.price))&&(!best||(buy?o.price<best.price:o.price>best.price)))best=o;
        if(!best)break;
        left--;best.qty--;if(want.at(-1)?.[0]===best.id)want.at(-1)[2]++;else want.push([best.id,best.price,1]);
        plain=plain.filter(o=>o.qty);
      }
      if(left&&a.price!==null)plain.push({id:"T"+i,side:a.side,price:a.price,qty:left,size:a.qty});
      assert.deepEqual(fills(got),want);assert.deepEqual(b.orders(),plain);
      assert.equal(got.filled+got.rested+got.dropped,a.qty);
      const top=b.top();if(top)assert.ok(top.spread>0,"the book never crosses");
      seen.market+=a.price===null;seen.partial+=got.trades.some(t=>t.restingLeft);seen.rest+=Boolean(got.filled&&got.rested);seen.sweep+=new Set(got.trades.map(t=>t.price)).size>1;
      assert.ok(b.orders().length<40);
    }
    for(const k in seen)assert.ok(seen[k]>=8,`seed ${seed}: only ${seen[k]} ${k}`);
    return JSON.stringify(log);
  };
  for(let seed=1;seed<=20;seed++)play(seed);
  assert.equal(play(3),play(3));assert.notEqual(play(3),play(4));
}
// compare_engine.mjs finds the first step where a Lesson 16 engine differs from the site's order book.
{
  const parts=script(),want=siteAnswers(parts),at=name=>{let n=0;for(const [part,steps] of parts){if(part===name)return n;n+=steps.length;}};
  // Scripted fills worked out by hand from Lesson 16's rules, so the reference is checked too.
  const results=(name,count)=>want.slice(at(name),at(name)+count).map(x=>x.result),book=(name,step)=>{const x=want[at(name)+step-1];return [x.bids,x.asks];};
  assert.deepEqual(results("Lesson 16 demo",10),[[],[],[],[],[],[["b3","s2",10005,50],["b3","s3",10005,40]],true,false,[["b1","m1",9995,80],["b2","m1",9990,20]],[["b4","s1",10010,100]]]);
  assert.deepEqual(book("Lesson 16 demo",10),[[[10010,20],[9990,20]],[]]);
  assert.deepEqual(results("trades at the resting price",4),[[],[["b1","s1",100,4]],[["b2","s1",100,6]],[["b2","s2",103,5]]]);
  assert.deepEqual(results("a partly filled order keeps its place",4),[[],[],[["b1","s1",100,10]],[["b1","s2",100,20],["b2","s2",100,10]]]);
  assert.deepEqual(results("a market order never rests",5),[[],[],[],[["m2","s1",100,10],["m2","s2",102,10]],[]]);
  assert.deepEqual(book("a market order never rests",5),[[],[[101,5]]]);
  assert.deepEqual(results("cancelled orders never fill",8),[[],[],[],true,false,[["b1","s2",100,10],["b1","s3",101,5]],false,[]]);
  assert.deepEqual(results("bad input changes nothing",7),[[],"ValueError","ValueError","ValueError","ValueError",[["b1","s1",100,10]],[]]);
  assert.equal(firstMismatch(parts,want,want),null);
  // Each common mistake, made on purpose in a copy of the site's engine, is caught in the short scripted part about it.
  const broken=(from,to)=>{assert.equal(ENGINE_SOURCE.split(from).length,2,from);return firstMismatch(parts,want,siteAnswers(parts,loadEngine(ENGINE_SOURCE.replace(from,to))));};
  for(const [from,to,part,step] of [
    ["of level.orders)","of level.orders.reverse())","Lesson 16 demo",6],
    ["price: level.price, qty: n","price: price ?? level.price, qty: n","trades at the resting price",2],
    ["resting.qty -= n;","resting.qty -= n; live.delete(restingId); live.set(restingId, resting);","a partly filled order keeps its place",4],
    ["if (left && price !== null)","if (left)","a market order never rests",1],
    ["return live.delete(id);","return live.has(id);","Lesson 16 demo",7],
    ["if (live.has(id)) throw","if (false) throw","bad input changes nothing",5],
  ]){const miss=broken(from,to);assert.deepEqual([miss?.part,miss?.step],[part,step],to);}
  // Through Python: a recording of the right answers matches, and one wrong answer is found where it is.
  // No working engine.py appears here, because the lesson leaves it to the learner.
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"engine-")),file=path.join(dir,"engine.py");
  const compare=(code,timeout)=>{fs.writeFileSync(file,code);const {answers,stopped}=pythonAnswers(file,parts,timeout);return firstMismatch(parts,want,answers,stopped);};
  const recording=(answers,extra="")=>`import json
from types import SimpleNamespace
LOG = iter(json.loads(${JSON.stringify(JSON.stringify(answers))}))
print("printing while loading is fine")
class Engine:
    def submit(self, order_id, side, qty, price=None):
        self.now = next(LOG)
        print("so is printing here")
        ${extra||"pass"}
        if self.now["result"] == "ValueError":
            raise ValueError("bad order")
        return [SimpleNamespace(buy_id=b, sell_id=s, price=p, qty=q) for b, s, p, q in self.now["result"]]
    def cancel(self, order_id):
        self.now = next(LOG)
        return self.now["result"]
    def best_bid(self): return self.now["best_bid"]
    def best_ask(self): return self.now["best_ask"]
    def depth(self, side): return [tuple(x) for x in self.now["bids" if side == "BUY" else "asks"]]
`;
  try{
    assert.equal(compare(recording(want)),null);
    const wrong=structuredClone(want),n=at("simulated traders 2")+20;wrong[n].best_bid=1;
    const miss=compare(recording(wrong));assert.deepEqual([miss.part,miss.step,miss.what,miss.got,miss.before.length],["simulated traders 2",21,"best_bid()",1,20]);
    const crash=compare(recording(want,'if order_id == "b3": raise KeyError(10005)'));assert.deepEqual([crash.step,crash.what,crash.got],[6,"returned","KeyError: 10005"]);
    const stuck=compare(recording(want,'while order_id == "b3": pass'),3000);assert.deepEqual([stuck.step,stuck.what],[6,"stopped"]);assert.match(stuck.got,/endless loop/);
    assert.match(compare("class Engine\n").got,/SyntaxError/);
    // The lesson's own starter code, before any work: the first step already differs, and nothing crashes.
    const starter=read("../content/lesson16/lesson.md").split("```python").find(x=>x.includes("class Engine:")).split("```")[0];
    const empty=compare(starter);assert.deepEqual([empty.part,empty.step,empty.want,empty.got],["Lesson 16 demo",1,[],null]);
  }finally{fs.rmSync(dir,{recursive:true});}
}
console.log("Verified module syntax, draft persistence/import/reset, recall and retry selection, mastery evidence and recommendations, tutoring privacy, and Python startup/package/timeout recovery.");
