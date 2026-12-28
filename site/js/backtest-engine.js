// Backtest sandbox: price series and scoring. No page code, so node can test it.
// Same rules as Lesson 36: a position is held over the next day's return, and every change in
// position costs |change| * cost_bps / 10_000. Returns add up; they do not compound.
export const DAYS = 500, TRAIN_DAYS = 350;
export const DATASETS = {
  trend: "Trending",
  revert: "Mean-reverting",
  noise: "Random walk",
};

// mulberry32: a small seeded generator, so every browser gets the same prices.
export function randomFrom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SEED = 36;
export function makePrices(kind) {
  const random = randomFrom(SEED);
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  let log = 0, drift = 0.003;
  const prices = [100];
  for (let day = 1; day <= DAYS; day++) {
    if (kind === "trend" && random() < 1 / 40) drift = -drift;
    const pull = kind === "trend" ? drift : kind === "revert" ? -0.1 * log : 0;
    log += pull + 0.01 * normal();
    prices.push(Math.round(10000 * Math.exp(log)) / 100);
  }
  return prices;
}

// One row per day in [from, to). positions[i] is held over the move from prices[i] to prices[i + 1].
export function score(prices, positions, costBps, from = 0, to = positions.length) {
  const rows = [];
  let gross = 0, cost = 0, turnover = 0, total = 0, peak = 0, drawdown = 0;
  for (let i = from; i < to; i++) {
    const change = Math.abs(positions[i] - (i ? positions[i - 1] : 0));
    const move = prices[i + 1] / prices[i] - 1;
    const dayGross = positions[i] * move, dayCost = (change * costBps) / 10_000;
    gross += dayGross; cost += dayCost; turnover += change; total += dayGross - dayCost;
    peak = Math.max(peak, total);
    drawdown = Math.max(drawdown, peak - total);
    rows.push({ day: i + 1, close: prices[i + 1], position: positions[i], move, gross: dayGross, cost: dayCost, net: dayGross - dayCost, total });
  }
  const mean = total / rows.length;
  const sd = Math.sqrt(rows.reduce((sum, row) => sum + (row.net - mean) ** 2, 0) / (rows.length - 1));
  return { rows, gross, cost, net: gross - cost, turnover, drawdown, sharpe: sd > 1e-12 ? (mean / sd) * Math.sqrt(252) : 0 };
}
