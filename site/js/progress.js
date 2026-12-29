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
//   labs: {"04": {passed: iso, last: iso, ok}}                             lab Checks; passed stays once earned
//   sync: {epoch, n, tabs, by}   which tabs' saves this one includes. Never part of `state` or of an export.
const KEY = "btcprep:v1";

// Column order of drills.csv. date first; the rest were added as the drill panel grew.
export const DRILL_COLS = ["date", "zetamac1", "zetamac2", "prob_correct", "ci_hits", "prob_total", "ci_total", "math_correct", "math_total"];

function empty() {
  return { version: 1, passed: {}, completed: {}, code: {}, drills: [], drillAnswers: {}, reviews: {}, activity: {}, scroll: {}, steps: {}, quiz: {}, mistakes: {}, flags: {}, recall: {}, coding: {}, labs: {} };
}

const isObj = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
function parse(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!isObj(parsed)) return null;
    delete parsed.sync;
    const out = { ...empty(), ...parsed, coding: isObj(parsed.coding) ? parsed.coding : {}, recall: isObj(parsed.recall) ? parsed.recall : {}, labs: isObj(parsed.labs) ? parsed.labs : {}, drills: [], drillAnswers: {} };
    // Saves from before the study calendar: rebuild it from the timestamps they do have.
    if (!Object.keys(out.activity || {}).length) {
      out.activity = {};
      for (const iso of [out.passed, out.completed].flatMap((x) => (isObj(x) ? Object.values(x) : []))) out.activity[localDay(iso)] = (out.activity[localDay(iso)] || 0) + 1;
    }
    return out;
  } catch {
    return null;
  }
}

// ---- several tabs, one saved text ----
// Storage can't read, change and write in one step, and a tab may see another tab's save late, even
// inside a browser lock. So a save can overwrite one it never saw. That can't be prevented, but it
// can be noticed and repaired: every save is numbered and lists the newest number it includes from
// each tab. A tab whose own number is missing puts those changes back.
const TAB = Math.random().toString(36).slice(2, 10);
const REMEMBER = 500; // saves after which a silent tab leaves the list and old journal entries go
// epoch: [count, tab] of the last import or reset. A save from an earlier epoch never replaces a later one.
let clock = { epoch: [0, ""], n: 0, tabs: {}, by: "" };
let journal = []; // this tab's own saves since then: {n, changes: [[field, key, before, after]]}
let repair = false, repairTimer = null; // repair: storage lacks something this tab already saved
let seen = null; // the stored text this tab last read or wrote
let saved = null; // `state` as text, without the changes this tab hasn't saved yet

