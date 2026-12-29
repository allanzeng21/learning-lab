# Content format for the btc-prep site

This file is the contract for lesson content. The site (`site/js/lesson.js`) renders it and
`site/tools/validate_content.py` enforces it. If you add or edit a lesson, follow this file
exactly, then run the validator from the repo root:

```bash
uv run python site/tools/validate_content.py
```

It must print `0 error(s)`. Fix every `ERROR` line before committing.

## Files

```
site/content/
  index.json                 all 40 lessons; which ones are available
  lessonNN/                  NN is two digits: lesson01 … lesson40 (supplements: lesson04a)
    lesson.md                everything except the practice/bonus problems
    problems.json            the in-browser problems (specs, starter code, tests)
    help.json                hints, answer and walkthrough for every problem
    drill.json               interactive drill questions, answers, and Zetamac fields
    quiz.json                optional: multiple-choice questions for the Practice tab
```

## index.json

```json
{
  "lessons": [
    {"n": 1, "title": "Setup, how Python runs, types", "phase": "Phase 1 · Foundations", "available": true, "quiz": true},
    {"n": 2, "title": "Control flow", "phase": "Phase 1 · Foundations", "available": true, "quiz": true}
  ]
}
```

- The **core** lessons are n = 1 … 40, in order. Every entry has exactly these five keys, plus
  `part` for a supplement.
- A **supplement** is an extra lesson that sits between two core lessons without renumbering
  anything: `{"n": 4, "part": "a", ...}` comes right after lesson 4 (and before `4b`, if any).
  Its folder is `lesson04a/`, its URL `#/lesson/04a`, its title line `# Lesson 4A · Title`,
  its JSON `"lesson"` is the string `"4A"`, its problem and drill ids start `l04a-`, and its
  lab path is `lessons/lesson04a/<file>.py`. Everything else follows the core rules.
- `title` is the lesson title without the number. It must match line 1 of `lesson.md`.
- `phase` is the name of the lesson's unit. The sidebar and home page group lessons by `UNITS` in
  `site/js/app.js`, not by `phase`, so a new lesson goes in both places with the same name.
- `available: true` makes the lesson a link and requires `lessonNN/` to exist and validate.
  `false` shows a greyed-out title. To publish a new lesson, write its folder, then flip
  this to `true`.
- `quiz` is `true` when the lesson folder has a `quiz.json` and `false` when it doesn't. The site
  uses it to skip loading files that don't exist; the validator checks that it matches.

## lesson.md

Markdown (GitHub style: tables, fenced code with a language tag) plus a few `:::` directives.

### Required structure

Line 1 is exactly `# Lesson N · Title` (N without a leading zero, then space, middle dot `·`
U+00B7, space, the title from index.json). After it, these level-2 headings appear exactly
once each, in this order, and no other `## ` headings are allowed:

1. `## Today's plan`
2. `## Drill`
3. `## Concept`
4. `## Worked example`
5. `## Practice problems`
6. `## Lab`
7. `## Check yourself`
8. `## Optional bonus`
9. `## Answer key`

Use `###` and below freely inside sections. No other `# ` heading after line 1.

### Directives

A directive opens on its own line starting with `:::` and closes on its own line containing
only `:::`. Directive lines inside fenced code blocks are ignored (they are just code).

| Directive | Argument | Renders as | Where |
|---|---|---|---|
| `:::reveal Label` | button label (required) | hidden content behind a "Reveal: Label" button | anywhere; inside `:::lab` allowed |
| `:::hint` | none | one hint; consecutive hint blocks form a group shown one at a time ("Show hint 1 of 3") | anywhere; normally inside `:::lab` |
| `:::lab lessons/lessonNN/file.py` | repo path of the lab file | a lab card with the path, a copy button and the `uv run python …` command | under `## Lab` (at least one) |
| `:::placeholder` | none | a yellow "Missing content" box | anywhere; lists what is missing |
| `:::problems practice` | single line, no closing | the practice problems from problems.json | exactly once, under `## Practice problems` |
| `:::problems bonus` | single line, no closing | the bonus problems | exactly once under `## Optional bonus` if any bonus problems exist |
| `:::drill` | single line, no closing | the interactive drill panel from drill.json | at most once, under `## Drill`, required iff `drill.json` exists |

Nesting: `:::reveal`, `:::hint` and `:::placeholder` may sit inside `:::lab`; nothing else nests.
Headings may not appear inside a directive.

### What goes behind Reveal

