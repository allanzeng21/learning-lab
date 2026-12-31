// Router + sidebar. Learning workspaces, Quant Lab, lessons, practice and review.
// Anything else opens the overview.
import { renderLesson } from "./lesson.js";
import { panelWindows } from "./panel-windows.js";
import { renderLearningHome, renderLearningNav, renderCourse } from "./learning.js";
import { renderMath54 } from "./math54.js";
import { progress } from "./progress.js";
import { onStatus } from "./runner.js";
import { pySidebar } from "./py-sidebar.js";
import { renderReview, dueCount } from "./review.js";
import { loadCatalog } from "./catalog.js";
import { renderPractice, renderBank } from "./quiz.js";
import { renderGeneratedQuiz, renderSaved } from "./generated-quiz.js";
import { renderPracticeHub } from "./practice.js";
import { renderFunctionLibrary, referenceEntries } from "./reference.js";
import { renderBacktest } from "./backtest.js";
import { renderOrderBook } from "./orderbook.js";
import { renderEngineCheck } from "./engine-check.js";
import { renderRecall, recallStats } from "./recall.js";
import { renderCodingCoach } from "./coding-coach.js";
import { lessonEvidence, practiceOf, reasonFor, recommend } from "./mastery.js";

const BASE = new URL("../", import.meta.url).href; // site root
const main = document.getElementById("main");
const nav = document.getElementById("lesson-nav");
const statusEl = document.getElementById("py-status");
let index = null;

onStatus((state, text) => {
  statusEl.textContent = text;
  statusEl.dataset.state = state;
});

const pad = (n) => String(n).padStart(2, "0");
// key: folder/progress id ("04", "04a"). label: what the learner sees ("4", "4A").
const key = (l) => pad(l.n) + (l.part || "");
const label = (l) => `${l.n}${(l.part || "").toUpperCase()}`;
const shortN = (l) => pad(l.n) + (l.part || "").toUpperCase();
const isDone = (l) => progress.isCompleted(key(l));
// Keep the original lesson identities; only the study path changes.
const UNITS = [
  { name: "Phase 1 · Foundations", ids: ["01", "02", "03"] },
  { name: "Phase 2 · Python fluency sprint", ids: ["04", "04a", "04c", "05", "05a", "05b", "04b", "06a"] },
  { name: "Phase 3 · Probability for trading interviews", ids: ["21", "22"] },
  { name: "Phase 4 · Market data and strategy testing", ids: ["17", "17a", "19", "19a", "20", "20a", "36"] },
  { name: "Phase 5 · Trading systems and matching engine", ids: ["06", "07", "08", "08a", "09", "10", "11", "12", "13", "15", "16"] },
  { name: "Phase 6 · Execution, market making and risk", ids: ["25", "26", "27", "33", "34", "35"] },
  { name: "Phase 7 · Arbitrage, derivatives and trading cases", ids: ["14", "31", "29", "30", "28", "32", "39"] },
  { name: "Phase 8 · Research electives", ids: ["18", "37", "38"] },
  { name: "Phase 9 · Statistics and full mock (deferred)", ids: ["23", "24", "40"] },
];
function phases() {
  const remaining = new Map(index.lessons.map(l=>[key(l),l]));
  const groups = UNITS.map(unit=>{
    const lessons = unit.ids.map(id=>{const l=remaining.get(id);remaining.delete(id);return l;}).filter(Boolean);
    return {name:unit.name,lessons};
  }).filter(p=>p.lessons.length);
  if(remaining.size)groups.push({name:`Phase ${UNITS.length+1} · Additional material`,lessons:[...remaining.values()]});
  return groups;
}
const DEFERRED = new Set(["23","24","40"]);
const studyOrder=()=>phases().flatMap(p=>p.lessons).filter(l=>l.available&&!DEFERRED.has(key(l)));
const activeIndex=()=>({...index,lessons:index.lessons.filter(l=>!DEFERRED.has(key(l)))});
// "1/3" over the active lessons of a group, or "Later" when the whole group is deferred.
const phaseCount=p=>{const active=p.lessons.filter(l=>l.available&&!DEFERRED.has(key(l)));return active.length?`${active.filter(isDone).length}/${active.length}`:"Later";};
const math54Route=()=>/^#\/math54(\/|$)/.test(location.hash);
const learningRoute=()=>!location.hash||location.hash==="#/"||location.hash.startsWith("#/course/")||math54Route();
const quizRoute = (hash) => hash.match(/^#\/quiz(?:\/([a-z0-9-]+))?$/);
// Everything under the Practice tab. #/practice is the page; the rest are its smaller choices.
const PRACTICE_ROUTES=["#/practice","#/practice/questions","#/recall","#/coach","#/review","#/bank","#/mistakes","#/saved","#/backtest","#/orderbook","#/orderbook/engine"];
// Python UI belongs exclusively to Quant Lab routes (including its own practice tools).
const quantRoute=(hash=location.hash)=>["#/quant","#/reference",...PRACTICE_ROUTES].includes(hash)||Boolean(quizRoute(hash))||/^#\/lesson\/\d+[a-z]?$/.test(hash);
function syncWorkspace(hash=location.hash){
  const quant=quantRoute(hash);
  document.body.dataset.workspace=quant?"quant":"learning";
  pySidebar.setEnabled(quant);
  return quant;
}
const trackPhase=l=>UNITS.find(u=>u.ids.includes(key(l)))?.name||l.phase;
// Foundations is optional review once a later lesson is done, so it never pulls you backwards.
function nextLesson() {
  const order = studyOrder(), basics = new Set(UNITS[0].ids);
  const open = order.filter((l) => !isDone(l));
  const started = order.some((l) => isDone(l) && !basics.has(key(l)));
  return (started && open.find((l) => !basics.has(key(l)))) || open[0] || null;
}
// Lessons up to and including the next one on the study path, plus any finished out of order.
function reachedLessons() {
  const order = studyOrder(), next = nextLesson(), end = next ? order.indexOf(next) : order.length;
  return order.filter((l, i) => i <= end || isDone(l)).map(key);
}

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
}

