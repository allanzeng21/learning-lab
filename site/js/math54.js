// Math 54 pre-work: MIT 18.06SC sessions joined to Strang's lecture playlist, in Math 54 order.
import { el, link } from "./learning.js";
import { SESSIONS, BLOCKS, REST } from "./math54-data.js";
import { loadMath54, setMath54 } from "./math54-progress.js";

const OCW = "https://ocw.mit.edu/courses/18-06sc-linear-algebra-fall-2011/";
const byId = new Map(SESSIONS.map(s => [s.id, s]));
const CORE = BLOCKS.flatMap(b => b.ids), ORDER = [...CORE, ...REST];
const url = id => "#/math54/" + id;
const resource = name => OCW + "resources/" + name + "/";
const steps = s => [...(s.video ? ["watched"] : []), ...(s.problems ? ["problems"] : [])];
const isDone = (s, saved) => steps(s).every(k => saved[s.id]?.[k]);
const out = (href, text, cls = "btn") => el("a", { href, text: text + " ↗", class: cls, target: "_blank", rel: "noopener noreferrer" });

function status(s, saved) {
  if (isDone(s, saved)) return "Done";
  if (saved[s.id]?.watched) return "Problems left";
  if (saved[s.id]?.problems) return "Lecture left";
  return s.lecture ? "Lecture " + s.lecture : s.video ? "Video" : "Exam";
}
function sessionList(ids, saved) {
  return el("ol", { class: "m54-list" }, ...ids.map(id => {
    const s = byId.get(id), done = isDone(s, saved);
    return el("li", {}, el("a", { href: url(id), class: done ? "done" : "" },
      el("span", { class: "m54-title", text: s.title }), el("span", { class: "m54-status", text: status(s, saved) })));
  }));
}

function overview(main) {
  const saved = loadMath54(), done = CORE.filter(id => isDone(byId.get(id), saved)).length;
  const next = CORE.find(id => !isDone(byId.get(id), saved)) || REST.find(id => !isDone(byId.get(id), saved));
  const blocks = BLOCKS.map(b => el("section", { class: "m54-block" },
    el("div", {}, el("p", { class: "ll-code", text: b.when }), el("h2", { text: b.title }), b.note ? el("p", { class: "muted", text: b.note }) : null),
    sessionList(b.ids, saved)));
  main.replaceChildren(el("div", { class: "ll-page m54" },
    el("header", { class: "ll-hero" }, el("span", { class: "ll-code", text: "MATH 54 PRE-WORK" }), el("h1", { text: "Linear algebra before the semester" }),
      el("p", { text: "MIT 18.06SC with Gilbert Strang, reordered for Math 54. Each session has the lecture, summary, recitation and problems in one place." }),
      el("div", { class: "m54-progress" }, el("progress", { max: String(CORE.length), value: String(done), "aria-label": "Core sessions done" }), el("span", { text: `${done} of ${CORE.length} core sessions done` })),
      el("div", { class: "ll-actions" }, next ? link(url(next), (Object.keys(saved).length ? "Continue: " : "Start: ") + byId.get(next).title, "btn primary") : null,
        out(OCW, "MIT course"), out("https://www.youtube.com/playlist?list=PL49CF3715CB9EF31D", "YouTube playlist"))),
    ...blocks,
    el("section", { class: "m54-block" }, el("div", {}, el("p", { class: "ll-code", text: "Any time" }), el("h2", { text: "The rest of the MIT course" }),
      el("p", { class: "muted", text: "Not needed before class. Do Differential Equations and exp(At) just before Math 54 reaches systems of differential equations." })), sessionList(REST, saved)),
    el("section", { class: "m54-block" }, el("div", {}, el("p", { class: "ll-code", text: "Next" }), el("h2", { text: "More from MIT OpenCourseWare" })),
      el("ul", { class: "m54-more" },
        ...[["18-03sc-differential-equations-fall-2011", "18.03SC Differential Equations", "For the second part of Math 54."],
          ["res-6-012-introduction-to-probability-spring-2018", "RES.6-012 Introduction to Probability", "The next priority for quant."],
          ["18-065-matrix-methods-in-data-analysis-signal-processing-and-machine-learning-spring-2018", "18.065 Matrix Methods in Data Analysis", "Strang's follow-up, after Math 54."]]
          .map(([slug, name, why]) => el("li", {}, out("https://ocw.mit.edu/courses/" + slug + "/", name, ""), el("span", { class: "muted", text: why }))))),
    el("p", { class: "ll-disclaimer", text: "Checkmarks are saved in this browser. Course materials belong to MIT OpenCourseWare and open on its site." })));
}

