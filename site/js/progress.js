// Everything the learner does is saved in localStorage under one key.
// Shape: { version, passed: {problemId: iso}, completed: {"04": iso},
//          code: {problemId: text}, drills: [row], drillAnswers: {"04": {zetamac, items}} }
// A drill row is {date, ...DRILL_COLS}; columns a session didn't use are simply absent.
// Added in the revamp (optional, so older exports still import):
//   reviews: {problemId: {level, due: "YYYY-MM-DD", last: "YYYY-MM-DD"}}  spaced review schedule
//   activity: {"YYYY-MM-DD": count}                                        days you studied (streak, heatmap)
//   scroll: {"04": y}                                                       where you left each lesson
//   steps: {"04": "practice"}                                               the section open in each lesson
//   quiz: {questionId: {right, wrong, last, ok}}                            quiz answer history
//   mistakes: {questionId: iso}                                             the mistake log
//   flags: {questionId: iso}                                                questions flagged for review
//   coding: {problemId: {attempts, failures, firstPasses, lastPassed, lastCategory, last,
//            misses, hinted, helped}}                                       Check history
//     misses: failed Checks since the last pass. hinted: when a hint was last opened since the last pass.
//     helped: a pass needed a hint or followed a failed Check. All three are absent in older saves.
const KEY = "btcprep:v1";

// Column order of drills.csv. date first; the rest were added as the drill panel grew.
export const DRILL_COLS = ["date", "zetamac1", "zetamac2", "prob_correct", "ci_hits", "prob_total", "ci_total", "math_correct", "math_total"];

function empty() {
  return { version: 1, passed: {}, completed: {}, code: {}, drills: [], drillAnswers: {}, reviews: {}, activity: {}, scroll: {}, steps: {}, quiz: {}, mistakes: {}, flags: {}, recall: {}, coding: {} };
}

const isObj = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
function parse(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!isObj(parsed)) return null;
    return { ...empty(), ...parsed, coding: isObj(parsed.coding) ? parsed.coding : {}, recall: isObj(parsed.recall) ? parsed.recall : {}, drills: [], drillAnswers: {} };
  } catch {
    return null;
  }
}

