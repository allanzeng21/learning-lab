// Check your engine (#/orderbook/engine): runs the learner's Lesson 16 engine beside the site's order
// book and shows the first call where they differ. It edits the same saved code as Lesson 16's Lab
// tab, and records no progress: Check Lab does that.
import { createEditor } from "./editor.js";
import { runPython, warmUp } from "./runner.js";
import { progress } from "./progress.js";
import { detectPackages } from "./py-sidebar.js";
import { bookBefore, engineCases, pythonCall } from "./engine-cases.js";

const CODE_KEY = "lab-16"; // the Lab tab's own key
const EMPTY = "# Paste your engine.py from Lesson 16 here\n";
const RUN = "import importlib; importlib.invalidate_caches(); import engine_driver; engine_driver.main()";
const SECONDS = 20;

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

let driver = null;
async function loadDriver(base) {
  if (!driver) {
    const response = await fetch(`${base}py/engine_driver.py`, { cache: "no-cache" });
    if (!response.ok) throw new Error("The checking code did not load. Check your connection and try again.");
    driver = await response.text();
  }
  return driver;
}

export function renderEngineCheck(main, base) {
  const cases = engineCases();
  const editorHost = h("div", { class: "editor" });
  const check = button("Check engine", run, "btn primary");
  const results = h("section", { class: "engine-results", "aria-label": "Results", "aria-live": "polite" },
    h("p", { class: "muted", text: "The first order your engine gets wrong will show here." }));
  let editor = null, busy = false;
  const sync = () => { check.disabled = busy || !editor; };

  async function run() {
    if (busy || !editor) return;
    busy = true;
    sync();
    results.replaceChildren(h("p", { class: "muted", text: "Checking…" }));
    const code = editor.getValue();
    let nodes;
    try {
      const files = { "engine_driver.py": await loadDriver(base), "engine_code.py": code, "engine_cases.json": JSON.stringify(cases) };
      const r = await runPython(RUN, { files, packages: detectPackages(code), seconds: SECONDS });
      if (r.timedOut) nodes = [h("p", { class: "err-friendly", text: `Stopped after ${r.seconds} seconds. Look for a loop that never ends. Your code is still here.` })];
      // The first frame is this page's own one-line start command.
      else if (r.error) nodes = [r.friendly && h("p", { class: "err-friendly", text: r.friendly }), h("pre", { class: "err", text: r.error.replace("  line 1, in <module>\n", "") })];
      else {
        const { miss } = JSON.parse(r.stdout);
        nodes = miss ? difference(cases, miss) : allRight(cases);
      }
    } catch (err) {
      nodes = [h("pre", { class: "err", text: String(err.message || err) })];
    }
    results.replaceChildren(...nodes.filter(Boolean));
    busy = false;
    sync();
  }

  sync();
  main.replaceChildren(h("div", { class: "ob-page engine-page" },
    h("h1", { text: "Check your engine" }),
    h("p", { class: "muted" }, "Runs your ", h("a", { href: "#/lesson/16", text: "Lesson 16" }), " engine beside the one in the ", h("a", { href: "#/orderbook", text: "order book" }), " and shows the first order where they differ."),
    h("div", { class: "ob-grid" },
      h("section", { "aria-label": "Your engine" }, editorHost,
        h("div", { class: "bar" }, check, h("span", { class: "kbd", text: "⌘/Ctrl+Enter checks" })),
        h("p", { class: "muted", text: "This is the code in Lesson 16's Lab tab. Changes here change it there too." })),
      results)));
  createEditor(editorHost, progress.getCode(CODE_KEY)?.trim() ? progress.getCode(CODE_KEY) : EMPTY, (text) => progress.setCode(CODE_KEY, text), run)
    .then((ed) => { editor = ed; sync(); });
  warmUp();
}

function allRight(cases) {
  const steps = cases.reduce((n, c) => n + c.steps.length, 0);
  return [h("h2", { text: `All ${steps} calls match` }),
    h("p", { text: `Every trade, cancel, best price and depth was right, in ${cases.length} cases.` }),
    h("p", {}, "This doesn't measure speed, so it can't tell whether you used heaps or a slower way. To record the lab as passed, press Check Lab in ", h("a", { href: "#/lesson/16", text: "Lesson 16" }), ".")];
}

const table = (head, rows) => h("table", { class: "ob-table" },
  h("thead", {}, h("tr", {}, ...head.map((text) => h("th", { scope: "col", text })))), h("tbody", {}, ...rows));