const phaseLabel = (name) => name.replace(/^Phase \d+ · /, "");
const phaseNum = (name) => (name.match(/^Phase (\d+)/) || [])[1] || "";

// ---------- sidebar ----------
function buildNav() {
  nav.replaceChildren();
  document.getElementById("meter").hidden=learningRoute();
  if(learningRoute()){renderLearningNav(nav);markActive();return;}
  for (const p of phases()) {
    nav.append(
      h("li", { class: "phase" },
        h("span", { class: "phase-num", text: `P${phaseNum(p.name)}` }),
        h("span", { class: "phase-name", text: phaseLabel(p.name) }),
        h("span", { class: "phase-count", "data-phase": p.name })),
    );
    for (const l of p.lessons) {
      const li = h("li", l.part ? { class: "supp" } : {});
      const kids = [h("span", { class: "n", text: shortN(l) }), h("span", { class: "t", text: l.title })];
      if (l.available) {
        const a = h("a", { href: `#/lesson/${key(l)}` }, ...kids);
        a.dataset.n = key(l);
        li.append(a);
      } else li.append(h("span", { class: "future" }, ...kids));
      nav.append(li);
    }
  }
  refreshProgress();
  markActive();
}

function refreshProgress() {
  nav.querySelectorAll("a[data-n]").forEach((a) => a.classList.toggle("done", progress.isCompleted(a.dataset.n)));
  for (const p of phases()) {
    const el = nav.querySelector(`[data-phase="${CSS.escape(p.name)}"]`);
    if (el) el.textContent = phaseCount(p);
  }
  const avail = studyOrder();
  const done = avail.filter(isDone).length;
  document.getElementById("meter-count").textContent = `${done}/${avail.length}`;
  document.getElementById("meter-fill").style.width = `${avail.length ? (100 * done) / avail.length : 0}%`;
}

