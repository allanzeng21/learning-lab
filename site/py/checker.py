"""Test harness shared by the browser (Pyodide worker) and tools/validate_content.py.

It never contains solutions. It runs the learner's code, then each test from
problems.json, and returns plain dicts that JSON-serialise cleanly.

Test shapes (see site/CONTENT_FORMAT.md):
    {"call": "f(1, 2)", "expected": "3"}          return value of an expression
    {"call": "f(1, 2)", "raises": "ValueError"}   the expression must raise
    {"call": "f(1, 2)", "stdout": "hi\\n"}        what the call prints
    {"stdout": "Total: 3\\n"}                     what the whole program prints
Optional on any test: "name", "tol" (float tolerance), "hide_expected".

Labs (lab.json) run as a real script: with a path, files, other lab files to import, and
command-line arguments. They may also use:
    {"setup": "...", "call": ...}                 statements to run just before the call
    {"stdout": "...", "tail": true}               the program's output ends with this
    {"match": {"example line": "regex"}}          every pattern is found in the output
    {"rerun": {"qty": "3"}, "stdout": "..."}      the output after changing top-level values
"""

from __future__ import annotations

import ast
import importlib
import io
import math
import numbers
import os
import re
import sys
import traceback
from contextlib import contextmanager, redirect_stdout
from decimal import Decimal
from fractions import Fraction

USER_FILE = "<your code>"
MAX_OUT = 20_000
EXPECTED_GLOBALS = {
    "__builtins__": {},
    "Decimal": Decimal,
    "Fraction": Fraction,
    "inf": math.inf,
    "nan": math.nan,
    "True": True,
    "False": False,
    "None": None,
    "set": set,
    "frozenset": frozenset,
    "tuple": tuple,
    "int": int,
    "float": float,
    "str": str,
    "bool": bool,
    "list": list,
    "dict": dict,
}


class _Cap(io.StringIO):
    """stdout capture that stops growing after MAX_OUT characters."""

    def write(self, s):
        if self.tell() < MAX_OUT:
            super().write(s)
        return len(s)


def _no_input(*_args, **_kwargs):
    raise RuntimeError("input() is not available here: set the value in your code instead.")


def _fresh_namespace():
    return {"__name__": "__main__", "__builtins__": __builtins__, "input": _no_input}


def _write_files(files):
    for path, text in (files or {}).items():
        folder = os.path.dirname(path)
        if folder:
            os.makedirs(folder, exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)


def _user_traceback(exc: BaseException) -> str:
    """Traceback limited to frames from the learner's code (plus the error line)."""
    if isinstance(exc, SyntaxError):
        lines = traceback.format_exception_only(type(exc), exc)
        return "".join(lines).replace('File "<your code>"', "Your code")
    tb = exc.__traceback__
    frames = []
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == USER_FILE:
            frames.append(tb)
        tb = tb.tb_next
    out = ["Traceback (most recent call last):\n"]
    for fr in frames:
        out.append(f"  line {fr.tb_lineno}, in {fr.tb_frame.f_code.co_name}\n")
    out.extend(traceback.format_exception_only(type(exc), exc))
    return "".join(out)


def friendly_error(exc: BaseException) -> str | None:
    """A one-line plain-English nudge for common beginner errors."""
    name = type(exc).__name__
    msg = str(exc)
    if isinstance(exc, IndentationError):
        return "Indentation problem: lines inside an if, for, while or def must be indented by the same 4 spaces."
    if isinstance(exc, SyntaxError):
        if "':'" in msg or "expected ':'" in msg:
            return "Python expected a colon. Lines starting with if, elif, else, for, while and def end with ':'."
        if "never closed" in msg or "unmatched" in msg or "was never closed" in msg:
            return "A bracket or quote isn't closed. Count your ( ) [ ] { } and quotes on that line."
        return "Python couldn't read this line. Check for a missing colon, bracket or quote."
    if name == "NameError":
        return (f"{msg}. Check the spelling (Python is case-sensitive), that you defined it above where you "
                "use it, and that strings have quotes around them.")
    if name == "TypeError" and "NoneType" in msg:
        return ("Something was None. A function with no return statement gives back None. "
                "Did a function print a value instead of returning it?")
    if name == "TypeError" and ("can only concatenate str" in msg or "must be str, not" in msg):
        return "You mixed text and numbers with +. Convert with str(...) or use an f-string."
    if name == "TypeError" and "unsupported operand" in msg and "'str'" in msg:
        return "Math on a string. Values read from text are str; convert with int(...) or float(...) first."
    if name == "ZeroDivisionError":
        return "Division by zero. Add a guard clause for the empty / zero case before dividing."
    if name == "IndexError":
        return "Index out of range. A list of length n has indexes 0 to n - 1; check empty lists too."
    if name == "KeyError":
        return f"Key {msg} isn't in the dict. Use `key in d` or d.get(key, default) first."
    if name == "AttributeError" and "NoneType" in msg:
        return "You called a method on None. Did a function forget to return its result?"
    if name == "RecursionError":
        return "Too much recursion. Check that your base case is reached for every input."
    if name == "ModuleNotFoundError":
        return "That module isn't available here. Use only the packages this problem lists."
    return None


