// Order book sandbox (#/orderbook): send orders by hand, predict what trades, then see why.
// Everything is simulated and nothing is saved; the book lasts while the site is open.
import { OPENING, createBook, nextAction, randomFrom } from "./orderbook-engine.js";

const SHOWN = 6; // price levels per side
let game = null, predict = true;
const tally = { right: 0, asked: 0 };

function newGame() {
  const seed = (game?.seed || 0) + 1, book = createBook(), counts = { S: 0, B: 0, M: 0, Y: 0 };
  for (const order of OPENING) { book.submit(...order); counts[order[0][0]]++; }
  // pending: an order waiting for a prediction. last: what the most recent action did.
  game = { seed, book, counts, random: randomFrom(seed), pending: null, last: null, tape: [] };
}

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
const money = (ticks, digits = 2) => (ticks / 100).toFixed(digits); // ticks are cents
const mine = (id) => id.startsWith("Y");
const name = (id) => (mine(id) ? `${id} (yours)` : id);
const verb = (o) => (o.side === "BUY" ? "buy" : "sell");
const describe = (o) => `${verb(o)} ${o.qty} ${o.price === null ? "at market" : `at ${money(o.price)} or better`}`;

export function renderOrderBook(main) {
  if (!game) newGame();
  const bookBox = h("section", { class: "ob-book", "aria-labelledby": "ob-book-h" });
  const ask = h("section", { class: "ob-predict", "aria-labelledby": "ob-predict-h", hidden: "" });
  const result = h("section", { class: "ob-result", "aria-label": "What happened", "aria-live": "polite" });
  const own = h("section", { class: "ob-own", "aria-labelledby": "ob-own-h" });
  const tape = h("div");

  // ---- order ticket ----
  const select = (options, value) => {
    const s = h("select", { class: "field" }, ...options.map(([v, text]) => h("option", { value: v, text })));
    s.value = value;
    return s;
  };
  const side = select([["BUY", "Buy"], ["SELL", "Sell"]], "BUY");
  const type = select([["LIMIT", "Limit"], ["MARKET", "Market"]], "LIMIT");
  const qty = h("input", { class: "field", type: "number", min: "1", max: "10000", step: "1", required: "", inputmode: "numeric", value: "90" });
  const price = h("input", { class: "field", type: "number", min: "0.01", max: "10000", step: "0.01", required: "", inputmode: "decimal", value: "100.05" });
  type.addEventListener("change", () => { price.disabled = type.value === "MARKET"; });
  const send = h("button", { type: "submit", class: "btn primary", text: "Send order" });
  const next = button("Next trader's order", () => {
    const action = nextAction(game.book, game.random);
    if (action.cancel) return cancel(action.cancel, next);
    const letter = action.price === null ? "M" : action.side[0];
    incoming({ id: `${letter}${++game.counts[letter]}`, ...action }, next);
  });
  const fresh = button("New book", () => { newGame(); draw(); }, "btn ghost");
  const controls = h("fieldset", { class: "ob-controls" },
    h("legend", { text: "Your order" }),
    h("label", { class: "setting" }, "Side", side), h("label", { class: "setting" }, "Type", type),
    h("label", { class: "setting" }, "Quantity", qty), h("label", { class: "setting" }, "Limit price", price),
    h("div", { class: "bar" }, send, next, fresh));
  const form = h("form", {}, controls);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    incoming({ id: `Y${++game.counts.Y}`, side: side.value, qty: Number(qty.value), price: type.value === "MARKET" ? null : Math.round(Number(price.value) * 100) }, send);
  });
  const box = h("input", { type: "checkbox" });
  box.checked = predict;
  box.addEventListener("change", () => { predict = box.checked; });

  // ---- actions ----
  let from = send; // where focus returns after a prediction
  function incoming(order, button) {
    from = button;
    if (!predict) return execute(order);
    game.pending = order;
    draw();
    // Keep the whole book in view: the answer is in it.
    ask.querySelector("select").focus({ preventScroll: true });
    bookBox.scrollIntoView({ block: "start" });
  }
  function execute(order, guess = null) {
    const asked = Boolean(game.pending), before = game.book.top();
    game.last = { order, guess, before, ...game.book.submit(order.id, order.side, order.qty, order.price) };
    game.pending = null;
    if (guess) {
      const marks = grade(game.last);
      tally.asked += marks.length;
      tally.right += marks.filter((m) => m.ok).length;
    }
    for (const t of game.last.trades) game.tape.unshift({ taker: order.id, side: order.side, ...t });
    game.tape.length = Math.min(game.tape.length, 50);
    draw();
    if (asked) from.focus();
  }
  function cancel(id, focus) {
    const { qty: left, price: at } = game.book.get(id);
    game.book.cancel(id);
    game.last = { cancelled: id, left, at };
    draw();
    focus.focus();
  }

  // ---- drawing ----
  function draw() {
    controls.disabled = Boolean(game.pending);
    drawBook();
    drawPrediction();
    result.replaceChildren(...(game.pending ? [] : outcome()));
    drawOwn();
    tape.replaceChildren(...(game.tape.length ? [h("details", {}, h("summary", { text: "Trades so far" }),
      h("ol", { class: "ob-tape", reversed: "" }, ...game.tape.map((t) => h("li", { text: `${name(t.taker)} ${t.side === "BUY" ? "bought" : "sold"} ${t.qty} at ${money(t.price)} ${t.side === "BUY" ? "from" : "to"} ${name(t.restingId)}` }))))] : []));
  }
  function drawBook() {
    const { book } = game, top = book.top();
    const row = (level) => h("tr", {}, h("th", { scope: "row", text: money(level.price) }), h("td", { class: "ob-total", text: level.qty }),
      h("td", {}, h("ol", { class: "ob-queue" }, ...level.orders.map((o) => h("li", mine(o.id) ? { class: "mine" } : {}, h("b", { text: name(o.id) }), ` ${o.qty}${o.qty < o.size ? ` of ${o.size}` : ""}`)))));
    const group = (which, label) => {
      const levels = book.depth(which), rows = levels.slice(0, SHOWN).map(row), hidden = levels.length - SHOWN;
      if (hidden > 0) rows.push(h("tr", { class: "ob-note" }, h("td", { colspan: "3", text: `${hidden} more ${hidden === 1 ? "level" : "levels"} further away` })));
      if (!levels.length) rows.push(h("tr", { class: "ob-note" }, h("td", { colspan: "3", text: "Empty. A market order from the other side has nothing to trade with." })));
      const head = h("tr", {}, h("th", { colspan: "3", scope: "rowgroup", text: label }));
      // Asks read upward from the best price, like a trading screen's ladder.
      return h("tbody", { class: which === "BUY" ? "bids" : "asks" }, head, ...(which === "BUY" ? rows : rows.reverse()));
    };
    bookBox.replaceChildren(h("h2", { id: "ob-book-h", text: "The book" }),
      h("table", { class: "ob-table" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Price" }), h("th", { scope: "col", text: "Total" }), h("th", { scope: "col", text: "Orders, oldest first" }))),
        group("SELL", "Asks (selling)"),
        h("tbody", { class: "ob-mid" }, h("tr", {}, h("td", { colspan: "3" }, ...(top
          ? [["Spread", money(top.spread)], ["Mid", money(top.mid, 3)], ["Microprice", money(top.micro, 3)]].map(([k, v]) => h("span", {}, `${k} `, h("b", { text: v })))
          : [h("span", { text: "One side is empty, so there is no spread or mid." })])))),
        group("BUY", "Bids (buying)")));
  }
  function drawPrediction() {
    const order = game.pending;
    ask.hidden = !order;
    if (!order) return ask.replaceChildren();
    // Listed by name, not by priority, so the list doesn't give the answer away.
    const resting = game.book.orders().filter((o) => o.side !== order.side).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
    const first = h("select", { class: "field", required: "" }, h("option", { value: "", text: "Choose" }), h("option", { value: "none", text: "Nobody, nothing trades" }),
      ...resting.map((o) => h("option", { value: o.id, text: `${name(o.id)}: ${o.qty} at ${money(o.price)}` })));
    const amount = () => h("input", { class: "field", type: "number", min: "0", max: order.qty, step: "1", required: "", inputmode: "numeric" });
    const filled = amount(), rested = amount();
    const guessForm = h("form", {},
      h("label", { class: "setting" }, "Who trades first?", first),
      h("label", { class: "setting" }, "How much trades now?", filled),
      h("label", { class: "setting" }, "How much stays in the book?", rested),
      h("div", { class: "bar" }, h("button", { type: "submit", class: "btn primary", text: "Check prediction" }), button("Skip", () => execute(order), "btn ghost")));
    guessForm.addEventListener("submit", (e) => { e.preventDefault(); execute(order, { first: first.value, filled: Number(filled.value), rested: Number(rested.value) }); });
    ask.replaceChildren(h("h2", { id: "ob-predict-h", text: "Predict first" }), h("p", {}, h("b", { text: order.id }), mine(order.id) ? `, your order: ${describe(order)}.` : `, another trader: ${describe(order)}.`), guessForm);
  }
  function drawOwn() {
    const rows = game.book.orders().filter((o) => mine(o.id));
    own.replaceChildren(h("h2", { id: "ob-own-h", text: "Your resting orders" }), rows.length
      ? h("table", { class: "ob-table" }, h("thead", {}, h("tr", {}, ...["Order", "Left", "Ahead at this price"].map((text) => h("th", { scope: "col", text })), h("td"))),
        h("tbody", {}, ...rows.map((o) => {
          const drop = button("Cancel", () => cancel(o.id, send), "btn ghost");
          drop.setAttribute("aria-label", `Cancel ${o.id}`);
          drop.disabled = Boolean(game.pending);
          return h("tr", {}, h("th", { scope: "row", text: `${o.id} ${verb(o)} at ${money(o.price)}` }), h("td", { text: `${o.qty} of ${o.size}` }), h("td", { text: game.book.ahead(o.id) }), h("td", {}, drop));
        })))
      : h("p", { class: "muted", text: "None. A limit order that can't trade right away waits here." }));
  }

  draw();
  main.replaceChildren(h("div", { class: "ob-page" },
    h("h1", { text: "Order book" }),
    h("p", { class: "muted" }, "Send orders into a simulated exchange and predict what trades. The rules are in ", h("a", { href: "#/lesson/16", text: "Lesson 16" }), ", and the microprice is in ", h("a", { href: "#/lesson/25", text: "Lesson 25" }), ". Written your own engine? ", h("a", { href: "#/orderbook/engine", text: "Check it against this one" }), "."),
    h("div", { class: "ob-grid" }, h("div", { class: "ob-side" }, bookBox, ask),
      h("div", { class: "ob-side" }, form, h("label", { class: "backtest-leak" }, box, h("span", { text: "Predict before each order" })), result, own, tape))));
}

