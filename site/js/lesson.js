// Renders site/content/lessonNN/lesson.md (with ::: directives) and problems.json.
// Directive grammar is defined in site/CONTENT_FORMAT.md; parseDirectives below
// mirrors tools/validate_content.py.
import { marked } from "https://cdn.jsdelivr.net/npm/marked@18.4.0/+esm";
import DOMPurify from "https://cdn.jsdelivr.net/npm/dompurify@3.5.1/+esm";
import hljs from "https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.12.0/es/core.min.js";
import pythonLang from "https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.12.0/es/languages/python.min.js";
import bashLang from "https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.12.0/es/languages/bash.min.js";
import { createEditor } from "./editor.js";
import { runPython, checkPython, warmUp } from "./runner.js";
import { progress } from "./progress.js";
import { diagnose, tutorBrief, lessonConcept } from "./debug-coach.js";
import { lessonGuides } from "./guidance.js";
import { PREREQS, isStuck, lessonEvidence, practiceOf, problemState, reasonFor } from "./mastery.js";
import { lessonScrollMetrics, scrollLessonTo } from "./panel-windows.js";
import { detectPackages, pySidebar } from "./py-sidebar.js";
import { lessonReference } from "./reference.js";

hljs.registerLanguage("python", pythonLang);
hljs.registerLanguage("bash", bashLang);
hljs.registerLanguage("pycon", pythonLang);

