// Backtest sandbox (#/backtest): the learner writes decide(history), Python returns one position
// per day, and backtest-engine.js scores them. Simulated prices only.
import { createEditor } from "./editor.js";
import { runPython, warmUp } from "./runner.js";
import { progress } from "./progress.js";
import { detectPackages } from "./py-sidebar.js";
import { DATASETS, TRAIN_DAYS, makePrices, score } from "./backtest-engine.js";

const CODE_KEY = "backtest-sandbox";
const STARTER = `def decide(history):
    # history: every closing price so far, oldest first. history[-1] is the latest.
    # Return tomorrow's position: 1 = fully long, 0 = no position, -1 = fully short.
    return 1
`;
const RUN = "import importlib; importlib.invalidate_caches(); import backtest_driver; backtest_driver.main()";
const settings = { data: "trend", cost: 5, leak: false }; // kept while the site is open
const looks = {}; // how often each test period has been shown

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.filter((k) => k != null));
  return e;
}
function button(text, action, className = "btn") {
  const b = h("button", { type: "button", class: className, text });
  b.addEventListener("click", action);
  return b;
}
const minus = (text) => text.replace("-", "−");
const percent = (x, digits = 1) => minus(`${x > 0 ? "+" : ""}${(100 * x).toFixed(digits)}%`);
const number = (x, digits = 2) => minus(x.toFixed(digits));

let driver = null;
async function loadDriver(base) {
  if (!driver) {
    const response = await fetch(`${base}py/backtest_driver.py`, { cache: "no-cache" });
    if (!response.ok) throw new Error("The backtest code did not load. Check your connection and run again.");
    driver = await response.text();
  }
  return driver;
}

