// Order book: price-time priority matching. No page code, so node can test it.
// Same rules as Lesson 16: best price first, then oldest; trades happen at the resting order's
// price; a limit order's remainder rests; a market order's remainder is dropped.
// Prices are integer ticks (10005 = $100.05).
export const MAX_QTY = 10_000, MAX_PRICE = 1_000_000;

export function createBook() {
  const sides = { BUY: [], SELL: [] }; // live orders, next to trade first
  const better = (side, a, b) => (side === "BUY" ? a > b : a < b);
  const find = (id) => [...sides.BUY, ...sides.SELL].find((o) => o.id === id);
  const best = (side) => sides[side][0]?.price ?? null;

  // price null means a market order. Returns what happened, for the page to explain.
  function submit(id, side, qty, price = null) {
    if (!sides[side]) throw new Error("Choose buy or sell.");
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) throw new Error(`Quantity must be a whole number from 1 to ${MAX_QTY}.`);
    if (price !== null && (!Number.isInteger(price) || price < 1 || price > MAX_PRICE)) throw new Error(`Price must be a whole number of ticks from 1 to ${MAX_PRICE}.`);
    if (find(id)) throw new Error(`Order ${id} is already in the book.`);
    const other = side === "BUY" ? "SELL" : "BUY", queue = sides[other], trades = [], bestBefore = best(other);
    let left = qty;
    while (left && queue.length && (price === null || !better(other, price, queue[0].price))) {
      const resting = queue[0], size = Math.min(left, resting.qty);
      trades.push({ buy: side === "BUY" ? id : resting.id, sell: side === "BUY" ? resting.id : id, price: resting.price, qty: size });
      left -= size;
      resting.qty -= size;
      if (!resting.qty) queue.shift();
    }
    const rested = price === null ? 0 : left;
    if (rested) {
      const own = sides[side], at = own.findIndex((o) => better(side, price, o.price));
      own.splice(at < 0 ? own.length : at, 0, { id, side, price, qty: rested });
    }
    return { id, side, qty, price, trades, filled: qty - left, rested, dropped: left - rested, bestBefore, bestAfter: best(other) };
  }
  function cancel(id) {
    const order = find(id);
    if (!order) return false;
    sides[order.side].splice(sides[order.side].indexOf(order), 1);
    return true;
  }
  // [{ price, qty, orders: [{ id, qty }] }], best price first, oldest order first.
  function depth(side) {
    const levels = [];
    for (const { id, price, qty } of sides[side]) {
      if (levels.at(-1)?.price !== price) levels.push({ price, qty: 0, orders: [] });
      levels.at(-1).qty += qty;
      levels.at(-1).orders.push({ id, qty });
    }
    return levels;
  }
  return { submit, cancel, depth, best };
}

export const averagePrice = (trades) => trades.reduce((sum, t) => sum + t.price * t.qty, 0) / trades.reduce((sum, t) => sum + t.qty, 0);

// Lesson 16's demo book.
export function startingBook() {
  const book = createBook();
  for (const order of [["s1", "SELL", 100, 10010], ["s2", "SELL", 50, 10005], ["s3", "SELL", 70, 10005], ["b1", "BUY", 80, 9995], ["b2", "BUY", 40, 9990]]) book.submit(...order);
  return book;
}

// One simulated order from another trader, as { cancel: id } or submit()'s arguments.
// market.fair is where these traders think the price belongs; it drifts by up to a tick.
export function nextOrder(book, market, random) {
  const pick = (n) => Math.floor(random() * n);
  market.fair += pick(3) - 1;
  const others = ["BUY", "SELL"].flatMap((side) => book.depth(side).flatMap((l) => l.orders)).filter((o) => !market.isMine(o.id));
  const roll = random(), side = random() < 0.5 ? "BUY" : "SELL", qty = 10 * (1 + pick(10));
  if (roll < 0.15 && others.length > 8) return { cancel: others[pick(others.length)].id };
  const id = `t${++market.count}`;
  if (roll < 0.45 && book.depth(side === "BUY" ? "SELL" : "BUY").length > 1) return { order: [id, side, qty, null] };
  const away = 1 + pick(10);
  return { order: [id, side, qty, market.fair + (side === "BUY" ? -away : away)] };
}