def _is_num(x):
    return isinstance(x, numbers.Number) and not isinstance(x, bool) and not _is_bool(x)


def _is_bool(x):
    return isinstance(x, bool) or type(x).__name__ == "bool_"  # numpy.bool_


def _values_equal(actual, expected, tol):
    """Equality with float tolerance. Types must match, except that any real number
    may stand in for a float, and numpy ints count as ints."""
    if _is_bool(expected) or _is_bool(actual):
        return _is_bool(actual) and _is_bool(expected) and bool(actual) == bool(expected)
    if _is_num(expected):
        if not _is_num(actual):
            return False
        if isinstance(expected, numbers.Integral) and not isinstance(actual, numbers.Integral):
            return False
        if isinstance(expected, Decimal):
            return isinstance(actual, Decimal) and actual == expected
        try:
            a, e = float(actual), float(expected)
        except (TypeError, ValueError):
            return False
        if math.isnan(e):
            return math.isnan(a)
        return math.isclose(a, e, rel_tol=tol, abs_tol=tol)
    if isinstance(expected, (list, tuple)):
        if type(actual) is not type(expected) or len(actual) != len(expected):
            return False
        return all(_values_equal(a, e, tol) for a, e in zip(actual, expected))
    if isinstance(expected, dict):
        if not isinstance(actual, dict) or set(actual) != set(expected):
            return False
        return all(_values_equal(actual[k], expected[k], tol) for k in expected)
    try:
        return type(actual) is type(expected) and bool(actual == expected)
    except Exception:
        return False


def _short_repr(value, limit=300):
    try:
        text = repr(value)
    except Exception:
        text = f"<{type(value).__name__}>"
    return text if len(text) <= limit else text[:limit] + "…"


def _norm_out(text: str) -> str:
    lines = [ln.rstrip() for ln in text.replace("\r\n", "\n").split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines)


def _type_hint(actual, expected):
    if actual is Ellipsis:
        return "Your code still has the ... placeholder here. Replace it with real code."
    if isinstance(expected, (int, float)) and not isinstance(expected, bool) and isinstance(actual, str):
        return "You returned text (a str) but a number was expected. Convert with int(...) or float(...)."
    if isinstance(expected, str) and isinstance(actual, (int, float)) and not isinstance(actual, bool):
        return "You returned a number but text (a str) was expected."
    if isinstance(expected, list) and isinstance(actual, tuple):
        return "You returned a tuple ( ) but a list [ ] was expected."
    if isinstance(expected, tuple) and isinstance(actual, list):
        return "You returned a list [ ] but a tuple ( ) was expected."
    if isinstance(expected, int) and isinstance(actual, float) and not isinstance(expected, bool):
        return "You returned a float but an int was expected. Did you use / where // fits?"
    return None


# ---------------------------------------------------------------- labs as scripts
def _drain(loop_free_main, **_kwargs):
    """asyncio.run for the browser, whose own event loop can't block until a task ends."""
    import asyncio  # noqa: PLC0415
    from asyncio import base_events, events  # noqa: PLC0415
    import time  # noqa: PLC0415

    class Selector:
        def select(self, timeout):
            if timeout:
                time.sleep(timeout)
            return []

    class Loop(base_events.BaseEventLoop):
        def __init__(self):
            super().__init__()
            self._selector = Selector()

        def _process_events(self, event_list):
            pass

        def _write_to_self(self):
            pass

    outer = events._get_running_loop()
    events._set_running_loop(None)
    loop = Loop()
    try:
        return loop.run_until_complete(loop_free_main)
    finally:
        loop.close()
        events._set_running_loop(outer)
        asyncio.set_event_loop(outer)


def _long_timeit(real):
    """The browser's clock ticks in steps of up to 0.1 ms. Repeat short timings until they are measurable."""
    def timeit(*args, number=1_000_000, **kwargs):
        times = 1
        while True:
            took = real(*args, number=number * times, **kwargs)
            if took >= 0.005 or times >= 1_000_000:
                return took / times
            times *= 10
    return timeit


