// Practice page, old addresses, lesson sections, saved progress and layout widths.
// Each part uses its own fresh browser profile, so the parts run side by side.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(process.env.PLAYWRIGHT_ROOT+"/package.json");
const {chromium}=require("playwright");
const base=process.env.LEARNING_LAB_URL||"https://allanzeng21.github.io/learning-lab/";
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
const index=await (await fetch(base+"content/index.json")).json();
const quizFlagged=index.lessons.every(l=>typeof l.quiz==="boolean");
const DEFERRED=["23","24","40"], ACTIVE=index.lessons.length-DEFERRED.length;

async function open({width=1440,height=900,...options}={}){
  const context=await browser.newContext({viewport:{width,height},...options});
  const page=await context.newPage(), errors=[];
  page.on("pageerror",e=>errors.push("page error: "+e.message));
  page.on("console",m=>{
    // Until index.json says which lessons have a quiz, a missing quiz.json is expected.
    if(m.type()==="error"&&!(!quizFlagged&&/\/quiz\.json$/.test(m.location().url)))errors.push(m.text()+" "+m.location().url);
  });
  return {page,context,
    go:async hash=>{await page.goto(base+hash,{waitUntil:"domcontentloaded"});await page.locator("#main .loading").waitFor({state:"detached"});},
    state:()=>page.evaluate(()=>JSON.parse(localStorage.getItem("btcprep:v1")||"{}")),
    done:async()=>{assert.deepEqual(errors,[]);await context.close();}};
}
const step=page=>page.locator(".lesson-step:visible");
const tab=(page,name)=>page.getByRole("navigation",{name:"Lesson sections"}).getByRole("button",{name});

async function addresses(){
  const t=await open(), {page}=t;
  await t.go("#/quant");
  await page.locator(".hero").waitFor();
  assert.deepEqual(await page.locator(".topnav a").evaluateAll(xs=>xs.map(x=>x.firstChild.textContent)),["Home","Quant Lab","Math 54","Practice","Functions"]);
  for(const [hash,ready] of [["#/practice","Start Practice"],["#/recall","Start 5-card session"],["#/quiz","Generate quiz"],["#/practice/questions","Start a new round"]]){
    await t.go(hash);await page.getByRole("button",{name:ready,exact:true}).waitFor();
    assert.equal(await page.locator(".topnav a.active").getAttribute("href"),"#/practice",hash);
  }
  for(const [hash,heading] of [["#/coach","Coding coach"],["#/review","You're all caught up"],["#/bank","Every quiz question, in one place"],["#/mistakes","Your mistake log is empty"],["#/saved","Saved questions"]]){
    await t.go(hash);await page.getByRole("heading",{name:heading,exact:true}).waitFor();
    assert.equal(new URL(page.url()).hash,hash);
    assert.equal(await page.locator(".topnav a.active").getAttribute("href"),"#/practice",hash);
  }
  await t.go("#/practice");
  assert.deepEqual(await page.locator(".practice-choices a").evaluateAll(xs=>xs.map(x=>x.getAttribute("href"))),["#/review","#/mistakes","#/recall","#/coach","#/backtest","#/orderbook","#/practice/questions","#/quiz","#/bank","#/saved"]);
  await t.done();
}

