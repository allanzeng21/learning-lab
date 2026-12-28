// Runs against deployed Pages in a fresh browser profile, never the user's data.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdirSync} from "node:fs";
const require=createRequire(process.env.PLAYWRIGHT_ROOT+"/package.json");
const {chromium}=require("playwright");
const base=process.env.LEARNING_LAB_URL||"https://allanzeng21.github.io/learning-lab/";
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
const context=await browser.newContext({viewport:{width:1440,height:900}});
const page=await context.newPage();
const go=async hash=>{await page.goto(base+hash,{waitUntil:"domcontentloaded"});};
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("btcprep:v1")||"{}"));
const button=name=>page.getByRole("button",{name,exact:true});
try{
  // Wait for Pages propagation and verify the actual updated asset.
  let published=false;
  for(let i=0;i<12;i++){
    const asset=await page.request.get(base+"js/quiz-generator.js?verify="+Date.now());
    if(asset.ok()&&(await asset.text()).includes("export function generateQuiz(")){published=true;break;}
    await new Promise(r=>setTimeout(r,5000));
  }
  assert.ok(published,"Quiz generator module not available on Pages");
  await go("#/quant");
  await page.getByRole("heading",{name:/Python to Quant Trading/}).waitFor({timeout:45000});
  await page.locator('.topnav a[href="#/practice"]').click();
  await page.locator('.practice-choices a[href="#/recall"]').click();
  await button("Start 5-card session").click();
  await button("Reveal answer").click();await button("Couldn't recall").click();
  assert.ok(Object.values((await state()).recall||{}).some(r=>r.rating==="again"));
  await page.reload();await page.getByRole("heading",{name:"Active recall",exact:true}).waitFor();
  assert.ok(Object.keys((await state()).recall||{}).length>=1);
  await page.locator('.topnav a[href="#/practice"]').click();
  await page.locator('.practice-choices a[href="#/coach"]').click();
  await page.getByRole("heading",{name:"Coding coach",exact:true}).waitFor();
  await page.getByRole("button",{name:/Start \d+-problem session/}).click({timeout:45000});
  await button("Check").click();
  await page.getByText(/Debugging coach ·/).waitFor({timeout:120000});
  assert.ok(Object.values((await state()).coding||{}).some(r=>r.lastPassed===false));
  await button("End session").click();
  await button("NumPy · consecutive differences").click();
  for(let i=0;i<4;i++){
    await button("Check").click();
    await page.getByText(/Debugging coach ·/).waitFor({timeout:120000});
    if(i<3)await button("Next bridge exercise →").click();
  }
  const codes=(await state()).coding;
  for(const id of ["bridge-np-diffs","bridge-np-mask","bridge-pd-group","bridge-pd-returns"])assert.ok(codes[id]?.attempts>=1,id);
  // Run unrelated sample code in the pandas exercise editor to exercise imports
  // and the real worker, without publishing an exercise answer.
  const cm=page.locator("article.problem .cm-content");
  if(await cm.count()){
    await cm.click();await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText("import pandas as pd\nprint(int(pd.Series([4, 5]).sum()))");
  }else await page.locator("article.problem textarea").fill("import pandas as pd\nprint(int(pd.Series([4, 5]).sum()))");
  await page.locator("article.problem").getByRole("button",{name:"Run",exact:true}).click();
  await page.locator("article.problem .stdout").filter({hasText:"9"}).waitFor({timeout:45000});
  await go("#/lesson/04");
  await page.getByRole("navigation",{name:"Lesson sections"}).getByRole("button",{name:/^Practice/}).click();
  const vwap=page.locator("#l04-vwap-fills");
  const save=vwap.getByRole("button",{name:"Save for practice"});
  await save.click();
  assert.equal(await save.getAttribute("aria-pressed"),"true");
  await page.reload();
  assert.equal(await save.getAttribute("aria-pressed"),"true");
  await vwap.getByRole("link",{name:"Practice similar"}).click();
  await page.getByText("Practicing skills from",{exact:false}).waitFor();
  const quiz=page.getByRole("form",{name:"Build a quiz"});
  const saved=page.getByRole("region",{name:"Saved questions"});
  const stage=page.getByRole("region",{name:"Quiz questions"});
  assert.equal(await saved.getByRole("link",{name:"Practice similar"}).count(),1);
  assert.equal(await quiz.getByLabel("VWAP and weighted averages").isChecked(),true);
  assert.equal(await quiz.getByLabel("Nested lists and unpacking").isChecked(),true);
  await quiz.getByLabel("Nested lists and unpacking").uncheck();
  await quiz.getByLabel("Fix a bug").uncheck();
  await quiz.getByLabel("Length").selectOption("3");
  await button("Generate quiz").click();
  assert.equal(await button("Next question").isVisible(),false);
  await page.waitForFunction(()=>{
    const check=Array.from(document.querySelectorAll(".generated-stage button")).find(b=>b.textContent==="Check");
    return check&&!check.disabled;
  });
  const editor=stage.locator(".cm-content, textarea");
  const starter=await editor.evaluate(el=>el.value??el.textContent);
  const functionName=starter.match(/def (\w+)\(/)[1];
  await editor.fill(`def ${functionName}(rows):\n    return sum(q * p for q, p in rows) / sum(q for q, _ in rows) if rows else None`);
  await stage.getByRole("button",{name:"Check",exact:true}).click();
  await stage.getByText("All 4 tests passed.",{exact:true}).waitFor({timeout:120000});
  assert.ok(!Object.keys((await state()).coding||{}).some(id=>id.startsWith("generated-")));
  await button("Next question").click();
  await button("Skip question").click();await button("Skip question").click();
  await stage.getByText("1 of 3 correct · 2 skipped",{exact:true}).waitFor();
  await saved.getByRole("button",{name:/Remove saved question/}).click();
  assert.ok(!(await state()).flags?.["l04-vwap-fills"]);
  await go("#/quiz");
  await button("Generate quiz").click();
  await quiz.getByText("Choose at least one topic and one question type.").waitFor();
  await quiz.getByLabel("Dictionaries and grouped totals").check();
  await quiz.getByLabel("Write Python").uncheck();
  await quiz.getByLabel("Fix a bug").uncheck();
  await button("Generate quiz").click();
  await stage.getByRole("group",{name:"Answer options"}).getByRole("button").first().click();
  await stage.getByRole("status").getByText(/^(Correct|Incorrect)$/).waitFor();
  await button("Next question").click();
  await stage.getByRole("heading",{name:"Question 2 of 5"}).waitFor();
  await go("#/course/math-54");
  await page.waitForFunction(()=>document.body.dataset.workspace==="learning");
  assert.equal(await page.locator("#editor-toggle").isVisible(),false);
  await page.getByRole("heading",{name:"Linear Algebra and Differential Equations",exact:true}).waitFor();
  // Deliberately delay a lesson fetch, move to a course, then let it finish.
  let release;
  const gate=new Promise(r=>release=r);
  const pattern="**/content/lesson04/lesson.md";
  await page.route(pattern,async route=>{await gate;await route.continue();});
  const requested=page.waitForRequest(pattern);
  await page.evaluate(()=>location.hash="#/lesson/04");
  await requested;
  await page.evaluate(()=>location.hash="#/course/math-54");
  await page.getByRole("heading",{name:"Linear Algebra and Differential Equations",exact:true}).waitFor();
  const finished=page.waitForResponse(pattern);release();await finished;
  await page.waitForTimeout(400);
  assert.equal(await page.locator("#main h1").textContent(),"Linear Algebra and Differential Equations");
  assert.equal(await page.locator("#editor-toggle").isVisible(),false);
  await page.unroute(pattern);
  await page.setViewportSize({width:390,height:844});
  await go("#/quant");
  await page.getByRole("heading",{name:/Python to Quant Trading/}).waitFor({timeout:45000});
  assert.equal(await page.locator("main").isVisible(),true);
  await go("#/quiz/l04-vwap-fills");
  await page.getByRole("heading",{name:"Build a quiz"}).waitFor();
  // The sidebar margin animates for 0.25 s after the resize above, so let it settle; a lasting overflow still fails.
  await page.waitForFunction(()=>document.documentElement.scrollWidth<=window.innerWidth,null,{timeout:5000});
  console.log("Pages verified: saved questions, generated coding and prediction quizzes, recall, coach, pandas, class isolation, and mobile layout.");
}catch(err){
  mkdirSync("browser-test-artifacts",{recursive:true});
  await page.screenshot({path:"browser-test-artifacts/failure.png",fullPage:true}).catch(()=>{});
  throw err;
}finally{await browser.close();}
