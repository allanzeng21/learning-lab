# Lesson 21 · Probability I: expected value, conditioning, Bayes

**Goal:** solve the kinds of probability puzzles that trading tests and interviews ask. You'll count outcomes, use new information correctly, and find averages by adding up simple pieces. Then you'll check your paper answers by simulation.

**Before you start:** you need Python up to Lesson 4 (functions, loops, lists). No NumPy.

## Today's plan

| Part | Minutes |
|---|---|
| Drill | 10 |
| Concept: counting, conditional probability, Bayes, expected value, waiting times, areas, variance | 30 |
| Worked example | 5 |
| Practice problems: 5 timed puzzles | 15 |
| Lab: Monty Hall, rolls until a 6, two envelopes | 15 |

## Drill

**Mental math (4 min).** One round of Zetamac with the larger ranges. Then by hand:

1. 7/8 and 13/16 as decimals?
2. √3 and √30 (2 places)?
3. 1.05³ (3 places)?

**Expected value (4 min).**

1. You flip a coin until you get heads. What is the expected number of flips?
2. You pay $1 to roll a die and win the face value in dollars, but a 1 pays nothing. What is your expected profit per game?

**Hidden-card market (2 min).** 5 rounds with a friend: the card is from 1–10 and **neither** of you looks. You make the market, they trade, then you may buy or sell one more unit at **their** market. Who has the edge?

**Confidence intervals (1 min).** Give a 90% range for each.

1. How many teeth does an adult human normally have (including wisdom teeth)?
2. In what year did the first US ETF (SPY) begin trading?

:::drill

## Concept

You only need fractions and a little algebra here. Work every example with a pencil before reading its answer.

### 1. Count the outcomes

The **sample space** is the list of everything that could happen. When every outcome is **equally likely**:

> probability = (outcomes you want) / (all outcomes)

Three ways to count without writing the whole list:

- **Product rule:** multiply the number of options at each step. Three dice: 6 × 6 × 6 = 216 outcomes.
- **Orderings (permutations):** n different things can be lined up in n! ways, where 4! = 4 × 3 × 2 × 1 = 24.
- **Choices (combinations):** the number of ways to choose k things from n when order doesn't matter is C(n, k) = n! / (k!(n − k)!). Choosing 2 stocks from 5: C(5, 2) = (5 × 4) / (2 × 1) = 10. In Python: `math.comb(5, 2)`.

**The complement trick.** "At least one" is usually easier backwards: 1 − P(none). For at least one 6 in 4 rolls, each roll misses with probability 5/6, so the answer is 1 − (5/6)⁴ ≈ 0.518.

### 2. Conditional probability: shrink the world

P(A | B) is read "the probability of A **given** B". Cross out every outcome where B didn't happen, then count again inside what's left:

P(A | B) = P(A and B) / P(B)

**Example.** Roll one die. Given that the roll is even, what's the chance it's a 6? Only 2, 4 and 6 are left, so the answer is 1/3, not 1/6.

Turned around, the same formula gives the rule for "both happen": P(A and B) = P(B) × P(A | B). Drawing two aces in a row: 4/52 × 3/51 = 1/221. The second fraction changes because one ace has gone.

Two events are **independent** if knowing one tells you nothing about the other. Only then may you multiply the plain probabilities. Two coin flips are independent. Two cards drawn without putting the first one back are not.

### 3. Bayes: use evidence to update a belief

**Example.** 1% of trades in a feed are errors. A checker flags 90% of the errors, but it also flags 5% of the good trades. A trade gets flagged. How likely is it to be an error?

Imagine 10,000 trades:

| | Flagged | Not flagged | Total |
|---|---|---|---|
| Error | 90 | 10 | 100 |
| Good | 495 | 9,405 | 9,900 |

Look only at the flagged column: 90 / (90 + 495) = 90/585 ≈ **15%**. Most flags are false alarms, because good trades are so much more common. Forgetting that starting rate (the **base rate**) is the most common mistake in these puzzles.

The same steps as a formula, with H for the hypothesis and E for the evidence:

P(H | E) = P(E | H) × P(H) / P(E)

- **Prior**, P(H): what you believed before the evidence (1%).
- **Likelihood**, P(E | H): how often you'd see this evidence if H were true (90%).
- **Posterior**, P(H | E): what you believe afterwards (15%).

**The odds shortcut.** Posterior odds = prior odds × likelihood ratio. Prior odds are 1 : 99. The evidence is 90/5 = 18 times likelier for an error. New odds: 18 : 99. Odds of a : b mean a probability of a / (a + b), so 18/117 ≈ 15% again.

### 4. Expected value, and adding it up

