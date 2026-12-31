// Study-session regressions in a real browser. Fresh profiles only, never the user's data.
// PLAYWRIGHT_ROOT=<folder with playwright> LEARNING_LAB_URL=http://127.0.0.1:8000/ node tests/verify_study_session.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(process.env.PLAYWRIGHT_ROOT+"/package.json");
const {chromium}=require("playwright");
const base=process.env.LEARNING_LAB_URL||"https://allanzeng21.github.io/learning-lab/";
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
const PROBLEM="l04-clean-symbol";
const state=page=>page.evaluate(()=>JSON.parse(localStorage.getItem("btcprep:v1")||"{}"));
const go=(page,hash)=>page.evaluate(h=>{location.hash=h;},hash);
const ready=(page,id)=>page.waitForFunction(id=>[...document.querySelectorAll(`[id="${id}"] .bar button`)].some(b=>b.textContent==="Check"&&!b.disabled),id);
// Open the section holding `target` if the layout shows one section at a time.
const show=async(page,name,target)=>{if(!await target.isVisible())await page.getByRole("navigation",{name:"Lesson sections"}).locator("a,button").filter({hasText:name}).first().click();};
const press=(card,name)=>card.getByRole("button",{name,exact:true}).click();
async function write(page,editor,text){await editor.click();await page.keyboard.press("ControlOrMeta+a");await page.keyboard.insertText(text);}
const saved=(page,key,text)=>page.waitForFunction(([k,t])=>JSON.parse(localStorage.getItem("btcprep:v1")||"{}").code?.[k]===t,[key,text]);