const OPEN = /^:::(reveal|hint|lab|placeholder)(?:\s+(.*))?$/;
const PROBLEMS = /^:::problems\s+(practice|bonus)\s*$/;
const DRILL = /^:::drill\s*$/;
const FENCE = /^(```|~~~)/;

// Turns the markdown text into a tree of {type, arg, children} and {type:"md", text}.
export function parseDirectives(text) {
  const root = { type: "root", children: [] };
  const stack = [root];
  let buf = [];
  let inFence = false;
  const flush = () => {
    if (buf.length) stack.at(-1).children.push({ type: "md", text: buf.join("\n") });
    buf = [];
  };
  for (const line of text.split("\n")) {
    if (FENCE.test(line.trim())) inFence = !inFence;
    if (inFence) {
      buf.push(line);
      continue;
    }
    const t = line.trim();
    let m;
    if ((m = t.match(PROBLEMS))) {
      flush();
      stack.at(-1).children.push({ type: "problems", arg: m[1] });
    } else if (DRILL.test(t)) {
      flush();
      stack.at(-1).children.push({ type: "drill" });
    } else if ((m = t.match(OPEN))) {
      flush();
      const node = { type: m[1], arg: (m[2] || "").trim(), children: [] };
      stack.at(-1).children.push(node);
      stack.push(node);
    } else if (t === ":::" && stack.length > 1) {
      flush();
      stack.pop();
    } else {
      buf.push(line);
    }
  }
  flush();
  return root;
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
}

export function renderMarkdown(text) {
  const div = el("div", { class: "md" });
  div.innerHTML = DOMPurify.sanitize(marked.parse(text));
  div.querySelectorAll("pre code").forEach((code) => {
    const lang = (code.className.match(/language-(\w+)/) || [])[1];
    if (lang && hljs.getLanguage(lang)) hljs.highlightElement(code);
    const pre = code.parentElement;
    const wrap = el("div", { class: "codeblock" });
    pre.replaceWith(wrap);
    const actions = el("div", { class: "code-actions" });
    if (lang === "python" || lang === "pycon") {
      const tryBtn = el("button", { class: "copy try-code", type: "button", "aria-label": "Run in Python sidebar" }, "Try");
      tryBtn.addEventListener("click", () => {
        const inLab = Boolean(wrap.closest(".lab"));
        const inWorked = Boolean(wrap.dataset.worked === "1");
        const tabId = inLab ? "lab" : inWorked ? "worked" : "scratch";
        pySidebar.loadSnippet(code.textContent, { tabId, isPycon: lang === "pycon" });
      });
      actions.append(tryBtn);
    }
    actions.append(copyButton(() => code.textContent));
    wrap.append(pre, actions);
  });
  // Asides (after Josh Comeau's courses): recurring paragraph openers become styled callouts.
  div.querySelectorAll("p > strong:first-child").forEach((strong) => {
    const t = strong.textContent.trim();
    const kind = /^Common mistakes/i.test(t) ? "warn" : /^Comes back later/i.test(t) ? "info" : /^Goal:?$/i.test(t) ? "goal" : /^(The trading trick|The pattern you'll use most|Why)/i.test(t) ? "key" : null;
    if (kind && strong.parentElement.firstChild === strong) strong.parentElement.classList.add("callout", `callout-${kind}`);
  });
  div.querySelectorAll("a[href^='http']").forEach((a) => {
    a.target = "_blank";
    a.rel = "noopener";
  });
  return div;
}

function copyButton(getText, label = "Copy") {
  const b = el("button", { class: "copy", type: "button", "aria-label": label }, label);
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(getText());
      b.textContent = "Copied";
    } catch {
      b.textContent = "Select & copy manually";
    }
    setTimeout(() => (b.textContent = label), 1500);
  });
  return b;
}

function revealBlock(label, bodyNodes) {
  const body = el("div", { class: "reveal-body", hidden: "" }, ...bodyNodes);
  const btn = el("button", { class: "reveal-btn", type: "button", "aria-expanded": "false" }, `Reveal: ${label}`);
  btn.addEventListener("click", () => {
    const open = body.hidden;
    body.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = `${open ? "Hide" : "Reveal"}: ${label}`;
  });
  return el("div", { class: "reveal" }, btn, body);
}

function hintGroup(hints, onShow) {
  const wrap = el("div", { class: "hints" });
  const shown = el("div", { class: "hint-list" });
  let i = 0;
  const btn = el("button", { class: "reveal-btn", type: "button" });
  const label = () => (btn.textContent = hints.length === 1 ? "Show hint" : `Show hint ${i + 1} of ${hints.length}`);
  label();
  btn.addEventListener("click", () => {
    const h = el("div", { class: "hint" }, el("strong", {}, `Hint ${i + 1}`), ...hints[i]);
    shown.append(h);
    onShow && onShow();
    i += 1;
    if (i >= hints.length) btn.remove();
    else label();
  });
  wrap.append(shown, btn);
  return wrap;
}

// Hints, the answer and its walkthrough are in help.json, fetched the first time someone asks.
// Problems that aren't in a lesson folder carry their own `help`.
const helpFiles = new Map();
async function problemHelp(p) {
  if (p.help) return p.help;
  const nn = p.id.match(/^l(\d\d[a-z]?)-/)?.[1];
  if (!helpFiles.has(nn)) {
    const url = new URL(`../content/lesson${nn}/help.json`, import.meta.url);
    helpFiles.set(nn, fetch(url, { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error(`help.json: ${r.status}`);
      return r.json();
    }));
  }
  try {
    return (await helpFiles.get(nn)).help[p.id];
  } catch (err) {
    helpFiles.delete(nn); // let the next click try again
    throw err;
  }
}

// onUse runs each time a hint or the answer is shown: a pass after that counts as passed with help.
function helpPanel(p, onUse) {
  const hintList = el("div", { class: "hint-list" });
  const answer = el("div", { class: "guide-answer", hidden: "" });
  const status = el("p", { class: "muted", role: "status" });
  const hintBtn = el("button", { class: "reveal-btn", type: "button" }, "Show hint 1");
  const answerBtn = el("button", { class: "btn ghost", type: "button", "aria-expanded": "false" }, "Give up and see the answer");
  let shown = 0;
  let loading = false;
  const withHelp = (show) => async () => {
    if (loading) return;
    loading = true;
    status.textContent = "";
    try {
      show(await problemHelp(p));
    } catch {
      status.textContent = "This help didn't load. Check your connection and try again.";
    }
    loading = false;
  };
  hintBtn.addEventListener("click", withHelp((help) => {
    const hints = [...help.hints, p.hint].filter(Boolean);
    const hint = el("div", { class: "hint", tabindex: "-1" }, el("strong", {}, `Hint ${shown + 1}`), renderMarkdown(hints[shown]));
    hintList.append(hint);
    onUse();
    shown += 1;
    if (shown < hints.length) hintBtn.textContent = `Show hint ${shown + 1} of ${hints.length}`;
    else {
      hintBtn.remove();
      hint.focus({ preventScroll: true });
    }
  }));
  answerBtn.addEventListener("click", withHelp((help) => {
    if (!answer.childElementCount) {
      answer.append(
        el("h4", {}, "The answer"),
        renderMarkdown(`\`\`\`python\n${help.answer.trimEnd()}\n\`\`\``),
        el("h4", {}, "How it works"),
        renderMarkdown(help.walkthrough.map((step, i) => `${i + 1}. ${step}`).join("\n")),
        el("p", { class: "muted" }, "Now hide the answer and write it yourself."),
      );
    }
    answer.hidden = !answer.hidden;
    if (!answer.hidden) onUse();
    answerBtn.setAttribute("aria-expanded", String(!answer.hidden));
    answerBtn.textContent = answer.hidden ? "Show the answer" : "Hide the answer";
  }));
  return el("div", { class: "guide-problem" }, el("strong", {}, "Need a hand?"),
    el("p", { class: "muted" }, "Take one hint at a time and try again after each. If you're still stuck, give up and walk through the answer."),
    hintList, el("div", { class: "guide-actions" }, hintBtn, answerBtn), status, answer);
}