function session(main, s) {
  const saved = loadMath54(), at = ORDER.indexOf(s.id), block = BLOCKS.find(b => b.ids.includes(s.id));
  const message = el("p", { class: "muted", role: "status" });
  const check = (step, text) => {
    const box = el("input", { type: "checkbox" });
    box.checked = Boolean(saved[s.id]?.[step]);
    box.addEventListener("change", () => { message.textContent = setMath54(s.id, step, box.checked) ? "Saved on this device." : "Could not save in this browser."; });
    return el("label", { class: "ll-check" }, box, text);
  };
  const player = s.video ? el("iframe", { class: "m54-video", allow: "encrypted-media; picture-in-picture; fullscreen", allowfullscreen: "", referrerpolicy: "strict-origin-when-cross-origin" }) : null;
  const tabs = [];
  const show = (id, name) => {
    player.title = name + ": " + s.title; player.src = "https://www.youtube-nocookie.com/embed/" + id;
    for (const t of tabs) t.setAttribute("aria-pressed", String(t.dataset.video === id));
  };
  for (const [id, name] of [[s.video, "Lecture"], [s.recitation, "Recitation"]]) if (id) {
    const b = el("button", { type: "button", class: "btn", text: name, "data-video": id });
    b.addEventListener("click", () => show(id, name)); tabs.push(b);
  }
  if (player) show(s.video, "Lecture");
  const playRecitation = el("button", { type: "button", class: "btn", text: "Show recitation video" });
  playRecitation.addEventListener("click", () => { show(s.recitation, "Recitation"); player.scrollIntoView({ block: "center" }); });
  const step = (title, text, ...children) => el("li", {}, el("h2", { text: title }), text ? el("p", { class: "muted", text }) : null, el("div", { class: "ll-actions" }, ...children));
  const exam = !s.video;
  const near = (id, before) => id ? link(url(id), before ? "← " + byId.get(id).title : byId.get(id).title + " →", "btn ghost") : el("span");
  main.replaceChildren(el("div", { class: "ll-page m54" },
    el("div", { class: "ll-back" }, link("#/math54", "← All sessions", "btn ghost")),
    el("header", { class: "ll-hero" }, el("span", { class: "ll-code", text: [block?.when || "Rest of the course", s.lecture && "Lecture " + s.lecture].filter(Boolean).join(" · ") }), el("h1", { text: s.title })),
    player ? el("div", { class: "m54-player" }, player, el("div", { class: "ll-actions" }, ...tabs, out("https://www.youtube.com/watch?v=" + s.video, "Open lecture on YouTube", "btn ghost"))) : null,
    el("ol", { class: "m54-steps" },
      s.video ? step("Watch the lecture", s.summary ? "Then use the summary to check your notes." : "", s.summary ? out(resource(s.summary), "Summary PDF") : null, check("watched", "Watched")) : null,
      s.recitation ? step("Watch the recitation", "Pause when the problem appears and try it before the solution.", playRecitation) : null,
      s.problems ? step(exam ? "Take the exam" : "Do the problems", exam ? "Time yourself and work without notes. Open the solutions when you finish." : "Write your work out without notes before opening the solutions.",
        out(resource(s.problems), exam ? "Exam PDF" : "Problems PDF"), out(resource(s.solutions), "Solutions PDF"), check("problems", exam ? "Exam done" : "Problems done")) : null),
    message,
    el("div", { class: "ll-actions" }, out(OCW + "pages/" + s.page + "/", "Full session on MIT"), link("#/course/math-54", "My Math 54 notes")),
    el("nav", { class: "m54-near", "aria-label": "Sessions" }, near(ORDER[at - 1], true), near(ORDER[at + 1], false))));
}

export function renderMath54(main, id) {
  const s = byId.get(id);
  document.title = (s ? s.title + " · " : "") + "Math 54 pre-work · Learning Lab";
  if (s) return session(main, s);
  if (id) return location.replace("#/math54");
  overview(main);
}