function difference(cases, miss) {
  const { name, rule, steps } = cases[miss.case], step = steps[miss.step], said = pythonCall(step);
  const read = !["Engine", "submit", "cancel"].includes(miss.call);
  const asked = `${miss.call}(${miss.args.map((x) => JSON.stringify(x)).join(", ")})`;
  const nodes = [h("h2", { text: `First difference: ${name}` })];
  if (miss.call === "Engine") nodes.push(h("p", { text: "Engine() stopped before any order was sent." }));
  else {
    nodes.push(h("p", {}, `Call ${miss.step + 1} of ${steps.length}: `, h("code", { text: said }), read ? h("span", {}, ". Its own result was right, but ", h("code", { text: asked }), " straight after it was not.") : "."));
    nodes.push(h("h3", { text: "The book just before this call" }), bookTable(bookBefore(steps, miss.step)));
  }
  nodes.push(h("h3", { text: "The answers" }), answers(miss));
  if (miss.error) nodes.push(h("pre", { class: "err", text: miss.error }));
  nodes.push(h("p", { class: "err-friendly", text: hint(miss, rule) }));
  if (miss.printed) nodes.push(h("details", {}, h("summary", { text: "What your code printed during this call" }), h("pre", { class: "stdout", text: miss.printed })));
  if (miss.call !== "Engine") {
    const code = ["e = Engine()", ...steps.slice(0, miss.step).map((s) => `e.${pythonCall(s)}`), read ? `e.${said}` : null, `print(e.${read ? asked : said})`].filter(Boolean).join("\n");
    const copy = button("Copy", async () => {
      try { await navigator.clipboard.writeText(code); copy.textContent = "Copied"; } catch { copy.textContent = "Select and copy the text"; }
    }, "btn ghost");
    nodes.push(h("details", {}, h("summary", { text: "Repeat it yourself" }), h("p", { class: "muted", text: "Put these lines at the end of your file." }), h("pre", { class: "stdout", text: code }), copy));
  }
  return nodes;
}

function hint(miss, rule) {
  if (miss.loop) return "This call ran 200,000 lines without finishing, so it was stopped. Look for a loop whose condition never becomes false.";
  if (miss.shared) return "This case passes when it runs on its own, so something is left over from an earlier Engine(). Create your dicts and heaps inside __init__, not in the class body.";
  if (miss.error) return "The last line of the error says what went wrong, and the line number is in your code above.";
  if (miss.value === "None" && miss.want !== "None") return `${miss.call} returned nothing here. Check that every path through it ends in a return.`;
  if (miss.call === "cancel") return "cancel returns True when it removes a waiting order, and False when there is none with that ID.";
  if (miss.call === "depth") return "depth lists (price, total still waiting) pairs, best price first. Prices with nothing left don't belong in it.";
  if (miss.call !== "submit") return `${miss.call} is the ${miss.call === "best_bid" ? "highest buy" : "lowest sell"} price that still has an order waiting, or None when there isn't one.`;
  if (!miss.watch) return `${rule} This only goes wrong when best_bid(), best_ask() and depth() aren't called in between, so submit or cancel may rely on a clean-up that only those do.`;
  return rule;
}

function answers(miss) {
  const yours = miss.loop ? "Never finished" : miss.error ? "Stopped with an error" : miss.value;
  const code = (text) => h("td", {}, h("code", { text }));
  if (miss.call === "Engine") return table(["Should be", "Yours"], [h("tr", { class: "differs" }, h("td", { text: "A new, empty engine" }), h("td", { text: yours }))]);
  if (miss.call !== "submit") return table(["Should be", "Yours"], [h("tr", { class: "differs" }, code(miss.want), yours === miss.value ? code(yours) : h("td", { text: yours }))]);
  const trade = (t) => (t ? `${t[0]} buys ${t[3]} from ${t[1]} at ${t[2]}` : "No trade");
  const want = miss.want === "ValueError" ? null : miss.want;
  if (!want || !miss.fills) {
    const right = want ? (want.length ? want.map(trade).join("; ") : "An empty list: nothing trades") : "ValueError";
    const got = miss.fills ? (miss.fills.length ? miss.fills.map(trade).join("; ") : "An empty list, and no error") : yours;
    return table(["Should be", "Yours"], [h("tr", { class: "differs" }, h("td", { text: right }), !miss.fills && yours === miss.value ? code(got) : h("td", { text: got }))]);
  }
  const rows = Array.from({ length: Math.max(want.length, miss.fills.length) }, (_, i) => {
    const same = JSON.stringify(want[i]) === JSON.stringify(miss.fills[i]);
    return h("tr", same ? {} : { class: "differs" }, h("th", { scope: "row", text: i + 1 }), h("td", { text: trade(want[i]) }), h("td", { text: `${same ? "✓" : "✗"} ${trade(miss.fills[i])}` }));
  });
  return table(["Trade", "Should be", "Yours"], rows);
}

function bookTable(book) {
  const rows = (side, label) => book.depth(side).map((level) => h("tr", {}, h("th", { scope: "row", text: `${label} ${level.price}` }), h("td", { class: "ob-total", text: level.qty }),
    h("td", {}, h("ol", { class: "ob-queue" }, ...level.orders.map((o) => h("li", {}, h("b", { text: o.id }), ` ${o.qty}`))))));
  const all = [...rows("SELL", "Sell").reverse(), ...rows("BUY", "Buy")];
  return all.length ? table(["Price", "Total", "Orders, oldest first"], all) : h("p", { class: "muted", text: "Empty." });
}