function renderNodes(children, ctx) {
  const out = [];
  for (let k = 0; k < children.length; k++) {
    const node = children[k];
    if (node.type === "md") {
      if (node.text.trim()) out.push(renderMarkdown(node.text));
    } else if (node.type === "hint") {
      // group consecutive hints (blank markdown between them doesn't break the group)
      const group = [renderNodes(node.children, ctx)];
      while (k + 1 < children.length) {
        const nx = children[k + 1];
        if (nx.type === "md" && !nx.text.trim()) k++;
        else if (nx.type === "hint") {
          group.push(renderNodes(nx.children, ctx));
          k++;
        } else break;
      }
      out.push(hintGroup(group));
    } else if (node.type === "reveal") {
      out.push(revealBlock(node.arg || "answer", renderNodes(node.children, ctx)));
    } else if (node.type === "placeholder") {
      out.push(el("div", { class: "placeholder" }, el("strong", {}, "Missing content"), ...renderNodes(node.children, ctx)));
    } else if (node.type === "lab") {
      out.push(labCard(node.arg, renderNodes(node.children, ctx), ctx));
    } else if (node.type === "problems") {
      const list = ctx.problems.filter((p) => (p.section || "practice") === node.arg);
      const box = el("div", { class: "problems" });
      list.forEach((p, idx) => box.append(problemCard(p, idx + 1, node.arg, ctx)));
      out.push(box);
    }
  }
  return out;
}

// ---------- labs ----------
// lab.json holds a lab's tests, data files and limits. See "lab.json" in CONTENT_FORMAT.md.
const lessonLink = (nn) => el("a", { href: `#/lesson/${nn}` }, `Lesson ${nn.replace(/^0/, "").toUpperCase()}`);
const labPassed = (nn) => Boolean(progress.labOf(nn)?.passed);

function labCard(path, body, ctx) {
  const { lab, nn } = ctx;
  const cmd = `uv run python ${path}`;
  const badge = el("span", { class: "badge" });
  const setBadge = () => {
    const saved = progress.labOf(nn), lapsed = saved?.passed && !saved.ok;
    badge.textContent = lapsed ? "Passed · last Check failed" : saved?.passed ? "✓ Lab passed" : "Not passed yet";
    badge.className = "badge" + (saved?.passed && !lapsed ? " ok" : "");
  };
  const record = (ok) => {
    progress.recordLab(nn, ok);
    setBadge();
    ctx.onCheck && ctx.onCheck();
  };
  setBadge();
  const head = el(
    "div",
    { class: "lab-head" },
    el(
      "div",
      { class: "lab-head-row" },
      el("div", {}, el("span", { class: "lab-label" }, "Lab · Browser Editor or VS Code"), " · ", el("code", {}, path)),
      lab ? badge : null,
    ),
    el(
      "div",
      { class: "lab-actions" },
      el("button", { type: "button", class: "btn primary lab-open-btn", onclick: () => pySidebar.openTab("lab", { focus: true }) }, "Open Lab in Editor"),
      lab?.tests ? el("button", { type: "button", class: "btn lab-open-btn", onclick: () => pySidebar.checkLab() }, "Check Lab") : null,
    ),
    lab?.tests ? el("p", { class: "muted" }, "Check Lab tests the code in the Lab tab and saves your result. If you wrote it in VS Code, paste it in first.") : null,
    lab?.check_note ? renderMarkdown(lab.check_note) : null,
    lab?.files || lab?.fetch ? el("p", { class: "muted" }, "In the browser editor, the data files are already in place.") : null,
    lab?.needs ? el("p", { class: "muted" }, "This lab imports your code from ", ...Object.keys(lab.needs).flatMap((k, i) => [i ? ", " : "", lessonLink(k)]), ". The browser uses what's in those Lab tabs.") : null,
    el("div", { class: "lab-cmd" }, el("span", { class: "muted" }, "On your computer: "), el("code", {}, cmd), " ", copyButton(() => cmd, "Copy command")),
  );
  const card = el("section", { class: "lab", "data-lab-path": path }, head, ...body);
  if (lab?.not_checked) card.append(el("div", { class: "lab-unchecked" }, el("strong", {}, "Check Lab doesn't cover:"), renderMarkdown(lab.not_checked)));
  if (lab?.self_check) card.append(selfCheck(lab.self_check, nn, record));
  if (lab?.tests) ctx.checkLab = (code) => checkLab(code, ctx, record);
  return card;
}

// Open research has no expected output, so the learner checks it against a list.
function selfCheck(items, nn, record) {
  const boxes = items.map(() => el("input", { type: "checkbox" }));
  const done = el("button", { type: "button", class: "btn primary" }, "Mark Lab Done");
  const sync = () => { done.disabled = !boxes.every((x) => x.checked); };
  if (labPassed(nn)) boxes.forEach((x) => { x.checked = true; });
  boxes.forEach((x) => x.addEventListener("change", sync));
  sync();
  done.addEventListener("click", () => record(true));
  return el("div", { class: "lab-self-check" }, el("strong", {}, "Check your own work"),
    el("p", { class: "muted" }, "There's no single right answer here. Tick each line when it's true."),
    ...items.map((text, i) => el("label", {}, boxes[i], " ", text)), done);
}