// The three predictions, each with the rule that settles it.
function grade({ order, guess, trades, filled, rested }) {
  const first = trades[0]?.restingId || "none", buy = order.side === "BUY", market = order.price === null;
  const reach = market ? "" : `A ${verb(order)} limit of ${money(order.price)} can only trade at that price or ${buy ? "lower" : "higher"}`;
  return [
    { label: "First to trade", ok: guess.first === first, said: guess.first === "none" ? "nobody" : guess.first, was: first === "none" ? "nobody" : first,
      why: first === "none" ? market ? "The other side is empty, so there is nobody to trade with." : `${reach}, and nobody is offering that.` : `The best price goes first: the ${buy ? "lowest ask" : "highest bid"}. At the same price, the earliest order does.` },
    { label: "Traded now", ok: guess.filled === filled, said: guess.filled, was: filled,
      why: market ? "A market order keeps going through worse prices until it is full or the other side is empty." : `${reach}, so add up the orders it can reach, up to its own size.` },
    { label: "Stays in the book", ok: guess.rested === rested, said: guess.rested, was: rested,
      why: market ? "A market order never waits in the book. Whatever can't trade is dropped." : "Whatever a limit order can't trade waits in the book at its own price." },
  ];
}

function outcome() {
  const last = game.last;
  if (!last) return [h("p", { class: "muted", text: "Send the order above, or let another trader go next." })];
  if (last.cancelled) {
    const id = last.cancelled;
    return [h("h2", { text: mine(id) ? `You cancelled ${id}` : `Another trader cancelled ${id}` }),
      h("p", { text: `${last.left} at ${money(last.at)} left the book without trading. Any order behind it at that price moved up.` })];
  }
  const { order, trades, filled, rested, dropped, before, guess } = last, buy = order.side === "BUY";
  const steps = trades.map((t, i) => {
    const why = i === 0 ? "best price, first in line" : t.price === trades[i - 1].price ? "next in line at the same price" : "next best price";
    const keeps = t.restingLeft ? ` ${t.restingId} keeps its place with ${t.restingLeft} left.` : "";
    return h("li", {}, h("b", { text: `${t.qty} ${buy ? "from" : "to"} ${name(t.restingId)} at ${money(t.price)}` }), `: ${why}.${keeps}`);
  });
  const average = trades.reduce((sum, t) => sum + t.price * t.qty, 0) / filled;
  const notes = [
    filled ? `${filled} of ${order.qty} traded at an average of ${money(average, 3)}${before ? `, ${money(Math.abs(average - before.mid), 3)} ${(average - before.mid) * (buy ? 1 : -1) >= 0 ? "worse" : "better"} than the mid before it arrived` : ""}.` : "Nothing traded.",
    rested ? `${rested} ${filled ? "left over, now waiting" : "now waiting"} at ${money(order.price)}, ${game.book.ahead(order.id) ? `behind ${game.book.ahead(order.id)} already there` : "first in line at that price"}.` : null,
    dropped ? `${dropped} dropped: a market order never waits in the book.` : null,
    order.price !== null && trades.some((t) => t.price !== order.price) ? `Trades happen at the waiting order's price, not at the ${money(order.price)} limit.` : null,
    mine(order.id) && trades.some((t) => mine(t.restingId)) ? "You traded with yourself. Real exchanges block that." : null,
  ].filter(Boolean);
  const marks = guess ? grade(last) : [];
  return [
    h("h2", { text: `${name(order.id)}: ${describe(order)}` }),
    marks.length ? h("ul", { class: "ob-marks" }, ...marks.map((m) => h("li", { class: m.ok ? "ok" : "miss" }, h("b", { text: `${m.ok ? "✓" : "✗"} ${m.label}: ${m.was}` }), m.ok ? null : `. You said ${m.said}. ${m.why}`))) : null,
    marks.length ? h("p", { class: "muted", text: `${tally.right} of ${tally.asked} predictions right this visit.` }) : null,
    trades.length ? h("ol", { class: "ob-steps" }, ...steps) : null,
    h("p", { text: notes.join(" ") }),
  ].filter(Boolean);
}