export function renderBacktest(main, base) {
  const data = h("select", { class: "field" }, ...Object.entries(DATASETS).map(([value, text]) => h("option", { value, text })));
  data.value = settings.data;
  const cost = h("input", { class: "field", type: "number", min: "0", max: "100", step: "1", inputmode: "numeric" });
  cost.value = settings.cost;
  const leak = h("input", { type: "checkbox" });
  leak.checked = settings.leak;
  const editorHost = h("div", { class: "editor" });
  const runButton = button("Run backtest", run, "btn primary");
  const resetButton = button("Reset code", () => {
    if (editor && confirm("Replace your code with the starter code?")) {
      editor.setValue(STARTER);
      progress.clearCode(CODE_KEY);
    }
  }, "btn ghost");
  const results = h("section", { class: "backtest-results", "aria-label": "Results", "aria-live": "polite" });
  const idle = (text = "Run your rule to see how it did over the first 350 days.") => results.replaceChildren(h("p", { class: "muted", text }));

  let editor = null, busy = false, outcome = null, revealed = false;
  const sync = () => {
    runButton.disabled = resetButton.disabled = busy || !editor;
    data.disabled = leak.disabled = busy;
  };

  async function run() {
    if (busy || !editor) return;
    busy = true;
    outcome = null;
    sync();
    results.replaceChildren(h("p", { class: "muted", text: "Running…" }));
    const code = editor.getValue(), prices = makePrices(settings.data);
    try {
      const files = { "backtest_driver.py": await loadDriver(base), "strategy.py": code, "backtest_input.json": JSON.stringify({ prices, leak: settings.leak }) };
      const r = await runPython(RUN, { files, packages: detectPackages(code) });
      if (r.timedOut) {
        results.replaceChildren(h("p", { class: "err-friendly", text: "Stopped after 5 seconds. Your rule runs once for each of the 500 days, so look for a loop that never ends or repeats a lot of work. Your code is still here." }));
      } else if (r.error) {
        // The first frame is the sandbox's own one-line start command.
        results.replaceChildren(...[r.friendly && h("p", { class: "err-friendly", text: r.friendly }), h("pre", { class: "err", text: r.error.replace("  line 1, in <module>\n", "") }), r.stdout && printed(r.stdout)].filter(Boolean));
      } else {
        outcome = { prices, ...JSON.parse(r.stdout), leak: settings.leak, data: settings.data };
        revealed = false;
        draw();
      }
    } catch (err) {
      results.replaceChildren(h("pre", { class: "err", text: String(err.message || err) }));
    }
    busy = false;
    sync();
  }
  const printed = (text) => h("details", {}, h("summary", { text: "Your program's output" }), h("pre", { class: "stdout", text }));

  function draw() {
    const { prices, positions } = outcome;
    const hold = positions.map(() => 1);
    const period = (from, to) => ({ rule: score(prices, positions, settings.cost, from, to), hold: score(prices, hold, settings.cost, from, to) });
    const train = period(0, TRAIN_DAYS), test = revealed ? period(TRAIN_DAYS) : null;
    const all = revealed ? period(0) : train;
    const reveal = button("Show the test period", () => {
      revealed = true;
      looks[outcome.data] = (looks[outcome.data] || 0) + 1;
      draw();
      results.querySelector("h2").focus();
    });
    const seen = looks[outcome.data] || 0;
    const times = seen === 1 ? "once" : `${seen} times`;
    results.replaceChildren(...[
      h("h2", { tabindex: "-1", text: revealed ? "Training and test periods" : "Training period" }),
      outcome.leak ? h("p", { class: "err-friendly", text: "These results are fake. Your rule saw each day's close before choosing that day's position. Turn the leak off to see what it really earns." })
        : train.rule.sharpe > 3 ? h("p", { class: "err-friendly", text: "A Sharpe above 3 on daily data is more often a bug than a discovery. Check the rule before you trust it." }) : null,
      chart(all.rule.rows, all.hold.rows),
      summary(train, test),
      revealed ? h("p", { class: "muted", text: `You have looked at this test period ${times} this visit. If you change the rule because of what you saw here, it stops being a fair test.` })
        : h("div", { class: "bar" }, reveal, h("span", { class: "muted", text: seen ? `Seen ${times} this visit.` : "Finish your rule first. The test only counts once." })),
      dayTable(all.rule.rows),
      outcome.printed ? printed(outcome.printed) : null,
    ].filter(Boolean));
  }

  data.addEventListener("change", () => { settings.data = data.value; outcome = null; idle("Prices changed. Run the backtest again."); });
  leak.addEventListener("change", () => { settings.leak = leak.checked; outcome = null; idle("Leak setting changed. Run the backtest again."); });
  cost.addEventListener("input", () => {
    if (cost.value === "" || !cost.checkValidity()) return;
    settings.cost = Number(cost.value);
    if (outcome) draw(); // positions don't depend on cost, so there is nothing to rerun
  });
  cost.addEventListener("change", () => { cost.value = settings.cost; });

  idle();
  sync();
  main.replaceChildren(h("div", { class: "backtest-page" },
    h("h1", { text: "Backtest sandbox" }),
    h("p", { class: "muted" }, "Write a rule that picks a position each day, then see what it would have earned on simulated prices. The ideas are in ", h("a", { href: "#/lesson/36", text: "Lesson 36" }), "."),
    h("div", { class: "backtest-grid" },
      h("section", { "aria-label": "Your rule" },
        h("div", { class: "backtest-settings" },
          h("label", { class: "setting" }, "Prices", data),
          h("label", { class: "setting" }, "Cost per trade (bps)", cost)),
        editorHost,
        h("label", { class: "backtest-leak" }, leak, h("span", {}, "Leak the next close ", h("span", { class: "muted", text: "to see how look-ahead bias fakes a good result" }))),
        h("div", { class: "bar" }, runButton, resetButton, h("span", { class: "kbd", text: "⌘/Ctrl+Enter runs" }))),
      results)));
  createEditor(editorHost, progress.getCode(CODE_KEY) ?? STARTER, (text) => progress.setCode(CODE_KEY, text), run)
    .then((ed) => { editor = ed; sync(); });
  warmUp();
}

function summary(train, test) {
  const metrics = [
    ["Net return", (s) => percent(s.net)],
    ["Before costs", (s) => percent(s.gross)],
    ["Costs", (s) => percent(-s.cost)],
    ["Sharpe ratio", (s) => number(s.sharpe)],
    ["Worst drop", (s) => percent(-s.drawdown)],
    ["Turnover", (s) => number(s.turnover, 1)],
  ];
  const periods = [["Training", train], ["Test", test]].filter(([, p]) => p);
  return h("div", { class: "backtest-scroll" }, h("table", { class: "backtest-table" },
    h("thead", {},
      h("tr", {}, h("td"), ...periods.map(([name]) => h("th", { colspan: "2", scope: "colgroup", text: name }))),
      h("tr", {}, h("td"), ...periods.flatMap(() => [h("th", { scope: "col", text: "Your rule" }), h("th", { scope: "col", text: "Buy and hold" })]))),
    h("tbody", {}, ...metrics.map(([name, show]) => h("tr", {}, h("th", { scope: "row", text: name }),
      ...periods.flatMap(([, p]) => [h("td", { text: show(p.rule) }), h("td", { text: show(p.hold) })]))))));
}

