// Loads every available lesson's problems.json once, for the review queue and the home board.
const pad = (n) => String(n).padStart(2, "0");
export const lessonKey = (l) => pad(l.n) + (l.part || "");
export const lessonLabel = (l) => `${l.n}${(l.part || "").toUpperCase()}`;

const caches = new Map();
const rowCache = new Map(); // a lesson is fetched once, whichever set of lessons asks for it
const emptyResponse = { ok: false };
async function loadRow(url, l) {
  const key = lessonKey(l);
  try {
    const [r, qr] = await Promise.all([
      fetch(`${url}problems.json`, { cache: "no-cache" }),
      // index.json may say a lesson has no quiz. Only an explicit false skips the request.
      l.quiz === false ? emptyResponse : fetch(`${url}quiz.json`, { cache: "no-cache" }),
    ]);
    const data = r.ok ? await r.json() : { problems: [] };
    const quiz = qr.ok ? await qr.json() : { questions: [] };
    return { lesson: l, key, problems: data.problems || [], questions: quiz.questions || [] };
  } catch {
    return { lesson: l, key, problems: [], questions: [] };
  }
}
export function loadCatalog(base, index) {
  const cacheKey = base + '|' + index.lessons.filter(l=>l.available).map(lessonKey).join(',');
  if (caches.has(cacheKey)) return caches.get(cacheKey);
  const cache = Promise.all(
    index.lessons
      .filter((l) => l.available)
      .map((l) => {
        const url = `${base}content/lesson${lessonKey(l)}/`;
        if (!rowCache.has(url)) rowCache.set(url, loadRow(url, l));
        return rowCache.get(url);
      }),
  ).then((rows) => {
    const byId = new Map();
    const quizById = new Map();
    for (const row of rows) {
      for (const p of row.problems) byId.set(p.id, { problem: p, lesson: row.lesson, key: row.key });
      for (const q of row.questions) quizById.set(q.id, { question: q, lesson: row.lesson, key: row.key });
    }
    return { rows, byId, quizById };
  });
  caches.set(cacheKey,cache);
  return cache;
}
