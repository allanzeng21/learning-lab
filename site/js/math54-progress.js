// Which Math 54 pre-work steps are done, stored in this browser only.
const KEY = "learninglab:math54:v1";
export function loadMath54() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}
// Reads the latest saved copy first, so another open tab's checkmarks survive.
export function setMath54(id, step, done) {
  const all = loadMath54();
  all[id] = { ...all[id], [step]: done };
  try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; }
}
