# Learning Lab — agent context

## Purpose
This is the personal self-paced Learning Lab, separate from the Personal Command Center. Its primary active workspace is **Quant Lab**, aimed at quantitative trading rather than research. The other course workspaces (DATA C8, MATH 54, ECON 101A, CDSS 60) are starter shells for the semester. The separate Green Book workspace is deferred, but probability itself is not: Quant Lab Lessons 21 and 22 are active.

Repository: allanzeng21/learning-lab. Published site: https://allanzeng21.github.io/learning-lab/. Quant Lab: `#/quant`. Do not create a duplicate site.

## Learning design
- Prioritize Python syntax and function recall, indexing/slicing, dictionaries, nested records, aggregation, debugging. Learners may understand logic without recalling syntax; teach the exact missed step, give analogous examples and staged hints, then ask for a fresh attempt.
- Aim for roughly 70% coding and 30% concepts. Do not require algorithms or every Python feature before NumPy/pandas.
- Main route: Python fluency sprint → NumPy/pandas and market data → backtesting → trading systems/matching engine → execution, market making and risk → arbitrage/derivatives. Regression and ML are later electives.
- Probability is active: the owner is applying to trading programs with online tests. Lessons 21 and 22 need no NumPy and can be taken alongside the Python sprint, from Lesson 4 on. Keep their explanations at a high-school level without making the problems easier. Lessons 23, 24 and 40 stay deferred.
- No mandatory daily schedule, Zetamac, daily probability drills, BTC competition-specific framing, paid APIs, broker login, live orders, or real-money trading. Use synthetic or suitable historical data. Keep the Python editor and Quant tools scoped to Quant Lab. Preserve other workspaces.

## Architecture
- Static GitHub Pages site under `site/`; ES modules, hash router, Pyodide browser worker. No backend or paid model API.
- `site/js/app.js`: ordered path, Quant dashboard, routes, tabs. `site/js/learning.js`: separate course workspaces. `site/js/lesson.js`: lesson renderer and auto-checked problem cards.
- `site/content/index.json`: stable 50 lesson IDs; `site/CONTENT_FORMAT.md`: required Markdown/JSON schema. Every entry has `"quiz": true|false`, which must match whether the lesson has a `quiz.json` (the validator checks). `phase` uses the names from `UNITS` in `app.js`. Never renumber IDs or problem IDs. Exercises have starter code, hints, tests, not public solutions.
- `site/js/progress.js`: version-1 localStorage state (`btcprep:v1`), import/export, reset. Every save first merges what other open tabs saved; only import and reset replace everything. Preserve backward compatibility and unrelated workspace state.
- `site/js/reference.js`: 69 reference entries; `site/js/recall.js`: 85 self-rated recall cards with spaced scheduling, including 16 scenario cards.
- `site/js/mastery.js`: reads saved evidence into `new / retry / assisted / passed / shown`, holds the direct prerequisites of each active lesson (`PREREQS`), and picks retries for the home panel and coach. Lesson completion is never evidence. "Shown" means review level 1 or higher: solved on a later day, from the starter code, on the first Check, with no hint. "Later" needs a new calendar day and at least 6 hours since the last Check. `recordReview` runs before `recordCoding`, and earns nothing unless the review is due. Recommendations advise and never lock a lesson. Changing `UNITS` means updating `PREREQS`; a test checks they agree.
- `site/js/debug-coach.js`: deterministic error classification and copyable tutor brief; `site/js/coding-coach.js`: adaptive practice using reached lesson problem IDs, plus four optional NumPy/pandas bridge problems. No automatic external AI calls. Coding checks are not evidence of fully independent mastery.
- `site/js/backtest.js` (`#/backtest`), `site/js/backtest-engine.js`, `site/py/backtest_driver.py`: backtest sandbox on seeded simulated prices. `decide(history)` must never receive the current day's close unless the learner turns on the labelled leak. Tests: `tests/verify_backtest.py`, plus scenarios in the two JS suites.
- `site/js/panel-windows.js`: draggable/resizable lesson and editor panels; preserve this workflow.
- Published course is 50 lessons, 47 active, with 23, 24 and 40 deferred. The `DEFERRED` set and `UNITS` in `site/js/app.js` control what the site shows, so they must agree with this. Existing progress may differ per browser; never assume it has been reset.

## Verification and next work
- Read the current repository before modifying; maintain existing navigation and user progress. Test normal routes, keyboard and mobile layouts, lesson checks, import of old version-1 exports, recall timing, and isolation of course workspaces.
- For changes to saving, the editor, the Python worker or the tutor brief, serve `site/` with a threaded static server and run `PLAYWRIGHT_ROOT=<folder with playwright> LEARNING_LAB_URL=http://127.0.0.1:<port>/ node tests/verify_study_session.mjs`. It covers drafts, two open tabs, undo, timeout recovery and practice credit.
- Run `uv run python site/tools/validate_content.py` and `uv run python site/tools/validate_guidance.py`. The latter includes bridge fixture checks with native NumPy/pandas plus JS regression tests for state and worker recovery. `.github/workflows/pr-check.yml` runs these and the three browser suites on pull requests, before anything is published. GitHub Actions deploys Pages on main, then runs an isolated Chromium smoke test against the published site. Inspect each workflow job, including browser smoke, before claiming completion.
- Next priorities: interactive order book with price-time priority and partial fills, then course-specific tools once course materials are supplied. Keep simulation separate from real capital.
