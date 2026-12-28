# Handoff: interactive order book (28 Dec 2026)

Branch `claude/order-book`, cut from `main` at `6ddfd4e`. The backtest sandbox is merged and live (PR 5).

## Built

`#/orderbook`, linked from the Practice page and Lessons 16 and 25. The learner sends limit and market orders by hand.

- **Matching:** price-time priority, trades at the resting price, partial fills, cancels. A market order's remainder is dropped. Same rules and starting orders as the Lesson 16 lab.
- **Book:** every order shows in its queue, oldest first. The learner's own orders are highlighted; selecting one cancels it.
- **Explanations:** each order says who it traded with, why it stopped, its slippage and its place in the queue.
- **Other traders:** "Next trader's order" and "Next 10" step in seeded simulated orders, so the same actions give the same market.
- **Position and profit** at the mid price.

| File | Job |
|---|---|
| `site/js/orderbook-engine.js` | Matching and simulated traders, no page code |
| `site/js/orderbook.js` | Page |

Nothing is saved: the book survives moving around the site but not a reload.

## Checks

- The engine reproduces the Lesson 16 demo and agrees with a brute-force version on 4,000 random orders.
- `ONLY="order book"` now runs a single scenario in `tests/verify_study_session.mjs`. Leave it unset to run everything.

## Known limits

- The learner can trade against their own resting order. Many real exchanges block that.
- The page does not test the learner's own Python engine from the Lesson 16 lab.
- The same exercise edited in two tabs: the last one typed in wins.
- Course workspaces (`learninglab:workspaces:v1`) probably overwrite each other across tabs, judging by the code. Not reproduced or fixed.
- Tutor briefs from "Build a quiz" questions still have no lesson title.

## Next build

Let the learner run their own Lesson 16 engine against this book and see the first order where the two disagree. After that, course-specific tools once course materials are supplied.
