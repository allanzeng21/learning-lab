// The orders that "Check your engine" sends to a learner's Lesson 16 engine, with the right answers.
// The answers come from the site's own order book. No page code, so node can test it, and no Python
// solution, because Lesson 16 leaves that to the learner.
import { createBook, nextAction, randomFrom } from "./orderbook-engine.js";

// Every case starts with a new Engine(). Short, named cases come first, so a mistake shows up in the
// smallest one. `rule` is shown when the learner's engine first differs in that case.
const S = (id, side, qty, price = null) => ["submit", id, side, qty, price], C = (id) => ["cancel", id];
const SCRIPTED = [
  { name: "The lesson's demo", rule: "Best price first, then the earliest order at that price. The demo in Lesson 16 follows this order by order.",
    steps: [S("s1", "SELL", 100, 10010), S("s2", "SELL", 50, 10005), S("s3", "SELL", 70, 10005), S("b1", "BUY", 80, 9995), S("b2", "BUY", 40, 9990),
      S("b3", "BUY", 90, 10005), C("s3"), C("s3"), S("m1", "SELL", 100), S("b4", "BUY", 120, 10010)] },
  { name: "Trades use the waiting order's price", rule: "The waiting order's price is the trade price, for buys and for sells. The incoming limit only decides whether a trade is allowed.",
    steps: [S("s1", "SELL", 10, 100), S("b1", "BUY", 4, 105), S("b2", "BUY", 20, 103), S("s2", "SELL", 5, 90)] },
  { name: "A partly filled order keeps its place", rule: "An order that is only partly filled stays at the front of its price until it is used up.",
    steps: [S("b1", "BUY", 30, 100), S("b2", "BUY", 30, 100), S("b3", "BUY", 30, 100), S("s1", "SELL", 10, 100), S("s2", "SELL", 30, 100), S("s3", "SELL", 40, 100)] },
  { name: "One order through several prices", rule: "An incoming order keeps going to the next best price until it is full or its limit stops it. What's left of a limit order waits at its own price.",
    steps: [S("s1", "SELL", 10, 102), S("s2", "SELL", 10, 100), S("s3", "SELL", 10, 101), S("b1", "BUY", 25, 101), S("b2", "BUY", 5, 99), S("s4", "SELL", 30, 99)] },
  { name: "Market orders never wait", rule: "A market order takes what is there and drops the rest. It never joins the book.",
    steps: [S("m1", "BUY", 5), S("s1", "SELL", 10, 100), S("s2", "SELL", 10, 102), S("m2", "BUY", 25), S("s3", "SELL", 5, 101)] },
  { name: "Cancelled orders never trade", rule: "A cancelled order is out of the book: it can't trade, count in the depth or set the best price. Cancelling an order that isn't waiting returns False.",
    steps: [S("s1", "SELL", 10, 100), S("s2", "SELL", 10, 100), S("s3", "SELL", 10, 101), C("s1"), C("nobody"), S("b1", "BUY", 15, 101), C("s2"), S("s4", "SELL", 10, 100)] },
  { name: "A price empties, then comes back", rule: "When the last order at a price goes, that price is gone. A later order there must bring it back.",
    steps: [S("b1", "BUY", 5, 100), S("b2", "BUY", 5, 99), C("b1"), S("b3", "BUY", 5, 100), S("s1", "SELL", 5, 100), S("b4", "BUY", 7, 100), S("s2", "SELL", 20, 99)] },
  { name: "Bad orders are refused", rule: "A bad side, a quantity of 0 or less, or an ID that is still waiting raises ValueError and leaves the book as it was. An ID can be used again once its order is gone.",
    steps: [S("s1", "SELL", 10, 100), S("x", "HOLD", 10, 100), S("x", "BUY", 0, 100), S("x", "BUY", -5, 100), S("s1", "BUY", 10, 100), S("b1", "BUY", 10, 100), S("s1", "SELL", 3, 100)] },
];

function traders(seed) {
  const book = createBook(), random = randomFrom(seed), steps = [];
  for (let i = 1; i <= 60; i++) {
    const a = nextAction(book, random), step = a.cancel ? C(a.cancel) : S(`t${i}`, a.side, a.qty, a.price);
    book[step[0]](...step.slice(1));
    steps.push(step);
  }
  return { name: `Simulated traders ${seed}`, rule: "Many orders together, so a mistake can start before this call. Compare the book above with your engine's just before it.", steps };
}

// The right answer to one call, and the book after it.
function answer(book, [call, id, side, qty, price]) {
  let result;
  if (call === "cancel") result = book.cancel(id);
  else {
    // The site's engine throws a plain Error where Lesson 16 asks for ValueError.
    try { result = book.submit(id, side, qty, price).trades.map((t) => [...(side === "BUY" ? [id, t.restingId] : [t.restingId, id]), t.price, t.qty]); }
    catch { result = "ValueError"; }
  }
  const levels = (s) => book.depth(s).map((l) => [l.price, l.qty]), bids = levels("BUY"), asks = levels("SELL");
  return { result, best_bid: bids[0]?.[0] ?? null, best_ask: asks[0]?.[0] ?? null, bids, asks };
}

export function engineCases() {
  return [...SCRIPTED, ...[1, 2, 3, 4, 5].map(traders)].map((c) => {
    const book = createBook();
    return { ...c, want: c.steps.map((step) => answer(book, step)) };
  });
}

// The right book just before step `at` (counting from 0).
export function bookBefore(steps, at) {
  const book = createBook();
  steps.slice(0, at).forEach((step) => answer(book, step));
  return book;
}

export const pythonCall = ([call, id, side, qty, price]) =>
  call === "cancel" ? `cancel("${id}")` : `submit("${id}", "${side}", ${qty}${price === null ? "" : `, ${price}`})`;