def _python_lru_cache():
    """functools' own pure-Python cache. The C one overflows the browser's stack a few hundred calls deep."""
    import importlib.util  # noqa: PLC0415

    spec = importlib.util.find_spec("functools")
    module = importlib.util.module_from_spec(spec)
    c_version, sys.modules["_functools"] = sys.modules.get("_functools"), None
    try:
        spec.loader.exec_module(module)
    finally:
        sys.modules["_functools"] = c_version
    return module._lru_cache_wrapper


@contextmanager
def _script(lab):
    """Set up what `uv run python <path>` from the repo root would give a lab, then undo it."""
    if not lab:
        yield _fresh_namespace()
        return
    path = os.path.join(os.getcwd(), lab["path"])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for name in lab.get("outputs") or []:  # left by an earlier run
        if os.path.exists(name):
            os.remove(name)
    root = os.path.join(os.getcwd(), "lessons") + os.sep
    for name, mod in list(sys.modules.items()):  # imported labs may have been edited since
        if (getattr(mod, "__file__", None) or "").startswith(root):
            del sys.modules[name]
    importlib.invalidate_caches()
    os.environ.setdefault("MPLBACKEND", "Agg")
    old = sys.path[:], sys.argv[:], sys.dont_write_bytecode
    sys.dont_write_bytecode = True  # a stale .pyc could hide an edit made within the same second
    sys.path.insert(0, os.path.dirname(path))
    sys.argv = [lab["path"], *(lab.get("argv") or [])]
    undo = []
    if sys.platform == "emscripten":
        import asyncio  # noqa: PLC0415
        import functools  # noqa: PLC0415
        import timeit  # noqa: PLC0415

        undo = [
            (asyncio, "run", asyncio.run),
            (timeit, "timeit", timeit.timeit),
            (functools, "_lru_cache_wrapper", functools._lru_cache_wrapper),
        ]
        asyncio.run, timeit.timeit = _drain, _long_timeit(timeit.timeit)
        functools._lru_cache_wrapper = _python_lru_cache()
    try:
        yield {**_fresh_namespace(), "__file__": path}
    finally:
        sys.path[:], sys.argv, sys.dont_write_bytecode = old
        for owner, name, value in undo:
            setattr(owner, name, value)
        if "matplotlib.pyplot" in sys.modules:
            sys.modules["matplotlib.pyplot"].close("all")


def _execute(code, ns):
    """Run a program. Returns (what it printed, the exception or None)."""
    buf = _Cap()
    try:
        compiled = compile(code, USER_FILE, "exec")
        with redirect_stdout(buf):
            exec(compiled, ns)
    except KeyboardInterrupt:
        raise
    except SystemExit as exc:
        return buf.getvalue(), None if "__file__" in ns and exc.code in (None, 0) else exc
    except BaseException as exc:  # noqa: BLE001 - we report everything
        return buf.getvalue(), exc
    return buf.getvalue(), None


def run_code(code: str, files=None, lab=None):
    """Plain Run: execute the code, return its output and any error."""
    _write_files(files)
    with _script(lab) as ns:
        out, exc = _execute(code, ns)
    return {"stdout": out, "error": None if exc is None else _user_traceback(exc),
            "friendly": None if exc is None else friendly_error(exc)}


def check_code(code: str, tests: list, files=None, lab=None):
    """Run the code, then every test. Returns a dict with per-test results."""
    _write_files(files)
    result = {"stdout": "", "error": None, "friendly": None, "results": [], "passed": False}
    with _script(lab) as ns:
        if lab and lab.get("import_only"):
            ns["__name__"] = "lab"  # skips the `if __name__ == "__main__":` block
        program_out, exc = _execute(code, ns)
        if exc is not None:
            result["error"] = _user_traceback(exc)
            result["friendly"] = friendly_error(exc)
        result["stdout"] = program_out
        for i, test in enumerate(tests):
            if "rerun" in test and exc is None:
                result["results"].append(_rerun_test(test, code, lab))
            else:
                result["results"].append(_run_test(i, test, ns, program_out, result["error"]))
    result["passed"] = bool(result["results"]) and all(r["passed"] for r in result["results"])
    return result


def _rerun_test(test, code, lab):
    """Change the first top-level `name = value` of each name, run again and compare the output."""
    spans = {}
    for node in ast.parse(code).body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            spans.setdefault(node.targets[0].id, node)
    lines = code.split("\n")
    for name, value in sorted(test["rerun"].items(), key=lambda kv: -spans[kv[0]].lineno if kv[0] in spans else 0):
        if name not in spans:
            return {"name": test["name"], "passed": False, "expected": None, "actual": None, "hide_expected": False,
                    "message": f"Couldn't find the starter's `{name} = ...` line. Keep it at the top, not inside a function."}
        node = spans[name]
        lines[node.lineno - 1:node.end_lineno] = [f"{name} = {value}"] + [""] * (node.end_lineno - node.lineno)
    with _script(lab) as ns:
        out, exc = _execute("\n".join(lines), ns)
    rec = _run_test(0, {k: v for k, v in test.items() if k != "rerun"}, ns, out, None)
    if exc is not None:
        rec.update(passed=False, message=f"With these values your code raised {type(exc).__name__}: {exc}")
    return rec


