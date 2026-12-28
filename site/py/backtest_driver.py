"""Backtest sandbox: asks the learner's decide() for one position per day.

Runs through checker.run_code, in the browser and in tests/verify_backtest.py. The page passes
strategy.py and backtest_input.json as files, and scores the returned positions itself.
decide(history) only ever receives the closes up to the previous day, so it cannot look ahead
unless the page asks for the deliberate one-day leak.
"""
import json
import math
import random
import sys


def positions(decide, prices, leak=False):
    out = []
    for day in range(1, len(prices)):
        value = decide(prices[: day + 1 if leak else day])  # a new list each day: safe to modify
        try:
            number = float(value)
        except (TypeError, ValueError):
            number = math.nan
        if not -1 <= number <= 1:  # also catches nan
            raise ValueError(f"On day {day}, decide returned {value!r:.80}. Return a number from -1 to 1.")
        out.append(round(number, 6))
    return out


def main():
    with open("backtest_input.json", encoding="utf-8") as fh:
        data = json.load(fh)
    with open("strategy.py", encoding="utf-8") as fh:
        source = fh.read()
    random.seed(0)  # the same code gives the same result every time
    namespace = {"__name__": "__main__"}
    exec(compile(source, "<your code>", "exec"), namespace)
    if not callable(namespace.get("decide")):
        raise NameError("Your code needs a function called decide(history)")
    result = positions(namespace["decide"], data["prices"], data["leak"])
    printed = sys.stdout.getvalue()
    sys.stdout.seek(0)
    sys.stdout.truncate()
    print(json.dumps({"positions": result, "printed": printed[:2000]}, separators=(",", ":")))
