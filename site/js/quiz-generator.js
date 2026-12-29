// Each template produces a fresh Python prompt, independently computed answers, and checks.
export const QUESTION_TYPES = {
  write: "Write Python",
  debug: "Fix a bug",
  predict: "Predict the output",
};

const py = (value) => value === null ? "None" : JSON.stringify(value);
const pyFloat = (value) => Number.isInteger(value) ? `${value}.0` : String(value);
const block = (code) => `\n\n\`\`\`python\n${code}\n\`\`\``;
const row = (values) => values.map(py).join(", ");

const templates = {
  vwap: {
    label: "VWAP and weighted averages",
    make(seed) {
      const [name, records, subject] = [
        ["fill_vwap", "fills", "fills, with `[quantity, price]` in each row"],
        ["average_cost", "purchases", "purchases, with `[units, cost_per_unit]` in each row"],
        ["weighted_score", "scores", "scores, with `[weight, score]` in each row"],
      ][seed % 3];
      const price = 12 + seed % 240 + 0.25 * (seed % 4);
      const qty = 1 + (Math.floor(seed / 240) % 60);
      const data = [[qty, price], [3 * qty, price + 4], [4 * qty, price + 8]];
      const mean = price + 5.5;
      const loop = `    value = 0\n    units = 0\n    for qty, price in ${records}:\n        value += qty * price\n        units += qty`;
      return {
        name, params: records, title: "Weighted average from pairs",
        task: `\`${records}\` is a list of ${subject}. Return the weighted average, or \`None\` for an empty list. All weights are positive.`,
        formatAnswer: (value) => value === null ? "None" : pyFloat(value),
        cases: [[[data], mean], [[[]], null], [[[[3, price + 1]]], price + 1], [[[[5, price], [1, price + 3]]], price + 0.5]],
        opening: "The row with weight 4 should count four times as much as the row with weight 1. Which two totals does that need?",
        answer: `    if not ${records}:\n        return None\n${loop}\n    return value / units`,
        bugNote: seed % 2 === 0
          ? "The bug: the last `return` is inside the loop, so the function stops after the first pair. Move it left, level with `for`."
          : "The bug: `units += 1` counts rows. It should add the weight, `units += qty`.",
        walkthrough: [
          "The empty list is handled first, because dividing by 0 units would crash.",
          "`for qty, price in …` splits each pair into two names.",
          "`value` adds up weight × value, and `units` adds up the weights.",
          `Divide once, after the loop. For the example that gives ${mean}.`,
        ],
        hint: "Unpack each pair, accumulate the weighted value and the total weight separately, then divide once after the loop.",
        bug: seed % 2 === 0
          ? `    if not ${records}:\n        return None\n${loop}\n        return value / units`
          : `    if not ${records}:\n        return None\n${loop.replace("units += qty", "units += 1")}\n    return value / units`,
        code: `${records} = ${py(data)}\nvalue = 0\nunits = 0\nfor qty, price in ${records}:\n    value += qty * price\n    units += qty\nprint(value / units)`,
        options: [mean, price, price + 4, price + 8].map(pyFloat),
        explain: `The weights are in the ratio 1:3:4, so the weighted result is ${mean}. Returning inside the loop would stop after the first pair.`,
      };
    },
  },
  unpack: {
    label: "Nested lists and unpacking",
    make(seed) {
      const offset = 10 + seed % 997;
      const data = [[3, offset], [7, offset + 2], [2, offset + 8]];
      const total = offset * 3 + 10;
      const pick = seed % data.length;
      const [first, second] = data[pick];
      return {
        name: "sum_prices", params: "pairs", title: "Use one field from each pair",
        task: "Each row in `pairs` is `[quantity, price]`. Return the sum of the prices, counting each row once. Return `0` for an empty list.",
        cases: [[[data], total], [[[]], 0], [[[[42, offset + 1]]], offset + 1]],
        opening: "Each row holds two numbers and you need only one of them. Which position is the price in?",
        answer: "    total = 0\n    for qty, price in pairs:\n        total += price\n    return total",
        bugNote: "The bug: the loop calls each row `pair`, so the name `price` doesn't exist. Unpack the row into `qty, price` in the `for` line.",
        walkthrough: [
          "`for qty, price in pairs` splits each row into two names.",
          "`total += price` adds only the price. `qty` isn't used, because each row counts once.",
          `The three prices add up to ${total}.`,
          "An empty list never enters the loop, so the answer stays 0.",
        ],
        hint: "On each iteration, unpack the current pair into `qty, price`. Add the second value to the running total.",
        bug: "    total = 0\n    for pair in pairs:\n        total += price\n    return total",
        code: `pairs = ${py(data)}\nfirst, second = pairs[${pick}]\nprint(first, second)`,
        options: [`${first} ${second}`, data[(pick + 1) % data.length].join(" "), `${second} ${first}`, "ValueError"],
        explain: `\`pairs[${pick}]\` picks one row. The assignment unpacks that row from left to right, so the values are ${first} and ${second}.`,
      };
    },
  },
  loops: {
    label: "Loops and conditionals",
    make(seed) {
      const limit = 10 + seed % 997;
      const below = seed % 4;
      const data = Array.from({ length: 4 }, (_, i) => limit + i - below);
      const total = data.length - below;
      return {
        name: "count_large", params: "sizes, limit", title: "Count qualifying items",
        task: "Return the number of values in `sizes` that are greater than or equal to `limit`. An empty list should give `0`.",
        cases: [[[data, limit], total], [[[], limit], 0], [[[limit - 1], limit], 0], [[[limit], limit], 1]],
        opening: `Does a value of exactly ${limit} count? Read the task again and choose between > and >=.`,
        answer: "    count = 0\n    for size in sizes:\n        if size >= limit:\n            count += 1\n    return count",
        bugNote: "The bug: `size > limit` misses a value that is exactly the limit. Use `>=`.",
        walkthrough: [
          "`count` starts at 0 before the loop. Inside the loop it would reset every time.",
          "`>=` includes the limit itself, which is what \"greater than or equal to\" means.",
          `In the example, ${total} of the 4 values are at least ${limit}.`,
          "`return` sits level with `for`, so it runs once, after every value has been checked.",
        ],
        hint: "Start the counter before the loop, increase it only when `size >= limit`, and return it after the loop.",
        bug: "    count = 0\n    for size in sizes:\n        if size > limit:\n            count += 1\n    return count",
        code: `count = 0\nfor size in ${py(data)}:\n    if size >= ${limit}:\n        count += 1\nprint(count)`,
        options: [String(total), ...[1, 2, 3, 4].filter((n) => n !== total).map(String)],
        explain: `${total} of the four values meet the limit. The comparison includes the boundary value ${limit}.`,
      };
    },
  },
  strings: {
    label: "Strings and indexing",
    make(seed) {
      const symbol = `q${seed % 997}`;
      const orders = [`  ${symbol}:BUY`, " nq :SELL", " xlk:BUY "];
      const symbols = [symbol.toUpperCase(), "NQ", "XLK"];
      return {
        name: "extract_symbols", params: "orders", title: "Clean symbols in order strings",
        task: "Each string in `orders` contains a symbol, a colon, and a side. Return a list of symbols in input order, stripped of surrounding whitespace and uppercased.",
        cases: [[[orders], symbols], [[[]], []], [[[" zt :SELL"]], ["ZT"]]],
        opening: "Everything before the colon is the symbol. What does the string become if you split it at the colon?",
        answer: "    out = []\n    for order in orders:\n        out.append(order.split(':')[0].strip().upper())\n    return out",
        bugNote: "The bug: `[1]` takes the part after the colon, which is the side. The symbol is at `[0]`.",
        walkthrough: [
          `\`"  ${symbol}:BUY".split(":")\` gives two pieces: the symbol with its spaces, and \`"BUY"\`.`,
          "`[0]` picks the first piece.",
          `\`.strip()\` removes the spaces and \`.upper()\` gives \`"${symbols[0]}"\`.`,
          "Each cleaned symbol is appended, so the order stays the same.",
        ],
        hint: "Use `.split(':')[0]` to get the symbol, then `.strip().upper()`. Append one cleaned symbol per order.",
        bug: "    out = []\n    for order in orders:\n        out.append(order.split(':')[1].strip().upper())\n    return out",
        code: `order = ${py(orders[0])}\nprint(order.split(":")[0].strip().upper())`,
        options: [symbols[0], "BUY", symbol, `  ${symbols[0]}`],
        explain: "Splitting at the colon puts the symbol at index 0. `strip()` removes the leading spaces and `upper()` capitalizes the symbol.",
      };
    },
  },
  dict: {
    label: "Dictionaries and grouped totals",
    make(seed) {
      const qty = 1 + seed % 997;
      const fills = [["ES", qty], ["NQ", qty + 1], ["ES", qty + 3]];
      const total = 2 * qty + 3;
      return {
        name: "totals_by_symbol", params: "fills", title: "Group quantities by symbol",
        task: "Each fill is `[symbol, quantity]`. Return a dictionary that maps each symbol to its total quantity. Return an empty dictionary for an empty list.",
        cases: [[[fills], { ES: total, NQ: qty + 1 }], [[[]], {}], [[[["CL", 2], ["CL", 4]]], { CL: 6 }]],
        opening: "ES appears twice. What should happen to its first quantity when the second one arrives?",
        answer: "    totals = {}\n    for symbol, qty in fills:\n        totals[symbol] = totals.get(symbol, 0) + qty\n    return totals",
        bugNote: "The bug: `totals[symbol] = qty` replaces the old total. Add to it instead.",
        walkthrough: [
          "`totals` starts empty, and each symbol gets a key the first time it appears.",
          "`totals.get(symbol, 0)` is the total so far, or 0 for a new symbol.",
          `ES gets ${qty} and then ${qty + 3} more, which makes ${total}.`,
          "`totals[symbol] += qty` would crash with `KeyError` on a new symbol.",
        ],
        hint: "`totals.get(symbol, 0)` returns the running total, or zero the first time you see that symbol.",
        bug: "    totals = {}\n    for symbol, qty in fills:\n        totals[symbol] = qty\n    return totals",
        code: `totals = {}\nfor symbol, qty in ${py(fills)}:\n    totals[symbol] = totals.get(symbol, 0) + qty\nprint(totals["ES"])`,
        options: [total, qty, qty + 3, total + qty + 1].map(String),
        explain: `Only the two ES quantities count. The first sets the total to ${qty}, and the second adds ${qty + 3}.`,
      };
    },
  },
};