// Everything the browser needs to run a lab the way `uv run python <path>` would.
async function labOptions({ lab, labPath, nn }) {
  const files = { ...lab.files };
  for (const [key, path] of Object.entries(lab.needs || {})) {
    const code = progress.getCode(`lab-${key}`);
    if (!code?.trim()) throw new Error(`This lab imports your Lesson ${key.replace(/^0/, "")} code. Open that lesson, put your code in its Lab tab, then come back.`);
    files[path] = code;
  }
  await Promise.all(Object.entries(lab.fetch || {}).map(async ([path, name]) => {
    const r = await fetch(new URL(`../content/lesson${nn}/${name}`, import.meta.url));
    if (!r.ok) throw new Error(`${name} didn't load. Check your connection and try again.`);
    files[path] = await r.text();
  }));
  const { argv, outputs, import_only } = lab;
  return { files, packages: lab.packages, seconds: lab.seconds, lab: JSON.parse(JSON.stringify({ path: labPath, argv, outputs, import_only })) };
}

async function checkLab(code, ctx, record) {
  const opts = await labOptions(ctx);
  opts.packages = [...new Set([...(opts.packages || []), ...detectPackages(code)])];
  const r = await checkPython(code, ctx.lab.tests, opts);
  record(Boolean(r.passed));
  const nodes = renderCheck(r, {});
  const shaky = r.passed ? [] : Object.keys(ctx.lab.needs || {}).filter((k) => !labPassed(k));
  if (shaky.length) nodes.push(el("p", { class: "err-friendly" }, "The problem may be in code this lab imports. Not checked yet: ", ...shaky.flatMap((k, i) => [i ? ", " : "", lessonLink(k)]), "."));
  return nodes;
}

const BADGES = { new: "Not passed yet", retry: "Not passed yet", assisted: "✓ Passed with help or retries", passed: "✓ Passed", shown: "✓ Mastery shown" };
// One line after a Check: what the result shows, and what would show more.
function masteryNote(id, nn) {
  const state = problemState(id);
  if (isStuck(id)) {
    const links = (PREREQS[nn] || []).flatMap((key, i) => [i ? ", " : "", el("a", { href: `#/lesson/${key}` }, `Lesson ${key.replace(/^0/, "").toUpperCase()}`)]);
    return el("p", { class: "mastery-note" }, `${progress.codingOf(id).misses} failed Checks in a row. Open the next hint, or give up and walk through the answer`, ...(links.length ? [". You can also go back to what this builds on: ", ...links, "."] : ["."]));
  }
  if (state !== "assisted" && state !== "passed") return null;
  return el("p", { class: "mastery-note" }, `${state === "assisted" ? "Passed with a hint or after a failed Check." : "Passed."} It comes back in Review tomorrow. Solve it there on the first Check without a hint to show mastery.`);
}

