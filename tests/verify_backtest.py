"""Backtest sandbox driver, through the same run_code path the browser uses."""
import json
import os
import sys
import tempfile
from pathlib import Path

site = Path(__file__).resolve().parents[1] / "site"
sys.path.insert(0, str(site / "py"))
from checker import run_code  # noqa: E402

RUN = "import importlib; importlib.invalidate_caches(); import backtest_driver; backtest_driver.main()"


def run(code, prices=(100, 101, 99, 102), leak=False):
    return run_code(RUN, {"strategy.py": code, "backtest_input.json": json.dumps({"prices": prices, "leak": leak})})


def positions(code, **options):
    result = run(code, **options)
    assert not result["error"], result["error"]
    return json.loads(result["stdout"])


os.chdir(tempfile.mkdtemp())
seen = "def decide(history):\n    print(history)\n    return len(history) / 10\n"
honest = positions(seen)
assert honest["positions"] == [0.1, 0.2, 0.3], "day t is decided from the closes before day t"
assert honest["printed"] == "[100]\n[100, 101]\n[100, 101, 99]\n"
assert positions(seen, leak=True)["positions"] == [0.2, 0.3, 0.4], "the leak shows exactly one extra close"
assert positions("def decide(history):\n    history.clear()\n    return -1\n")["positions"] == [-1, -1, -1]
dice = "import random\ndef decide(history):\n    return random.uniform(-1, 1)\n"
assert positions(dice) == positions(dice), "the same code must give the same result"
assert len(positions("print('x' * 50000)\ndef decide(history):\n    return 0\n")["printed"]) == 2000
for code, message in [
    ("def decide(history):\n    pass\n", "On day 1, decide returned None"),
    ("def decide(history):\n    return 2\n", "Return a number from -1 to 1"),
    ("def decide(history):\n    return float('nan')\n", "decide returned nan"),
    ("x = 1\n", "function called decide(history)"),
    ("def decide(history):\n    return history[9]\n", "line 2, in decide"),
    ("def decide(history)\n", "SyntaxError"),
]:
    error = run(code)["error"]
    assert error and message in error, (code, error)
print("Verified the backtest driver: no look-ahead, one-day leak, repeatable runs and clear errors.")
