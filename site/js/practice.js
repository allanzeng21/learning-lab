// The Practice page: one button that builds a short mixed set, with every other mode below it.
import { progress, today, INTERVALS } from "./progress.js";
import { loadCatalog, lessonLabel } from "./catalog.js";
import { problemCard } from "./lesson.js";
import { playQuiz, predictCard } from "./generated-quiz.js";
import { recallPool, recallStats } from "./recall.js";
import { pySidebar } from "./py-sidebar.js";

const SET_MINUTES = 10;
// Rough minutes per item. A review is a problem you have already solved once.
const MINUTES = { review: 1.5, problem: 2.5, question: 0.5, recall: 0.5 };
const REASONS = { due: "Due review", missed: "You missed this", fresh: "New question" };

// Everything the learner could practice now, in set order: due, missed, fresh.
export function collectPractice(catalog, reached, cards) {
  const now = today();
  const practice = catalog.rows.flatMap((row) => row.problems.filter((p) => (p.section || "practice") === "practice").map((problem) => ({ id: problem.id, problem, row })));
  const byId = new Map(practice.map((x) => [x.id, x]));
  const dueDate = (id) => progress.reviewOf(id).due;
  const due = progress.dueReviews(practice.filter((x) => progress.isPassed(x.id)).map((x) => x.id))
    .sort((a, b) => dueDate(a).localeCompare(dueDate(b)))
    .map((id) => ({ ...byId.get(id), kind: "review", reason: "due" }));
  const dueCards = cards.filter((c) => progress.recallOf(c.id)?.due <= now)
    .map((card) => ({ id: card.id, card, kind: "recall", reason: progress.recallOf(card.id).rating === "again" ? "missed" : "due" }));

  const isDue = new Set(due.map((x) => x.id));
  const missed = [
    ...progress.mistakes().filter((id) => catalog.quizById.has(id)).map((id) => {
      const { question, lesson, key } = catalog.quizById.get(id);
      return { id, question, row: { lesson, key }, kind: "question", reason: "missed" };
    }),
    ...dueCards.filter((x) => x.reason === "missed"),
    ...practice.filter((x) => progress.codingOf(x.id)?.lastPassed === false && !isDue.has(x.id)).map((x) => ({ ...x, kind: "problem", reason: "missed" })),
  ];

  // The lesson being studied comes first. One coding problem follows every three questions.
  const rows = reached.map((key) => catalog.rows.find((r) => r.key === key)).filter(Boolean).reverse();
  const questions = rows.flatMap((row) => row.questions.filter((q) => !progress.quizStat(q.id) && !progress.isMistake(q.id))
    .map((question) => ({ id: question.id, question, row, kind: "question", reason: "fresh" })));
  const problems = rows.flatMap((row) => practice.filter((x) => x.row === row && !progress.isPassed(x.id) && !progress.codingOf(x.id))
    .map((x) => ({ ...x, kind: "problem", reason: "fresh" })));
  const fresh = [];
  while (questions.length || problems.length) fresh.push(...questions.splice(0, 3), ...problems.splice(0, 1));

  return [...due, ...dueCards.filter((x) => x.reason === "due"), ...missed, ...fresh];
}

