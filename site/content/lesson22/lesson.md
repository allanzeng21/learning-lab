# Lesson 22 · Probability II: distributions, variance, order statistics

**Goal:** recognize five common probability patterns, measure how risky a combination of bets is, find the expected maximum, and work out the best moment to stop in a simple game. You'll also see what a small edge does over many bets.

**Before you start:** finish Lesson 21. No NumPy.

## Today's plan

| Part | Minutes |
|---|---|
| Drill | 10 |
| Concept: five distributions, variance and covariance, expected maximum, gambler's ruin, when to stop | 30 |
| Worked example | 5 |
| Practice problems | 12 |
| Lab: price "take it or reroll", then simulate | 18 |

## Drill

**Mental math (4 min).** One round of Zetamac with the larger ranges. Then by hand:

1. 1/9 and 5/9 as decimals? 0.45 as a fraction?
2. √0.25, √2.25, √0.0004?
3. 400 × 1.05 × 0.95?

**Expected value (4 min).**

1. You roll a die repeatedly and stop the first time you roll a number **lower** than the previous roll. What is the expected number of rolls? (Hint: work out P(the first k rolls are all non-decreasing) and use E[N] = Σ P(N > k).) If that's too hard in 4 minutes, skip it, and do this one instead: **you draw 2 cards; what's the expected number of aces?**
2. What is the expected number of heads in 10 flips of a coin that lands heads 30% of the time? The variance?

**Hidden-card market (2 min).** 5 rounds, one card from 1–10 that your friend sees. Their payoff is now **twice** the card value. What market do you quote?

**Confidence intervals (1 min).** Give a 90% range for each.

1. What is the circumference of Earth at the equator, in kilometers?
2. In what year did Google hold its IPO?

:::drill

## Concept

This lesson builds on expected value and variance from Lesson 21. Each idea starts with a small example, then gives the general rule.

### 1. Five patterns worth recognizing

A **distribution** is the list of possible results with the probability of each. A few turn up so often that they have names. Learn to spot the story first; the formula comes second.

| Distribution | The story | Mean | Variance |
|---|---|---|---|
| **Binomial**(n, p) | how many successes in n independent tries | np | np(1 − p) |
| **Geometric**(p) | how many tries until the first success | 1/p | (1 − p)/p² |
| **Poisson**(λ) | how many events in a fixed time, averaging λ (say "lambda") | λ | λ |
| **Uniform**(a, b) | any value from a to b, all equally likely | (a + b)/2 | (b − a)²/12 |
| **Normal**(μ, σ²) | the bell curve: many small independent effects added up | μ | σ² |

**Binomial, step by step.** What's the chance of exactly 2 sixes in 3 rolls? One way is six, six, miss: 1/6 × 1/6 × 5/6 = 5/216. The miss could be in any of 3 places, and C(3, 2) = 3 counts them. Answer: 3 × 5/216 = 15/216 ≈ 0.069. In general:

P(exactly k successes) = C(n, k) × pᵏ × (1 − p)ⁿ⁻ᵏ

In Python: `math.comb(n, k) * p**k * (1 - p)**(n - k)`. For "at least k", add up the chances of k, k + 1, … up to n.

**Poisson, step by step.** A stock averages 3 trades a minute. The chance of exactly k trades in a minute is e⁻³ × 3ᵏ / k!, where e ≈ 2.718 is a fixed number like π. For k = 0 that's e⁻³ ≈ 0.05. In Python: `math.exp(-lam) * lam**k / math.factorial(k)`. Over a longer stretch, scale the average: 3 a minute is 6 in two minutes.

### 2. Variance: what happens when you combine bets

Lesson 21's definition was the average squared distance from the mean, μ (say "mew"). This shortcut gives the same number with less work:

Var(X) = E[X²] − μ²

For one die, E[X²] = (1 + 4 + 9 + 16 + 25 + 36)/6 = 91/6, and μ² = 3.5² = 49/4. The variance is 91/6 − 49/4 = **35/12** ≈ 2.92.

Three rules cover almost everything:

- **Shifting changes nothing. Scaling gets squared.** Var(aX + b) = a² × Var(X). Doubling a bet makes its variance 4 times as big.
- **For independent bets, variances add.** Three dice have variance 3 × 35/12 = 8.75.
- **In general, include how they move together:** Var(X + Y) = Var(X) + Var(Y) + 2 × Cov(X, Y).

**Covariance** is positive when X and Y tend to be high together, negative when one tends to be high while the other is low, and 0 when they're independent. To compute it: Cov(X, Y) = E[XY] − E[X] × E[Y].

