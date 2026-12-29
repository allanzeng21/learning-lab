# Handoff: check your engine (28 Dec 2026)

Branch `claude/ecstatic-cori-dlq8t2`, cut from `main` at `773e043`. Not merged or published.

`#/orderbook/engine`, linked from the order book and Lesson 16's lab, runs the learner's engine beside the site's order book and shows the first call where they differ: the book just before it, the right trades next to theirs, the rule, and lines that repeat it.

- **One copy of the code.** The editor holds Lesson 16's Lab tab draft. The page records no progress; Check Lab still does.
- **353 calls in 13 cases:** the lesson's demo, seven short cases on common mistakes, then five runs of simulated traders. Draft PR 8 compares engines from the command line, and most of the short cases come from it.
- **Each case runs twice:** once reading the best prices and depth after every call, once without. Reading `best_bid()` can tidy away cancelled orders and hide a `submit` that forgets to.
- **Endless loops** stop at the call where they happen, after 200,000 lines. A crash shows the learner's line number. State shared between two `Engine()` objects is named as such.

Also fixed: ⌘/Ctrl+Enter added a blank line in every editor instead of running the code.

Limits: it checks answers, not speed. A loop inside a single built-in call, or one whose bare `except:` swallows the stop, runs until the 20-second limit and can't be placed at a call.

---

# Handoff: order book sandbox (28 Dec 2026)

Branch `claude/ecstatic-cori-dlq8t2`, merged and published on 28 Dec 2026 (PR 7).

`#/orderbook`, linked from Practice and Lessons 16 and 25, is a simulated exchange the learner trades in by hand.

- **The book** lists every price with its orders, oldest first. Partly filled orders show what is left, such as "30 of 70".
- **Orders:** limit or market, buy or sell. Your waiting orders show how much is ahead of you, and you can cancel them.
- **Predict first:** before an order goes in, you say who trades first, how much trades, and how much stays. Each miss comes with the rule that settles it. You can skip a prediction or turn them off.
- **Other traders** send limit, market and cancel orders from a seed, so every browser sees the same sequence.

Rules follow Lesson 16: integer ticks, best price then earliest arrival, trades at the waiting order's price, and market remainders dropped.

Checked: the engine reproduces Lesson 16's demo and Lesson 25's 2,000-event stream (842 trades, volume 17,450), and agrees with a second, simpler matcher on 8,000 random actions. A browser scenario covers the page, keyboard use and 390 px.

Limits: nothing is saved, so a reload starts a new book. Trading with yourself is allowed and flagged. There is no position or P&L, and other traders don't react to your orders.

---

# Handoff: mastery evidence and targeted retries (28 Dec 2026)

Merged and published on 28 Dec 2026 (PR 6). Probability content and the backtest sandbox are already on `main` and are untouched.

## What was wrong

- "Complete" was a button press, and the site had no separate idea of mastery. The coach treated a pass after ten misses like a clean one.
- Opened hints were never saved. Reloading the page wiped the hint and the misses, so the next Check counted as an unaided first pass. Checking a passed draft again also added a first pass.
- Misses in Review never reached the coach, and coach retries never moved the review schedule.
- Nothing looked at the lessons the next one builds on.

## What changed

| State | Evidence |
|---|---|
| Not passed | No pass yet |
| Last Check failed | The most recent Check failed |
| Passed with help or retries | A hint was opened, or a Check failed first |
| Passed | First Check, no hint |
| Mastery shown | Solved again on a later day, 6 hours or more since the last Check: starter code, first Check, no hint. A later miss from the starter code removes it |

- **After a Check:** one line says what the result shows and when the problem returns. After three misses in a row it links the lessons this one builds on.
- **End of a lesson:** counts passed and mastery shown separately, and lists what is still open.
- **Quant Lab home:** a "Before Lesson N" or "Stuck on Lesson N?" panel, only when direct prerequisites look shaky.
- **Coding coach:** failed Checks, then prerequisites of the next lesson, then passes that needed help, then new problems. When the next lesson is stuck, its prerequisites go first. A starter-code retry counts as a review if one is due.

The study path, lesson order, IDs and the complete button are unchanged. Nothing is locked.

## Saved progress

Still version 1 under `btcprep:v1`. `coding` records gain optional `misses`, `hinted` and `helped`. Old saves are read as they are and not rewritten: a review level of 1 or more is mastery shown, passes with no first-Check pass are "with help", and a pass with no history is just "passed".

New saves also open in the previous version of the site, so a rollback loses nothing.

## Fixed in the release-readiness pass

Each of these was reproduced first, and now has a test.