const scenarios={
  async "drafts, practice credit and tutor brief"(context){
    const page=await context.newPage();
    // The path starts at lesson 01, so finish Foundations for the coach to offer lesson 04 first.
    await page.addInitScript(()=>{localStorage["btcprep:v1"]??=JSON.stringify({version:1,completed:{"01":"2026-12-01T12:00:00.000Z","02":"2026-12-01T12:00:00.000Z","03":"2026-12-01T12:00:00.000Z"}});});
    await page.goto(base+"#/lesson/04");await ready(page,PROBLEM);await show(page,"Practice",page.locator("#"+PROBLEM));
    const card=page.locator("#"+PROBLEM),editor=card.locator(".cm-content");
    await write(page,editor,"print('first run')");await press(card,"Run");
    await card.locator(".stdout").filter({hasText:"first run"}).waitFor();
    await go(page,"#/course/math-54");await page.getByRole("heading",{name:"Linear Algebra and Differential Equations",exact:true}).waitFor();
    await go(page,"#/lesson/04");await ready(page,PROBLEM);await show(page,"Practice",page.locator("#"+PROBLEM));
    assert.match(await editor.innerText(),/first run/);
    await write(page,editor,"def clean_symbol(raw):\n    return raw");
    await page.reload();await ready(page,PROBLEM);await show(page,"Practice",page.locator("#"+PROBLEM));
    assert.match(await editor.innerText(),/return raw/,"the last keystroke survives an immediate reload");
    await press(card,"Check");
    const brief=await card.locator(".guide-debug pre").textContent();
    for(const part of ["Lesson 4 · Strings and lists","Indexing and slicing","Clean a ticker","return raw","First failed check","one hint","fresh attempt"])assert.ok(brief.includes(part),part);
    await press(card,"Save for practice");
    await go(page,"#/quiz");await page.locator(".generated-saved").getByRole("link",{name:"Practice similar"}).click();
    await page.getByText("Practicing skills from Clean a ticker").waitFor();
    await go(page,"#/coach");await page.getByRole("button",{name:/problem session/}).click();
    const retry=page.locator("#review-"+PROBLEM);await ready(page,"review-"+PROBLEM);
    await press(retry,"Check");
    assert.match(await retry.locator(".guide-debug pre").textContent(),/Lesson: Strings and lists/);
    await write(page,retry.locator(".cm-content"),"def clean_symbol(raw):\n    return raw.strip().upper()");
    await press(retry,"Check");await retry.getByText("All 3 tests passed.").waitFor();
    const s=await state(page);
    assert.deepEqual(Object.keys(s.passed),[PROBLEM]);
    assert.match(s.code[PROBLEM],/return raw$/,"practice leaves the lesson draft alone");
    assert.equal(await page.evaluate(()=>localStorage.getItem("learninglab:workspaces:v1")),null,"other courses untouched");
  },
  async "mastery: hints, misses and a later solve from the starter code lead to the next step"(context){
    const page=await context.newPage(),done="2026-12-01T12:00:00.000Z";
    await page.addInitScript(d=>{localStorage["btcprep:v1"]??=JSON.stringify({version:1,passed:{},code:{},completed:{"01":d,"02":d,"03":d}});},done);
    const panel=page.locator(".strengthen"),answer="def clean_symbol(raw):\n    return raw.strip().upper()";
    const openProblem=async(lesson,id)=>{await go(page,"#/lesson/"+lesson);await ready(page,id);await show(page,"Practice",page.locator("#"+id));return page.locator("#"+id);};
    await page.goto(base+"#/quant");
    await panel.getByRole("heading",{name:"Before Lesson 4"}).waitFor();
    assert.equal(await panel.getByText("Lesson marked complete, but this was never passed").count(),3);
    // A hint opened before a reload still counts, so this pass is not unaided.
    let card=await openProblem("04",PROBLEM);
    await card.getByRole("button",{name:/Show hint 1/}).click();await card.locator(".hint").waitFor(); // it counts once it is shown
    await page.reload();await ready(page,PROBLEM);await show(page,"Practice",card);
    await write(page,card.locator(".cm-content"),answer);await press(card,"Check");
    await card.getByText("✓ Passed with help or retries").waitFor();
    await card.getByText(/It comes back in Review tomorrow/).waitFor();
    await show(page,"Check",page.locator(".lesson-foot"));
    const foot=page.locator(".lesson-foot");
    await press(foot,"Mark lesson complete");
    await foot.getByText(/Practice problems passed: 1 of 5\. Mastery shown: 0 of 5/).waitFor();
    assert.equal(await foot.locator("li").count(),5,"complete, yet all five are listed as open");
    assert.equal(await foot.getByText("Not yet passed").count(),4);
    await foot.getByRole("button",{name:"Clean a ticker"}).click();
    assert.ok(await card.isVisible(),"the link opens the problem's section");
    // The review day arrives.
    await context.clock.setFixedTime(new Date(Date.now()+864e5));
    await page.reload();await go(page,"#/review");await ready(page,"review-"+PROBLEM);
    const review=page.locator("#review-"+PROBLEM);
    await write(page,review.locator(".cm-content"),answer);await press(review,"Check");
    await review.getByText(/First try\. Next review in 3 days/).waitFor();
    card=await openProblem("04",PROBLEM);
    assert.equal(await card.locator(".badge").textContent(),"✓ Mastery shown");
    // Three misses on the lesson after it point back to what it builds on.
    await go(page,"#/lesson/04a");const next=page.locator("article.lesson .problem").first();await next.waitFor({state:"attached"});
    const id=await next.getAttribute("id");await openProblem("04a",id);
    for(let i=1;i<=3;i++){await press(next,"Check");await page.waitForFunction(([k,n])=>JSON.parse(localStorage["btcprep:v1"]).coding[k]?.misses===n,[id,i]);}
    await next.locator(".mastery-note").getByRole("link",{name:"Lesson 4",exact:true}).waitFor();
    await go(page,"#/quant");await panel.getByRole("heading",{name:"Stuck on Lesson 4A?"}).waitFor();
    assert.equal(await panel.locator("li").count(),2);
    await panel.getByRole("link",{name:/Open Coding coach/}).click();
    const queue=page.locator("#main .tile").first().locator("li");await queue.first().waitFor();
    assert.deepEqual(await queue.locator("a").allTextContents(),["Lesson 04","Lesson 04","Lesson 04a"]);
    await page.setViewportSize({width:390,height:844});
    for(const hash of ["#/quant","#/coach","#/lesson/04"]){await go(page,hash);await page.waitForTimeout(700);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),hash+" overflows on a phone");}
  },
  async "help: each problem has its own hints, and giving up shows the answer and counts as help"(context){
    const page=await context.newPage(),other="l04-running-max";
    const help=JSON.parse(fs.readFileSync(new URL("../site/content/lesson04/help.json",import.meta.url),"utf8")).help;
    await page.goto(base+"#/lesson/04");await ready(page,PROBLEM);await show(page,"Practice",page.locator("#"+PROBLEM));
    const card=page.locator("#"+PROBLEM),second=page.locator("#"+other);
    // A failed download says so and records nothing. The next click tries again.
    await page.route("**/help.json",r=>r.abort());
    await press(card,"Show hint 1");await card.getByText(/didn't load/).waitFor();
    assert.ok(!(await state(page)).coding?.[PROBLEM]?.hinted,"no help shown, none recorded");
    await page.unroute("**/help.json");
    await press(card,"Show hint 1");await card.locator(".hint").waitFor();
    await press(second,"Show hint 1");await second.locator(".hint").waitFor();
    assert.notEqual(await card.locator(".hint .md").innerText(),await second.locator(".hint .md").innerText(),"hints are about the problem");
    // Every hint can be opened, and the problem's own hint comes last.
    for(let next;(next=card.getByRole("button",{name:/^Show hint/})),await next.count();){const n=await card.locator(".hint").count();await next.click();await page.waitForFunction(([id,n])=>document.querySelectorAll(`#${id} .hint`).length>n,[PROBLEM,n]);}
    assert.ok(await card.locator(".hint").count()>=2);
    const giveUp=second.getByRole("button",{name:"Give up and see the answer"}),panel=second.locator(".guide-answer");
    assert.ok(await panel.isHidden());await giveUp.click();await panel.waitFor();
    assert.equal((await panel.locator("pre code").textContent()).trim(),help[other].answer.trim());
    assert.equal(await panel.locator("ol > li").count(),help[other].walkthrough.length);
    await press(second,"Hide the answer");assert.ok(await panel.isHidden());
    await write(page,second.locator(".cm-content"),help[other].answer);await press(second,"Check");
    await second.getByText("✓ Passed with help or retries").waitFor();
    await press(second,"Show the answer");
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth); // the answer fits a phone once the layout settles
  },
  async "mastery across two tabs, then export and import"(context){
    const old="2026-12-01T12:00:00.000Z",answer="def clean_symbol(raw):\n    return raw.strip().upper()";
    const save={version:1,passed:{[PROBLEM]:old,"l04-vwap-fills":old},completed:{"01":old,"04":old},code:{[PROBLEM]:"# my old draft"},drills:[],drillAnswers:{},
      reviews:{"l04-vwap-fills":{level:2,due:"2099-01-01",last:"2026-12-05"}},activity:{"2026-12-01":3},mistakes:{"q04-x":old},flags:{"l04-vwap-fills":old}};
    await context.addInitScript(x=>{localStorage["btcprep:v1"]??=JSON.stringify(x);},save);
    const tabs=[await context.newPage(),await context.newPage()],id="review-"+PROBLEM;
    // Both tabs offer the same due review before either is solved.
    for(const page of tabs){await page.bringToFront();await page.goto(base+"#/review");await ready(page,id);}
    for(const [i,result] of [/First try\. Next review in 3 days/,/schedule stays the same/].entries()){
      const page=tabs[i],card=page.locator("#"+id);await page.bringToFront();
      await write(page,card.locator(".cm-content"),answer);await press(card,"Check");await card.getByText(result).waitFor();
    }
    let s=await state(tabs[1]);
    assert.equal(s.reviews[PROBLEM].level,1);assert.equal(s.coding[PROBLEM].attempts,2);
    // A hint opened in one tab counts against a first pass in the other.
    const other="l05-count-symbols";
    for(const page of tabs){await page.bringToFront();await go(page,"#/lesson/05");await ready(page,other);await show(page,"Practice",page.locator("#"+other));}
    await tabs[0].bringToFront();await tabs[0].locator("#"+other).getByRole("button",{name:/Show hint 1/}).click();await tabs[0].locator("#"+other+" .hint").waitFor();
    await tabs[1].bringToFront();await press(tabs[1].locator("#"+other),"Check");
    await tabs[1].waitForFunction(k=>JSON.parse(localStorage["btcprep:v1"]).coding[k]?.misses===1,other);
    s=await state(tabs[1]);assert.ok(s.coding[other].hinted,"the other tab's hint is kept");
    for(const k of ["passed","completed","mistakes","flags"])assert.deepEqual(s[k],save[k],k);
    assert.equal(s.code[PROBLEM],"# my old draft");
    // Export with the real button, import into an empty profile, and compare everything.
    const [download]=await Promise.all([tabs[1].waitForEvent("download"),tabs[1].locator("#export-btn").evaluate(x=>x.click())]);
    const file=await download.path(),fresh=await browser.newContext({viewport:{width:1440,height:900}});
    try{
      const page=await fresh.newPage(),said=[];page.on("dialog",d=>{said.push(d.message());d.accept();});
      await page.goto(base+"#/quant");await page.locator(".hero").waitFor();
      await page.locator("#import-file").setInputFiles(file);
      await page.waitForFunction(k=>JSON.parse(localStorage["btcprep:v1"]||"{}").reviews?.[k],PROBLEM);
      const copy=await state(page);
      // `sync` tracks open tabs, not progress, so it is never exported and starts over on import.
      assert.ok(!("sync" in JSON.parse(fs.readFileSync(file,"utf8"))),"exports stay clean");
      for(const k of Object.keys(s).filter(k=>k!=="sync"))assert.deepEqual(copy[k],s[k],"import keeps "+k);
      assert.ok(said.some(x=>x.includes("Progress imported")));
      await go(page,"#/lesson/04");await ready(page,PROBLEM);
      assert.equal(await page.locator("#"+PROBLEM+" .badge").textContent(),"✓ Mastery shown");
    }finally{await fresh.close();}
  },
  async "tabs saving at the same moment lose nothing"(context){
    const tabs=[];for(let i=0;i<3;i++){const page=await context.newPage();await page.goto(base+"#/quant");await page.locator(".hero").waitFor();tabs.push(page);}
    const N=60;
    await Promise.all(tabs.map((page,i)=>page.evaluate(async([i,N])=>{
      const {progress}=await import(new URL("js/progress.js",document.baseURI).href);
      for(let k=0;k<N;k++){
        progress.recordCoding(`t${i}-${k}`,{passed:false});progress.setCode(`t${i}-${k}`,"draft");
        await new Promise(r=>setTimeout(r,Math.random()*20));
      }
    },[i,N])));
    // Drafts wait 400 ms before saving, and a repair up to 200 ms.
    const count=()=>tabs[0].evaluate(()=>{const s=JSON.parse(localStorage["btcprep:v1"]);return [Object.keys(s.coding).length,Object.keys(s.code).length,Object.values(s.activity).reduce((a,b)=>a+b,0)];});
    for(let i=0;i<40&&(await count()).some(n=>n<3*N);i++)await tabs[0].waitForTimeout(150);
    const [checks,drafts,activity]=await count();
    assert.deepEqual([checks,drafts,activity],[3*N,3*N,3*N]);
  },
  async "practice set tutor brief names the lesson"(context){
    const page=await context.newPage();
    await page.addInitScript(id=>{localStorage["btcprep:v1"]??=JSON.stringify({version:1,passed:{[id]:"2026-12-01T12:00:00.000Z"},reviews:{[id]:{level:0,due:"2026-12-02"}}});},PROBLEM);
    await page.goto(base+"#/practice");await press(page,"Start Practice");
    const id="review-"+PROBLEM,card=page.locator("#"+id);await ready(page,id);
    await press(card,"Check");
    assert.match(await card.locator(".guide-debug pre").textContent(),/Lesson: Strings and lists/);
  },
  async "two tabs keep each other's work"(context){
    const recall=await context.newPage();await recall.goto(base+"#/recall");
    await press(recall,"Start 5-card session");await press(recall,"Reveal answer");
    const [lesson]=await Promise.all([context.waitForEvent("page"),recall.getByRole("link",{name:"Open related lesson in new tab"}).click()]);
    const first=lesson.locator("article.problem").first();await first.waitFor({state:"attached"});
    const id=await first.getAttribute("id");await ready(lesson,id);await show(lesson,"Practice",first);
    await write(lesson,first.locator(".cm-content"),"# my attempt");await saved(lesson,id,"# my attempt");
    await press(first,"Save for practice");
    await recall.bringToFront();await press(recall,"Couldn't recall");
    const s=await state(recall);
    assert.equal(s.code[id],"# my attempt");assert.ok(s.flags[id]);assert.equal(Object.keys(s.recall).length,1);
  },
  async "labs: Check Lab runs a lab like a script and saves the result"(context){
    // A made-up lab, so that no real solution is ever published.
    await context.route("**/lesson04c/lab.json",route=>route.fulfill({json:{lesson:"4C",seconds:20,argv:["two"],
      files:{"lessons/lesson04c/data.txt":"3\n4\n"},needs:{"04a":"lessons/lesson04a/lab_daily_report.py"},
      outputs:["lessons/lesson04c/out.txt"],not_checked:"Your notes.",
      tests:[{name:"Output",stdout:"7 two\nasync ok\n"},{name:"Other scale",rerun:{scale:"10"},stdout:"70 two\nasync ok\n"},
        {name:"Timing line",match:{"7 two":"^\\d two$"}},{name:"End",stdout:"async ok\n",tail:true},
        {setup:"xs = [helper(1)]",call:"xs",expected:"[2]"},{name:"File",call:"open('lessons/lesson04c/out.txt').read()",expected:"'x'"}]}}));
    const page=await context.newPage();
    await page.goto(base+"#/lesson/04c");
    const lab=page.locator("section.lab");await lab.waitFor({state:"attached"});await show(page,"Lab",lab);
    const badge=lab.locator(".badge"),output=page.locator("#py-output"),editor=page.locator("#py-editor-host .cm-content"),check=page.locator("#py-check");
    assert.equal(await badge.innerText().then(t=>t.toLowerCase()),"not passed yet");
    await lab.getByRole("button",{name:"Check Lab"}).click();
    await output.getByText(/imports your Lesson 4a code/i).waitFor({timeout:60000});
    assert.equal((await state(page)).labs["04c"],undefined,"a check that couldn't start isn't a failed check");
    await page.evaluate(async()=>{const {progress}=await import(new URL("js/progress.js",document.baseURI).href);progress.setCode("lab-04a","def helper(n):\n    return n + 1\n");});
    const program=["import asyncio, sys","from pathlib import Path","from lab_daily_report import helper","HERE = Path(__file__).parent","scale = 1",
      "total = sum(int(x) for x in (HERE / 'data.txt').read_text().split())","print(total * scale, sys.argv[1])",
      "from functools import lru_cache","@lru_cache(maxsize=None)","def deep(n): return n and deep(n - 1)","assert deep(400) == 0",
      "async def main(): await asyncio.sleep(0.01); print('async ok')","asyncio.run(main())","(HERE / 'out.txt').write_text('x')","sys.exit(0)"].join("\n");
    // helper is in lesson04a's folder, which is not on the path yet: the lab must fail, then pass.
    await write(page,editor,program);await check.click();
    await output.getByText(/No module named/).first().waitFor({timeout:60000});
    assert.equal((await state(page)).labs["04c"].ok,false);
    await output.getByText(/Not checked yet/).waitFor();
    await write(page,editor,program.replace("from lab_daily","sys.path.insert(0, 'lessons/lesson04a')\nfrom lab_daily"));await check.click();
    await output.getByText("All 6 tests passed.").waitFor({timeout:60000});
    assert.match(await badge.innerText(),/lab passed/i);
    assert.match(await page.locator(".section-rail button",{hasText:"Lab"}).innerText(),/✓/);
    assert.ok((await state(page)).labs["04c"].passed);
    // Stop ends a long run, and the pass survives a later failure and a reload.
    await write(page,editor,"while True:\n    pass");await check.click();
    await page.waitForTimeout(500);await page.locator("#py-stop").click();await output.getByText("Stopped.").waitFor();
    await write(page,editor,"print('no')");await check.click();await output.getByText("0 of 6 tests passed.").waitFor({timeout:60000});
    assert.match(await badge.innerText(),/last check failed/i);
    await page.reload();await lab.waitFor({state:"attached"});await show(page,"Lab",lab);
    assert.match(await badge.innerText(),/last check failed/i);
    // Only the Lab tab has a check. Open research has a list to tick instead.
    await page.getByRole("tab",{name:"Scratch"}).click();assert.equal(await check.isVisible(),false);
    // Recursion this deep can crash browser Python itself. The next run must work anyway.
    await write(page,editor,"from functools import lru_cache\n@lru_cache(maxsize=None)\ndef f(n): return n and f(n - 1)\nprint('deep', f(900))");
    await page.locator("#py-run").click();await output.getByText(/crashed|deep 0/).first().waitFor({timeout:60000});
    await write(page,editor,"print('still', 'here')");await page.locator("#py-run").click();await output.getByText("still here",{exact:true}).waitFor({timeout:60000});
    await go(page,"#/lesson/24");const own=page.locator(".lab-self-check");await own.waitFor({state:"attached"});await show(page,"Lab",own);
    const done=own.getByRole("button",{name:"Mark Lab Done"});assert.equal(await done.isDisabled(),true);
    for(const box of await own.getByRole("checkbox").all())await box.check();
    await done.click();assert.ok((await state(page)).labs["24"].passed);
  },
  async "undo and late editor loads stay in their own file"(context){
    const page=await context.newPage();
    let release;const gate=new Promise(r=>release=r);
    await page.route("**/@codemirror/theme-one-dark@*/**",async route=>{await gate;await route.continue();});
    await page.goto(base+"#/lesson/04");
    await page.locator("article.lesson section.lab").waitFor({state:"attached"});await show(page,"Lab",page.locator("article.lesson section.lab"));
    await page.getByRole("button",{name:"Open Lab in Editor"}).click();
    await go(page,"#/lesson/05");await page.locator("#l05-count-symbols").waitFor({state:"attached"});
    release();await ready(page,"l05-count-symbols");
    const editor=page.locator("#py-editor-host .cm-content");await editor.waitFor();
    assert.match(await editor.innerText(),/Type the worked example here/,"lesson 04's lab must not open in lesson 05");
    await write(page,editor,"# worked five");await saved(page,"worked-05","# worked five");
    await page.getByRole("tab",{name:"Scratch"}).click();
    await write(page,editor,"# scratch five");await saved(page,"scratch-05","# scratch five");
    for(let i=0;i<4;i++)await page.keyboard.press("ControlOrMeta+z");
    await page.waitForTimeout(600);
    const {code}=await state(page);
    assert.equal(code["worked-05"],"# worked five");assert.match(code["scratch-05"],/Lesson 5 scratchpad/);
  },
  async "timeout restarts Python and keeps the draft"(context){
    const page=await context.newPage();let workers=0;page.on("worker",()=>workers++);
    await page.goto(base+"#/lesson/04");
    for(const n of ["05","06","04a","04"]){await go(page,"#/lesson/"+n);await page.waitForTimeout(50);} // rapid switching
    await ready(page,PROBLEM);await show(page,"Practice",page.locator("#"+PROBLEM));
    const card=page.locator("#"+PROBLEM),editor=card.locator(".cm-content");
    await write(page,editor,"while True: pass");await press(card,"Run");
    await card.getByText(/Stopped after 5 seconds/).waitFor();
    assert.match(await editor.innerText(),/while True/);
    await page.locator('#py-status[data-state="ready"]').waitFor(); // without pressing Run again
    assert.equal(workers,2,"one worker at startup, one after the timeout");
    await write(page,editor,"print('back')");await press(card,"Run");
    await card.locator(".stdout").filter({hasText:"back"}).waitFor();
    assert.equal(workers,2);
  }