- Drill answers and Check-yourself answers: everything under `## Answer key` must be inside
  `:::reveal` blocks (blank lines may sit between them). Use `:::reveal Drill answers` and
  `:::reveal Check-yourself answers`.
- Lab hints: 2–3 `:::hint` blocks inside the `:::lab` block, easiest first. Never put a lab
  solution anywhere.

### Labs

The lab block holds the spec, the full starter code in a ```` ```python ```` fence (the copy
button is added automatically), and the expected output after each TODO or at the end. The
learner writes it in the browser editor's Lab tab, or in VS Code at the path given, and presses
**Check Lab**. Nothing has to be committed or pushed, so don't end a lab with git commands.

## problems.json

```json
{
  "lesson": 4,
  "problems": [ { ...problem... } ]
}
```

Top level has exactly `lesson` (the integer N) and `problems`. There are **4 or 5** problems
with `"section": "practice"` and **0 to 2** with `"section": "bonus"`, listed in display order.

### Problem

| Key | Required | Meaning |
|---|---|---|
| `id` | yes | `lNN-short-name`, lowercase letters, digits and hyphens, unique across the site. Never rename it: progress is saved by id. |
| `title` | yes | short title, e.g. `"Running maximum"` |
| `section` | yes | `"practice"` or `"bonus"` |
| `spec` | yes | markdown: what to write, the signature, example calls and their results |
| `starter` | yes | starter code. Must be valid Python and must fail every test (use `...` bodies). Never a solution. |
| `tests` | yes | non-empty list of tests (below) |
| `hint` | no | one markdown string, shown after the hints in `help.json` |
| `packages` | no | list drawn from `"numpy"`, `"pandas"`, `"scipy"`; loaded only for this problem |
| `files` | no | `{"name.csv": "file text"}` written to the working folder before the code runs |
| `hide_expected` | no | `true` hides expected values on failure (for predict-the-output problems) |

### Tests

Check runs the learner's whole program first (its output is captured), then each test in
order, in the same namespace. Every test is one of:

| Shape | Passes when |
|---|---|
| `{"call": "f(1, 2)", "expected": "3"}` | the expression's value equals `expected` |
| `{"call": "f(-1)", "raises": "ValueError"}` | the expression raises that exception (or a subclass) |
| `{"call": "show(2)", "stdout": "2\n"}` | the expression prints exactly that (may be combined with `expected`) |
| `{"stdout": "Total: 3\n"}` | the whole program printed exactly that |

- `expected` is Python source for a literal: numbers, strings, `True/False/None`, lists, tuples,
  dicts, sets, plus `Decimal('1.10')`, `Fraction(1, 3)`, `inf`, `nan`, and the type names
  `int`, `float`, `str`, `bool`, `list`, `dict` (for "what does type(x) give?"). It is a string in JSON:
  `"expected": "[100, 102, 102]"`, `"expected": "'AAPL'"`, `"expected": "None"`.
- Comparison: types must match (a list is not a tuple, `True` is not `1`), except that any real
  number may stand in for an expected float (an expected `Decimal` needs a `Decimal`, and an
  expected int needs an int). Floats compare with tolerance `tol`
  (default `1e-9`, relative and absolute); set `"tol": 0.01` when a rounded answer is fine.
- stdout comparison ignores trailing spaces on each line and trailing blank lines.
- Optional per test: `"name"` (label shown instead of the call), `"hide_expected": true`,
  `"passes_on_stub": true` (only for a test that legitimately passes on the starter, e.g. an
  edge case that expects `None`; the validator otherwise rejects tests that pass on the starter).
- Variables can be tested too: `{"call": "answer_a", "expected": "[99, 20, 30]"}`.
- Code may not call `input()`; random code must set a seed so expected values are fixed.
- 5-second limit in the browser. Keep tests fast.

### Rules that keep the site honest

- Answers to problems belong only in `help.json`, where the site shows them after "Give up".
  Never put one in a spec, starter or `hint`. Lab solutions are never published.
- Every expected value must come from running the answer, never from mental arithmetic. The
  validator runs each answer in `help.json` against the problem's tests.
- Teach before you test: a problem may only use syntax taught in this or an earlier lesson.

## help.json

What the "Need a hand?" box under each problem shows. Every problem, practice and bonus, needs an entry.

```json
{
  "lesson": 4,
  "help": {
    "l04-running-max": {
      "hints": ["After 100 and 102, the third price is 101. Why is the third result still 102?"],
      "answer": "def running_max(prices):\n    out = []\n    ...\n",
      "walkthrough": ["`best` holds the highest price so far.", "At 101, `best` stays 102."]
    }
  }
}
```

- `lesson` is the same value as in `problems.json`, and `help` has one entry for each problem id.
- `hints` is a list of markdown strings, easiest first. The problem's own `hint`, if it has one, is
  shown last. Together there must be at least two.
- Write each hint about **this** problem: its numbers, its edge case, the step people miss. If the
  same hint would fit another problem, rewrite it. Two problems in a lesson can't share a first hint.
- `answer` is the complete program, including any given code. It must pass every test and use only
  syntax taught by this lesson or earlier.
- `walkthrough` is a list of at least two markdown steps, shown numbered under the answer. Follow
  the example from the spec through the code, and say why the edge cases work.
- Opening a hint or the answer is recorded, so the next pass counts as "passed with help".

## lab.json

What **Check Lab** runs. Every lesson needs one. It must never contain a lab solution.

```json
{
  "lesson": 6,
  "files": {"lessons/lesson06/fills.csv": "time,side,qty,symbol,price\n"},
  "tests": [
    {"name": "Your program's output", "stdout": "loaded 5 fills, skipped 4\n"},
    {"call": "net_positions([])", "expected": "{}"}
  ]
}
```

The lab runs like `uv run python <path>` from the repo root: `__file__`, `sys.argv` and the working
folder match, and `sys.exit(0)` is fine. Give `tests`, or `self_check` for open research.

| Key | Meaning |
|---|---|
| `tests` | the same shapes as in problems.json, plus the four below |
| `self_check` | a list of statements the learner ticks to mark the lab done, when there is no single right answer |
| `packages` | from `numpy`, `pandas`, `scipy`, `matplotlib`, `statsmodels`, `scikit-learn` |
| `seconds` | time limit for Run and Check, 5 if absent. Browser Python is several times slower than yours |
| `files`, `fetch` | data files: `{path: text}`, or `{path: name of a file in this lesson's folder}` |
| `needs` | other labs it imports: `{"16": "lessons/lesson16/engine.py"}`. The learner's own Lab tab code is used |
| `argv`, `outputs` | command-line arguments; files the lab writes, deleted before each run |
| `import_only` | `true` when Check should skip the `if __name__ == "__main__":` block because it is slow |
| `check_note`, `not_checked` | markdown: what Check does differently, and what the learner must still review |

| Extra test shape | Passes when |
|---|---|
| `{"setup": "p = Position('X')", "call": …}` | as usual, after running `setup`. Later tests can use its names |
| `{"stdout": …, "tail": true}` | the program's output **ends** with this |
| `{"match": {"example line": "regex"}}` | every pattern is found, for lines with timings or random numbers |
| `{"rerun": {"qty": "3"}, "stdout": …}` | the output is this after changing the first top-level `qty = …` |

- `stdout` and `match` lines must appear in the lesson's Lab section; the validator checks.
- Call only names the starter or spec gives. Work out expected values by running your private solution.
- The validator runs the tests on the starter, which must fail. It can't run a solution, so before
  publishing, run your private one in the site's own editor and see Check Lab pass.

## drill.json

```json
{
  "lesson": 1,
  "zetamac": {
    "fields": [
      {"key": "zetamac1", "label": "Zetamac · default ranges"},
      {"key": "zetamac2", "label": "Zetamac · second round"}
    ]
  },
  "items": [
    {
      "id": "l01-p1",
      "label": "Probability 1",
      "group": "probability",
      "kind": "value",
      "prompt": "Two fair coins: probability both land heads?",
      "format": "probability",
      "answer": 0.25,
      "tol": 0.005,
      "note": "1/4"
    },
    {
      "id": "l01-c1",
      "label": "CI 1",
      "group": "ci",
      "kind": "interval",
      "prompt": "How many people live in the United States?",
      "truth": 340000000,
      "unit": "people",
      "note": "US Census estimate, mid-2020s"
    }
  ]
}
```

- Top level has `lesson` (integer `N`), `items` (non-empty list), and optional `zetamac` (`{"fields": [{"key": "zetamac1"|"zetamac2", "label": "..."}]}`).
- Every item has `id` (`lNN-short-name`, globally unique, never renamed), `label`, `group` (`"math"`, `"probability"`, or `"ci"`), `kind` (`"value"` or `"interval"`), and `prompt`.
- `"value"` items require numeric `answer`, with optional `format` (`"number"` default, `"probability"` where `%` divides by 100, `"percent"` where the answer itself is a percentage), `tol`, `unit`, `note`, and `placeholder`.
- `"interval"` items require numeric `truth` (no `answer`, `tol`, or `format`), with optional `unit` and `note`.
- Every answer in `drill.json` must match the lesson's `:::reveal Drill answers`.

## quiz.json (optional)

Multiple-choice questions for the Practice tab, the mistake log and the question bank.

```json
{
  "lesson": 4,
  "questions": [
    {
      "id": "q04-01",
      "kind": "predict",
      "prompt": "What does this print?",
      "code": "print(\"MSFT\"[1:3])",
      "options": ["`SF`", "`MSF`", "`SFT`", "`MS`"],
      "answer": 0,
      "explain": "A slice `[1:3]` starts at index 1 and stops **before** index 3."
    }
  ]
}
```

- `id` is `qNN-01`, `qNN-02`, … (`q04a-01` for a supplement). Never renumber: answers are saved by id.
- `kind` is `predict` (what does the code print), `error` (which exception does it raise) or `concept` (no code).
- `options` has 2–5 distinct markdown strings; `answer` is the index of the correct one. The site shuffles the options every round, so put the correct one wherever you like.
- `explain` is markdown shown after answering. Say *why*, not just what.
- **The validator runs every `predict` and `error` snippet.** For `predict`, the correct option (backticks stripped; `` `8`, then `None` `` means two lines; `nothing` means no output) must equal what the code prints, and no other option may also match. For `error`, the correct option must be the exception's class name.
- Teach before you test: only syntax from this lesson or earlier.

## Full example

`site/content/lesson04/problems.json` (one problem shown):

```json
{
  "lesson": 4,
  "problems": [
    {
      "id": "l04-running-max",
      "title": "Running maximum",
      "section": "practice",
      "spec": "Write `running_max(prices)`: return a **new** list where item `i` is the highest price seen up to index `i`.\n\n```python\nrunning_max([100, 102, 101, 105, 103])  # [100, 102, 102, 105, 105]\nrunning_max([])                          # []\n```",
      "starter": "def running_max(prices):\n    ...\n",
      "hint": "Keep a variable `best` with the highest price so far, and append it on every pass of the loop.",
      "tests": [
        {"call": "running_max([100, 102, 101, 105, 103])", "expected": "[100, 102, 102, 105, 105]"},
        {"call": "running_max([50])", "expected": "[50]"},
        {"call": "running_max([])", "expected": "[]"}
      ]
    }
  ]
}
```

`site/content/lesson04/lesson.md` (shortened):

````markdown
# Lesson 4 · Strings and lists

**Goal:** turn messy text into clean data with string methods and lists.

## Today's plan

| Part | Minutes |
|---|---|
| Drill | 10 |
| Concept | 15 |

## Drill

1. 47 × 6
2. Two dice: probability the sum is 7?

## Concept

### Methods
A **method** is a function that belongs to an object …

## Worked example

```python
line = " aapl 100 189.50 "
parts = line.strip().split()
```

## Practice problems

Write these in the editors below. Press **Check** to run the tests.

:::problems practice

## Lab

:::lab lessons/lesson04/lab_parse_orders.py
Turn `"BUY 100 AAPL @ 189.50"` into `['BUY', 100, 'AAPL', 189.5]`.

```python
def parse_order(line):
    # TODO 1: strip and split
    ...