The **expected value** E[X] is the long-run average: multiply each result by its probability, then add. One die: (1 + 2 + 3 + 4 + 5 + 6) / 6 = 3.5.

**Linearity of expectation:** E[X + Y] = E[X] + E[Y], **always**, even when X and Y affect each other. Two dice average 3.5 + 3.5 = 7.

This gives you a strong trick for "what's the expected **number** of…". Give each chance to score a 1 if it happens and a 0 if it doesn't (an **indicator**). The average of an indicator is just its probability, so add up the probabilities.

**Example.** Shuffle n numbered cards. On average, how many end up in their original position? Each card does so with probability 1/n, and there are n cards: n × 1/n = **1**, for any n. You never needed the chance of exactly 0, 1 or 2 matches.

### 5. "How long until…?": take one step

Flip a coin until you get heads. Let E be the expected number of flips. Look at the first flip only:

- You always spend 1 flip.
- Half the time it's heads and you're finished: 0 more flips.
- Half the time it's tails and you're back at the start: E more flips.

So E = 1 + ½ × 0 + ½ × E. Subtract ½E from both sides: ½E = 1, so **E = 2**. This is **first-step analysis**.

The general result is worth memorizing: if each try works with probability p, the expected number of tries is **1/p**. When a task has several stages, find the expected wait for each stage and add them (linearity again).

### 6. When outcomes are points: use area

If a time or position can be **any** number in a range, you can't count outcomes. Draw them and compare areas instead.

**Example.** Pick two random numbers x and y between 0 and 1. What's the chance x + y is at most ½? All the possible pairs fill a square with area 1. The pairs you want fill a corner triangle with legs of ½, with area ½ × ½ × ½ = **1/8**.

As with "at least one", it's sometimes easier to find the area you **don't** want and subtract.

### 7. Variance: how spread out the results are

Two games can have the same average and feel completely different. **Variance** measures the spread:

1. Find the mean.
2. For each result, take its distance from the mean and square it.
3. Average those squares, using the probabilities.

**Example.** You win $1 or lose $1 on a fair coin flip. The mean is 0. Both results are 1 away, so the variance is 1. Raise the stake to $3 and the mean is still 0, but the variance is 3² = 9. The square root of the variance is the **standard deviation**, which is back in dollars: $1 and $3. Lesson 22 builds on this.

**Common mistakes today:** treating outcomes as equally likely when they aren't (the **sum** of two dice is 7 much more often than 2); ignoring the base rate; adding probabilities for "at least one" and counting some cases twice; multiplying as if events were independent without checking.

## Worked example

How many flips, on average, to get **two heads in a row**? First with algebra, then by simulation. Type the code into `lessons/lesson21/worked.py`.

There are two situations to track, so use two unknowns. Let E₀ be the expected flips still needed from the start, and E₁ the expected flips still needed when the last flip was a head.

- From E₁: spend 1 flip. Half the time it's heads and you're done. Half the time it's tails and you're back at the start. So E₁ = 1 + ½E₀.
- From E₀: spend 1 flip. Half the time you move to E₁. Half the time you stay at the start. So E₀ = 1 + ½E₁ + ½E₀.

Put the first equation into the second: E₀ = 1 + ½(1 + ½E₀) + ½E₀ = 1.5 + 0.75E₀. Subtract 0.75E₀ from both sides: 0.25E₀ = 1.5, so **E₀ = 6**.

Three pieces of the code may be new:

- `random.random()` gives a random decimal from 0 up to (not including) 1, so it's below 0.5 half the time.
- `for _ in range(n)` is an ordinary loop. The name `_` says "I don't need the counter".
- `sum(f() for _ in range(n))` calls `f` n times and adds the results, like `sum` on a list comprehension without storing the list.

```python
# Lesson 21 worked example: flips until HH, checked by simulation.
import random

random.seed(1)


def flips_until_hh():
    flips = 0
    streak = 0
    while streak < 2:
        flips += 1
        if random.random() < 0.5:
            streak += 1
        else:
            streak = 0
    return flips


n = 100_000
print(sum(flips_until_hh() for _ in range(n)) / n)
```

Expected output:

```
6.00659
```

## Practice problems

**Timed: 3 minutes per problem, on paper first.** Write the exact answer as a Python number (`7 / 16` is fine) and Check. The answers stay hidden until you pass. These are classic interview puzzles, and they're meant to be hard. If the time runs out, open the hint and keep going without the clock. Then try the puzzle again from a blank page tomorrow.

:::problems practice

## Lab

:::lab lessons/lesson21/simulate.py
**Paper first, then simulate.** For each puzzle, write your paper answer at the top of the file as a comment **before** running anything. Then check it.