// mode.review: a spaced-review attempt. Starts from the starter code, leaves the lesson draft alone,
// and reports the first Check (and whether a hint was used) through mode.onFirstCheck(ok).
// mode.track: also keep the Check history of a review attempt (generated questions don't).
export function problemCard(p, number, section, ctx = {}, mode = {}) {
  const passed = () => mode.noMarkPassed ? Boolean(progress.codingOf(p.id)?.lastPassed) : progress.isPassed(p.id);
  const badge = el("span", { class: "badge" });
  const setBadge = () => {
    const state = mode.noMarkPassed ? (passed() ? "passed" : "new") : problemState(p.id);
    const lapsed = state === "retry" && passed();
    badge.textContent = lapsed ? "Passed · last Check failed" : BADGES[state];
    badge.className = "badge" + (passed() && !lapsed ? " ok" : "");
  };
  setBadge();
  const prefix = section === "bonus" ? "B" : "P";
  const heading = mode.label || `${prefix}${number} · ${p.title}`;
  const card = el(
    "article",
    { class: "problem" + (mode.review ? " review-card" : ""), id: mode.review ? `review-${p.id}` : p.id },
    el("header", {}, el("h3", {}, heading), mode.review ? null : badge),
    renderMarkdown(p.spec),
  );
  if (ctx.nn && !mode.review && !mode.noMarkPassed) {
    const flag = el("button", { type: "button", class: "chip-btn" }, "Save for practice");
    const syncFlag = () => {
      const saved = progress.isFlagged(p.id);
      flag.setAttribute("aria-pressed", String(saved));
      flag.classList.toggle("on", saved);
    };
    flag.addEventListener("click", () => {
      progress.toggleFlag(p.id);
      syncFlag();
    });
    syncFlag();
    card.querySelector("header").after(el("div", { class: "problem-practice" }, flag,
      el("a", { class: "btn ghost", href: `#/quiz/${p.id}` }, "Practice similar")));
  }
  if (p.packages && p.packages.length) card.append(el("p", { class: "note" }, `Uses: ${p.packages.join(", ")} (loads on first run)`));
  if (p.files && Object.keys(p.files).length) {
    card.append(el("p", { class: "note" }, `Files available to your code: ${Object.keys(p.files).join(", ")}`));
  }

  const editorHost = el("div", { class: "editor" });
  const output = el("div", { class: "output", "aria-live": "polite" });
  const runBtn = el("button", { type: "button", class: "btn" }, "Run");
  const checkBtn = el("button", { type: "button", class: "btn primary" }, "Check");
  const resetBtn = el("button", { type: "button", class: "btn ghost" }, "Reset");
  const bar = el("div", { class: "bar" }, runBtn, checkBtn, resetBtn, el("span", { class: "kbd" }, "⌘/Ctrl+Enter runs"));
  card.append(editorHost, bar, output);
  const tracked = !mode.review || mode.track;
  const fresh = Boolean(mode.review);
  let hintUsed = false;
  let checkedOnce = false;
  card.append(helpPanel(p, () => { hintUsed = true; if (tracked) progress.recordHint(p.id); }));

  let editor = null;
  let inFlight=false;
  const busy = (on) => {inFlight=on;[runBtn,checkBtn,resetBtn].forEach(b=>b.disabled=on||!editor);};
  busy(false);
  const opts = { files: p.files, packages: p.packages };

  async function doRun() {
    if(!editor||inFlight)return;
    const submitted=editor.getValue();
    busy(true);
    output.replaceChildren(el("p", { class: "muted" }, "Running…"));
    try {
      const r = await runPython(submitted, opts);
      output.replaceChildren(...renderRun(r));
      if(r.error||r.timedOut)output.append(debugPanel(p,submitted,r,ctx.concept));
    } catch (err) {
      output.replaceChildren(el("pre", { class: "err" }, String(err.message || err)));
    }
    busy(false);
  }
  async function doCheck() {
    if(!editor||inFlight)return;
    const submitted=editor.getValue();
    busy(true);
    output.replaceChildren(el("p", { class: "muted" }, "Checking…"));
    try {
      const r = await checkPython(submitted, p.tests, opts);
      output.replaceChildren(...renderCheck(r, p));
      // Read now, not when the card was drawn: the hint may have been opened in another tab.
      if (tracked && progress.hintOpened(p.id, { fresh })) hintUsed = true;
      // The schedule must see this problem as it was before this Check, so it goes first.
      const firstCheck = !checkedOnce;
      checkedOnce = true;
      if (firstCheck && mode.onFirstCheck) mode.onFirstCheck(r.passed && !hintUsed);
      if (tracked) progress.recordCoding(p.id,{passed:Boolean(r.passed),category:diagnose(r).key,firstCheck,hintUsed,fresh});
      if(!r.passed)output.append(debugPanel(p,submitted,r,ctx.concept));
      if (r.passed) {
        if(!mode.noMarkPassed)progress.markPassed(p.id);
        mode.onPass && mode.onPass();
      }
      setBadge();
      // The review queue (no ctx.nn) prints its own result line after a pass.
      const note = section === "practice" && tracked && !mode.noMarkPassed && (ctx.nn || !r.passed) && masteryNote(p.id, ctx.nn || p.id.match(/^l(\d\d[a-z]?)-/)?.[1]);
      if (note) output.append(note);
      ctx.onCheck && ctx.onCheck();
    } catch (err) {
      output.replaceChildren(el("pre", { class: "err" }, String(err.message || err)));
    }
    busy(false);
  }
  runBtn.addEventListener("click", doRun);
  checkBtn.addEventListener("click", doCheck);
  resetBtn.addEventListener("click", () => {
    if (editor&&!inFlight&&confirm("Replace your code with the starter code?")) {
      editor.setValue(p.starter);
      if (!mode.review) progress.clearCode(p.id);
    }
  });
  const initial = mode.review ? p.starter : progress.getCode(p.id) ?? p.starter;
  const onEdit = mode.review ? () => {} : (t) => progress.setCode(p.id, t);
  createEditor(editorHost, initial, onEdit, doRun).then(ed=>{editor=ed;busy(false);}).catch(err=>{output.replaceChildren(el("p",{class:"err"}, "Editor failed to load: "+String(err.message||err)));});
  return card;
}

function debugPanel(problem,code,result,concept){
  const d=diagnose(result), brief=tutorBrief(problem,code,result,concept);
  return el("div",{class:"guide-debug"},el("strong",{},"Debugging coach · "+d.title),el("p",{},d.tip),
    el("details",{},el("summary",{},"Tutor brief for Claude or ChatGPT"),el("pre",{style:"white-space:pre-wrap;overflow-wrap:anywhere"},brief),copyButton(()=>brief,"Copy tutor brief")));
}
function timedOutNodes(r) {
  return [
    el("p", { class: "err-friendly" }, `Stopped after ${r.seconds} seconds. That usually means an infinite loop: check that your while condition can become False (or that a break is reached). Python is restarting; your code is still here.`),
  ];
}

function renderRun(r) {
  if (r.timedOut) return timedOutNodes(r);
  const nodes = [];
  if (r.stdout) nodes.push(el("pre", { class: "stdout" }, r.stdout));
  if (r.error) {
    if (r.friendly) nodes.push(el("p", { class: "err-friendly" }, r.friendly));
    nodes.push(el("pre", { class: "err" }, r.error));
  }
  if (!nodes.length) nodes.push(el("p", { class: "muted" }, "(no output)"));
  return nodes;
}