- Passing at 23:59 and again at 00:01, or five minutes later after a time-zone change, showed mastery.
- The same due review solved in two tabs climbed two levels.
- A tab with old data could drop another tab's miss or hint, or restart a problem's review level.
- A hint opened just before midnight stopped counting after it.
- Checking the saved draft and then solving the due review straight away counted as remembering it. The review now waits until another day.
- Two tabs saving at nearly the same moment could overwrite each other. The overwritten tab now notices and puts its work back, see below.
- Unreadable review entries could hide a problem from Review for good.

## How several tabs save safely

Browser storage can't read, change and write in one step, and a tab can see another tab's save late. So one save can overwrite another it never saw. `progress.js` doesn't try to prevent that; it notices and repairs it:

- Each save carries a small `sync` note: a running number, and the newest number it includes from each open tab.
- A tab that finds its own number missing puts its changes back, after a random wait of 20 to 200 ms so that repairs don't collide.
- Import and reset start a new era. A save from before it can't replace it.

The key and the version stay the same, and there is no migration. Older saves work as they are, the previous version of the site reads the new saves, and exports don't contain `sync`.

A browser lock (Web Locks) was tried first and dropped. It passed on its own, but on a busy machine it kept only 141 to 163 of 180 saves, because a tab can get the lock before it sees the previous tab's save.

| Stress test in Chromium | Before | After |
|---|---|---|
| 2 tabs, saves 0 to 50 ms apart: Checks kept | 1,098 of 1,200 | 1,200 of 1,200 |
| Same run: drafts kept | 1,086 of 1,200 | 1,200 of 1,200 |
| 2 tabs, saves about 250 ms apart: Checks kept | 59 of 60 | 60 of 60 |
| 4 tabs, saves 0 to 50 ms apart: Checks and drafts kept | not run | 1,440 of 1,440 each |

What is left:

- The overwritten tab has to stay open for a moment to repair. If it closes or crashes within about 0.2 seconds of the collision, that one save can still be lost.
- The same item changed in two tabs within milliseconds: one version wins. Rarely it is the older one, or a removed flag comes back. The tabs still agree.
- A tab still running the previous version doesn't repair its own saves. Reload open tabs after the release.
- Tested in Chromium only, not in Safari or Firefox. The method doesn't depend on how fast tabs see each other's saves, only on being told about them.

## Checks

- `verify_learning_lab.mjs`: wrong answers, hints, reloads, repeated Checks, same-day repeats, lost mastery, older saves, damaged records, export and import of made-up saves in three older formats, midnight, clock changes and flights, two tabs, recommendations, and the prerequisite map against `UNITS`.
- `verify_study_session.mjs`: a new browser scenario covers the whole route from lesson to Review to the home panel and coach, plus 390 px. Another has three tabs saving at once. Another covers two Review tabs, a hint opened in the other tab, and the real Export and Import buttons. The suite now runs three scenarios at a time, because all at once made older ones time out on a 4-core machine.

## Release checklist

`pr-check.yml` runs both validators and the three browser suites on every pull request to `main`, against the site as it would be published. It only reads the repository and can't deploy. `pages.yml` is unchanged: merging to `main` still publishes at once, and its own browser tests run after that.

1. "Check pull request" is green on the latest commit.
2. Export progress from the live site on each browser you use, and keep the files.
3. Mark the PR ready and merge it. This publishes the site.
4. All three jobs of "Deploy site to GitHub Pages" are green, `verify-browser` included.
5. Close or reload every open Learning Lab tab, then open the live site. Passed problems, drafts and review dates should be as before.
6. If something is wrong, revert the merge. The previous version reads the new saves. Import the file from step 2 only if progress looks wrong.

A red check warns but doesn't stop a merge unless `main` has a branch rule that requires the `check` job.

## Known limits

- The site can't see outside help, or answers read from the saved lesson draft. Mastery shown is evidence, not proof.
- A typo that fails a Check counts as a miss. Use Run first.
- Coding problems only. Quiz and recall results don't feed mastery.
- `PREREQS` is a judgement from the lesson goals and cross-references, not measured data. So is the threshold of three misses.
- Mastery doesn't fade with time. Overdue problems show up in Review instead.
- Review levels earned before this change are trusted, including any that climbed across midnight.
- The same exercise edited in two tabs: the last one typed in wins.
- Course workspaces (`learninglab:workspaces:v1`) probably overwrite each other across tabs, judging by the code. Not reproduced or fixed.

## Next build

1. Use a few weeks of real history to check the threshold and the prerequisite map.
2. Feed missed quiz questions into the same prerequisite advice.
3. The interactive order book, with price-time priority and partial fills (Lesson 16).
