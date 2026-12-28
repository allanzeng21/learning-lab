# Handoff: Quant Lab reliability pass (28 Dec 2026)

Branch `claude/quant-lab-reliability`, cut from `main` at `317dd1d`. Local only: not pushed or published.

## Fixed

| Commit | Problem reproduced in a browser | Now |
|---|---|---|
| `6371d91` | Recall's "Open related lesson in new tab", then rating the card in the first tab, erased the attempt and saved flag made in the lesson tab. | Each save merges what other tabs saved. Import and reset still replace everything. |
| `85d780a` | Undo in the Python sidebar put another tab's or lesson's code into the current draft and saved it. A slow editor load could open one lesson's lab in the next lesson. | Each file has its own undo history; late loads are dropped. |
| `a5352bd` | After a timeout, Python only restarted on the next Run. | It restarts immediately. |
| `ce888fc` and the branch tip | The tutor brief lacked the lesson concept and repeated feedback. | Lesson, goal, concepts, exact exercise, checked attempt, first feedback; asks for one hint and a fresh attempt. Hidden expected values stay out. |

## Timing

First result = page load to first Python output on lesson 04. After a timeout = Run to output, following a 3 s edit. Medians of 5 interleaved runs, headless Chromium, on a heavily loaded Mac.

| | Before | After |
|---|---|---|
| After a timeout | 2,505 ms | 66 ms |
| First result, cold | 3,840 ms | 2,699 ms (noise; not changed by this work) |
| First result, warm | 1,666 ms | 2,180 ms (noise; not changed by this work) |

One Python worker starts per page load. A lesson load makes about 150 requests, mostly the question catalog; `claude/one-practice-page` already reduces that, so it was left alone here.

## Known limits

- The same exercise edited in two tabs: the last one typed in wins.
- Course workspaces (`learninglab:workspaces:v1`) still overwrite each other across tabs, judging by the code. Not reproduced or fixed here.
- Exercises opened from "Practice similar" are practice only and do not mark a lesson problem as passed. Coach passes do.

## Merging with `claude/one-practice-page`

Site code merges cleanly. `tests/verify_learning_lab.mjs` has one conflict: keep both sides. In `tests/verify_study_session.mjs`, the coach step expects lesson 04 first; that branch starts the path at lesson 01, so mark lessons 01-03 complete in the test.

## Next build

The deterministic backtest sandbox, before the order book. Lesson 36 already teaches lagged signals, costs and look-ahead, has checked exercises and a lab, and comes earlier in the study path. The existing editor, checker and pandas loading can run it. The order book needs a new interactive interface and saved simulation state, and its lesson (16) comes a phase later.