```

Expected output:

```
BUY 100 AAPL @ 189.50 -> ['BUY', 100, 'AAPL', 189.5]
```

:::hint
`len(parts)` tells you how many pieces there are.
:::

:::hint
`"25O".isdigit()` is `False` because of the letter O.
:::
:::

## Check yourself

1. What does `"abc"[1:]` give?

## Optional bonus

:::problems bonus

## Answer key

:::reveal Drill answers
1. 282
2. 6/36 = 0.167
:::

:::reveal Check-yourself answers
1. `'bc'`
:::
````

## Publishing a new lesson (checklist)

1. Create `site/content/lessonNN/lesson.md`, `problems.json`, `help.json`, `lab.json`, and `drill.json` (with `:::drill` at the end of `## Drill`) as above.
2. Run the validator for the lesson. Every answer in `help.json` must pass its tests, and every
   starter must fail them.
3. Run any lab starter code once to make sure it parses, and run your private lab solution to
   produce the expected output you print in the lesson (copy it character for character). Then
   paste that solution into the lesson's Lab tab and see **Check Lab** pass.
4. In `index.json`, set `"available": true` and the right `quiz` value for lesson N. Add the lesson
   to `UNITS` in `site/js/app.js` if it isn't there.
5. Run the validator with no arguments: `0 error(s)`.
6. Commit and push; GitHub Actions deploys the site.
