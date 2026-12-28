// What the saved Checks show about each practice problem, and what to work on next.
// "Complete" is a button the learner presses. Mastery is only ever read from evidence:
//   new       never passed
//   retry     the last Check failed
//   assisted  passed, but with a hint or after a failed Check
//   passed    passed on the first Check without a hint, or before this evidence was kept
//   shown     solved again on a later day: starter code, first Check, no hint (review level 1+)
// A browser can't see outside help, so "shown" is evidence and not proof.
import { progress, today } from "./progress.js";

// Lessons each lesson builds on directly. Every entry comes earlier in the study path (UNITS in app.js).
export const PREREQS = {
  "01": [], "02": ["01"], "03": ["02"],
  "04": ["03"], "04a": ["04"], "04c": ["04", "04a"], "05": ["04"], "05a": ["04a", "05"], "05b": ["05", "05a"], "04b": ["04", "05"], "06a": ["04c", "05b"],
  "21": ["04"], "22": ["21"],
  "17": ["04a", "06a"], "17a": ["06a", "17"], "19": ["05a", "17"], "19a": ["05b", "19"], "20": ["19", "19a"], "20a": ["20"], "36": ["17a", "20a"],
  "06": ["03", "05"], "07": ["03", "04a"], "08": ["03", "05"], "08a": ["05a", "08"], "09": ["06", "08"], "10": ["04", "05"], "11": ["05", "10"], "12": ["04", "10"], "13": ["11", "12"], "15": ["07", "08"], "16": ["11", "13", "15"],
  "25": ["16"], "26": ["21", "25"], "27": ["21", "26"], "33": ["08", "15", "16"], "34": ["26", "33"], "35": ["27", "34"],
  "14": ["11"], "31": ["20"], "29": ["21"], "30": ["22", "29"], "28": ["21", "22"], "32": ["26", "27", "31"], "39": ["30", "31"],
  "18": ["17"], "37": ["18", "36"], "38": ["36", "37"],
};
export const STUCK_AFTER = 3; // failed Checks in a row before earlier lessons are suggested

export const practiceOf = (row) => row.problems.filter((p) => (p.section || "practice") === "practice");
const isDue = (id) => (progress.reviewOf(id)?.due || "9999") <= today();

export function problemState(id) {
  const coding = progress.codingOf(id);
  if (coding && !coding.lastPassed) return "retry";
  if (!progress.isPassed(id)) return "new";
  if (progress.reviewOf(id).level >= 1) return "shown";
  return progress.wasHelped(id) ? "assisted" : "passed";
}
export function lessonEvidence(problems) {
  const states = problems.map((p) => problemState(p.id));
  return { total: problems.length, passed: problems.filter((p) => progress.isPassed(p.id)).length, shown: states.filter((s) => s === "shown").length };
}
export const isStuck = (id) => problemState(id) === "retry" && progress.codingOf(id).misses >= STUCK_AFTER;

export function reasonFor(id, key) {
  const state = problemState(id), coding = progress.codingOf(id);
  if (state === "retry") return `${coding.misses > 1 ? `Last ${coding.misses} Checks failed` : "Last Check failed"} (${coding.lastCategory})`;
  if (state === "assisted") return "Passed with a hint or after a failed Check";
  if (state === "passed") return "Passed, not yet solved again from the starter code";
  if (state === "shown") return "Solved again from the starter code on a later day";
  return progress.isCompleted(key) ? "Lesson marked complete, but this was never passed" : "Not yet passed";
}

const RANK = { retry: 0, assisted: 1, new: 2, passed: 3 };
// Earlier problems worth fixing before (or during) the next lesson; null when nothing stands out.
// It only advises: the study path and every lesson stay open.
export function recommend(rows, nextKey, limit = 3) {
  const next = rows.find((r) => r.key === nextKey);
  const stuck = next && practiceOf(next).find((p) => isStuck(p.id));
  const worthDoing = (id, key) => ({
    retry: true,
    assisted: isDue(id), // the same day only tests short-term memory
    new: progress.isCompleted(key),
    passed: Boolean(stuck) && isDue(id),
  })[problemState(id)];
  const keys = nextKey ? PREREQS[nextKey] || [] : rows.map((r) => r.key);
  const items = rows.filter((r) => keys.includes(r.key))
    .flatMap((r) => practiceOf(r).filter((p) => worthDoing(p.id, r.key)).map((p) => ({ p, key: r.key, lesson: r.lesson })))
    .sort((a, b) => RANK[problemState(a.p.id)] - RANK[problemState(b.p.id)])
    .slice(0, stuck ? limit - 1 : limit); // leave room to try the stuck problem again
  return items.length || stuck ? { items, stuck: stuck || null, next: next?.lesson || null } : null;
}
