import { loadCatalog, lessonLabel } from "./catalog.js";
import { problemCard, renderMarkdown } from "./lesson.js";
import { progress } from "./progress.js";
import { generateQuiz, QUESTION_TYPES, QUIZ_TOPICS, similarTopics } from "./quiz-generator.js";

const similarLink = (id) => `#/quiz/${id}`;

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") node.className = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function button(label, action, className = "btn") {
  const node = h("button", { type: "button", class: className }, label);
  node.addEventListener("click", action);
  return node;
}

function choices(label, name, items, selected) {
  return h("fieldset", { class: "generated-choices" }, h("legend", {}, label),
    ...Object.entries(items).map(([value, title]) => {
      const check = h("input", { type: "checkbox", name, value });
      check.checked = selected.includes(value);
      return h("label", {}, check, title);
    }));
}

const checked = (form, name) => new FormData(form).getAll(name);

function savedQuestions(container, catalog, sourceId, onSimilar) {
  const entries = Object.keys(progress.get().flags)
    .map((id) => ({ ...(catalog.byId.get(id) || catalog.quizById.get(id)), id }))
    .filter((entry) => entry.lesson);
  container.replaceChildren(h("h2", {}, "Saved questions"));
  if (!entries.length) {
    container.append(h("p", { class: "muted" }, "Save a question in a lesson or flag one in Practice to revisit it here."));
    return;
  }
  const list = h("ul", {});
  function draw() {
    list.replaceChildren(...entries.filter((entry) => progress.isFlagged(entry.id)).map((entry) => {
      const { id, problem, question, lesson, key } = entry;
      const title = problem?.title || question.prompt;
      const similar = h("a", { class: "btn", href: similarLink(id) }, "Practice similar");
      if (sourceId === id) similar.addEventListener("click", (event) => {
        event.preventDefault();
        onSimilar();
      });
      const remove = button("Remove", () => {
        progress.toggleFlag(id);
        draw();
        (list.querySelector("a") || container.querySelector("h2")).focus();
      }, "btn ghost");
      remove.setAttribute("aria-label", `Remove saved question: ${title}`);
      return h("li", {}, h("strong", {}, title), h("a", { href: `#/lesson/${key}` }, `Lesson ${lessonLabel(lesson)} · ${lesson.title}`),
        h("div", { class: "bar" }, similar, remove));
    }));
    if (!list.children.length) list.append(h("li", { class: "muted" }, "No saved questions."));
  }
  container.querySelector("h2").tabIndex = -1;
  draw();
  container.append(list);
}

export async function renderGeneratedQuiz(main, base, index, { sourceId, isCurrent }) {
  const heading = h("h1", {}, "Quiz");
  const isVwap = sourceId === "l04-vwap-fills";
  const topics = choices("Topics", "topic", QUIZ_TOPICS, isVwap ? ["vwap", "unpack"] : []);
  const types = choices("Question types", "type", QUESTION_TYPES, isVwap ? ["write", "debug"] : Object.keys(QUESTION_TYPES));
  const count = h("select", { class: "field", name: "count" }, ...[3, 5, 10].map((n) => h("option", { value: n }, `${n} questions`)));
  count.value = "5";
  const sourceInfo = h("p", { class: "muted", role: "status" });
  const message = h("p", { class: "muted", role: "status" });
  message.hidden = true;
  const form = h("form", { class: "quiz-settings generated-settings", "aria-label": "Build a quiz" },
    h("h2", {}, "Build a quiz"), topics, types, h("label", { class: "setting" }, "Length", count),
    h("button", { type: "submit", class: "btn primary" }, "Generate quiz"), message,
    h("a", { class: "btn ghost", href: "#/practice/questions" }, "Practice from the question bank"));
  const stage = h("section", { class: "quiz-stage generated-stage", "aria-label": "Quiz questions" });
  const saved = h("section", { class: "quiz-ready generated-saved", "aria-label": "Saved questions" }, h("h2", {}, "Saved questions"));
  const idle = () => stage.replaceChildren(h("div", { class: "quiz-ready" }, h("h2", {}, "Ready to practice"),
    h("p", { class: "muted" }, "Choose topics and question types to get a fresh set of questions.")));
  const start = (items) => {
    message.hidden = true;
    playQuiz(stage, items, { action: button("Change quiz settings", () => form.querySelector("input").focus()) });
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const selectedTopics = checked(form, "topic");
    const selectedTypes = checked(form, "type");
    if (!selectedTopics.length || !selectedTypes.length) {
      message.textContent = "Choose at least one topic and one question type.";
      message.hidden = false;
      (selectedTopics.length ? types : topics).querySelector("input").focus();
      return;
    }
    start(generateQuiz(selectedTopics, selectedTypes, Number(count.value)));
  });
  idle();
  main.replaceChildren(h("div", { class: "generated-page" }, heading, sourceInfo,
    h("div", { class: "quiz-page" }, form, stage), saved));

  const catalog = await loadCatalog(base, index);
  if (!isCurrent()) return;
  let practiceSource = () => form.querySelector("input").focus();
  if (sourceId) {
    const source = catalog.byId.get(sourceId) || catalog.quizById.get(sourceId);
    if (source) {
      const title = source.problem?.title || source.question.prompt;
      sourceInfo.replaceChildren("Practicing skills from ", h("a", { href: `#/lesson/${source.key}` }, title));
      const matches = similarTopics(sourceId, title, source.key);
      if (matches.length) {
        if (!isVwap) for (const check of topics.querySelectorAll("input")) check.checked = matches.includes(check.value);
        practiceSource = () => form.requestSubmit();
      } else {
        const row = catalog.rows.find((entry) => entry.key === source.key);
        const items = source.problem
          ? row.problems.filter((p) => p.id !== sourceId).slice(0, 3)
            .map((problem) => ({ type: "write", problem, lesson: source.key }))
          : row.questions.filter((q) => q.id !== sourceId).slice(0, 3)
            .map(({ prompt, code, options, answer, explain }) => ({ lesson: source.key, prompt, code, explain,
              options: options.map((text, i) => ({ text, correct: i === answer })) }));
        if (items.length) {
          practiceSource = () => start(items);
          stage.append(h("div", { class: "quiz-ready" }, h("h2", {}, "More practice from this lesson"),
            button("Start related practice", practiceSource)));
        } else {
          sourceInfo.append(". You can review this lesson in ", h("a", { href: "#/practice/questions" }, "question rounds"), ".");
        }
      }
    } else {
      sourceInfo.textContent = "That saved question is unavailable. You can still build a quiz below.";
    }
  }
  savedQuestions(saved, catalog, sourceId, practiceSource);
}

