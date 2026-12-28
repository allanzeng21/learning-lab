// Order book (#/orderbook): trade by hand in a simulated book. orderbook-engine.js does the matching.
import { startingBook, nextOrder, averagePrice, MAX_QTY, MAX_PRICE } from "./orderbook-engine.js";
import { randomFrom } from "./backtest-engine.js";

const LEVELS = 8; // best prices shown per side; levels with the learner's orders always show
const isMine = (id) => /^y\d+$/.test(id);
const newSession = () => ({ book: startingBook(), market: { fair: 10000, count: 0, isMine }, random: randomFrom(16), sent: 0, position: 0, cash: 0, log: [] });
let session = newSession(); // kept while the site is open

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
const dollars = (ticks) => `${ticks < 0 ? "−" : ""}$${(Math.abs(ticks) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const tidy = (n) => String(Number(n.toFixed(2)));
const name = (id) => (isMine(id) ? `your ${id}` : id);

// Runs an order and keeps the learner's position and cash up to date.
function send(id, side, qty, price) {
  const r = session.book.submit(id, side, qty, price);
  for (const t of r.trades) {
    const change = (isMine(t.buy) ? t.qty : 0) - (isMine(t.sell) ? t.qty : 0);
    session.position += change;
    session.cash -= change * t.price;
  }
  return r;
}

const describe = (r) => `${r.side === "BUY" ? "buy" : "sell"} ${r.qty} ${r.price === null ? "at market" : `at ${r.price}`}`;
// What happened and which rule decided it, one sentence per item.
function explain(r) {
  const buying = r.side === "BUY", best = buying ? "ask" : "bid", lines = [];
  const next = r.bestAfter;
  if (!r.trades.length) {
    lines.push(next === null ? `Nothing filled: there are no ${best}s to trade with.` : `Nothing filled: the best ${best} is ${next}, ${buying ? "above" : "below"} your limit of ${r.price}.`);
  } else {
    lines.push(`Filled ${r.filled} of ${r.qty}: ${r.trades.map((t) => `${t.qty} at ${t.price} from ${name(buying ? t.sell : t.buy)}`).join(", then ")}.`);
    const average = averagePrice(r.trades), slip = Math.abs(average - r.bestBefore);
    if (slip) lines.push(`Your average price is ${tidy(average)}, ${tidy(slip)} ticks worse than the best ${best} when you sent it. That gap is slippage.`);
    else if (r.price !== null && r.price !== r.bestBefore) lines.push(`You offered ${r.price} but traded at ${r.bestBefore}, because the resting order sets the price.`);
    if (r.rested) lines.push(next === null ? `It stopped there because no ${best}s are left.` : `It stopped there because the next ${best}, ${next}, is ${buying ? "above" : "below"} your limit.`);
  }
  if (r.rested) {
    const level = session.book.depth(r.side).find((l) => l.price === r.price), ahead = level.qty - r.rested;
    lines.push(`${r.rested} now ${r.rested === 1 ? "waits" : "wait"} in the book at ${r.price}, ${ahead ? `behind ${ahead} that arrived earlier` : "first in line at that price"}.`);
  }
  if (r.dropped) lines.push(`${r.filled ? "The other" : "All"} ${r.dropped} ${r.dropped === 1 ? "was" : "were"} dropped: a market order never waits in the book.`);
  return lines;
}
// One line for the log.
function brief(who, r) {
  const parts = r.trades.map((t) => `${t.qty} at ${t.price} with ${name(r.side === "BUY" ? t.sell : t.buy)}`);
  const end = r.rested ? `${r.rested} rested` : r.dropped ? `${r.dropped} dropped` : "";
  return `${who}: ${describe(r)}. ${[parts.length && `Traded ${parts.join(", ")}`, end].filter(Boolean).join("; ")}.`;
}

export function renderOrderBook(main) {
  const side = h("select", { class: "field" }, h("option", { value: "BUY", text: "Buy" }), h("option", { value: "SELL", text: "Sell" }));
  const type = h("select", { class: "field" }, h("option", { value: "limit", text: "Limit" }), h("option", { value: "market", text: "Market" }));
  const qty = h("input", { class: "field", type: "number", min: "1", max: String(MAX_QTY), step: "1", required: "", inputmode: "numeric", value: "90" });
  const price = h("input", { class: "field", type: "number", min: "1", max: String(MAX_PRICE), step: "1", required: "", inputmode: "numeric", value: "10005" });
  const inDollars = h("span", { class: "muted" });
  const priceSetting = h("label", { class: "setting" }, h("span", {}, "Price in ticks ", inDollars), price);
  const syncForm = () => {
    priceSetting.hidden = price.disabled = type.value === "market";
    inDollars.textContent = price.value && price.checkValidity() ? `(${dollars(Number(price.value))})` : "";
  };
  type.addEventListener("change", syncForm);
  price.addEventListener("input", syncForm);

  const result = h("div", { class: "book-result", role: "status" });
  const account = h("dl", { class: "book-account" });
  const ladder = h("section", { "aria-labelledby": "book-h" });
  const log = h("ol", { class: "book-log" });
  const say = (lines) => result.replaceChildren(...lines.map((text) => h("p", { text })));
  const record = (text) => session.log.unshift(text);

  const form = h("form", { class: "book-form" },
    h("label", { class: "setting" }, "Side", side), h("label", { class: "setting" }, "Type", type),
    h("label", { class: "setting" }, "Quantity", qty), priceSetting,
    h("button", { type: "submit", class: "btn primary", text: "Send order" }));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const r = send(`y${++session.sent}`, side.value, Number(qty.value), type.value === "market" ? null : Number(price.value));
    record(brief(`You (${r.id})`, r));
    say(explain(r));
    draw();
  });

  // Other traders act. Only what touched the learner's orders is worth interrupting for.
  function step(count) {
    const hits = [];
    for (let i = 0; i < count; i++) {
      const next = nextOrder(session.book, session.market, session.random);
      if (next.cancel) {
        session.book.cancel(next.cancel);
        record(`${next.cancel} cancelled.`);
        continue;
      }
      const r = send(...next.order);
      record(brief(r.id, r));
      for (const t of r.trades) {
        const mine = r.side === "BUY" ? t.sell : t.buy;
        if (isMine(mine)) hits.push(`${r.id} ${r.side === "BUY" ? "bought" : "sold"} ${t.qty} at ${t.price} ${r.side === "BUY" ? "from" : "to"} your ${mine}.`);
      }
    }
    say(hits.length ? hits : [count === 1 ? session.log[0] : `${count} orders arrived. None traded with yours.`]);
    draw();
  }

  function rows(which) {
    const levels = session.book.depth(which);
    if (!levels.length) return [h("tr", {}, h("td", { colspan: "3", class: "muted", text: which === "BUY" ? "No bids" : "No asks" }))];
    const shown = levels.filter((level, i) => i < LEVELS || level.orders.some((o) => isMine(o.id)));
    const list = shown.map((level) => h("tr", { class: which === "BUY" ? "bid" : "ask" },
      h("th", { scope: "row", text: String(level.price) }), h("td", { text: String(level.qty) }),
      h("td", {}, h("ol", { class: "book-queue" }, ...level.orders.map((o) => {
        if (!isMine(o.id)) return h("li", {}, h("span", { class: "book-order", text: `${o.id} · ${o.qty}` }));
        const b = button(`${o.id} · ${o.qty} ×`, () => {
          session.book.cancel(o.id);
          record(`You cancelled ${o.id}.`);
          say([`${o.id} is cancelled. The ${o.qty} left can no longer trade.`]);
          draw();
          ladder.querySelector("h2").focus();
        }, "book-order mine");
        b.setAttribute("aria-label", `Cancel your order ${o.id}, ${o.qty} left at ${level.price}`);
        return h("li", {}, b);
      })))));
    const more = levels.length - shown.length;
    if (more) list.push(h("tr", {}, h("td", { colspan: "3", class: "muted", text: `${more} more ${which === "BUY" ? "bid" : "ask"} ${more === 1 ? "price" : "prices"} further away` })));
    return which === "SELL" ? list.reverse() : list;
  }
  function draw() {
    const { book, position, cash } = session, bid = book.best("BUY"), ask = book.best("SELL");
    const mid = bid === null || ask === null ? null : (bid + ask) / 2;
    ladder.replaceChildren(h("h2", { id: "book-h", tabindex: "-1", text: "Order book" }),
      h("table", { class: "book-table" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Price" }), h("th", { scope: "col", text: "Total" }), h("th", { scope: "col", text: "Queue, oldest first" }))),
        h("tbody", {}, ...rows("SELL"),
          h("tr", { class: "book-spread" }, h("td", { colspan: "3", text: mid === null ? "One side is empty" : `Asks above, bids below. Spread ${ask - bid}, mid ${tidy(mid)}` })),
          ...rows("BUY"))));
    const profit = position ? (mid === null ? "No mid price" : dollars(cash + position * mid)) : dollars(cash);
    account.replaceChildren(...[["Position", `${position < 0 ? "−" : ""}${Math.abs(position)}`], ["Profit at the mid price", profit]].map(([k, v]) => h("div", {}, h("dt", { text: k }), h("dd", { text: v }))));
    log.replaceChildren(...session.log.slice(0, 50).map((text) => h("li", { text })));
    history.hidden = !session.log.length;
  }
  const history = h("details", {}, h("summary", { text: "What happened, newest first" }), log);

  main.replaceChildren(h("div", { class: "book-page" },
    h("h1", { text: "Order book" }),
    h("p", { class: "muted" }, "Send orders into a simulated market and see who you trade with, at what price, and why. The rules are in ", h("a", { href: "#/lesson/16", text: "Lesson 16" }), "."),
    h("div", { class: "book-grid" },
      h("div", {},
        h("section", { "aria-label": "Your order" }, form, result),
        h("section", { "aria-label": "Other traders" },
          h("div", { class: "bar" }, button("Next trader's order", () => step(1)), button("Next 10", () => step(10)),
            button("Start over", () => { session = newSession(); say(["The book is back to its starting orders."]); draw(); }, "btn ghost"))),
        account, history),
      h("div", { class: "book-side" }, ladder))));
  say(["Before you send, predict which orders you will trade with and at what price."]);
  syncForm();
  draw();
}