,
  async "backtest sandbox: honest by default, test period hidden, draft kept"(context){
    const page=await context.newPage();
    await page.goto(base+"#/practice");await page.locator('.practice-choices a[href="#/backtest"]').click();
    const results=page.getByRole("region",{name:"Results"}),editor=page.locator(".backtest-page .cm-content");
    const run=async()=>{await page.getByRole("button",{name:"Run backtest"}).click();await results.locator("table, .err").first().waitFor();};
    const cell=(name,n=0)=>results.getByRole("row",{name}).getByRole("cell").nth(n).textContent();
    const rule="def decide(history):\n    if len(history) < 11:\n        return 0\n    return 1 if history[-1] > history[-11] else -1";
    await page.locator(".backtest-page .cm-editor").waitFor();
    await write(page,editor,rule);await run();
    const honest=await cell("Net return");
    assert.equal(honest,"+57.8%");assert.equal(await cell("Sharpe ratio"),"2.58");
    assert.equal(await results.getByText("Test",{exact:true}).count(),0,"no test results before asking");
    await page.getByLabel("Cost per trade (bps)").fill("0");
    assert.equal(await cell("Net return"),await cell("Before costs"),"cost changes apply without a rerun");
    await page.getByLabel("Cost per trade (bps)").fill("5");
    await results.getByRole("button",{name:"Show the test period"}).click();
    await results.getByText(/looked at this test period once/).waitFor();
    assert.equal(await cell("Net return",2),"+33.0%");
    await page.getByLabel(/Leak the next close/).check();
    assert.equal(await results.locator("table").count(),0,"old results must not sit beside new settings");
    await run();await results.getByText(/These results are fake/).waitFor();
    assert.equal(await cell("Net return"),"+125.5%");
    await write(page,editor,"def decide(history):\n    while True: pass");
    await page.getByRole("button",{name:"Run backtest"}).click();await results.getByText(/Stopped after 5 seconds/).waitFor();
    await write(page,editor,"def decide(history):\n    return 5");await run();
    const error=await results.locator(".err").textContent();
    assert.match(error,/On day 1, decide returned 5\. Return a number from -1 to 1/);assert.ok(!error.includes("<module>"));
    await write(page,editor,rule);await page.reload();await editor.waitFor();
    assert.match(await editor.innerText(),/history\[-11\]/);
    const s=await state(page);
    assert.deepEqual([s.passed,s.coding,s.completed],[{},{},{}],"the sandbox records no lesson progress");
  },
  "order book: predict, trade in priority order, wait and cancel":async context=>{
    const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base+"#/practice");await page.locator('.practice-choices a[href="#/orderbook"]').click();
    const book=page.locator(".ob-book"),result=page.getByRole("region",{name:"What happened"}),own=page.getByRole("region",{name:"Your resting orders"});
    const level=price=>book.getByRole("row",{name:price}).locator("li").allTextContents();
    const send=page.getByRole("button",{name:"Send order"}),next=page.getByRole("button",{name:"Next trader's order"});
    const focused=()=>page.evaluate(()=>document.activeElement.textContent);
    await book.locator("table").waitFor();assert.deepEqual(await level("100.05"),["S2 50","S3 70"]);
    // Keyboard only: Enter in the ticket sends, and the prediction takes focus before anything trades.
    await page.getByLabel("Quantity").press("Enter");
    const first=page.getByLabel("Who trades first?");await first.waitFor();
    assert.ok(await first.evaluate(x=>x===document.activeElement));assert.ok(await send.isDisabled());
    assert.deepEqual(await level("100.05"),["S2 50","S3 70"],"nothing trades before the prediction");
    await page.getByLabel("How much stays in the book?").press("Enter");assert.ok(await first.isVisible(),"an empty prediction isn't accepted");
    await first.selectOption("S3");await page.getByLabel("How much trades now?").fill("90");await page.getByLabel("How much stays in the book?").fill("0");await page.keyboard.press("Enter");
    await result.getByText("2 of 3 predictions right this visit.").waitFor();assert.equal(await focused(),"Send order");
    assert.match(await result.innerText(),/First to trade: S2\. You said S3\..*earliest order/);
    assert.deepEqual(await result.locator(".ob-steps li").allTextContents(),["50 from S2 at 100.05: best price, first in line.","40 from S3 at 100.05: next in line at the same price. S3 keeps its place with 30 left."]);
    assert.deepEqual(await level("100.05"),["S3 30 of 70"]);
    // A limit order that can't trade waits at the back of its price, and can be cancelled.
    await page.getByLabel("Predict before each order").uncheck();
    await page.getByLabel("Limit price").fill("99.955");await send.click();assert.equal(await own.locator("tbody tr").count(),0,"prices are whole cents");
    await page.getByLabel("Limit price").fill("99.95");await send.click();
    assert.deepEqual(await level("99.95"),["B1 80","B3 30","Y2 (yours) 90"]);
    assert.deepEqual(await own.locator("tbody td").allTextContents(),["90 of 90","110","Cancel"]);
    // A market order walks the bids, reaches this order last, and drops what's left.
    await page.locator(".ob-controls").getByLabel("Side").selectOption("SELL");await page.getByLabel("Type").selectOption("MARKET");assert.ok(await page.getByLabel("Limit price").isDisabled());
    await page.getByLabel("Quantity").fill("1000");await send.click();
    assert.match(await result.innerText(),/330 of 1000 traded.*670 dropped.*You traded with yourself/s);
    await book.getByText(/^Empty\./).waitFor();
    await page.getByRole("button",{name:"New book"}).click();
    await page.locator(".ob-controls").getByLabel("Side").selectOption("BUY");await page.getByLabel("Type").selectOption("LIMIT");await page.getByLabel("Quantity").fill("20");await page.getByLabel("Limit price").fill("99.80");await send.click();
    for(let i=0;i<40;i++)await next.click();
    // The book survives a visit to a lesson; cancelling leaves nothing behind.
    await go(page,"#/lesson/16");await page.locator('a[href="#/orderbook"]').click();await own.waitFor();
    if(await own.getByRole("button",{name:/Cancel Y/}).count()){await own.getByRole("button",{name:/Cancel Y/}).click();await result.getByText(/You cancelled Y1/).waitFor();assert.equal(await focused(),"Send order");}
    await page.getByText("Trades so far").click();assert.ok(await page.locator(".ob-tape li").count()>5);
    await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
    const s=await state(page);assert.deepEqual([s.passed||{},s.coding||{},s.completed||{}],[{},{},{}],"the sandbox records no lesson progress");
    assert.deepEqual(errors,[]);
  },
  "check your engine: first difference, then every call right":async context=>{
    const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base+"#/orderbook");await page.getByRole("link",{name:"Check it against this one"}).click();
    const editor=page.locator(".engine-page .cm-content"),check=page.getByRole("button",{name:"Check engine"}),results=page.getByRole("region",{name:"Results"});
    await editor.waitFor();assert.match(await editor.innerText(),/Paste your engine/);
    assert.equal((await state(page)).code?.["lab-16"],undefined,"opening the page doesn't touch the Lab tab");
    // Looks the answers up instead of matching, because no working engine may be published.
    const known=await page.evaluate(async()=>{const {engineCases}=await import(new URL("js/engine-cases.js",document.baseURI).href);
      return Object.fromEntries(engineCases().flatMap(c=>c.want.map((w,i)=>[JSON.stringify(c.steps.slice(0,i+1)),w])));});
    const standIn=["import json","from types import SimpleNamespace as T",`KNOWN = json.loads(${JSON.stringify(JSON.stringify(known))})`,"class Engine:",
      "    def __init__(self): self.calls, self.now = [], None","    def look(self, *call):","        self.calls.append(call)","        self.now = KNOWN[json.dumps(self.calls, separators=(',', ':'))]",
      "        if self.now['result'] == 'ValueError': raise ValueError('bad')","        return self.now['result']",
      "    def submit(self, i, side, qty, price=None): return [T(buy_id=b, sell_id=s, price=p, qty=q) for b, s, p, q in self.look('submit', i, side, qty, price)]",
      "    def cancel(self, i): return self.look('cancel', i)","    def best_bid(self): return self.now['best_bid']","    def best_ask(self): return self.now['best_ask']",
      "    def depth(self, side): return [tuple(x) for x in self.now['bids' if side == 'BUY' else 'asks']]"].join("\n")+"\n";
    const broken=standIn.replace("price=p, qty=q)","price=price or p, qty=q)");assert.notEqual(broken,standIn);
    await write(page,editor,broken);await check.click();
    await results.getByRole("heading",{name:"First difference: Trades use the waiting order's price"}).waitFor();
    assert.match(await results.innerText(),/Call 2 of 4: submit\("b1", "BUY", 4, 105\)/);
    assert.deepEqual(await results.locator(".differs td").allTextContents(),["b1 buys 4 from s1 at 100","✗ b1 buys 4 from s1 at 105"]);
    assert.deepEqual(await results.locator(".ob-queue li").allTextContents(),["s1 10"]);
    await results.getByText("Repeat it yourself").click();
    assert.equal(await results.locator("details pre").last().textContent(),'e = Engine()\ne.submit("s1", "SELL", 10, 100)\nprint(e.submit("b1", "BUY", 4, 105))');
    await write(page,editor,"class Engine:\n    def submit(self, *a):\n        while True: pass\n");await editor.press("ControlOrMeta+Enter");
    await results.getByText("Never finished").waitFor();
    await write(page,editor,standIn);await check.click();await results.getByRole("heading",{name:/^All \d+ calls match$/}).waitFor();
    // One copy of the code: the Lab tab has it, and only Check Lab records the lab.
    await saved(page,"lab-16",standIn);assert.deepEqual((await state(page)).labs||{},{});
    await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
    await page.setViewportSize({width:1440,height:900});
    await go(page,"#/lesson/16");const lab=page.locator("section.lab");await lab.waitFor({state:"attached"});await show(page,"Lab",lab);
    await lab.getByRole("button",{name:"Open Lab in Editor"}).click();await page.locator("#py-editor-host .cm-content").getByText("SimpleNamespace").waitFor();
    assert.equal(await lab.getByRole("link",{name:"Check your engine"}).getAttribute("href"),"#/orderbook/engine");
    assert.deepEqual(errors,[]);
  }
};
const failures=[];
const queue=Object.entries(scenarios);
// Three at a time: more browsers than cores makes typing and saves time out.
await Promise.all([0,1,2].map(async()=>{for(let next;(next=queue.shift());){
  const [name,run]=next;
  const context=await browser.newContext({viewport:{width:1440,height:900}});context.setDefaultTimeout(60000);
  try{await run(context);console.log("ok   "+name);}
  catch(err){failures.push(name);console.error("FAIL "+name+"\n"+err.message);}
  finally{await context.close();}
}}));
await browser.close();
process.exitCode=failures.length?1:0;