async function pathAndCount(){
  const t=await open(), {page}=t;
  await t.go("#/quant");await page.locator(".hero").waitFor();
  const groups=await page.locator("#lesson-nav li").evaluateAll(xs=>xs.reduce((out,x)=>{
    if(x.classList.contains("phase"))out.push([x.querySelector(".phase-name").textContent,x.querySelector(".phase-count").textContent,[]]);
    else out.at(-1)[2].push(x.querySelector("a").dataset.n);
    return out;
  },[]));
  assert.deepEqual(groups[0],["Foundations","0/3",["01","02","03"]]);
  assert.equal(groups[1][0],"Python fluency sprint");
  assert.deepEqual(groups[2],["Probability for trading interviews","0/2",["21","22"]]);
  assert.deepEqual(groups.at(-1).slice(1),["Later",DEFERRED]);
  assert.equal(await page.locator("#meter-count").textContent(),"0/"+ACTIVE);
  assert.equal(await page.locator(".tile-stat .big small").textContent(),"/"+ACTIVE);
  await t.go("#/");
  await page.getByText(`0 / ${ACTIVE} active lessons complete`).waitFor();
  // Question rounds list the same groups in the same order, and a saved group that no longer exists falls back to "reached".
  await page.evaluate(()=>localStorage.setItem("btcprep:quiz-settings",JSON.stringify({scope:"phase:Phase 7 · Probability and full mock (deferred)"})));
  await t.go("#/practice/questions");
  const scope=page.getByLabel("Scope");
  assert.equal(await scope.inputValue(),"reached");
  const names=(await scope.locator("option").allTextContents()).filter(x=>/^Phase \d/.test(x)).map(x=>x.replace(/^Phase \d+ · /,""));
  assert.deepEqual(names,groups.map(g=>g[0]).filter(x=>names.includes(x)));
  await scope.selectOption({label:"Phase 3 · Probability for trading interviews"});
  const probability=(await Promise.all(["21","22"].map(async n=>(await (await fetch(`${base}content/lesson${n}/quiz.json`)).json()).questions.length))).reduce((x,y)=>x+y);
  assert.match(await page.locator(".setting-sub").textContent(),new RegExp(`· ${probability} in this scope$`));
  await t.done();
}