function clockOf(raw) {
  try {
    const c = JSON.parse(raw).sync;
    return isObj(c) && Number.isInteger(c.n) && isObj(c.tabs) && Array.isArray(c.epoch) && Number.isInteger(c.epoch[0]) ? c : null;
  } catch {
    return null;
  }
}
const newer = (a, b) => a[0] - b[0] || (String(a[1]) > String(b[1])) - (String(a[1]) < String(b[1]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

function load() {
  try {
    seen = localStorage.getItem(KEY);
  } catch {}
  clock = clockOf(seen) || clock;
  saved = seen;
  return parse(seen) || empty();
}
// What changed between two states: one entry per field, or per item inside a field.
function diff(from, to) {
  const out = [];
  for (const field of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const a = from[field], b = to[field];
    if (!isObj(a) || !isObj(b)) {
      if (!same(a, b)) out.push([field, null, a, b]);
    } else for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!same(a[k], b[k])) out.push([field, k, a[k], b[k]]);
  }
  return out;
}
const itemOf = (st, field, k) => (k === null ? st[field] : isObj(st[field]) ? st[field][k] : undefined);
// Make those changes to `target`. If something else changed the same item, a value beats a
// deletion, so no work vanishes, and between two values `wins` decides.
function apply(target, changes, wins) {
  for (const [field, k, before, after] of changes) {
    const box = k === null ? target : isObj(target[field]) ? target[field] : (target[field] = {});
    const at = k === null ? field : k, now = box[at];
    if (field === "activity" && k !== null && Number.isFinite(after)) box[at] = (now || 0) + after - (before || 0); // both tabs' work counts
    else if (wins !== "always" && !same(now, before) && now !== undefined && (after === undefined || !wins)) continue;
    else if (after === undefined) delete box[at];
    else box[at] = copy(after);
  }
}
// If storage holds something new, rebuild `state` from it: their save, plus any of this tab's saves
// it lacks, plus what this tab hasn't saved yet.
function sync(raw = localStorage.getItem(KEY)) {
  if (raw === seen) return false;
  const theirs = parse(raw);
  if (!theirs) return false; // cleared or unreadable: keep what this tab still has
  const other = clockOf(raw), age = other ? newer(other.epoch, clock.epoch) : 1;
  seen = raw;
  if (age < 0) {
    // Written by a tab that hadn't seen the last import or reset. That one stands.
    clock = { ...clock, n: Math.max(clock.n, other.n) };
    repairSoon();
    return false;
  }
  const unsaved = diff(parse(saved) || empty(), state);
  if (age > 0) journal = [];
  const lost = journal.filter((x) => (TAB in other.tabs ? other.tabs[TAB] < x.n : other.n - x.n <= REMEMBER));
  // Another tab has since replaced something this one saved, knowing about it: that settles it.
  for (const x of journal) if (!lost.includes(x)) x.changes = x.changes.filter(([field, k, , after]) => field === "activity" || same(itemOf(theirs, field, k), after));
  // Two tabs changed one item at once: the same tab must win in both, so compare their names.
  for (const x of lost) apply(theirs, x.changes, TAB > other.by);
  saved = JSON.stringify(theirs);
  apply(theirs, unsaved, "always");
  state = theirs;
  // No clock: written by an older version of the site.
  clock = other ? { ...other, n: Math.max(clock.n, other.n) } : { ...clock, tabs: {}, by: "" };
  repair = false;
  if (lost.length) repairSoon();
  return true;
}
// The wait is random so that tabs repairing at once don't keep overwriting each other.
function repairSoon() {
  repair = true;
  repairTimer ??= setTimeout(() => {
    repairTimer = null;
    try {
      const changed = sync();
      if (repair) write();
      if (changed) listeners.forEach((fn) => fn(state));
    } catch (err) {
      console.error("Could not save progress", err);
    }
  }, 20 + Math.random() * 180);
}
function write() {
  const n = clock.n + 1;
  const tabs = Object.fromEntries(Object.entries(clock.tabs).filter(([, last]) => n - last <= REMEMBER));
  const next = { epoch: clock.epoch, n, tabs: { ...tabs, [TAB]: n }, by: TAB };
  const raw = JSON.stringify({ ...state, sync: next });
  localStorage.setItem(KEY, raw);
  const changes = diff(parse(saved) || empty(), parse(raw));
  if (changes.length) journal.push({ n, changes });
  journal = journal.filter((x) => n - x.n <= REMEMBER);
  seen = saved = raw;
  clock = next;
  repair = false;
}

let state = load();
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
function save() {
  try {
    sync();
    write();
  } catch (err) {
    console.error("Could not save progress", err);
  }
  listeners.forEach((fn) => fn(state));
}

// Import and reset overwrite everything on purpose, so they skip the merge and start a new epoch.
// If storage refuses, this throws and nothing has changed.
function replaceAll(next) {
  const stored = clockOf(localStorage.getItem(KEY)) || clock;
  const n = Math.max(clock.n, stored.n) + 1;
  const mark = { epoch: [Math.max(clock.epoch[0], stored.epoch[0]) + 1, TAB], n, tabs: { [TAB]: n }, by: TAB };
  const raw = JSON.stringify({ ...next, sync: mark });
  localStorage.setItem(KEY, raw);
  seen = saved = raw;
  clock = mark;
  journal = [];
  repair = false;
  // Never let callbacks from the previous state overwrite the new one.
  progress.cancelPendingSaves();
  state = parse(raw);
  listeners.forEach((fn) => fn(state));
}

export const progress = {
  get: () => state,
  resetAll() {
    // Explicit user action: clear only Quant Lab storage, not other workspaces/theme.
    replaceAll(empty());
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
  // ---- labs ----
  labOf: (nn) => (isObj(state.labs[nn]) ? state.labs[nn] : null),
  recordLab(nn, ok) {
    pull();
    const now = new Date().toISOString(), passed = this.labOf(nn)?.passed || (ok ? now : null);
    state.labs[nn] = { ...(passed ? { passed } : {}), last: now, ok: Boolean(ok) };
    bump();
    save();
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
    if (!repair && !Object.keys(this._codeTimers).length) return;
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
    // Old exports can contain removed drill records; discard only that retired data.
    replaceAll({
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
      labs: plainObj(data.labs),
    });
  },
};

// Flush last keystroke when navigating away or reloading.
globalThis.addEventListener?.("pagehide",()=>progress.flushCode());
// Another tab saved: pick its work up now, so this tab's next change starts from it.
globalThis.addEventListener?.("storage",(e)=>{
  if(e.key!==KEY)return;
  try{
    // This tab may have just saved over an import or reset. The event still carries it.
    const other=clockOf(e.newValue);
    const replaced=other&&newer(other.epoch,clock.epoch)>0&&sync(e.newValue);
    if(sync()||replaced)listeners.forEach((fn)=>fn(state));
  }catch{}
});
