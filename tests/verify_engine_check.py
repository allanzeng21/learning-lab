"""Check your engine: the driver, through the same run_code path the browser uses.

No working engine is included, because Lesson 16 leaves that to the learner. The stand-in below
looks up the right answer for the calls made so far, and each test breaks it in one way.
"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

site = Path(__file__).resolve().parents[1] / "site"
sys.path.insert(0, str(site / "py"))
from checker import run_code  # noqa: E402

RUN = "import importlib; importlib.invalidate_caches(); import engine_driver; engine_driver.main()"
CASES = subprocess.run(
    ["node", "--input-type=module", "-e",
     f"import {{engineCases}} from {json.dumps((site / 'js/engine-cases.js').as_uri())}; console.log(JSON.stringify(engineCases()))"],
    capture_output=True, text=True, check=True).stdout
cases = json.loads(CASES)
STAND_IN = f"""import json
from dataclasses import dataclass

@dataclass
class Trade:
    buy_id: str
    sell_id: str
    price: int
    qty: int

KNOWN = {{}}
for case in json.loads({CASES!r}):
    for i, want in enumerate(case["want"]):
        KNOWN[json.dumps(case["steps"][:i + 1])] = want

class Engine:
    def __init__(self):
        self.calls, self.now = [], dict(best_bid=None, best_ask=None, bids=[], asks=[])
    def look_up(self, *call):
        self.calls.append(call)
        self.now = KNOWN[json.dumps(self.calls)]
        if self.now["result"] == "ValueError":
            raise ValueError("bad order")
        return self.now["result"]
    def submit(self, order_id, side, qty, price=None):
        return [Trade(*t) for t in self.look_up("submit", order_id, side, qty, price)]
    def cancel(self, order_id):
        return self.look_up("cancel", order_id)
    def best_bid(self):
        return self.now["best_bid"]
    def best_ask(self):
        return self.now["best_ask"]
    def depth(self, side):
        return [tuple(x) for x in self.now["bids" if side == "BUY" else "asks"]]

if __name__ == "__main__":
    raise SystemExit("the demo must not run")
print("printing while loading is fine")
"""


def run(code):
    return run_code(RUN, {"engine_code.py": code, "engine_cases.json": CASES})


def check(old="", new=""):
    assert old in STAND_IN, old
    result = run(STAND_IN.replace(old, new) if old else STAND_IN)
    assert not result["error"], result["error"]
    assert "engine" not in sys.modules
    miss = json.loads(result["stdout"])["miss"]
    return miss and {**miss, "case": cases[miss["case"]]["name"]}


def where(miss):
    return miss["case"], miss["step"], miss["call"]


os.chdir(tempfile.mkdtemp())
assert check() is None, "right answers all pass"
SUBMIT = '        return [Trade(*t) for t in self.look_up("submit", order_id, side, qty, price)]\n'

miss = check(SUBMIT, '        print("sending", order_id)\n' + SUBMIT.replace("Trade(*t)", "Trade(t[0], t[1], price or t[2], t[3])"))
assert where(miss) == ("Trades use the waiting order's price", 1, "submit"), miss
assert miss["fills"] == [["b1", "s1", 105, 4]] and miss["want"] == [["b1", "s1", 100, 4]] and miss["printed"] == "sending b1\n"
assert miss["watch"] and not miss["shared"]

miss = check('return self.look_up("cancel", order_id)', 'return self.look_up("cancel", order_id) or None')
assert (*where(miss), miss["want"], miss["value"]) == ("The lesson's demo", 7, "cancel", "False", "None"), miss
assert check('return self.look_up("cancel", order_id)', 'return int(self.look_up("cancel", order_id))')["value"] == "1", "1 isn't True"
miss = check('        return self.now["best_ask"]', '        return self.now["best_ask"] or 0')
assert (*where(miss), miss["want"], miss["value"]) == ("The lesson's demo", 9, "best_ask", "None", "0"), miss
miss = check('return [tuple(x) for x in self.now["bids" if side == "BUY" else "asks"]]', 'return [tuple(x) for x in self.now["bids" if side == "BUY" else "asks"]][::-1]')
assert (*where(miss), miss["args"], miss["want"]) == ("The lesson's demo", 1, "depth", ["SELL"], "[(10005, 50), (10010, 100)]"), miss
miss = check('            raise ValueError("bad order")\n', "            return []\n")
assert (*where(miss), miss["want"], miss["fills"]) == ("Bad orders are refused", 1, "submit", "ValueError", []), miss
miss = check(SUBMIT, SUBMIT.replace("[Trade(*t)", "[t").replace("return", "return None and"))
assert (*where(miss), miss["value"]) == ("The lesson's demo", 0, "submit", "None"), "the untouched starter returns None"

# Crashes name the learner's line, and endless loops are stopped at the call where they happen.
miss = check(SUBMIT, '        if order_id == "b3": {}[10005]\n' + SUBMIT)
assert where(miss) == ("The lesson's demo", 5, "submit") and "in submit\nKeyError: 10005" in miss["error"], miss
miss = check(SUBMIT, '        while order_id == "m1":\n            try: pass\n            except Exception: pass\n' + SUBMIT)
assert where(miss) == ("The lesson's demo", 8, "submit") and miss["loop"], miss

# Reading best_bid() after every call hides a submit() that relies on it, so a second pass doesn't.
code = STAND_IN.replace("    def best_bid(self):\n", "    def best_bid(self):\n        self.clean = len(self.calls)\n").replace(
    SUBMIT, '        if order_id == "b3" and getattr(self, "clean", 0) != len(self.calls): return []\n' + SUBMIT)
miss = json.loads(run(code)["stdout"])["miss"]
assert (miss["case"], miss["step"], miss["watch"], miss["shared"]) == (0, 5, False, False), miss

# State kept in the class body leaks from one Engine() to the next.
miss = check(SUBMIT, '        Engine.seen = getattr(Engine, "seen", 0) + 1\n        if Engine.seen > 20: return []\n' + SUBMIT)
assert miss["shared"], miss

for code, message in [("class Engine\n", "SyntaxError"), ("x = 1\n", "a class called Engine"), ("while True: pass\n", "never ends")]:
    assert message in run(code)["error"], code
miss = json.loads(run("class Engine:\n    def __init__(self):\n        self.x = y\n")["stdout"])["miss"]
assert miss["call"] == "Engine" and "line 3, in __init__\nNameError" in miss["error"], miss
print(f"Verified Check your engine: {sum(len(c['steps']) for c in cases)} calls, first difference, crashes, endless loops and shared state.")
