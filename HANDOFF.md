# Handoff: backtest sandbox (28 Dec 2026)

Branch `claude/backtest-sandbox`, cut from `main` at `ba63cbf`. Local only: not pushed or published. The earlier reliability work and the single Practice page are merged and live (PRs 2 and 3).

## Built

`#/backtest`, linked from the Practice page and Lesson 36. The learner writes `decide(history)`, which returns a position from -1 to 1 for the next day.

- **No look-ahead:** `decide` only receives closes up to the previous day. A "Leak the next close" switch shows the bias on purpose, and its results are labelled fake.
- **Costs:** Lesson 36's formula. Changing the cost rescores without rerunning Python.
- **Train and test:** days 1-350 show first. Days 351-500 stay hidden until asked for, and the page counts how often they were opened during the visit.
- **Deterministic:** three seeded price series (trending, mean-reverting, random walk), and `random` is reseeded on every run. A rule that uses NumPy's random numbers must set its own seed.

| File | Job |
|---|---|
| `site/js/backtest-engine.js` | Prices and scoring, no page code |
| `site/py/backtest_driver.py` | Calls `decide` once per day |
| `site/js/backtest.js` | Page, chart, tables |

Saved data: one new draft key, `backtest-sandbox`, inside the existing `code` map. Nothing else is stored, and the sandbox records no lesson progress.

## Also fixed

The tutor brief copied from a Practice set now names the lesson.

## Checks

Study-session, browser and interface suites, both validators and the new `tests/verify_backtest.py` pass. Against the old `main`, only the two new browser scenarios fail. Looked at in dark and light at 1440 px and dark at 390 px.

## Known limits

- The same exercise edited in two tabs: the last one typed in wins.
- Course workspaces (`learninglab:workspaces:v1`) probably overwrite each other across tabs, judging by the code. Not reproduced or fixed.
- Tutor briefs from "Build a quiz" questions still have no lesson title.

## Next build

The interactive order book, with price-time priority and partial fills (Lesson 16).