export async function renderSaved(main, base, index, { isCurrent }) {
  const catalog = await loadCatalog(base, index);
  if (!isCurrent()) return;
  const saved = h("section", { class: "quiz-ready generated-saved", "aria-label": "Saved questions" });
  savedQuestions(saved, catalog);
  main.replaceChildren(h("div", { class: "practice-page" }, saved));
}

// items: generated questions, or { tag, render(solved, missed) } for a card built elsewhere.
export function playQuiz(stage, items, { title = "Quiz complete", action }) {
  const results = [];
  // 1–5 or A–E answers, F saves the question. Enter works because Next takes focus.
  const onKey = (e) => {
    if (!stage.isConnected) return document.removeEventListener("keydown", onKey);
    if (e.target.closest("input, textarea, select, .cm-editor") || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toUpperCase();
    if (k === "F") return stage.querySelector("[data-flag]")?.click();
    const pos = k.length === 1 ? Math.max("12345".indexOf(k), "ABCDE".indexOf(k)) : -1;
    if (pos >= 0) stage.querySelectorAll(".option")[pos]?.click();
  };
  document.addEventListener("keydown", onKey);
  function show() {
    const at = results.length;
    if (at === items.length) {
      const correct = results.filter((result) => result === true).length;
      const skipped = results.filter((result) => result === null).length;
      const heading = h("h2", { tabindex: "-1" }, title);
      stage.replaceChildren(h("div", { class: "qsummary" }, heading,
        h("p", {}, `${correct} of ${items.length} correct${skipped ? ` · ${skipped} skipped` : ""}`),
        action));
      heading.focus();
      return;
    }
    const item = items[at];
    const questionHeading = h("h2", { tabindex: "-1" }, `Question ${at + 1} of ${items.length}`);
    const next = button(at === items.length - 1 ? "Finish" : "Next question", () => advance(currentResult), "btn primary");
    const skip = button("Skip question", () => advance(currentResult), "btn ghost");
    let currentResult = null; // null: skipped, false: tried and not solved
    next.hidden = true;
    function advance(result) {
      if (results.length !== at) return;
      results.push(result);
      show();
    }
    function solved(ok) {
      if (!next.isConnected) return;
      currentResult = ok;
      next.hidden = false;
      skip.hidden = true;
      if (question.matches(".qcard")) next.focus({ preventScroll: true });
    }
    function missed() {
      currentResult = false;
      skip.textContent = "Move on";
    }
    const question = item.render ? item.render(solved, missed) : item.problem
      ? problemCard(item.problem, at + 1, "practice", { nn: item.lesson }, {
        label: item.problem.title, review: true, noMarkPassed: true, onPass: () => solved(true),
      })
      : predictCard(item, solved);
    const tag = item.tag || [QUIZ_TOPICS[item.topic], QUESTION_TYPES[item.type]].filter(Boolean).join(" · ");
    stage.replaceChildren(questionHeading, h("p", { class: "muted generated-type" }, tag || "Related lesson question"), question,
      h("div", { class: "qfoot" }, skip, next));
    questionHeading.focus();
  }
  show();
}

export function predictCard(question, onAnswer) {
  const feedback = h("div", { class: "feedback", role: "status" });
  feedback.hidden = true;
  const buttons = question.options.map((option, i) => button("", () => {
    buttons.forEach((node, j) => {
      node.disabled = true;
      node.classList.toggle("right", question.options[j].correct);
      node.classList.toggle("wrong", i === j && !option.correct);
    });
    feedback.hidden = false;
    feedback.classList.add(option.correct ? "ok" : "bad");
    feedback.append(h("p", { class: "fb-head" }, option.correct ? "Correct" : "Incorrect"), renderMarkdown(question.explain));
    onAnswer(option.correct);
  }, "option"));
  buttons.forEach((node, i) => {
    const { text } = question.options[i];
    const content = question.prompt ? renderMarkdown(text).querySelector("p")?.childNodes : null;
    node.append(h("span", { class: "letter", "aria-hidden": "true" }, "ABCDE"[i]),
      content ? h("span", { class: "md-inline" }, ...content) : h("code", {}, text));
  });
  const prompt = h("h3", { class: "qprompt" }, question.prompt || "What does this code print?");
  if (question.prompt) {
    const content = renderMarkdown(question.prompt).querySelector("p");
    if (content) prompt.replaceChildren(...content.childNodes);
  }
  return h("article", { class: "qcard" }, prompt,
    ...(question.code ? [renderMarkdown(`\`\`\`python\n${question.code}\n\`\`\``)] : []),
    h("div", { class: "options", role: "group", "aria-label": "Answer options" }, ...buttons), feedback);
}