function renderCheck(r, p) {
  if (r.timedOut) return timedOutNodes(r);
  const nodes = [];
  const n = r.results.length;
  const ok = r.results.filter((x) => x.passed).length;
  nodes.push(el("p", { class: r.passed ? "summary pass" : "summary fail" }, r.passed ? (n === 1 ? "The test passed." : `All ${n} tests passed.`) : `${ok} of ${n} ${n === 1 ? "test" : "tests"} passed.`));
  if (r.error) {
    if (r.friendly) nodes.push(el("p", { class: "err-friendly" }, r.friendly));
    nodes.push(el("pre", { class: "err" }, r.error));
  }
  const list = el("ul", { class: "tests" });
  for (const t of r.results) {
    const li = el("li", { class: t.passed ? "pass" : "fail" }, el("span", { class: "mark" }, t.passed ? "✓" : "✗"), el("code", {}, t.name));
    if (!t.passed) {
      const hide = t.hide_expected || p.hide_expected;
      const dl = el("dl");
      if (!hide && t.expected != null) dl.append(el("dt", {}, "expected"), el("dd", {}, el("pre", {}, String(t.expected))));
      if (t.actual != null) dl.append(el("dt", {}, "got"), el("dd", {}, el("pre", {}, String(t.actual))));
      li.append(dl);
      if (t.message) li.append(el("p", { class: "err-friendly" }, t.message));
    }
    list.append(li);
  }
  nodes.push(list);
  if (r.stdout) nodes.push(el("details", {}, el("summary", {}, "Your program's output"), el("pre", { class: "stdout" }, r.stdout)));
  return nodes;
}

function extractSidebarContext(article, nn, ctx) {
  let worked = null;
  const h2 = [...article.querySelectorAll("h2")].find((h) => h.textContent.trim() === "Worked example");
  if (h2) {
    const sectionNodes = [];
    let cur = h2.nextElementSibling;
    while (cur && cur.tagName !== "H2") {
      sectionNodes.push(cur);
      cur = cur.nextElementSibling;
    }
    let firstPy = null;
    let filename = `lessons/lesson${nn}/worked.py`;
    for (const n of sectionNodes) {
      if (n.matches(".codeblock")) n.dataset.worked = "1";
      n.querySelectorAll(".codeblock").forEach((cb) => (cb.dataset.worked = "1"));
      if (!firstPy) {
        firstPy = n.querySelector("pre code.language-python") || (n.matches("pre code.language-python") ? n : null);
      }
      const pathCode = [...n.querySelectorAll(":not(pre) > code")].find((c) => /\.py$/.test(c.textContent.trim()));
      if (pathCode) filename = pathCode.textContent.trim();
    }
    if (firstPy) {
      worked = { code: firstPy.textContent.trimEnd() + "\n", filename };
    }
  }

  let lab = null;
  const labEl = article.querySelector("section.lab");
  if (labEl) {
    const labPy = labEl.querySelector("pre code.language-python");
    lab = {
      code: labPy ? labPy.textContent.trimEnd() + "\n" : "",
      filename: labEl.dataset.labPath || `lessons/lesson${nn}/lab.py`,
      options: ctx.lab ? () => labOptions(ctx) : null,
      check: ctx.checkLab,
    };
  }

  return { nn, worked, lab };
}


function guidedLesson(nn){
  const guide=lessonGuides[nn];
  const steps=guide?.[1] || ["State the input and expected output in your own words.","Trace a tiny example by hand before implementing it.","Run an example, inspect intermediate values, then attempt the practice problems."];
  const box=el("section",{class:"guided-lesson","aria-label":"Guided lesson introduction"},
    el("p",{class:"guide-label"},"LEARN WITH GUIDANCE"),
    el("h3",{},guide?.[0] || "Work through the lesson in three steps"),
    el("ol",{class:"guide-steps"},...steps.map(step=>el("li",{},step))));
  if(guide){
    const code=guide[2], output=guide[3];
    const demo=el("div",{class:"guide-demo"},
      el("p",{},"Read the example, predict the output, then run it. This is a smaller illustration, not the answer to a practice problem."),
      renderMarkdown("\x60\x60\x60python\n"+code+"\n\x60\x60\x60"),
      revealBlock("Example output",[el("pre",{},output)]),
      el("p",{},guide[4]),revealBlock("Explain why",[el("p",{},guide[5])]));
    const details=el("details",{class:"guide-details"},el("summary",{},"Walk through a small example"),demo);
    box.append(details);
  }
  box.append(el("p",{class:"guide-footer"},"After the worked example, use the recall cards. Each coding problem has its own hints, and you can give up and walk through the answer."));
  return box;
}