def _run_test(i, test, ns, program_out, program_error):
    call = test.get("call")
    name = test.get("name") or (call if call else "program output")
    hide = bool(test.get("hide_expected"))
    tol = float(test.get("tol", 1e-9))
    rec = {"name": name, "passed": False, "expected": None, "actual": None, "message": None, "hide_expected": hide}

    if program_error is not None:
        rec["message"] = "Your code raised an error before the tests could run (see above)."
        return rec

    if "match" in test:
        missing = [line for line, pattern in test["match"].items() if not re.search(pattern, _norm_out(program_out), re.M)]
        rec["expected"], rec["actual"] = "\n".join(missing) or None, program_out
        rec["passed"] = not missing
        if missing:
            rec["message"] = "These lines are missing or look different. Numbers that vary from run to run may differ."
        return rec

    if call is None:
        want = test.get("stdout", "")
        rec["expected"] = want
        rec["actual"] = program_out
        if test.get("tail"):  # compare only as many lines as expected, from the end
            size = len(_norm_out(want).split("\n"))
            program_out = "\n".join(_norm_out(program_out).split("\n")[-size:])
        rec["passed"] = _norm_out(program_out) == _norm_out(want)
        if not rec["passed"]:
            rec["message"] = _stdout_diff(program_out, want)
        return rec

    cap = _Cap()
    value = exc = None
    try:
        with redirect_stdout(io.StringIO()):
            exec(compile(test.get("setup", ""), "<test>", "exec"), ns)
        with redirect_stdout(cap):
            value = eval(compile(call, "<test>", "eval"), ns)
    except BaseException as e:  # noqa: BLE001
        exc = e
    printed = cap.getvalue()

    if "raises" in test:
        want = test["raises"]
        rec["expected"] = f"raises {want}"
        if exc is None:
            rec["actual"] = f"returned {_short_repr(value)}"
            rec["message"] = f"Expected {want} to be raised, but nothing was raised."
        else:
            rec["actual"] = f"raised {type(exc).__name__}: {exc}"
            names = {cls.__name__ for cls in type(exc).__mro__}
            rec["passed"] = want in names
            if not rec["passed"]:
                rec["message"] = f"Raised the wrong error type. Expected {want}."
        return rec

    if exc is not None:
        rec["actual"] = f"{type(exc).__name__}: {exc}"
        rec["expected"] = test.get("expected", test.get("stdout"))
        rec["message"] = friendly_error(exc) or "This call raised an error."
        if isinstance(exc, NameError) and call.split("(")[0].strip() in str(exc):
            rec["message"] = f"Couldn't find {call.split('(')[0].strip()}. Check the name is spelled exactly as in the spec."
        return rec

    ok = True
    messages = []
    if "expected" in test:
        expected = eval(test["expected"], dict(EXPECTED_GLOBALS))  # authored content, not user input
        rec["expected"] = test["expected"]
        rec["actual"] = _short_repr(value)
        same = _values_equal(value, expected, tol)
        ok = ok and same
        if not same:
            if value is None and printed:
                messages.append("Your function printed something but returned None. Use return instead of print "
                                "to hand the value back.")
            elif value is None and expected is not None:
                messages.append("Your function returned None. Is a return statement missing, or skipped on this path?")
            else:
                hint = _type_hint(value, expected)
                if hint:
                    messages.append(hint)
    if "stdout" in test:
        want = test["stdout"]
        same = _norm_out(printed) == _norm_out(want)
        if "expected" not in test:
            rec["expected"], rec["actual"] = want, printed
        ok = ok and same
        if not same:
            messages.append(_stdout_diff(printed, want))
    rec["passed"] = ok
    rec["message"] = " ".join(m for m in messages if m) or None
    return rec


def _stdout_diff(got: str, want: str) -> str:
    g, w = _norm_out(got).split("\n"), _norm_out(want).split("\n")
    if _norm_out(got) == "":
        return "Nothing was printed."
    for n, (a, b) in enumerate(zip(g, w), start=1):
        if a != b:
            if a.strip() == b.strip():
                return f"Line {n} has different spacing."
            return f"Line {n} differs: got {a!r}, expected {b!r}."
    if len(g) != len(w):
        return f"Printed {len(g)} line(s); expected {len(w)}."
    return "Output differs."