**Standard deviations don't add.** To combine independent bets, add the variances and then take the square root. The sum of three dice has standard deviation √8.75 ≈ 2.96. One die has about 1.71, and 3 × 1.71 = 5.12 would be far too big. That gap is why spreading money over unrelated bets lowers your risk.

### 3. The expected maximum

What's the average of the **larger** of two random numbers between 0 and 1? The trick is to ask when the maximum is **small**: it's at most x only when **every** draw is at most x.

- One draw is at most x with probability x.
- Both are, with probability x × x = x².
- For n draws, the probability is xⁿ.

Averaging this out takes calculus, but the result is easy to remember: n random points split the line from 0 to 1 into n + 1 gaps that are equal **on average**. So the expected maximum of n draws is **n/(n + 1)**, and the expected minimum is **1/(n + 1)**.

For dice, "at most k" has probability k/6 per die. The maximum is **exactly** k when it's at most k but not at most k − 1:

P(max = k) = (k/6)ⁿ − ((k − 1)/6)ⁿ

For two dice, P(max = 2) = (2/6)² − (1/6)² = 3/36. Check it by listing: (1, 2), (2, 1), (2, 2).

### 4. Gambler's ruin: small edges, many bets

You start with $i and bet $1 at a time. You stop at $0 (ruin) or at your target, $N. You win each bet with probability p and lose with probability q = 1 − p.

- **Fair game** (p = ½): P(reach N before 0) = i/N. Starting halfway gives you 1/2.
- **Any other p:** let r = q/p. Then P(reach N before 0) = (1 − rⁱ) / (1 − rᴺ).

Try p = 0.49, which looks almost fair. Starting with $20 and aiming for $40, you succeed only about **31%** of the time. Each bet costs you 2 cents on average, and it takes hundreds of bets to get there, so the small losses pile up. Casinos and market makers sit on the other side of that arithmetic.

### 5. When to stop: work backwards

In a **fair** game with a limit on your money or time, no stopping rule changes your average result. "Quit when I'm $10 up" gives you many small wins and an occasional big loss, and they balance out.

Some games do reward a good stopping rule, because you're choosing between things of different value. For those, **start at the last decision and work backwards**.

**Example.** Flip a coin that pays $4 for heads and $0 for tails. You may keep the result or flip once more and take whatever comes. The last flip is worth $2 on average. So on the first flip, keep $4 (better than $2) and refuse $0 (worse than $2). The game is worth ½ × 4 + ½ × 2 = **$3**. The choice added $1.

**Common mistakes today:** adding standard deviations; using the binomial when you draw without putting things back; forgetting that a reroll can also come out worse.

## Worked example

This checks three results from the Concept section. Type it into `lessons/lesson22/worked.py`.

`random.Random(22)` makes a separate random generator with a fixed seed, so you get the same numbers every run. `max(rng.random() for _ in range(3))` draws three random numbers and keeps the largest.

```python
# Lesson 22 worked example: exact distributions vs simulation.
import math
import random

n, p = 10, 0.3
mean = sum(k * math.comb(n, k) * p**k * (1 - p)**(n - k) for k in range(n + 1))
var = sum(k**2 * math.comb(n, k) * p**k * (1 - p)**(n - k) for k in range(n + 1)) - mean**2
print(f"binomial(10, 0.3): mean {mean:.4f}  var {var:.4f}  (formulas: 3, 2.1)")

rng = random.Random(22)
draws = [max(rng.random() for _ in range(3)) for _ in range(100_000)]
print(f"E[max of 3 uniforms] simulated {sum(draws) / len(draws):.4f}  (formula: 0.75)")

r = 0.51 / 0.49
print(f"P(reach 40 before 0 from 20 at p=0.49) = {(1 - r**20) / (1 - r**40):.4f}")
```

Expected output:

```
binomial(10, 0.3): mean 3.0000  var 2.1000  (formulas: 3, 2.1)
E[max of 3 uniforms] simulated 0.7506  (formula: 0.75)
P(reach 40 before 0 from 20 at p=0.49) = 0.3100
```

## Practice problems

:::problems practice

## Lab

:::lab lessons/lesson22/reroll.py
**Price a game: take the roll or reroll once.** You roll a die and can keep the value (in dollars) or reroll once and keep the second roll whatever it is. What's the optimal rule, and what should you pay to play? Then extend it to more rerolls and check by simulation.

Work **backwards**: with 0 rerolls left the game is worth 3.5. With 1 reroll left, keep a face if it beats the value of rerolling. So the value is the average over faces of max(face, value with one fewer reroll).

Starter code:

