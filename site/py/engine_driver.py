"""Check your engine: runs a learner's Lesson 16 engine and stops at the first wrong answer.

Runs through checker.run_code, in the browser and in tests/verify_engine_check.py. The page passes
engine_code.py and engine_cases.json, which holds the calls and the right answers, as files.

Each case runs twice. First the best prices and depth are read after every call, to find the earliest
difference. Then only the calls' own results are compared: reading best_bid() can tidy away
cancelled orders, which would hide an engine whose submit() forgets to.
"""
import json
import sys
import types
from contextlib import redirect_stdout

from checker import USER_FILE, _Cap, _user_traceback

LINES = 200_000  # per call. The largest case needs a few hundred


class TooLong(BaseException):
    """Not an Exception, so the learner's own `except Exception` can't swallow it."""


def limited(work):
    """work(), stopped once the learner's code has run LINES lines."""
    left = LINES

    def local(_frame, event, _arg):
        nonlocal left
        if event == "line":
            left -= 1
            if left < 0:
                raise TooLong
        return local

    old = sys.gettrace()
    sys.settrace(lambda frame, _event, _arg: local if frame.f_code.co_filename == USER_FILE else None)
    try:
        return work()
    finally:
        sys.settrace(old)


def plain(call, value):
    """The value in the same shape as the right answer, or unchanged when it can't be."""
    if call == "submit" and isinstance(value, (list, tuple)):
        try:
            return [[t.buy_id, t.sell_id, t.price, t.qty] for t in value]
        except AttributeError:
            return value
    if call == "depth" and isinstance(value, (list, tuple)):
        return [list(x) if isinstance(x, (list, tuple)) else x for x in value]
    return value


def same(got, want):
    # `is` for True, False and None, so that 1 doesn't pass for True.
    return got is want if want is None or isinstance(want, bool) else not isinstance(got, bool) and bool(got == want)


def text(call, value):
    if call == "depth" and isinstance(value, list):
        value = [tuple(x) if isinstance(x, list) else x for x in value]
    try:
        out = repr(value)
    except Exception as exc:  # noqa: BLE001 - a broken __repr__ shouldn't hide the answer
        out = f"a {type(value).__name__} whose repr raises {type(exc).__name__}"
    return out if len(out) <= 600 else out[:600] + "…"


def compare(call, args, work, want):
    """None if work() gives the right answer, otherwise what it gave."""
    printed = _Cap()
    report = {"call": call, "args": args, "want": want if call == "submit" else text(call, want)}
    try:
        with redirect_stdout(printed):
            got = limited(work)
            value = plain(call, got)
            right = want != "ValueError" and same(value, want)
        if right:
            return None
        fills = call == "submit" and isinstance(value, list)
        report |= {"fills": value} if fills else {"value": text(call, value)}
    except TooLong:
        report["loop"] = True
    except Exception as exc:  # noqa: BLE001 - we report everything
        if want == "ValueError" and isinstance(exc, ValueError):
            return None
        report["error"] = _user_traceback(exc)
    return {**report, "printed": printed.getvalue()[:2000]}


def load(source):
    # A real module, because dataclasses look their own module up.
    module = sys.modules["engine"] = types.ModuleType("engine")
    limited(lambda: exec(compile(source, USER_FILE, "exec"), module.__dict__))
    return module


def run_case(module, case, watch):
    made = []
    miss = compare("Engine", [], lambda: made.append(module.Engine()), None)
    if miss:
        return {**miss, "step": 0}
    engine = made[0]
    for step, ((call, *args), want) in enumerate(zip(case["steps"], case["want"])):
        checks = [(call, args, want["result"])]
        if watch:
            checks += [("best_bid", [], want["best_bid"]), ("best_ask", [], want["best_ask"]),
                       ("depth", ["BUY"], want["bids"]), ("depth", ["SELL"], want["asks"])]
        for name, given, right in checks:
            miss = compare(name, given, lambda: getattr(engine, name)(*given), right)
            if miss:
                return {**miss, "step": step}
    return None


def first_difference(source, cases):
    module = load(source)
    if not isinstance(getattr(module, "Engine", None), type):
        raise NameError("Your code needs a class called Engine")
    for number, case in enumerate(cases):
        for watch in (True, False):
            miss = run_case(module, case, watch)
            if miss:
                # The same case in a fresh module: if it passes there, something is shared between engines.
                alone = miss.get("loop") or run_case(load(source), case, watch)
                return {**miss, "case": number, "watch": watch, "shared": not alone}
    return None


def main():
    with open("engine_cases.json", encoding="utf-8") as fh:
        cases = json.load(fh)
    with open("engine_code.py", encoding="utf-8") as fh:
        source = fh.read()
    old = sys.modules.get("engine")
    try:
        with redirect_stdout(_Cap()):  # a demo that isn't under __main__ is fine
            miss = first_difference(source, cases)
    except TooLong:
        raise RuntimeError("A loop outside your class never ends, so no order was sent.") from None
    finally:
        sys.modules.pop("engine", None)
        if old:
            sys.modules["engine"] = old
    print(json.dumps({"miss": miss}, default=repr, separators=(",", ":")))