1. **Monty Hall.** A car is behind one of 3 doors. You pick one; the host, who knows where the car is, opens a different door with a goat. Should you switch?
2. **Rolls until a 6.** Expected number of rolls of a die to see a 6.
3. **Two envelopes.** One envelope has twice as much money as the other. You open one and see an amount. "The other is equally likely to be double or half, so switching gains 25% on average." Where is the flaw? Simulate with amounts x and 2x, where x is chosen from {10, 20, 40, 80}.

Starter code:

```python
"""Lesson 21 lab: check paper answers by simulation."""
import random

random.seed(21)
N = 200_000


def monty(switch):
    car = random.randrange(3)
    pick = random.randrange(3)
    # TODO 1: the host opens a door that is neither your pick nor the car
    #         (random.choice from a list comprehension); if switch, move your
    #         pick to the remaining closed door; return whether you win
    ...


stay = sum(monty(False) for _ in range(N)) / N
swap = sum(monty(True) for _ in range(N)) / N
print(f"Monty Hall: stay {stay:.4f}  switch {swap:.4f}  (paper: 1/3 and 2/3)")


def rolls_until_six():
    # TODO 2: count rolls of random.randint(1, 6) until a 6
    ...


avg = sum(rolls_until_six() for _ in range(N)) / N
print(f"rolls until a 6: {avg:.3f}  (paper: 6)")


def envelopes(switch):
    x = random.choice([10, 20, 40, 80])
    pair = [x, 2 * x]
    random.shuffle(pair)
    mine, other = pair
    # TODO 3: return the other envelope if switch, else mine
    ...


keep = sum(envelopes(False) for _ in range(N)) / N
swap_env = sum(envelopes(True) for _ in range(N)) / N
print(f"two envelopes: keep {keep:.2f}  always switch {swap_env:.2f}  (paper: equal, 56.25)")
```

Expected output when every TODO is done:

```
Monty Hall: stay 0.3344  switch 0.6661  (paper: 1/3 and 2/3)
rolls until a 6: 5.984  (paper: 6)
two envelopes: keep 56.32  always switch 56.11  (paper: equal, 56.25)
```

The simulated numbers wobble around the exact ones by about 0.001–0.01: that's sampling noise with 200,000 runs. Keeping and always switching are equal. The paradox's flaw is assuming "double or half, 50/50" whatever amount you see. With a real distribution of amounts, seeing 160 means the other envelope is certainly 80, and seeing 10 means it's certainly 20.

:::hint
TODO 1: a list comprehension with an `if` can keep only the doors the host is allowed to open; pass that list to `random.choice`. If you switch, a second list holds the doors that are neither your pick nor the opened one. It has exactly one item.
:::

:::hint
TODO 2: a `while True:` loop with a counter, returning when the roll is 6.
:::

:::hint
If your random numbers are consumed in a different order (e.g. you roll before choosing), your simulated numbers won't match the expected output exactly, but they should still be close to the paper answers. That's fine.
:::
:::

```bash
git add lessons/lesson21
git commit -m "Lesson 21: probability I; simulation checks"
git push
```

## Check yourself

1. State linearity of expectation. Does it need independence?
2. In Bayes' rule, what are the prior and the likelihood?
3. Why does switching win 2/3 of the time in Monty Hall?

## Optional bonus

:::problems bonus

## Answer key

:::reveal Drill answers
**Mental math**

1. 7/8 = **0.875**; 13/16 = **0.8125**.
2. √3 ≈ **1.73**; √30 ≈ **5.48**.
3. 1.05² = 1.1025, × 1.05 = **1.158** (1.157625).

**Expected value**

1. **2** (1/p with p = 1/2).
2. Winnings average (0 + 2 + 3 + 4 + 5 + 6) / 6 = 20/6 ≈ 3.33, minus the $1: **+$2.33** per game.

**Hidden-card market**

Nobody has information, so fair value is 5.5 for both of you. Whoever quotes gives the other side a free choice ("option"), but with no information that option is worth nothing on average; the edge comes from bad quotes. If either market is off-center, the other player wins by trading against it.

**Confidence intervals**

1. **32 teeth** (32 permanent teeth).
2. **1993** (January 22, 1993).
:::

:::reveal Check-yourself answers
1. E[X + Y] = E[X] + E[Y] for any random variables. No independence needed. That's why it's so powerful.
2. The prior is P(H), your belief before the evidence. The likelihood is P(E | H), how probable the evidence is if H is true.
3. Your first pick is right 1/3 of the time. The host's choice is forced to reveal a goat, so when your pick was wrong (2/3), the remaining door must have the car.
:::