function dayTable(rows) {
  const box = h("details", {}, h("summary", { text: "Day by day" }));
  box.addEventListener("toggle", () => {
    if (!box.open || box.children.length > 1) return;
    const heads = ["Day", "Close", "Position", "Price move", "Cost", "Net"];
    box.append(h("div", { class: "backtest-scroll backtest-days", tabindex: "0", role: "region", "aria-label": "Day by day results" }, h("table", { class: "backtest-table" },
      h("thead", {}, h("tr", {}, ...heads.map((text) => h("th", { scope: "col", text })))),
      h("tbody", {}, ...rows.map((r) => h("tr", {}, ...[String(r.day), r.close.toFixed(2), number(r.position), percent(r.move, 2), percent(-r.cost, 2), percent(r.net, 2)].map((text) => h("td", { text }))))))));
  });
  return box;
}

// Running net return, one line each. The line above the plot is both the legend and the readout.
function chart(rule, hold) {
  const NS = "http://www.w3.org/2000/svg", H = 240, PAD = { l: 46, r: 8, t: 10, b: 24 };
  const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
  const svg = s("svg", { height: H, role: "img", tabindex: "0", "aria-label": `Running net return. Your rule ends at ${percent(rule.at(-1).total)}, buy and hold at ${percent(hold.at(-1).total)}. Use the arrow keys to read single days.` });
  const day = h("span"), ruleValue = h("b"), holdValue = h("b"), position = h("span");
  const readout = h("p", { class: "backtest-readout" }, day, h("span", { class: "key rule" }, "Your rule ", ruleValue), h("span", { class: "key hold" }, "Buy and hold ", holdValue), position);
  const values = [0, ...rule.map((r) => r.total), ...hold.map((r) => r.total)];
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 0.01;
  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5].find((x) => span / x <= 5) || 10;
  const bottom = Math.floor(lo / step + 1e-9) * step, top = Math.max(Math.ceil(hi / step - 1e-9) * step, bottom + step);
  let at = rule.length - 1, width = 0, cursor = null;
  const x = (i) => PAD.l + ((i + 1) / rule.length) * (width - PAD.l - PAD.r);
  const y = (v) => PAD.t + ((top - v) / (top - bottom)) * (H - PAD.t - PAD.b);
  const path = (rows) => `M${x(-1)},${y(0)}` + rows.map((r, i) => `L${x(i).toFixed(1)},${y(r.total).toFixed(1)}`).join("");
  function read(i) {
    at = Math.max(0, Math.min(rule.length - 1, i));
    day.textContent = `Day ${rule[at].day}`;
    ruleValue.textContent = percent(rule[at].total);
    holdValue.textContent = percent(hold[at].total);
    position.textContent = `Position ${number(rule[at].position)}`;
    cursor?.setAttribute("transform", `translate(${x(at)},0)`);
  }
  function paint() {
    svg.setAttribute("width", width);
    svg.replaceChildren();
    for (let v = bottom; v <= top + step / 2; v += step) {
      const zero = Math.abs(v) < step / 2;
      svg.append(s("line", { class: zero ? "zero" : "grid", x1: PAD.l, x2: width - PAD.r, y1: y(v), y2: y(v) }), s("text", { x: PAD.l - 8, y: y(v) + 4, "text-anchor": "end" }, percent(zero ? 0 : v, 0)));
    }
    for (const n of [1, 100, 200, 300, 400, 500].filter((n) => n <= rule.length)) svg.append(s("text", { x: x(n - 1), y: H - 6, "text-anchor": n === 1 ? "start" : n === 500 ? "end" : "middle" }, n === 1 ? "Day 1" : n));
    if (rule.length > TRAIN_DAYS) svg.append(s("line", { class: "split", x1: x(TRAIN_DAYS - 1), x2: x(TRAIN_DAYS - 1), y1: PAD.t, y2: H - PAD.b }), s("text", { x: x(TRAIN_DAYS - 1) + 6, y: PAD.t + 10 }, "Test"));
    svg.append(s("path", { class: "hold", d: path(hold) }), s("path", { class: "rule", d: path(rule) }));
    cursor = s("line", { class: "cursor", y1: PAD.t, y2: H - PAD.b });
    svg.append(cursor);
    read(at);
  }
  svg.addEventListener("pointermove", (e) => read(Math.round(((e.clientX - svg.getBoundingClientRect().left - PAD.l) / (width - PAD.l - PAD.r)) * rule.length) - 1));
  svg.addEventListener("pointerleave", () => read(rule.length - 1));
  svg.addEventListener("keydown", (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1, PageUp: -20, PageDown: 20, Home: -Infinity, End: Infinity }[e.key];
    if (move == null) return;
    e.preventDefault();
    read(at + move);
  });
  const box = h("figure", { class: "backtest-chart" }, readout, svg);
  new ResizeObserver(([entry]) => {
    const next = Math.floor(entry.contentRect.width);
    if (next && next !== width) { width = next; paint(); }
  }).observe(box);
  read(at);
  return box;
}