async function savedProgress(){
  const t=await open(), {page}=t, day="2026-12-01T12:00:00.000Z";
  // An export from before reviews, coding history and sections existed carries only some keys.
  const old={version:1,passed:{"l04-vwap-fills":day},completed:{"04":day},code:{"l05-draft-only":"kept = True"},
    reviews:{"l04-vwap-fills":{level:2,due:"2026-12-08",last:"2026-12-01"}},flags:{"q04-02":day,"l04-vwap-fills":day},
    mistakes:{"q04-01":day},quiz:{"q04-01":{right:0,wrong:1,last:day,ok:false}},scroll:{"05":9000}};
  const problems=(await (await fetch(base+"content/lesson05/problems.json")).json()).problems;
  old.code[problems[0].id]="# my saved draft\n"+problems[0].starter;
  const kept=s=>Object.fromEntries(["passed","completed","code","reviews","flags","mistakes","quiz"].map(k=>[k,s[k]]));
  page.on("dialog",d=>d.accept());
  await t.go("#/");
  await page.evaluate(()=>localStorage.setItem("learninglab:workspaces:v1",JSON.stringify({courses:[{id:"math-54",code:"MATH 54",title:"Kept course",description:"",topics:[],notes:"kept notes",sources:[]}]})));
  await t.go("#/quant");await page.reload();await page.locator(".hero").waitFor();
  await page.locator("#import-file").setInputFiles({name:"old.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(old))});
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem("btcprep:v1")||"{}").passed?.["l04-vwap-fills"]);
  assert.deepEqual(kept(await t.state()),kept(old));
  // Skipping Foundations does not send a learner who is past it back to Lesson 1.
  await page.getByRole("link",{name:"Continue Lesson 4A →"}).waitFor();

  // An old full-page position opens the section it pointed at, and the draft is there.
  await t.go("#/lesson/05");await step(page).waitFor();
  assert.notEqual(await step(page).getAttribute("data-step"),"concept");
  await tab(page,/^Practice/).click();
  await step(page).getByText("# my saved draft").waitFor();
  assert.deepEqual(kept(await t.state()),kept(old));

  // The set runs due, missed, new.
  await t.go("#/practice");await page.getByText(/^1 due review, 1 missed item, \d+ new questions$/).waitFor();
  const start=()=>page.getByRole("button",{name:"Start Practice"}).click();
  await start();
  const seen=[];
  while(await page.locator(".generated-type").count()){
    seen.push((await page.locator(".generated-type").textContent()).split(" · ")[0]);
    await page.getByRole("button",{name:"Skip question"}).click();
  }
  assert.deepEqual(seen.slice(0,3),["Due review","You missed this","New question"]);
  assert.ok(seen.slice(2).every(x=>x==="New question"));
  assert.deepEqual(kept(await t.state()),kept(old),"skipping must not change saved work");

  // A failed review comes back tomorrow; a corrected mistake leaves the log, by keyboard.
  await page.getByRole("button",{name:"Back to Practice"}).click();await start();
  await page.getByRole("button",{name:"Check",exact:true}).click();
  await page.getByText("Not on the first try, so it comes back tomorrow.").waitFor({timeout:120000});
  assert.equal((await t.state()).reviews["l04-vwap-fills"].level,0);
  await page.getByRole("button",{name:"Move on"}).click();
  const q=(await (await fetch(base+"content/lesson04/quiz.json")).json()).questions.find(x=>x.id==="q04-01");
  const plain=s=>s.replace(/`/g,"").trim();
  const options=await page.locator(".option").evaluateAll(xs=>xs.map(x=>x.lastElementChild.textContent.trim()));
  await page.keyboard.press(String(options.indexOf(plain(q.options[q.answer]))+1));
  await page.locator(".feedback.ok").waitFor();
  assert.deepEqual((await t.state()).mistakes,{});
  await page.keyboard.press("Enter");
  await page.getByRole("heading",{name:/^Question 3 of/}).waitFor();
  const after=await t.state();
  assert.deepEqual([after.passed,after.code,after.flags,after.completed],[old.passed,old.code,old.flags,old.completed]);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("learninglab:workspaces:v1")).courses[0].notes),"kept notes");
  await t.done();
}

async function lessonSections(){
  const t=await open({reducedMotion:"reduce"}), {page}=t;
  await t.go("#/lesson/05");await step(page).waitFor();
  assert.deepEqual(await page.locator(".section-rail button").evaluateAll(xs=>xs.map(x=>x.firstChild.textContent)),["Concept","Example","Practice","Lab","Check"]);
  const heights=[];
  for(const [i,name] of ["concept","example","practice","lab","check"].entries()){
    assert.equal(await step(page).count(),1);
    assert.equal(await step(page).getAttribute("data-step"),name);
    assert.equal(await step(page).evaluate(x=>getComputedStyle(x).animationName),"none");
    heights.push(await page.evaluate(()=>document.documentElement.scrollHeight));
    if(i<4)await step(page).getByRole("button",{name:/^Next:/}).click();
  }
  console.log("Lesson 5 section heights at 1440 px:",heights.join(", "));
  await step(page).getByRole("button",{name:"Answer key"}).click();
  assert.ok(await page.locator("h2",{hasText:"Answer key"}).evaluate(x=>x.getBoundingClientRect().top<innerHeight));
  await step(page).getByRole("button",{name:/^← Back/}).click();
  await page.reload();await step(page).waitFor();
  assert.equal(await step(page).getAttribute("data-step"),"lab","the open section is remembered");
  // Editors built inside a hidden section must still work once shown, docked and floating.
  await tab(page,/^Practice/).click();
  await page.locator("#lesson-window-float").click();
  assert.ok(await page.locator("#lesson-window.is-floating").isVisible());
  const editor=step(page).locator(".problem .cm-content").first();
  await editor.click();await page.keyboard.type("# typed");
  await step(page).getByText("# typed").first().waitFor();
  await tab(page,"Example").click();
  assert.equal(await page.locator("#main").evaluate(x=>x.scrollTop),0);
  await page.locator("#lesson-window-float").click();
  await t.done();
}

async function quizField(){
  const t=await open(), {page}=t, asked=[];
  const without=new Set(index.lessons.slice(-20).map(l=>l.n));
  await page.route("**/content/index.json",r=>r.fulfill({json:{...index,lessons:index.lessons.map(l=>({...l,quiz:!without.has(l.n)}))}}));
  await page.route("**/quiz.json",r=>{asked.push(Number(r.request().url().match(/lesson(\d+)/)[1]));return r.fulfill({json:{questions:[]}});});
  await t.go("#/bank");await page.getByRole("heading",{name:"Every quiz question, in one place"}).waitFor();
  assert.ok(asked.length&&!asked.some(n=>without.has(n)),"quiz: false must skip the request");
  assert.equal(new Set(asked).size>0&&asked.length,index.lessons.filter(l=>!without.has(l.n)).length,"each quiz is requested once");
  await t.done();
}

async function math54(){
  const t=await open(), {page,context}=t;
  // The page is tested without loading YouTube itself.
  await context.route("https://www.youtube-nocookie.com/**",r=>r.fulfill({contentType:"text/html",body:"<title>video</title>"}));
  await t.go("#/math54");
  await page.getByText("0 of 26 core sessions done").waitFor();
  assert.equal(await page.locator(".topnav a.active").getAttribute("href"),"#/math54");
  assert.equal(await page.locator("#editor-toggle").isVisible(),false);
  const links=await page.locator(".m54-list a").evaluateAll(xs=>xs.map(x=>x.getAttribute("href")));
  assert.equal(new Set(links).size,40);assert.equal(links.length,40);
  const lectures=new Set();
  for(const href of links){
    await page.evaluate(h=>location.hash=h,href);
    await page.locator(`.m54-near`).waitFor();
    await page.waitForFunction(()=>document.querySelector(".m54-steps input"));
    if(await page.locator(".m54-video").count()&&/Lecture \d/.test(await page.locator(".ll-hero .ll-code").textContent()))lectures.add(await page.locator(".m54-video").getAttribute("src"));
    assert.equal(await page.locator('#main a[href*="undefined"]').count(),0,href);
  }
  assert.equal(lectures.size,35);
  // Recitation swaps the player, both steps finish a session, and progress survives a reload.
  await t.go(links[0]);
  const lecture=await page.locator(".m54-video").getAttribute("src");
  await page.getByRole("button",{name:"Recitation",exact:true}).click();
  assert.notEqual(await page.locator(".m54-video").getAttribute("src"),lecture);
  await page.getByLabel("Watched",{exact:true}).check();
  await t.go("#/math54");await page.locator(".m54-list a").first().getByText("Problems left").waitFor();
  await t.go(links[0]);await page.getByLabel("Problems done").check();
  await t.go("#/math54");await page.reload();
  await page.getByText("1 of 26 core sessions done").waitFor();
  assert.equal(await page.getByRole("link",{name:/^Continue: /}).getAttribute("href"),links[1]);
  await page.evaluate(()=>location.hash="#/math54/not-a-session");
  await page.waitForFunction(()=>location.hash==="#/math54");
  await t.go("#/course/math-54");await page.getByRole("link",{name:/Open Math 54 pre-work/}).click();
  await page.getByText("1 of 26 core sessions done").waitFor();
  await t.done();
}

async function widths(width,height){
  const t=await open({width,height,hasTouch:width<900}), {page}=t;
  // A due review shows the badge, which is when the bar is fullest.
  await t.context.addInitScript(()=>localStorage.setItem("btcprep:v1",JSON.stringify({version:1,passed:{"l04-vwap-fills":"2026-01-05T12:00:00.000Z"},completed:{},code:{}})));
  for(const hash of ["#/","#/math54","#/math54/exam-1","#/quant","#/practice","#/lesson/05","#/reference","#/bank","#/quiz","#/review"]){
    await t.go(hash);await page.waitForTimeout(250);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${hash} overflows at ${width}`);
    if(hash==="#/"||hash.startsWith("#/math54"))continue;
    await page.locator("#review-badge").waitFor();
    // Math 54 gives up its place to the Quant Lab tabs on narrow screens.
    assert.equal(await page.locator('.topnav a[href="#/math54"]').isVisible(),width>1100);
    assert.deepEqual(await page.locator(width>1100?".topnav a":'.topnav a:not([href="#/math54"])').evaluateAll(xs=>{
      const edge=xs[0].parentElement.getBoundingClientRect();
      return xs.filter(x=>{const r=x.getBoundingClientRect();return !r.width||r.left<edge.left-1||r.right>edge.right+1||r.right>innerWidth;}).map(x=>x.textContent);
    }),[],`hidden links on ${hash} at ${width}`);
  }
  await t.done();
}

try{
  const parts={addresses,pathAndCount,savedProgress,lessonSections,quizField,math54,"1440 px":()=>widths(1440,900),"820 px":()=>widths(820,1180),"390 px":()=>widths(390,844)};
  const names=Object.keys(parts), failed=[];
  // Three at a time keeps the machine and the server responsive.
  await Promise.all([0,1,2].map(async()=>{
    for(let name;(name=names.shift());)await parts[name]().catch(e=>failed.push(name+": "+e.stack));
  }));
  if(failed.length)throw new Error(failed.join("\n\n"));
  console.log("Verified the Practice page, old addresses, path and count, saved progress, lesson sections, quiz requests, Math 54 pre-work and three widths.");
}finally{await browser.close();}