// Preserve original lesson files, but omit scheduled warm-ups from the study view.
export function withoutWarmups(md){
  return md.replace(/^## Drill[ \t]*\r?\n[\s\S]*?(?=^## |$(?![\s\S]))/gm,"")
    .replace(/^\|\s*Drill\s*\|[^\n]*\n/gm,"")
    .replace(/^:::reveal[ \t]+Drill answers[^\n]*\n[\s\S]*?^:::[ \t]*$/gmi,"");
}
export async function renderLesson(container, meta, base, isCurrent=()=>true) {
  const nn = meta.key || String(meta.n).padStart(2, "0");
  const [md, probs, lab] = await Promise.all([
    fetch(`${base}content/lesson${nn}/lesson.md`, { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error(`lesson${nn}/lesson.md not found`);
      return r.text();
    }),
    fetch(`${base}content/lesson${nn}/problems.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : { problems: [] })),
    fetch(`${base}content/lesson${nn}/lab.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)),
  ]);
  if(!isCurrent())return;
  const problems = probs.problems || [];
  const ctx = { problems, nn, lab, labPath: md.match(/^:::lab (\S+)/m)?.[1], concept: lessonConcept(md) };
  const tree = parseDirectives(withoutWarmups(md));
  const article = el("article", { class: "lesson" }, ...renderNodes(tree.children, ctx));

  const status = el("p", { class: "muted" });
  const open = el("ul", { class: "lesson-open" });
  const toggle = el("button", { type: "button", class: "btn primary" });
  function updateFooter() {
    const practice = practiceOf({ problems }), done = progress.isCompleted(nn);
    const { passed, shown, total } = lessonEvidence(practice);
    status.textContent = `Practice problems passed: ${passed} of ${total}. Mastery shown: ${shown} of ${total}. Lab: ${labPassed(nn) ? "passed" : "not passed yet"}.`;
    // Untouched problems are only worth naming once the lesson claims to be complete.
    const gaps = practice.filter((p) => { const s = problemState(p.id); return s === "retry" || s === "assisted" || (s === "new" && done); });
    open.replaceChildren(...gaps.map((p) => el("li", {}, el("button", { type: "button", class: "text-link", onclick: () => steps.goTo(p.id) }, p.title), ` · ${reasonFor(p.id)}`)));
    open.hidden = !gaps.length;
    toggle.textContent = progress.isCompleted(nn) ? "✓ Lesson complete (undo)" : "Mark lesson complete";
  }
  toggle.addEventListener("click", () => {
    progress.setCompleted(nn, !progress.isCompleted(nn));
    updateFooter();
  });
  updateFooter();
  article.append(el("footer", { class: "lesson-foot" }, status, toggle, open));
  splitAtHeadings(article);
  const conceptHeading = [...article.querySelectorAll("h2")].find(h=>h.textContent.trim()==="Concept");
  if(conceptHeading) conceptHeading.parentElement.before(guidedLesson(nn));
  const practiceHeading = [...article.querySelectorAll("h2")].find(h=>h.textContent.trim()==="Practice problems");
  if(practiceHeading) practiceHeading.parentElement.before(lessonReference(nn, meta.studyPriorKeys||[]));
  const steps = lessonSteps(article, problems, nn);
  container.replaceChildren(steps.nav, article);
  steps.open();
  ctx.onCheck = () => {
    updateFooter();
    steps.refresh();
  };
  resumeChip(container, nn);
  pySidebar.setContext(extractSidebarContext(article, nn, ctx));
  warmUp();
}

// ---------- one section at a time ----------
// The nine headings of a lesson fall into five steps. A heading that matches none stays with the step before it.
const STEPS = [
  ["concept", "Concept", /^concept/i],
  ["example", "Example", /^(worked )?example/i],
  ["practice", "Practice", /^practice/i],
  ["lab", "Lab", /^lab\b/i],
  ["check", "Check", /^check/i],
];

// Markdown between two ::: blocks renders as one div, so give each h2 its own before grouping.
function splitAtHeadings(article) {
  for (const md of [...article.children].filter((n) => n.matches(".md"))) {
    let part = md;
    for (const node of [...md.childNodes]) {
      if (node.nodeName === "H2" && part.childNodes.length && node !== md.firstElementChild) {
        const next = el("div", { class: "md md-part" });
        part.after(next);
        part = next;
      }
      if (part !== md) part.append(node);
    }
  }
}

