// Order book: matching and simulated traders. No page code, so node can test it.
// Same rules as Lesson 16: integer ticks, best price first, then earliest arrival, trades at the
// resting order's price. A limit order's remainder rests; a market order's remainder is dropped.
// Arrays instead of Lesson 16's heaps: this book holds a few dozen orders, and it reads more plainly.
const other = (side) => (side === "BUY" ? "SELL" : "BUY");

export function createBook() {
  const live = new Map(); // id -> resting order, in arrival order
  // Best price first. Orders inside a level keep arrival order, because `live` does.
  function depth(side) {
    const levels = new Map();
    for (const o of live.values()) {
      if (o.side !== side) continue;
      if (!levels.has(o.price)) levels.set(o.price, { price: o.price, qty: 0, orders: [] });
      const level = levels.get(o.price);
      level.qty += o.qty;
      level.orders.push({ ...o });
    }
    return [...levels.values()].sort((a, b) => (side === "BUY" ? b.price - a.price : a.price - b.price));
  }
  return {
    depth,
    get: (id) => (live.has(id) ? { ...live.get(id) } : null),
    orders: () => [...live.values()].map((o) => ({ ...o })),
    // price null = market order. Returns what happened to the incoming order.
    submit(id, side, qty, price = null) {
      if (side !== "BUY" && side !== "SELL") throw new Error("Side must be BUY or SELL.");
      if (!Number.isInteger(qty) || qty <= 0) throw new Error("Quantity must be a whole number above 0.");
      if (price !== null && (!Number.isInteger(price) || price <= 0)) throw new Error("Price must be a whole number of ticks above 0.");
      if (live.has(id)) throw new Error(`Order ${id} is already in the book.`);
      const trades = [];
      let left = qty;
      for (const level of depth(other(side))) {
        if (!left || (price !== null && (side === "BUY" ? level.price > price : level.price < price))) break;
        for (const { id: restingId } of level.orders) {
          if (!left) break;
          const resting = live.get(restingId), n = Math.min(left, resting.qty);
          left -= n;
          resting.qty -= n;
          if (!resting.qty) live.delete(restingId);
          trades.push({ restingId, price: level.price, qty: n, restingLeft: resting.qty });
        }
      }
      if (left && price !== null) live.set(id, { id, side, price, qty: left, size: qty });
      return { id, side, qty, price, trades, filled: qty - left, rested: price === null ? 0 : left, dropped: price === null ? left : 0 };
    },
    cancel(id) {
      return live.delete(id);
    },
    // Quantity that trades before this order at its own price.
    ahead(id) {
      const mine = live.get(id);
      if (!mine) return null;
      let n = 0;
      for (const o of live.values()) {
        if (o.id === id) return n;
        if (o.side === mine.side && o.price === mine.price) n += o.qty;
      }
    },
    // Spread, mid and Lesson 25's microprice in ticks, or null when a side is empty.
    top() {
      const [bid] = depth("BUY"), [ask] = depth("SELL");
      if (!bid || !ask) return null;
      return { spread: ask.price - bid.price, mid: (bid.price + ask.price) / 2, micro: (bid.price * ask.qty + ask.price * bid.qty) / (bid.qty + ask.qty) };
    },
  };
}

export const OPENING = [
  ["S1", "SELL", 100, 10010], ["S2", "SELL", 50, 10005], ["B1", "BUY", 80, 9995], ["S3", "SELL", 70, 10005],
  ["B2", "BUY", 40, 9990], ["B3", "BUY", 30, 9995], ["S4", "SELL", 60, 10015], ["B4", "BUY", 90, 9985],
];

// mulberry32, as in the backtest sandbox: the same seed gives the same traders in every browser.
export function randomFrom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// What another trader does next: {cancel: id} or {side, qty, price}. Never touches the learner's orders (Y...).
export function nextAction(book, random) {
  const pick = (n) => Math.floor(random() * n), qty = () => 10 * (1 + pick(12));
  const bids = book.depth("BUY"), asks = book.depth("SELL");
  const near = bids[0]?.price ?? asks[0]?.price ?? 10000;
  // Refill a thin side first, so there is always something to trade against.
  if (bids.length < 2) return { side: "BUY", qty: qty(), price: Math.max(1, (asks[0]?.price ?? near) - 5 * (1 + pick(3))) };
  if (asks.length < 2) return { side: "SELL", qty: qty(), price: near + 5 * (1 + pick(3)) };
  const others = book.orders().filter((o) => !o.id.startsWith("Y"));
  if (others.length > 6 && random() < (others.length > 16 ? 0.5 : 0.12)) return { cancel: others[pick(others.length)].id };
  const side = random() < 0.5 ? "BUY" : "SELL", kind = random(), up = side === "BUY" ? 1 : -1;
  if (kind < 0.35) return { side, qty: qty() + 20, price: null };
  const own = (side === "BUY" ? bids : asks)[0].price, far = (side === "BUY" ? asks : bids)[0].price;
  if (kind < 0.65) return { side, qty: qty() + 20, price: Math.max(1, far + up * 5 * pick(2)) }; // reaches the other side
  const quiet = own + up * 5 * (1 - pick(4)); // joins, improves or sits behind the best price
  return { side, qty: qty(), price: Math.max(1, (far - quiet) * up > 0 ? quiet : own) };
}
