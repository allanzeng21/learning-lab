// Study-session regressions in a real browser. Fresh profiles only, never the user's data.
// PLAYWRIGHT_ROOT=<folder with playwright> LEARNING_LAB_URL=http://127.0.0.1:8000/ node tests/verify_study_session.mjs
// ONLY="order book" runs just the scenarios whose name contains that text.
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
  async "order book: priority, partial fills, cancel and simulated traders"(context){
    const page=await context.newPage();
    await page.goto(base+"#/practice");await page.locator('.practice-choices a[href="#/orderbook"]').click();
    const form=page.locator(".book-form"),status=page.locator(".book-result"),book=page.getByRole("region",{name:"Order book"});
    const level=price=>book.getByRole("row",{name:new RegExp("^"+price+" ")});
    const send=async(side,type,qty,price)=>{
      await form.getByLabel("Side").selectOption(side);await form.getByLabel("Type").selectOption(type);await form.getByLabel("Quantity").fill(String(qty));
      if(price)await page.getByLabel(/Price in ticks/).fill(String(price));
      await page.getByRole("button",{name:"Send order"}).click();
    };
    const says=async(...parts)=>{const text=await status.textContent();for(const part of parts)assert.ok(text.includes(part),part+" not in: "+text);};
    await send("BUY","limit",90,10007);
    await says("Filled 90 of 90: 50 at 10005 from s2, then 40 at 10005 from s3.","You offered 10007 but traded at 10005");
    assert.match(await level(10005).textContent(),/30s3 · 30/,"a part-filled order keeps its place");
    await send("BUY","limit",50,10005);
    await says("Filled 30 of 50","next ask, 10010, is above your limit","20 now wait in the book at 10005, first in line");
    await book.getByRole("button",{name:"Cancel your order y2, 20 left at 10005"}).click();
    await says("y2 is cancelled");assert.equal(await level(10005).count(),0);
    await send("SELL","market",200);
    await says("Filled 120 of 200","1.67 ticks worse","The other 80 were dropped");
    await book.getByText("No bids").waitFor();
    await page.getByRole("button",{name:"Start over"}).click();assert.match(await level(10005).textContent(),/120s2 · 50s3 · 70/);
    await send("BUY","limit",10,9995);await says("behind 80 that arrived earlier");
    await page.getByLabel("Quantity").fill("1.5");await page.getByRole("button",{name:"Send order"}).click();
    assert.equal(await book.locator(".mine").count(),1,"an invalid quantity sends nothing");
    for(let i=0;i<30&&await book.locator(".mine").count();i++)await page.getByRole("button",{name:"Next trader's order"}).click();
    await says("your y1");
    for(let i=0;i<30;i++)await page.getByRole("button",{name:"Next 10"}).click();
    assert.ok(await book.getByRole("row").count()<=20,"a long session keeps the book short");
    const s=await state(page);assert.deepEqual([s.passed??{},s.completed??{},s.code??{}],[{},{},{}],"the order book saves nothing");
  }
};
const failures=[];
await Promise.all(Object.entries(scenarios).filter(([name])=>name.includes(process.env.ONLY||"")).map(async([name,run])=>{
  const context=await browser.newContext({viewport:{width:1440,height:900}});context.setDefaultTimeout(60000);
  try{await run(context);console.log("ok   "+name);}
  catch(err){failures.push(name);console.error("FAIL "+name+"\n"+err.message);}
  finally{await context.close();}
}));
await browser.close();
process.exitCode=failures.length?1:0;