function markActive() {
  const m = location.hash.match(/^#\/lesson\/(\d+)([a-z]?)/);
  nav.querySelectorAll("a").forEach((a) => {
    const on = learningRoute() ? a.getAttribute("href")===(math54Route()?"#/math54":location.hash||"#/") : Boolean(m) && a.dataset.n === pad(Number(m[1])) + m[2];
    a.classList.toggle("active", on);
    if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const route = math54Route() ? "#/math54" : learningRoute() ? "#/" : quizRoute(location.hash) || PRACTICE_ROUTES.includes(location.hash) ? "#/practice" : location.hash === "#/reference" ? location.hash : "#/quant";
  document.querySelectorAll(".topnav a").forEach((a) => {
    const on = a.getAttribute("href") === route;
    a.classList.toggle("active", on);
    if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

// ---------- overview ----------
function sparkline(values) {
  const pts = values.filter((v) => v != null);
  if (pts.length < 2) return null;
  const W = 220, H = 56, lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * W, H - 4 - ((v - lo) / span) * (H - 8)]);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "spark");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    `<polyline points="${xy.map((p) => p.join(",")).join(" ")}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<circle cx="${xy.at(-1)[0]}" cy="${xy.at(-1)[1]}" r="3.5" fill="currentColor"/>`;
  return svg;
}


const FLUENCY = [
  ["04","Indexing and slicing","Recall first: bracket syntax, exclusive stops, list length."],
  ["04a","Adjacent values and counters","Choose range, zip, enumerate, sum, min or max."],
  ["04c","Function selection","Work from the result shape; choose tools without a provided name."],
  ["05","Dictionary syntax","Create, read, assign and iterate key/value pairs."],
  ["05a","Nested trading records","Read one layer at a time; work with a list of dictionaries."],
  ["05b","Aggregation","Use the correct key and a default value; distinguish filtering from grouping."],
  ["04b","Debugging independently","Trace NameError, TypeError, syntax errors and wrong answers."],
  ["06a","Readiness check","Combine functions, return values and edge cases before arrays."]
];
function fluencyPanel(){
  const steps=FLUENCY.map(([id,title,desc])=>{
    const l=index.lessons.find(x=>key(x)===id);
    const done=l&&isDone(l);
    return h("li",{},h("a",{href:`#/lesson/${id}`,text:`${done?"✓ ":""}${title}`})," — ",desc,h("span",{class:"muted","data-fluency":id,text:" · checking practice…"}));
  });
  const completed=FLUENCY.filter(([id])=>index.lessons.some(l=>key(l)===id&&isDone(l))).length;
  const panel=h("section",{class:"board","aria-labelledby":"fluency-h"},
    h("div",{class:"board-head"},h("h2",{id:"fluency-h",text:"Python fluency sprint"}),h("span",{class:"muted",text:`${completed}/${FLUENCY.length} lessons complete`})),
    h("p",{text:"For learners who understand loops and functions but need more practice recalling syntax and selecting tools. Aim for roughly 70% coding and 30% reading: recall first, attempt the exercises, then review hints. Setup and introductory control flow remain available as review."}),
    h("div",{style:"display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:16px"},
      h("div",{},h("h3",{text:"Recommended order"}),h("ol",{},...steps),
        h("p",{},"Then take ",h("a",{href:"#/lesson/21",text:"probability for trading interviews"}),", followed by ",h("a",{href:"#/lesson/17",text:"NumPy"})," and ",h("a",{href:"#/lesson/19",text:"pandas"}),". No need to finish the software/algorithms track first.")),
      h("div",{},h("h3",{text:"Active recall · before opening a lesson"}),
        h("p",{class:"muted",text:"Recall before looking up syntax. Missed cards return first, and new function cards unlock as you progress."}),
        h("a",{class:"btn",href:"#/recall",text:"Start recall session →"}),
        h("p",{},h("a",{href:"#/reference",text:"Search the function library"})," · ",h("a",{href:"#/mistakes",text:"Review mistakes"})),
        h("p",{class:"muted",text:"Ready for arrays? Independently calculate adjacent changes, summarize P&L, group repeated records, and debug one error. Use the function library after your first attempt."}))));
  return panel;
}


function tradingMilestones(){
  const milestones=[
    ["36","Strategy and backtesting","Use lagged signals, transaction costs and time-ordered evaluation. Compare net P&L and drawdown; don't tune on the test set."],
    ["16","Matching engine","Implement orders, price-time priority, partial fills and cancels. Verify trades against fixed test cases."],
    ["34","Trading bot","Quote in the simulated exchange, update prices, and track fills, positions and P&L."],
    ["35","Risk controls","Test informed flow, adverse selection, inventory limits and a kill switch on unseen simulated scenarios."]
  ];
  return h("section",{class:"board","aria-labelledby":"trading-path-h"},
    h("div",{class:"board-head"},h("h2",{id:"trading-path-h",text:"Trading project milestones"})),
    h("div",{style:"display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px"},
      ...milestones.map(([id,title,desc])=>{
        const lesson=index.lessons.find(l=>key(l)===id);
        return h("a",{class:"tile",href:`#/lesson/${id}`,style:"display:block;padding:16px"},
          h("span",{class:"label",text:lesson&&isDone(lesson)?"Completed":`Lesson ${label(lesson)}`}),
          h("h3",{text:title}),h("p",{class:"muted",text:desc}));
      })),
    h("p",{class:"muted",text:"All projects use historical or simulated data. No live broker connection, real orders or capital required."}));
}

// Shown only when earlier work the next lesson builds on looks shaky. Advice, never a gate.
function strengthenPanel({ items, stuck, next }) {
  const heading = !next ? "Worth another try" : stuck ? `Stuck on Lesson ${label(next)}?` : `Before Lesson ${label(next)}`;
  const why = stuck ? `The last ${progress.codingOf(stuck.id).misses} Checks on “${stuck.title}” failed. ${items.length ? "Rebuild what it uses, then try it again." : "Try it again from the starter code, one hint at a time."}`
    : next ? "It builds on these. Solve them from the starter code first, or carry on if you're confident." : "Solve these from the starter code.";
  return h("section", { class: "board strengthen", "aria-labelledby": "strengthen-h" },
    h("div", { class: "board-head" }, h("h2", { id: "strengthen-h", text: heading }), h("a", { class: "btn primary", href: "#/coach", text: "Open Coding coach →" })),
    h("p", { text: why }),
    items.length ? h("ul", {}, ...items.map(({ p, key: k, lesson }) => h("li", {}, h("strong", { text: p.title }), ` · ${reasonFor(p.id, k)} · `, h("a", { href: `#/lesson/${k}`, text: `Lesson ${label(lesson)}` })))) : null);
}

async function renderHome() {
  const avail = studyOrder();
  const done = avail.filter(isDone).length;
  const next = nextLesson();
  const recall = recallStats("focus",next?key(next):null);

  const nextCard = next
    ? h("a", { class: "tile tile-next", href: `#/lesson/${key(next)}` },
        h("span", { class: "label", text: "Continue learning" }),
        h("span", { class: "next-n", text: `Lesson ${shortN(next)}` }),
        h("span", { class: "next-t", text: next.title }),
        h("span", { class: "next-p", text: phaseLabel(trackPhase(next)) }),
        h("span", { class: "btn primary next-go", text: done ? "Continue lesson →" : "Start lesson →" }))
    : h("div", { class: "tile tile-next" },
        h("span", { class: "label", text: "Active path complete" }),
        h("span", { class: "next-t", text: "Redo the bonus problems and labs you found hardest." }));


  const stats = h("div", { class: "stats" },
    h("a", {class:"tile tile-stat",href:"#/reference"},
      h("span",{class:"label",text:"Function library"}),
      h("span",{class:"big",text:String(referenceEntries.length)}),
      h("span",{class:"sub",text:"Runnable examples and recall cards"})),
    h("div", { class: "tile tile-stat" },
      h("span", { class: "label", text: "Active lessons complete" }),
      h("span", { class: "big" }, String(done), h("small", { text: `/${avail.length}` })),
      h("span", { class: "bar" }, h("span", { style: `width:${(100 * done) / avail.length}%` }))),
    h("a", { class: "tile tile-stat", href:"#/recall" },
      h("span", { class: "label", text: "Recall cards ready" }),
      h("span", { class: "big", text: String(recall.due+recall.fresh) }),
      h("span", { class: "sub", text: `${recall.due} due · ${recall.fresh} new · ${recall.secure} strengthened` })),
    h("a", {class:"tile tile-stat",href:"#/course/green-book"}, h("span",{class:"label",text:"Statistics and full mock"}),h("span",{class:"big",text:"Later"}),h("span",{class:"sub",text:"Lessons 23, 24 and 40, plus the Green Book"})),
  );

  const board = h("section", { class: "board", "aria-labelledby": "board-h" },
    h("div", { class: "board-head" },
      h("h2", { id: "board-h", text: "All lessons" }),
      h("span", { class: "legend" },
        h("i", { class: "sq done" }), "done ", h("i", { class: "sq next" }), "next ", h("i", { class: "sq" }), "to do")),
  );
  for (const p of phases()) {
    const row = h("div", { class: "phase-row" },
      h("div", { class: "phase-meta" },
        h("span", { class: "phase-num", text: `P${phaseNum(p.name)}` }),
        h("span", { class: "phase-name", text: phaseLabel(p.name) }),
        h("span", { class: "phase-count", text: phaseCount(p) })),
    );
    const sqs = h("div", { class: "squares" });
    for (const l of p.lessons) {
      const cls = "sq" + (l.part ? " supp" : "") + (isDone(l) ? " done" : next && key(l) === key(next) ? " next" : "");
      sqs.append(l.available
        ? h("a", { class: cls, "data-key": key(l), href: `#/lesson/${key(l)}`, title: `${label(l)}. ${l.title}`, "aria-label": `Lesson ${label(l)}: ${l.title}${isDone(l) ? " (done)" : ""}` }, h("span", { text: shortN(l) }))
        : h("span", { class: cls + " future" }, h("span", { text: shortN(l) })));
    }
    row.append(sqs);
    board.append(row);
  }

  const reviewPanel = reviewStrip();
  const advice = h("div");
  const fluency = fluencyPanel();
  const statN = (n, label) => h("div", { class: "hstat" }, h("b", { text: String(n) }), h("span", { text: label }));
  const quizStat = h("b", { text: "…" });
  const probStat = h("b", { text: "…" });
  const quizBar = h("span", { class: "hbar-fill" });
  const quizText = h("span", { class: "hbar-text", text: "Quiz progress" });
  const hero = h("header", { class: "hero", "data-enter": "" },
    h("div", { class: "hero-chips" }, h("span", { class: "chip-strong", text: "QUANT LAB" }), h("span", { text: "Self-paced course" })),
    h("h1", { class: "hero-title" }, h("span", { class: "thin", text: "Python to " }), h("strong", { text: "Quant Trading" })),
    h("p", { class: "hero-sub", text: "Practice writing trading code, working with market data, simulating execution and controlling risk. Research supports the trading workflow; it is not the main destination." }),
    h("p", { class: "hero-sub" }, "Python fluency → ", h("a", { href: "#/lesson/21", text: "probability" }), " → ", h("a", { href: "#/lesson/17", text: "NumPy" }), " → ", h("a", { href: "#/lesson/19", text: "pandas" }), " → backtesting → matching engines → execution and market making. Research electives can wait."),
    h("div", { class: "hero-stats" },
      statN(avail.filter((l) => !l.part).length, "lessons"),
      statN(avail.filter((l) => l.part).length, "supplements"),
      h("div", { class: "hstat" }, probStat, h("span", { text: "problems" })),
      h("div", { class: "hstat" }, quizStat, h("span", { text: "quiz questions" })),
      h("div", { class: "hbar", title: "Quiz questions answered" }, quizText, h("span", { class: "hbar-track" }, quizBar))),
    h("div", { class: "hero-cta" },
      h("a", { class: "btn primary btn-lg", href: next ? `#/lesson/${key(next)}` : "#/practice", text: next ? `${done ? "Continue" : "Start"} Lesson ${label(next)} →` : "Review your hardest labs →" }),
      h("a", { class: "btn btn-lg", href: "#/practice", text: "10-minute practice" })),
  );
  loadCatalog(BASE, activeIndex()).then((cat) => {
    const qs = cat.rows.flatMap((r) => r.questions);
    const ps = cat.rows.flatMap((r) => r.problems);
    const answered = qs.filter((q) => progress.quizStat(q.id)).length;
    quizStat.textContent = String(qs.length);
    probStat.textContent = String(ps.length);
    quizText.textContent = `Quiz ${answered} / ${qs.length} · Problems ${ps.filter((p) => progress.isPassed(p.id)).length} / ${ps.length}`;
    quizBar.style.width = `${qs.length ? (100 * answered) / qs.length : 0}%`;
    const shaky = recommend(cat.rows, next && key(next));
    if (shaky) advice.append(strengthenPanel(shaky));
    for (const row of cat.rows) {
      const badge=fluency.querySelector(`[data-fluency="${row.key}"]`);
      if(!badge)continue;
      const {passed,shown,total}=lessonEvidence(practiceOf(row));
      badge.textContent=total?` · ${passed}/${total} checks passed${shown?`, mastery shown on ${shown}`:""}`:" · practice data unavailable";
    }
  }).catch(() => {});
  const reset=h("button",{type:"button",class:"btn ghost",text:"Start fresh · Reset Quant Lab"});
  reset.addEventListener("click",resetQuantProgress);
  const resetPanel=h("div",{class:"quant-reset"},h("p",{class:"muted",text:"Want to restart the active learning path? Reset completion, practice, quiz and recall history and saved Quant Lab code on this browser."}),reset);
  const page = h("div", { class: "home" },
    hero,
    h("div", { class: "home-top", "data-enter": "" }, nextCard, stats),
    advice,
    fluency,
    reviewPanel.el,
    tradingMilestones(),
    board,
    resetPanel,
  );
  main.replaceChildren(page);
  reviewPanel.fill();
  fillBoardMastery(board);


}

// ---------- optional review and study history ----------
function reviewStrip() {
  const due = h("span", { class: "big", text: "…" });
  const dueSub = h("span", { class: "sub", text: "problems you've solved, coming back" });
  const streak = progress.streak();
  const studiedToday = Boolean(progress.activity()[ymd(new Date())]);
  const el = h("section", { class: "today", "aria-label": "Optional review and study history", "data-enter": "" },
    h("a", { class: "tile tile-review", href: "#/review" },
      h("span", { class: "label", text: "Spaced review" }), due, dueSub,
      h("span", { class: "go", text: "Start review →" })),
    h("div", { class: "tile tile-streak" },
      h("span", { class: "label", text: "Study streak" }),
      h("span", { class: "big" }, String(streak), h("small", { text: streak === 1 ? " day" : " days" })),
      h("span", { class: "sub", text: studiedToday ? "Study activity recorded" : streak ? "Your recent study streak" : "Optional progress history" })),
    h("div", { class: "tile tile-heat" },
      h("span", { class: "label", text: "Last 16 weeks" }), heatmap()),
  );
  async function fill() {
    try {
      const n = await dueCount(BASE, activeIndex());
      due.textContent = String(n);
      dueSub.textContent = n ? `due today · about ${Math.max(1, Math.round(n * 1.5))} min` : "nothing due today";
      el.querySelector(".tile-review").classList.toggle("has-due", n > 0);
    } catch {
      due.textContent = "–";
    }
  }
  return { el, fill };
}

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// GitHub-style calendar: columns are weeks (Sun–Sat), the last column is this week.
function heatmap() {
  const act = progress.activity();
  const grid = h("div", { class: "heat", role: "img" });
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - 7 * 15);
  let days = 0;
  for (let w = 0; w < 16; w++) {
    const col = h("div", { class: "heat-col" });
    for (let d = 0; d < 7; d++) {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
      const key = ymd(day);
      const n = act[key] || 0;
      if (n) days += 1;
      const lvl = n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 10 ? 3 : 4;
      col.append(h("i", { class: `l${lvl}` + (day > now ? " future" : ""), title: `${key}: ${n} action${n === 1 ? "" : "s"}` }));
    }
    grid.append(col);
  }
  grid.setAttribute("aria-label", `Studied on ${days} of the last 112 days`);
  return grid;
}

// Each lesson square fills from the bottom as its practice problems are passed. Its tooltip adds the mastery shown.
async function fillBoardMastery(board) {
  try {
    const cat = await loadCatalog(BASE, index);
    for (const row of cat.rows) {
      const sq = board.querySelector(`[data-key="${row.key}"]`);
      if (!sq) continue;
      const { passed, shown, total } = lessonEvidence(practiceOf(row));
      if (!total) continue;
      sq.style.setProperty("--fill", `${Math.round((100 * passed) / total)}%`);
      sq.title += ` · ${passed}/${total} practice passed · mastery shown on ${shown}`;
    }
  } catch {}
}

async function refreshReviewBadge() {
  const badge = document.getElementById("review-badge");
  if (!badge || !index) return;
  try {
    const n = await dueCount(BASE, activeIndex());
    badge.textContent = n ? String(n) : "";
    badge.hidden = !n;
  } catch {}
}

// ---------- lesson extras ----------
function lessonPager(meta) {
  const avail = DEFERRED.has(key(meta)) ? index.lessons.filter(l=>l.available&&DEFERRED.has(key(l))) : studyOrder();
  const i = avail.findIndex((l) => key(l) === key(meta));
  const link = (l, dir) =>
    h("a", { class: `pager-${dir}`, href: `#/lesson/${key(l)}` },
      h("span", { text: dir === "prev" ? "← Previous in study path" : "Next in study path →" }),
      h("strong", { text: `${label(l)}. ${l.title}` }));
  const p = h("nav", { class: "pager", "aria-label": "Lesson navigation" });
  if (i > 0) p.append(link(avail[i - 1], "prev"));
  if (i >= 0 && i < avail.length - 1) p.append(link(avail[i + 1], "next"));
  return p;
}

// A strip above the title: phase, lesson number, planned minutes, problem count.
function lessonHeader(meta, article) {
  const h1 = article.querySelector("h1");
  if (!h1) return;
  let minutes = 0;
  const table = article.querySelector(".lesson-outline table");
  table?.querySelectorAll("tbody tr").forEach((tr) => {
    const v = parseInt(tr.lastElementChild?.textContent, 10);
    if (!Number.isNaN(v)) minutes += v;
  });
  const probs = article.querySelectorAll(".problem").length;
  const chips = [phaseLabel(trackPhase(meta)), meta.part ? `Supplement ${label(meta)}` : `Lesson ${pad(meta.n)}`];
  if (minutes) chips.push(`~${minutes} min · flexible`);
  if (probs) chips.push(`${probs} problems`);
  h1.before(h("p", { class: "eyebrow lesson-eyebrow" }, ...chips.map((c) => h("span", { text: c }))));
  // Drop the "Lesson N · " prefix from the visible title; the eyebrow carries it.
  const m = h1.textContent.match(/^Lesson \d+[A-Z]?\s*·\s*(.+)$/);
  if (m) h1.textContent = m[1];
}

// ---------- lessons sidebar toggle ----------
const NAV_CLOSED_KEY = "btcprep:nav-closed";
const isDesktopNav = () => window.matchMedia("(min-width: 901px)").matches;
function syncMenuButton() {
  const menu = document.getElementById("menu-btn");
  const open = isDesktopNav() ? !document.body.classList.contains("nav-closed") : document.body.classList.contains("nav-open");
  menu.setAttribute("aria-expanded", String(open));
  const label = open ? "Close lessons sidebar" : "Open lessons sidebar";
  menu.setAttribute("aria-label", label);
  menu.title = label;
}

// ---------- routing ----------
let routeEpoch=0;
async function route() {
  const epoch=++routeEpoch;
  document.body.classList.remove("nav-open");
  syncMenuButton();
  const hash = location.hash;
  const isCurrent=()=>epoch===routeEpoch&&location.hash===hash;
  syncWorkspace(hash);
  panelWindows.setLessonActive(/^#\/lesson\/\d+[a-z]?$/.test(hash));
  buildNav();
  try {
    if(learningRoute()){
      pySidebar.setContext(null);
      document.title="Learning Lab · Personal Learning Center";
      if(math54Route())renderMath54(main,decodeURIComponent(hash.split("/")[2]||""));
      else if(hash.startsWith("#/course/"))renderCourse(main,decodeURIComponent(hash.slice(9)));
      else {const next=nextLesson();renderLearningHome(main,{done:studyOrder().filter(isDone).length,total:studyOrder().length,next:next?`#/lesson/${key(next)}`:null});}
    } else if(hash==="#/quant"){
      document.title="Quant Lab · Learning Lab";pySidebar.setContext(null);await renderHome();
    } else if (hash === "#/coach") {
      document.title="Coding coach · Quant Lab";pySidebar.setContext(null);
      const next=nextLesson();
      await renderCodingCoach(main,BASE,activeIndex(),reachedLessons(),next&&key(next));
    } else if (hash === "#/recall") {
      document.title="Active recall · Quant Lab";pySidebar.setContext(null);renderRecall(main,nextLesson()?key(nextLesson()):null);
    } else if (hash === "#/reference") {
      document.title = "Function library · Quant Lab";
      pySidebar.setContext(null);
      renderFunctionLibrary(main);
    } else if (quizRoute(hash)) {
      document.title = "Quiz · Quant Lab";
      pySidebar.setContext(null);
      await renderGeneratedQuiz(main, BASE, activeIndex(), { sourceId: quizRoute(hash)[1], isCurrent });
    } else if (hash === "#/practice") {
      document.title = "Practice · Quant Lab";
      const next = nextLesson();
      await renderPracticeHub(main, BASE, activeIndex(), { reached: reachedLessons, nextKey: next && key(next), isCurrent });
    } else if (hash === "#/backtest") {
      document.title = "Backtest sandbox · Quant Lab";
      pySidebar.setContext(null);
      renderBacktest(main, BASE);
    } else if (hash === "#/orderbook") {
      document.title = "Order book · Quant Lab";
      pySidebar.setContext(null);
      renderOrderBook(main);
    } else if (hash === "#/orderbook/engine") {
      document.title = "Check your engine · Quant Lab";
      pySidebar.setContext(null);
      renderEngineCheck(main, BASE);
    } else if (hash === "#/saved") {
      document.title = "Saved questions · Quant Lab";
      await renderSaved(main, BASE, index, { isCurrent });
    } else if (hash === "#/practice/questions" || hash === "#/mistakes") {
      document.title = (hash === "#/mistakes" ? "Mistake log" : "Question rounds") + " · Quant Lab";
      await renderPractice(main, BASE, activeIndex(), { mistakesOnly: hash === "#/mistakes", reached: reachedLessons(), groups: phases().map(p=>({name:p.name,keys:p.lessons.map(key)})), isCurrent });
    } else if (hash === "#/bank") {
      document.title = "Question bank · Quant Lab";
      await renderBank(main, BASE, index,{isCurrent});
    } else if (hash === "#/review") {
      document.title = "Review · Quant Lab";
      await renderReview(main, BASE, activeIndex(),{isCurrent});
    } else if (hash === "#/drills") {
      return location.replace("#/quant");
    } else {
      const m = hash.match(/^#\/lesson\/(\d+[a-z]?)$/);
      const meta = m && index.lessons.find((l) => key(l) === pad(m[1].replace(/[a-z]$/, "")) + m[1].replace(/^\d+/, "") && l.available);
      if (!meta) {
        if (hash !== "#/" && hash !== "") return location.replace("#/");
        document.title = "Quant Lab · Python to Quant";
        pySidebar.setContext(null);
        await renderHome();
      } else {
        document.title = `${label(meta)}. ${meta.title} · Quant Lab`;
        main.replaceChildren(h("p", { class: "muted loading", text: "Loading lesson…" }));
        const ordered = studyOrder();
        const pos=ordered.findIndex(l=>key(l)===key(meta));
        const prior = [...new Set([...['01','02','03','06'], ...ordered.slice(0, Math.max(0,pos)).map(key)])].filter(id=>id!==key(meta));
        await renderLesson(main, { ...meta, key: key(meta), label: label(meta), studyPriorKeys: prior }, BASE,isCurrent);
        if(!isCurrent())return;
        const article = main.querySelector("article.lesson");
        if (article) {
          lessonHeader(meta, article);
          (article.querySelector(".lesson-step:last-of-type") || article).append(lessonPager(meta));
        }
      }
    }
    if(!isCurrent())return;
    window.scrollTo(0, 0);
    main.scrollTop=0;
    main.focus({ preventScroll: true });
  } catch (err) {
    if(isCurrent())main.replaceChildren(h("pre", { class: "err", text: String(err) }));
  }
}

function resetQuantProgress(){
  if(!confirm("Reset all Quant Lab progress on this browser? This clears lesson completion, passed problems, saved Quant Lab code, quiz, recall and review history. Your other Learning Lab workspaces are not affected. Export progress first if you want a backup."))return;
  try{progress.resetAll();window.location.hash="#/quant";window.location.reload();}
  catch(err){alert("Reset was not saved: "+err.message);}
}
function setupProgressButtons() {
  document.getElementById("export-btn").addEventListener("click", () => {
    const blob = new Blob([progress.exportJson()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `quant-lab-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  const file = document.getElementById("import-file");
  document.getElementById("import-btn").addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const f = file.files[0];
    file.value = "";
    if (!f) return;
    try {
      const text = await f.text();
      if (!confirm("Replace the progress on this device with the imported file?")) return;
      progress.importJson(text);
      buildNav();
      route();
      alert("Progress imported.");
    } catch (err) {
      alert("Import failed: " + err.message);
    }
  });
  const menu = document.getElementById("menu-btn");
  if (localStorage.getItem(NAV_CLOSED_KEY) === "1") document.body.classList.add("nav-closed");
  syncMenuButton();
  menu.addEventListener("click", () => {
    if (isDesktopNav()) {
      const closed = document.body.classList.toggle("nav-closed");
      localStorage.setItem(NAV_CLOSED_KEY, closed ? "1" : "0");
    } else {
      document.body.classList.toggle("nav-open");
    }
    syncMenuButton();
  });
  window.matchMedia("(min-width: 901px)").addEventListener("change", syncMenuButton);
  document.getElementById("scrim").addEventListener("click", () => {
    document.body.classList.remove("nav-open");
    menu.setAttribute("aria-expanded", "false");
    if (window.innerWidth <= 1100 && pySidebar.isOpen()) pySidebar.close({ remember: false });
  });
}

function setupTheme() {
  const root = document.documentElement;
  const mq = window.matchMedia("(prefers-color-scheme: light)");
  const apply = (pref) => {
    root.dataset.themePref = pref;
    root.dataset.theme = pref === "light" || (pref === "system" && mq.matches) ? "light" : "dark";
    document.querySelectorAll("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeSet === pref)));
  };
  document.querySelectorAll("[data-theme-set]").forEach((b) =>
    b.addEventListener("click", () => {
      try {
        localStorage.setItem("btcprep:theme", b.dataset.themeSet);
      } catch {}
      apply(b.dataset.themeSet);
    }),
  );
  mq.addEventListener("change", () => root.dataset.themePref === "system" && apply("system"));
  apply(root.dataset.themePref || "system");
}

async function main_() {
  setupTheme();
  pySidebar.init();
  panelWindows.init();
  setupProgressButtons();
  index = await (await fetch(`${BASE}content/index.json`, { cache: "no-cache" })).json();
  buildNav();
  progress.onChange(refreshProgress);
  progress.onChange(refreshReviewBadge);
  refreshReviewBadge();
  window.addEventListener("hashchange", route);
  route();
}
main_();
