# Handoff: mastery evidence and targeted retries (28 Dec 2026)

Branch `claude/ecstatic-cori-dlq8t2`, cut from `main` at `6ddfd4e`. Not merged or deployed. Probability content and the backtest sandbox are already on `main` and are untouched.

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
- Unreadable review entries could hide a problem from Review for good.

## Checks

- `verify_learning_lab.mjs`: wrong answers, hints, reloads, repeated Checks, same-day repeats, lost mastery, older saves, damaged records, export and import of made-up saves in three older formats, midnight, clock changes and flights, two tabs, recommendations, and the prerequisite map against `UNITS`.
- `verify_study_session.mjs`: a new browser scenario covers the whole route from lesson to Review to the home panel and coach, plus 390 px. Another covers two Review tabs, a hint opened in the other tab, and the real Export and Import buttons. The suite now runs three scenarios at a time, because all at once made older ones time out on a 4-core machine.

## Release checklist

`pr-check.yml` runs both validators and the three browser suites on every pull request to `main`, against the site as it would be published. It only reads the repository and can't deploy. `pages.yml` is unchanged: merging to `main` still publishes at once, and its own browser tests run after that.

1. "Check pull request" is green on the latest commit.
2. Export progress from the live site on each browser you use, and keep the files.
3. Mark the PR ready and merge it. This publishes the site.
4. All three jobs of "Deploy site to GitHub Pages" are green, `verify-browser` included.
5. Open the live site. Passed problems, drafts and review dates should be as before.
6. If something is wrong, revert the merge. The previous version reads the new saves. Import the file from step 2 only if progress looks wrong.

A red check warns but doesn't stop a merge unless `main` has a branch rule that requires the `check` job.

## Known limits

- The site can't see outside help, or answers read from the saved lesson draft. Mastery shown is evidence, not proof.
- A typo that fails a Check counts as a miss. Use Run first.
- Coding problems only. Quiz and recall results don't feed mastery.
- `PREREQS` is a judgement from the lesson goals and cross-references, not measured data. So is the threshold of three misses.
- Mastery doesn't fade with time. Overdue problems show up in Review instead.
- Two tabs that save within a few milliseconds of each other can still overwrite one another. In a stress test, both tabs saving about every 50 ms kept 117 of 120 writes, and about every 250 ms kept 60 of 60. The live site stores progress the same way.
- Review levels earned before this change are trusted, including any that climbed across midnight.
- The same exercise edited in two tabs: the last one typed in wins.
- Course workspaces (`learninglab:workspaces:v1`) probably overwrite each other across tabs, judging by the code. Not reproduced or fixed.

## Next build

1. Use a few weeks of real history to check the threshold and the prerequisite map.
2. Feed missed quiz questions into the same prerequisite advice.
3. The interactive order book, with price-time priority and partial fills (Lesson 16).