// Fill the time in order. An item that no longer fits is passed over for a shorter one.
export function buildSet(items, limit = SET_MINUTES) {
  let minutes = 0;
  const set = items.filter((x) => {
    if (minutes + MINUTES[x.kind] > limit) return false;
    minutes += MINUTES[x.kind];
    return true;
  });
  return { set, minutes: Math.ceil(minutes) };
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
function shuffled(xs) {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- the cards of a set: each saves to the same place as its own mode ----------
function questionItem({ question: q, reason }) {
  return (solved) => {
    const options = shuffled(q.options.map((text, i) => ({ text, correct: i === q.answer })));
    const card = predictCard({ ...q, options }, (ok) => {
      progress.recordAnswer(q.id, ok, { clearMistake: reason === "missed" });
      solved(ok);
    });
    const flag = button("", () => { progress.toggleFlag(q.id); sync(); }, "chip-btn");
    flag.dataset.flag = "";
    const sync = () => {
      const on = progress.isFlagged(q.id);
      flag.textContent = on ? "⚑ Saved" : "⚐ Save question";
      flag.classList.toggle("on", on);
      flag.setAttribute("aria-pressed", String(on));
    };
    sync();
    card.prepend(h("div", { class: "qtags" }, flag));
    return card;
  };
}
function problemItem({ problem, row, kind, reason }) {
  return (solved, missed) => {
    if (kind === "problem") {
      // New problems share the lesson's draft. A retry starts clean and leaves the draft alone.
      const retry = reason === "missed";
      return problemCard(problem, 1, "practice", { nn: row.key, concept: { title: row.lesson.title } }, { review: retry, track: retry, label: problem.title, onFirstCheck: (ok) => { if (retry) progress.recordReview(problem.id, ok); if (!ok) missed(); }, onPass: () => solved(true) });
    }
    const result = h("p", { class: "review-result", role: "status" });
    result.hidden = true;
    const card = problemCard(problem, 1, "practice", { concept: { title: row.lesson.title } }, {
      review: true, track: true, label: problem.title,
      onFirstCheck(ok) {
        const r = progress.recordReview(problem.id, ok);
        result.hidden = false;
        result.classList.add(ok ? "ok" : "again");
        result.textContent = !r ? "Solved, but you already checked this one a short while ago, so its schedule stays the same." : ok ? `First try. Next review in ${INTERVALS[r.level]} days.` : "Not on the first try, so it comes back tomorrow.";
        if (!ok) missed();
      },
      onPass: () => solved(true),
    });
    card.append(result);
    return card;
  };
}
function recallItem({ card }) {
  return (solved) => {
    const feedback = h("div", { class: "feedback" });
    feedback.hidden = true;
    const reveal = button("Reveal answer", () => {
      reveal.disabled = true;
      feedback.hidden = false;
      grades[2].focus({ preventScroll: true });
    });
    const grades = [["again", "Couldn't recall"], ["partial", "Partly recalled"], ["good", "Recalled without help"]].map(([rating, label]) =>
      button(label, () => {
        grades.forEach((b) => (b.disabled = true));
        progress.recordRecall(card.id, rating);
        solved(rating === "good");
      }));
    feedback.append(h("pre", { class: "recall-answer", text: card.answer }), h("div", { class: "bar" }, ...grades));
    return h("article", { class: "qcard" }, h("h3", { class: "qprompt", text: card.prompt }),
      h("textarea", { class: "ref-input recall-draft", rows: "3", placeholder: "Sketch your answer first (optional)", "aria-label": "Your answer" }),
      h("div", { class: "bar" }, reveal), feedback);
  };
}
function toQuizItem(x) {
  const from = x.row ? `Lesson ${lessonLabel(x.row.lesson)} · ${x.row.lesson.title}` : `Recall · ${x.card.topic}`;
  return { tag: `${REASONS[x.reason]} · ${from}`, render: (x.card ? recallItem : x.question ? questionItem : problemItem)(x) };
}

// ---------- the page ----------
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export async function renderPracticeHub(main, base, index, { reached, nextKey, isCurrent }) {
  pySidebar.setContext(null);
  main.replaceChildren(h("p", { class: "muted loading", text: "Loading practice…" }));
  const catalog = await loadCatalog(base, index);
  if (!isCurrent()) return;

  function draw() {
    const items = collectPractice(catalog, reached(), recallPool("all"));
    const { set, minutes } = buildSet(items);
    const count = (list, reason) => list.filter((x) => x.reason === reason).length;
    const parts = [[count(set, "due"), "due review"], [count(set, "missed"), "missed item"], [count(set, "fresh"), "new question"]].filter(([n]) => n).map(([n, word]) => plural(n, word));
    const start = button("Start Practice", () => run(set), "btn primary btn-lg");
    const hero = h("section", { class: "practice-start", "aria-label": "Practice set" },
      h("div", {},
        h("h1", { text: "Practice" }),
        h("p", { class: "practice-mix", text: set.length ? parts.join(", ") : "You're caught up" }),
        h("p", { class: "muted", text: set.length ? `About ${minutes} ${minutes === 1 ? "minute" : "minutes"}. Your answers save as you go, so you can stop at any point.` : "Finish your next lesson to unlock new questions." })),
      set.length ? start : h("a", { class: "btn primary btn-lg", href: nextKey ? `#/lesson/${nextKey}` : "#/quant", text: "Go to your next lesson" }));

    const recall = recallStats("focus", nextKey);
    const saved = Object.keys(progress.get().flags).length;
    const choice = (href, title, text, n) => h("li", {}, h("a", { href }, h("strong", { text: title }), n ? h("span", { class: "choice-count", text: n }) : null, h("span", { class: "muted", text })));
    const due = items.filter((x) => x.kind === "review").length;
    main.replaceChildren(h("div", { class: "practice-page" }, hero,
      h("section", { "aria-labelledby": "choices-h" },
        h("h2", { id: "choices-h", text: "Or choose one kind" }),
        h("ul", { class: "practice-choices" },
          choice("#/review", "Review", "Problems you solved before, spaced out", due && `${due} due`),
          choice("#/mistakes", "Mistake log", "Questions you got wrong, until you get them right", progress.mistakes().length),
          choice("#/recall", "Recall", "Write syntax from memory, then check", recall.due && `${recall.due} due`),
          choice("#/coach", "Coding coach", "Failed exercises first, then NumPy and pandas"),
          choice("#/backtest", "Backtest sandbox", "Write a trading rule and test it on simulated prices"),
          choice("#/orderbook", "Order book", "Send orders and predict which ones trade"),
          choice("#/practice/questions", "Question rounds", "Pick lessons, question type and length"),
          choice("#/quiz", "Build a quiz", "Fresh questions on the topics you choose"),
          choice("#/bank", "All questions", "Search every question and answer"),
          choice("#/saved", "Saved questions", "The ones you flagged to come back to", saved)))));
  }

  function run(set) {
    const stage = h("section", { class: "quiz-stage generated-stage practice-stage", "aria-label": "Practice set" });
    const back = () => { draw(); main.scrollTop = 0; window.scrollTo(0, 0); main.querySelector(".practice-start .btn").focus({ preventScroll: true }); };
    main.replaceChildren(h("div", { class: "practice-page" }, h("div", { class: "practice-bar" }, button("End set", back, "btn ghost")), stage));
    playQuiz(stage, set.map(toQuizItem), { title: "Set complete", action: button("Back to Practice", back, "btn primary") });
  }
  draw();
}