export const QUIZ_TOPICS = Object.fromEntries(Object.entries(templates).map(([key, topic]) => [key, topic.label]));

export function similarTopics(id, title, lessonKey) {
  if (id === "l04-vwap-fills" || /vwap|weighted average/i.test(title)) return ["vwap", "unpack"];
  if (/unpack|nested list|list of (pairs|records)/i.test(title)) return ["unpack"];
  if (/dict|group.*(totals|sum)|frequency/i.test(title)) return ["dict"];
  if (lessonKey === "02" || /\b(loop|conditional|if|for loop|while)\b/i.test(title)) return ["loops"];
  if (/ticker|symbol|format|slice|index|string/i.test(title)) return ["strings"];
  if (lessonKey === "04") return ["strings", "unpack"];
  if (lessonKey === "05a") return ["dict"];
  return [];
}

function questionFor(topic, type, seed) {
  const exercise = templates[topic].make(seed);
  if (type === "predict") {
    return { topic, type, code: exercise.code, options: exercise.options, explain: exercise.explain };
  }
  const tests = exercise.cases.map(([args, answer], i) => ({
    call: `${exercise.name}(${row(args)})`, expected: (exercise.formatAnswer || py)(answer), hide_expected: i > 0,
  }));
  const header = `def ${exercise.name}(${exercise.params}):\n`;
  const starter = type === "debug" ? header + exercise.bug + "\n" : header + "    ...\n";
  const spec = `${type === "debug" ? "Fix the starter code so it meets this specification. " : ""}${exercise.task}${block(`${tests[0].call}  # ${tests[0].expected}`)}`;
  const help = {
    hints: [exercise.opening],
    answer: header + exercise.answer + "\n",
    walkthrough: type === "debug" ? [exercise.bugNote, ...exercise.walkthrough] : exercise.walkthrough,
  };
  return { topic, type, problem: { id: `generated-${topic}-${type}-${seed}`, title: exercise.title, spec, starter, tests, hint: exercise.hint, help } };
}

function shuffled(items, random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateQuiz(topics, types, count, random = Math.random) {
  if (!topics.length || !types.length) return [];
  const topicOrder = shuffled(topics, random);
  const typeOrder = shuffled(types, random);
  const start = 1 + Math.floor(random() * 1000000);
  return Array.from({ length: count }, (_, i) => {
    const topic = topicOrder[i % topicOrder.length];
    const type = typeOrder[(i % topicOrder.length + Math.floor(i / topicOrder.length)) % typeOrder.length];
    const question = questionFor(topic, type, start + i);
    if (type === "predict") {
      question.options = shuffled(question.options.map((text, j) => ({ text, correct: j === 0 })), random);
    }
    return question;
  });
}