// The stored text this tab last read or wrote. If storage now holds something else, another
// tab saved, and sync() folds its work in instead of overwriting it.
let seen = null;
function load() {
  try {
    seen = localStorage.getItem(KEY);
  } catch {}
  return parse(seen) || empty();
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Take the other tab's value unless this tab changed (or deleted) the entry since `base`.
function merge(base, mine, theirs, deep = true) {
  const out = { ...theirs };
  for (const k of new Set([...Object.keys(base), ...Object.keys(mine)])) {
    if (same(mine[k], base[k])) continue;
    if (deep && isObj(mine[k]) && isObj(theirs[k])) out[k] = merge(isObj(base[k]) ? base[k] : {}, mine[k], theirs[k], false);
    else if (k in mine) out[k] = mine[k];
    else delete out[k];
  }
  return out;
}
function sync() {
  const raw = localStorage.getItem(KEY);
  if (raw === seen) return false;
  const theirs = parse(raw);
  if (!theirs) return false; // cleared or unreadable: keep what this tab still has
  state = merge(parse(seen) || empty(), state, theirs);
  seen = raw;
  return true;
}
function write() {
  const raw = JSON.stringify(state);
  localStorage.setItem(KEY, raw);
  seen = raw;
}

let state = load();
// First load after the revamp: rebuild the study calendar from timestamps already saved.
if (!Object.keys(state.activity || {}).length) {
  const days = [...Object.values(state.passed), ...Object.values(state.completed)].map((iso) => localDay(iso));
  for (const d of days) state.activity[d] = (state.activity[d] || 0) + 1;
}
function localDay(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ---- dates (local time, so "today" matches the learner's day) ----
export function today(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const addDays = (ymd, n) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(y, m - 1, d + n);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
};
// Review intervals in days, by level (Execute Program-style: few levels, growing gaps).
export const INTERVALS = [1, 3, 7, 16, 35, 90];
// A calendar day can change within minutes, at midnight or after a flight. So "a later day" also needs a real gap.
const RECENT_MS = 6 * 60 * 60 * 1000;
const recent = (iso) => Boolean(iso) && (localDay(iso) === today() || Date.now() - new Date(iso).getTime() < RECENT_MS);
const listeners = new Set();
const plainObj = (x) => (isObj(x) ? x : {});
function bump() {
  const t = today();
  state.activity[t] = (state.activity[t] || 0) + 1;
}

// Another tab may have saved since this one last looked. Read that before building on old values.
function pull() {
  try { sync(); } catch {}
}
// replace: an import overwrites everything on purpose, so it skips the merge.
function save({ replace = false } = {}) {
  try {
    if (!replace) sync();
    write();
  } catch (err) {
    console.error("Could not save progress", err);
  }
  listeners.forEach((fn) => fn(state));
}

export const progress = {
  get: () => state,
  resetAll() {
    // Explicit user action: clear only Quant Lab storage, not other workspaces/theme.
    const fresh=empty(), raw=JSON.stringify(fresh);
    localStorage.setItem(KEY,raw);
    seen=raw;
    this.cancelPendingSaves();
    state=fresh;
    listeners.forEach(fn=>fn(state));
  },
  onChange: (fn) => listeners.add(fn),
  isPassed: (id) => Boolean(state.passed[id]),
  markPassed(id) {
    pull();
    if (!state.passed[id]) {
      state.passed[id] = new Date().toISOString();
      state.reviews[id] = { level: 0, due: today(INTERVALS[0]), last: today() };
      bump();
      save();
    }
  },
  // ---- spaced review ----
  // Every passed problem enters review. Problems passed before reviews existed are scheduled
  // lazily from their pass date, so nothing piles up on day one.
  reviewOf(id) {
    const r = state.reviews[id];
    if (isObj(r) && Number.isInteger(r.level) && r.level >= 0 && r.level < INTERVALS.length && /^\d{4}-\d{2}-\d{2}$/.test(r.due)) return r;
    if (!state.passed[id]) return null;
    // No usable schedule: start one from the pass date, or from today if that is unreadable too.
    const passedDay = Number.isNaN(Date.parse(state.passed[id])) ? today(-1) : localDay(state.passed[id]);
    return { level: 0, due: addDays(passedDay, INTERVALS[0]), last: passedDay };
  },
  dueReviews(ids) {
    const t = today();
    return ids.filter((id) => {
      const r = this.reviewOf(id);
      return r && r.due <= t && !recent(this.codingOf(id)?.last);
    });
  },
  // The first Check of an attempt from the starter code; call it before recordCoding.
  // ok = passed without hints. Right: climb a level, but only if the review was due, so a repeat
  // or a second tab earns nothing. Wrong: back to level 0. Returns null when nothing changed.
  recordReview(id, ok) {
    pull();
    if (!this.isPassed(id) || (ok && !this.dueReviews([id]).length)) return null;
    const r = this.reviewOf(id);
    const level = ok ? Math.min(r.level + 1, INTERVALS.length - 1) : 0;
    state.reviews[id] = { level, due: today(INTERVALS[level]), last: today() };
    bump();
    save();
    return state.reviews[id];
  },
  // ---- self-rated recall ----
  recallOf(id) {
    const r=state.recall[id];
    return r && Number.isInteger(r.level) && r.level>=0 && r.level<INTERVALS.length && /^\d{4}-\d{2}-\d{2}$/.test(r.due) ? r : null;
  },
  recordRecall(id,rating) {
    if (!["again","partial","good"].includes(rating)) throw new Error("Invalid recall rating.");
    pull();
    const old=this.recallOf(id);
    const level=rating==="good"?(old?.rating==="good"?Math.min(old.level+(old.last<today()?1:0),INTERVALS.length-1):0):0;
    const due=today(rating==="again"?0:rating==="partial"?1:INTERVALS[level]);
    state.recall[id]={level,due,last:today(),rating,attempts:(Number.isInteger(old?.attempts)?old.attempts:0)+1};
    bump();
    save();
    return state.recall[id];
  },
  // Coding checks are observed results, not a claim of independent mastery.
  codingOf(id) {
    const r=state.coding[id];
    return r && Number.isInteger(r.attempts) && r.attempts>0 ? r : null;
  },
  // fresh: the attempt began from the starter code, not from the saved lesson draft.
  recordCoding(id,{passed,category,firstCheck,hintUsed,fresh=false}) {
    pull();
    const old=this.codingOf(id), before=this.isPassed(id)||(old&&old.attempts>old.failures);
    const misses=old?.misses??(old&&!old.lastPassed?1:0);
    // A lesson draft survives a reload, so earlier failed Checks on it still count.
    const clean=Boolean(passed&&firstCheck&&!hintUsed&&(fresh||!misses));
    // Checking an already passed draft again proves nothing new, so it changes neither count.
    const counts=fresh||!before;
    const hinted=passed?undefined:isObj(state.coding[id])?state.coding[id].hinted:undefined;
    state.coding[id]={attempts:(old?.attempts||0)+1,failures:(old?.failures||0)+(passed?0:1),
      firstPasses:(old?.firstPasses||0)+(clean&&counts?1:0),lastPassed:Boolean(passed),
      lastCategory:String(category||"logic"),last:new Date().toISOString(),
      misses:passed?0:misses+1,helped:this.wasHelped(id)||Boolean(passed&&counts&&!clean),
      ...(hinted?{hinted}:{})};
    bump();save();return state.coding[id];
  },
  // Older saves lack `helped`, but a problem with passes and no first-Check pass had help.
  wasHelped(id) {
    const r=this.codingOf(id);
    return r?r.helped??(r.attempts>r.failures&&!r.firstPasses):false;
  },
  // Saved when the hint opens, so reloading the page can't turn the next Check into an unaided one.
  recordHint(id) {
    pull();
    state.coding[id]={...(isObj(state.coding[id])?state.coding[id]:{attempts:0}),hinted:new Date().toISOString()};
    save();
  },
  hintOpened(id,{fresh=false}={}) {
    pull();
    const at=isObj(state.coding[id])?state.coding[id].hinted:null;
    return fresh?recent(at):Boolean(at);
  },
  // ---- activity (streaks) ----
  logActivity() {
    pull();
    bump();
    save();
  },
  activity: () => state.activity,
  streak() {
    let n = 0;
    // Today counts if you've studied; if not yet, the streak from yesterday is still alive.
    let day = state.activity[today()] ? 0 : -1;
    while (state.activity[today(day)]) {
      n += 1;
      day -= 1;
    }
    return n;
  },
  // ---- quiz ----
  quizStat: (id) => state.quiz[id] || null,
  // A wrong answer goes in the mistake log; a right answer in a mistake-log round takes it out.
  recordAnswer(id, ok, { clearMistake = false } = {}) {
    pull();
    const s = state.quiz[id] || { right: 0, wrong: 0 };
    if (ok) s.right += 1;
    else s.wrong += 1;
    s.last = new Date().toISOString();
    s.ok = ok;
    state.quiz[id] = s;
    if (!ok) state.mistakes[id] = s.last;
    else if (clearMistake) delete state.mistakes[id];
    bump();
    save();
  },
  mistakes: () => Object.keys(state.mistakes),
  resetQuiz() {
    state.quiz = {};
    save();
  },
  isMistake: (id) => Boolean(state.mistakes[id]),
  clearMistakes() {
    state.mistakes = {};
    save();
  },
  isFlagged: (id) => Boolean(state.flags[id]),
  toggleFlag(id) {
    if (state.flags[id]) delete state.flags[id];
    else state.flags[id] = new Date().toISOString();
    save();
    return Boolean(state.flags[id]);
  },
  // ---- resume position ----
  getScroll: (nn) => state.scroll[nn] || 0,
  setScroll(nn, y) {
    state.scroll[nn] = Math.round(y);
    try {
      sync();
      write(); // quiet save: no listeners, it's not progress
    } catch {}
  },
  // The open section of a lesson. A scroll position only means something within its section.
  getStep: (nn) => state.steps[nn] || null,
  setStep(nn, step) {
    state.steps[nn] = step;
    this.setScroll(nn, 0);
  },
  isCompleted: (nn) => Boolean(state.completed[nn]),
  setCompleted(nn, done) {
    pull();
    if (done) {
      state.completed[nn] = new Date().toISOString();
      bump();
    }
    else delete state.completed[nn];
    save();
  },
  getCode: (id) => state.code[id],
  _codeTimers: {},
  cancelPendingSaves() {
    Object.values(this._codeTimers).forEach(clearTimeout);
    Object.values(this._drillTimers).forEach(clearTimeout);
    this._codeTimers={};this._drillTimers={};
  },
  setCode(id, text) {
    // Update memory immediately; debounce only the storage write, not the draft.
    state.code[id] = text;
    clearTimeout(this._codeTimers[id]);
    this._codeTimers[id] = setTimeout(() => {
      delete this._codeTimers[id];
      save();
    }, 400);
  },
  flushCode() {
    if (!Object.keys(this._codeTimers).length) return;
    Object.values(this._codeTimers).forEach(clearTimeout);
    this._codeTimers={};
    try { sync(); write(); } catch(err) { console.error("Could not save draft",err); }
  },
  clearCode(id) {
    clearTimeout(this._codeTimers[id]);
    delete this._codeTimers[id];
    delete state.code[id];
    save();
  },
  addDrill(row) {
    const old = state.drills.find((r) => r.date === row.date);
    state.drills = state.drills.filter((r) => r.date !== row.date);
    // Two drills on one day (a lesson plus a manual entry) merge; the newer value wins per column.
    state.drills.push({ ...old, ...row });
    state.drills.sort((a, b) => a.date.localeCompare(b.date));
    bump();
    save();
  },
  removeDrill(date) {
    state.drills = state.drills.filter((r) => r.date !== date);
    save();
  },
  drillCsvLine: (row) => DRILL_COLS.map((c) => (row[c] == null ? "" : row[c])).join(","),
  getDrillAnswers: (nn) => state.drillAnswers[nn] || { zetamac: {}, items: {} },
  _drillTimers: {},
  setDrillAnswers(nn, data, immediate = false) {
    clearTimeout(this._drillTimers[nn]);
    if (immediate) {
      state.drillAnswers[nn] = data;
      save();
      return;
    }
    this._drillTimers[nn] = setTimeout(() => {
      state.drillAnswers[nn] = data;
      save();
    }, 400);
  },
  clearDrillAnswers(nn) {
    clearTimeout(this._drillTimers[nn]);
    delete state.drillAnswers[nn];
    save();
  },
  exportJson() {
    this.flushCode();
    return JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2);
  },
  importJson(text) {
    const data = JSON.parse(text);
    if (typeof data !== "object" || data === null || data.version !== 1) {
      throw new Error("This file isn't a Quant Lab progress export (version 1).");
    }
    for (const k of ["passed", "completed", "code"]) {
      if (typeof data[k] !== "object" || data[k] === null || Array.isArray(data[k])) {
        throw new Error(`Export is missing "${k}".`);
      }
    }
    // Never let callbacks from the previous workspace overwrite newly imported data.
    this.cancelPendingSaves();
    // Old exports can contain removed drill records; discard only that retired data.
    state = {
      ...empty(),
      passed: data.passed,
      completed: data.completed,
      code: data.code,
      drills: [],
      drillAnswers: {},
      reviews: plainObj(data.reviews),
      activity: plainObj(data.activity),
      scroll: plainObj(data.scroll),
      steps: plainObj(data.steps),
      quiz: plainObj(data.quiz),
      mistakes: plainObj(data.mistakes),
      flags: plainObj(data.flags),
      recall: plainObj(data.recall),
      coding: plainObj(data.coding),
    };
    save({ replace: true });
  },
};

// Flush last keystroke when navigating away or reloading.
globalThis.addEventListener?.("pagehide",()=>progress.flushCode());
// Another tab saved: pick its work up now, so this tab's next change starts from it.
globalThis.addEventListener?.("storage",(e)=>{
  if(e.key!==KEY)return;
  try{if(sync())listeners.forEach((fn)=>fn(state));}catch{}
});