```python
"""Lesson 22 lab: optimal stopping for take-or-reroll."""
import random
from fractions import Fraction


def game_value(rerolls):
    """Exact value of the game with this many rerolls allowed, as a Fraction."""
    # TODO 1: base case: 0 rerolls -> Fraction(7, 2)
    # TODO 2: otherwise: cont = game_value(rerolls - 1);
    #         return the average over faces 1..6 of max(Fraction(face), cont)
    ...


for k in range(4):
    v = game_value(k)
    keep = [f for f in range(1, 7) if f > (game_value(k - 1) if k else 99)]
    print(f"rerolls allowed {k}: value {v} = {float(v):.4f}   keep first roll if >= {min(keep) if keep else '-'}")


def play(threshold, rng):
    """One game with one reroll: keep the first roll if it's >= threshold."""
    # TODO 3
    ...


rng = random.Random(22)
N = 200_000
for t in range(1, 7):
    avg = sum(play(t, rng) for _ in range(N)) / N
    print(f"keep if >= {t}: simulated {avg:.3f}")
```

`Fraction(7, 2)` means exactly 7/2. Fractions add, multiply and compare like ordinary numbers, but they never pick up rounding errors.

`game_value` calls **itself** with one fewer reroll. That's called recursion, and Lesson 7 covers it properly. Here it's just working backwards: the value with 2 rerolls needs the value with 1, which needs the value with 0, and that one you already know.

Expected output when every TODO is done:

```
rerolls allowed 0: value 7/2 = 3.5000   keep first roll if >= -
rerolls allowed 1: value 17/4 = 4.2500   keep first roll if >= 4
rerolls allowed 2: value 14/3 = 4.6667   keep first roll if >= 5
rerolls allowed 3: value 89/18 = 4.9444   keep first roll if >= 5
keep if >= 1: simulated 3.499
keep if >= 2: simulated 3.917
keep if >= 3: simulated 4.168
keep if >= 4: simulated 4.260
keep if >= 5: simulated 4.164
keep if >= 6: simulated 3.919
```

With one reroll the fair price is **$4.25**: keep 4, 5 or 6 and reroll 1, 2 or 3. The simulation agrees: threshold 4 is best, and both "too greedy" (6) and "too timid" (2) lose about 34 cents. As a market maker you'd quote around 4.25, e.g. 4.00 @ 4.50. With more rerolls the value climbs toward 6, but more and more slowly.

:::hint
TODO 2: for each face you get the better of two numbers: the face itself, or `cont`. Start a total at 0, loop over the six faces adding the better one each time, then divide by 6.
:::

:::hint
TODO 3: `first = rng.randint(1, 6)`; if it's `>= threshold` return it; otherwise return a fresh `rng.randint(1, 6)`.
:::

:::hint
If your simulated numbers are a little different, check you call `rng.randint` for the second roll **only** when rerolling; extra calls shift the random sequence. The best threshold should still be 4.
:::
:::

```bash
git add lessons/lesson22
git commit -m "Lesson 22: distributions; take-or-reroll pricing lab"
git push
```

## Check yourself

1. Var(X + Y) when X and Y are independent? When they're perfectly correlated with equal variance?
2. Expected maximum of 4 independent Uniform(0, 1) draws?
3. Why does a 49% game turn a 50% chance into about 31% when you play many rounds?

## Optional bonus

:::problems bonus

## Answer key

:::reveal Drill answers
**Mental math**

1. 1/9 = **0.111…**, 5/9 = **0.556**; 0.45 = **9/20**.
2. **0.5**, **1.5**, **0.02**.
3. 400 × 1.05 = 420, × 0.95 = **399**. Up 5% then down 5% loses 0.25%.

**Expected value**

1. Non-decreasing sequences of k rolls number C(k + 5, 5), so P(N > k) = C(k + 5, 5) / 6ᵏ, and summing over k ≥ 0 gives 1/(1 − 1/6)⁶ = (6/5)⁶ ≈ **2.99**. The easier one: 2 × 4/52 = **2/13 ≈ 0.154** aces (linearity).
2. Mean np = **3**; variance np(1 − p) = **2.1**.

**Hidden-card market**

The payoff is 2 × card, so fair value is 2 × 5.5 = **11** and every uncertainty doubles too: quote something like **9 @ 13**, twice as wide as for the card itself.

**Confidence intervals**

1. **40,075 km** (about 40,075 km).
2. **2004** (August 19, 2004).
:::

:::reveal Check-yourself answers
1. Independent: Var(X) + Var(Y). Perfectly correlated with equal variance σ²: σ² + σ² + 2σ² = 4σ² (the standard deviation doubles).
2. n/(n + 1) = **4/5 = 0.8**.
3. Each bet loses 2 cents on average, and reaching $40 from $20 takes hundreds of bets. The small drift adds up and dominates the noise, so ruin becomes much more likely than in a fair game.
:::