function lessonSteps(article, problems, nn) {
  const h1 = article.querySelector("h1");
  if (h1) article.prepend(h1);
  // The plan table repeats the step names, so it folds away.
  const plan = [...article.querySelectorAll("h2")].find((x) => /plan|outline/i.test(x.textContent));
  if (plan) {
    const box = el("details", { class: "lesson-outline" }, el("summary", {}, "Lesson outline"));
    const part = plan.parentElement;
    part.before(box);
    plan.remove();
    box.append(part);
  }

  const sections = [];
  let current = null;
  const start = ([id, label]) => {
    current = el("section", { class: "lesson-step", "data-step": id, "aria-label": label, tabindex: "-1" });
    sections.push(current);
  };
  start(STEPS[0]);
  for (const node of [...article.children]) {
    if (node === h1) continue;
    const name = node.querySelector("h2")?.textContent.trim() || "";
    const step = node.matches(".md") && STEPS.find(([, , match]) => match.test(name));
    if (step && !sections.some((x) => x.dataset.step === step[0])) start(step);
    current.append(node);
  }
  article.append(...sections);

  const labelOf = (section) => section.getAttribute("aria-label");
  const practice = problems.filter((p) => (p.section || "practice") === "practice");
  const nav = el("nav", { class: "section-rail", "aria-label": "Lesson sections" });
  const tabs = sections.map((section) => {
    const b = el("button", { type: "button", onclick: () => show(section) }, labelOf(section));
    if (section.dataset.step === "practice" && practice.length) b.append(el("span", { class: "rail-count" }));
    nav.append(b);
    return b;
  });
  const refresh = () => {
    const labTab = tabs[sections.findIndex((x) => x.dataset.step === "lab")];
    if (labTab && labPassed(nn) && !labTab.querySelector(".rail-check")) {
      labTab.append(el("span", { class: "rail-check" }, " ✓"));
      labTab.classList.add("rail-done");
    }
    const count = nav.querySelector(".rail-count");
    if (!count) return;
    const done = practice.filter((p) => progress.isPassed(p.id)).length;
    count.textContent = ` ${done}/${practice.length}`;
    count.parentElement.classList.toggle("rail-done", done === practice.length);
  };
  refresh();

  sections.forEach((section, i) => {
    const back = sections[i - 1], next = sections[i + 1];
    const bar = el("div", { class: "step-nav" },
      back ? el("button", { type: "button", class: "btn", onclick: () => show(back) }, `← Back: ${labelOf(back)}`) : null,
      next ? el("button", { type: "button", class: "btn primary", onclick: () => show(next) }, `Next: ${labelOf(next)} →`) : null);
    const foot = section.querySelector(".lesson-foot");
    if (foot) foot.before(bar);
    else section.append(bar);
  });
  // The last step also holds the bonus and the answers. Link to them from its top.
  const last = sections.at(-1);
  const extras = [...last.querySelectorAll("h2")].slice(1);
  if (extras.length) {
    last.querySelector("h2").after(el("p", { class: "step-links" }, "Also here: ",
      ...extras.flatMap((h, i) => [i ? " · " : null, el("button", { type: "button", class: "text-link", onclick: () => h.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }) }, h.textContent)])));
  }

  function paint(section) {
    article.dataset.step = section.dataset.step;
    sections.forEach((x, i) => {
      x.hidden = x !== section;
      tabs[i].classList.toggle("active", x === section);
      if (x === section) tabs[i].setAttribute("aria-current", "step");
      else tabs[i].removeAttribute("aria-current");
    });
  }
  function show(section) {
    clearTimeout(scrollTimer); // a pending save belongs to the section being left
    paint(section);
    progress.setStep(nn, section.dataset.step);
    document.querySelector(".resume-chip")?.remove();
    scrollLessonTo(0);
    section.focus({ preventScroll: true });
  }
  // Open where the learner left off. Before steps existed only a full-page scroll position was
  // saved, so while every section is still laid out, find the one it pointed at.
  function open() {
    const saved = progress.getStep(nn);
    let section = sections.find((x) => x.dataset.step === saved);
    if (!section) {
      const y = progress.getScroll(nn), metrics = lessonScrollMetrics();
      if (y >= 600) {
        const outline = article.querySelector(".lesson-outline");
        const topOf = (x) => x.getBoundingClientRect().top - metrics.top + metrics.y;
        if (outline) outline.open = true; // it was always open when that position was saved
        section = sections.findLast((x) => topOf(x) <= y + 120) || sections[0];
        const within = Math.max(0, y - topOf(section));
        if (outline) outline.open = false;
        progress.setStep(nn, section.dataset.step);
        progress.setScroll(nn, within);
      }
    }
    paint(section || sections[0]);
  }
  function goTo(id) {
    const card = article.querySelector(`[id="${id}"]`);
    show(card.closest(".lesson-step"));
    card.scrollIntoView({ block: "start" });
  }
  return { nav, open, refresh, goTo };
}

// ---------- resume where you left off ----------
let scrollTimer = null;
let scrollKey = null;
function recordLessonScroll(){
  if(!scrollKey)return;
  clearTimeout(scrollTimer);
  const key=scrollKey;
  scrollTimer=setTimeout(()=>{
    if(scrollKey===key)progress.setScroll(key,lessonScrollMetrics().y);
  },500);
}
window.addEventListener("scroll",recordLessonScroll,{passive:true});
document.getElementById("main")?.addEventListener("scroll",recordLessonScroll,{passive:true});
window.addEventListener("hashchange", () => (scrollKey = null));
function resumeChip(container, nn) {
  const y = progress.getScroll(nn);
  // Don't record the jump to the top that a fresh render does.
  setTimeout(() => (scrollKey = nn), 800);
  if (y < 600) return;
  const metrics=lessonScrollMetrics();
  const pct = Math.min(99, Math.round((100 * y) / Math.max(1, metrics.total - metrics.viewport)));
  const chip = el("button", { type: "button", class: "resume-chip" }, `↓ Resume where you left off (${pct}%)`);
  chip.addEventListener("click", () => {
    scrollLessonTo(y,"smooth");
    chip.remove();
  });
  container.append(chip);
  setTimeout(() => chip.classList.add("fade"), 9000);
  setTimeout(() => chip.remove(), 10000);
}
