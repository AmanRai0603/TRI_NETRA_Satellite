#!/usr/bin/env python3
"""S8's done-when, line by line, and the tests that drive each line installed and as a page (S8.15, docs/S8_INVENTORY.md).

    python3 tools/done_when.py check             the ledger (docs/S8_DONE_WHEN.toml) against its sources and the tests
    python3 tools/done_when.py check --strict    and a line still owed fails (S8.16, before the release)
    python3 tools/done_when.py list              every line and how it is driven
    python3 tools/done_when.py run               run every test the ledger names (CI): a test that is skipped fails, by name

The sources are read, not copied: every done-when line of docs/PLAN_2_0.md (S8, "Done when"), every workflow of
docs/OPERATING_2_0.md section 11 (W1 to W16), every row of section 7 (bringing data in) and point of section 8 (ease of
use), every workspace of section 4, and every capability step of docs/S8_INVENTORY.md (S8.3 to S8.14). `check` refuses,
each by name:
  - a line of a source that the ledger does not hold, or a ledger line that no source holds (or whose text differs);
  - a line with no test in a mode it should have: installed (through the trinetra-app binary) or as a page
    (apps/TRI-NETRA.html, file://), unless the ledger says why not (the page refuses it by name, D2, with the test
    that checks the refusal; a developer's workflow outside the application; or owed, with the reason);
  - a named test that does not exist: a Python test (file::Class::method, found by reading the file) or a browser
    test's title in a tests/browser/*.test.mjs file;
  - a line without the data it is driven on (the converted design, the example group), or on one of them without why.
A line owed is reported by name on every check; `--strict` fails on it. Nothing here runs a browser: `run` does.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import ast
import os
import re
import sys
import tomllib

from common import ROOT

LEDGER = ROOT / "docs" / "S8_DONE_WHEN.toml"
PLAN = ROOT / "docs" / "PLAN_2_0.md"
OPERATING = ROOT / "docs" / "OPERATING_2_0.md"
INVENTORY = ROOT / "docs" / "S8_INVENTORY.md"
MODES = ("installed", "page")
DATA = ("converted", "example")
KEYS = {"id", "source", "text", "data", "data_why", "installed", "page", "page_refuses", "page_refuses_why", "installed_na",
        "outside_app", "held_by", "same_as", "owed", "note"}


def norm(s):
    return re.sub(r"\s+", " ", s).strip()


def section(text, start, stop):
    """The lines of a document from the heading matching `start` to the next heading matching `stop`."""
    lines = text.splitlines()
    i = next((k for k, l in enumerate(lines) if re.match(start, l)), None)
    if i is None:
        raise SystemExit(f"done_when: the heading {start!r} is not in the document any more: the ledger's source moved")
    j = next((k for k in range(i + 1, len(lines)) if re.match(stop, lines[k])), len(lines))
    return lines[i + 1:j]


def table_rows(lines):
    """The first cell of each body row of the first markdown table in these lines."""
    rows, seen = [], 0
    for l in lines:
        if l.startswith("|"):
            seen += 1
            if seen > 2:
                rows.append([c.strip() for c in l.strip().strip("|").split("|")])
        elif seen:
            break
    return rows


def sources():
    """Every done-when line the source documents hold: {id: (source, text)}."""
    out = {}
    plan = PLAN.read_text(encoding="utf-8")
    s8 = section(plan, r"^### S8 · ", r"^#{2,3} ")
    k = next(i for i, l in enumerate(s8) if l.startswith("**Done when**"))
    bullets, cur = [], None
    for l in s8[k + 1:]:
        if l.startswith("- "):
            cur = l[2:]
            bullets.append(cur)
        elif l.startswith("  ") and bullets:
            bullets[-1] += " " + l.strip()
        else:
            break
    for n, b in enumerate(bullets, 1):
        out[f"P{n}"] = ("docs/PLAN_2_0.md S8 Done when", norm(b))
    op = OPERATING.read_text(encoding="utf-8")
    for l in section(op, r"^## 11 · ", r"^## "):
        m = re.match(r"^### (W\d+) · (.*)$", l)
        if m:
            out[m.group(1)] = ("docs/OPERATING_2_0.md §11", norm(m.group(2)))
    for n, r in enumerate(table_rows(section(op, r"^## 7 · ", r"^## ")), 1):
        out[f"D7.{n}"] = ("docs/OPERATING_2_0.md §7", norm(r[0]))
    for l in section(op, r"^## 8 · ", r"^## "):
        m = re.match(r"^(\d)\. \*\*(.+?)\*\*", l)
        if m:
            out[f"E8.{m.group(1)}"] = ("docs/OPERATING_2_0.md §8", norm(m.group(2)))
    for r in table_rows(section(op, r"^### The workspaces", r"^#{2,3} ")):
        out["WS " + r[0].strip("*")] = ("docs/OPERATING_2_0.md §4 the workspaces", norm(r[2]))
    inv = INVENTORY.read_text(encoding="utf-8")
    for r in table_rows(section(inv, r"^## 3 · ", r"^## ")):
        m = re.match(r"^S8\.(\d+)$", r[0])
        if m and 3 <= int(m.group(1)) <= 14:
            out[r[0]] = ("docs/S8_INVENTORY.md §3", norm(r[1]))
    return out


def py_tests(path):
    """{Class: {method}} of a Python test file, read (never imported)."""
    tree = ast.parse(path.read_text(encoding="utf-8"))
    return {c.name: {f.name for f in c.body if isinstance(f, ast.FunctionDef)} for c in tree.body if isinstance(c, ast.ClassDef)}


def js_titles(path):
    """The titles a browser test file gives its tests (test("...") or test(`...`)), their ${...} parts kept as written."""
    src = path.read_text(encoding="utf-8")
    return [m.group(2) for m in re.finditer(r"""\btest\((["`])((?:\\.|(?!\1).)*)\1""", src)]


def resolve(ref, cache):
    """None when the test a ref names exists, else why not. A ref is `tests/x.py::Class::method` or `tests/browser/x.test.mjs: title`."""
    if "::" in ref:
        f, cls, meth = (ref.split("::") + [None, None])[:3]
        p = ROOT / f
        if not p.is_file():
            return f"{f} is not a file"
        found = cache[f] if f in cache else cache.setdefault(f, py_tests(p))
        if cls not in found:
            return f"{f} has no class {cls}"
        if meth is None or meth not in found[cls] or not meth.startswith("test"):
            return f"{f}::{cls} has no test {meth}"
        return None
    m = re.match(r"^(tests/browser/[\w.]+\.test\.mjs): (.+)$", ref)
    if not m:
        return f"{ref!r} is neither file::Class::method nor tests/browser/<file>.test.mjs: <title>"
    p = ROOT / m.group(1)
    if not p.is_file():
        return f"{m.group(1)} is not a file"
    titles = cache[m.group(1)] if m.group(1) in cache else cache.setdefault(m.group(1), js_titles(p))
    if not any(t.startswith(m.group(2)) or m.group(2) in t for t in titles):
        return f"{m.group(1)} has no test titled {m.group(2)!r}"
    return None


def load(path=LEDGER):
    with open(path, "rb") as f:
        return tomllib.load(f).get("line", [])


def judge(lines, src):
    """(problems, owed, rows): each problem a sentence naming its line; owed [(id, mode, why)]; rows {id: {mode: verdict}}."""
    problems, owed, rows, cache = [], [], {}, {}
    by = {}
    for x in lines:
        i = x.get("id", "?")
        if i in by:
            problems.append(f"{i}: the ledger holds it twice")
        by[i] = x
        for k in sorted(set(x) - KEYS):
            problems.append(f"{i}: {k} is no field of the ledger (the fields are {', '.join(sorted(KEYS))})")
    for i, (where, text) in src.items():
        if i not in by:
            problems.append(f"{i}: {where} holds it ({text[:80]}) and the ledger does not")
        elif norm(by[i].get("text", "")) != text:
            problems.append(f"{i}: the ledger's text is not {where}'s: {text[:120]!r}")
        elif by[i].get("source") != where:
            problems.append(f"{i}: its source is {where}, not {by[i].get('source')!r}")
    for i in by:
        if i not in src:
            problems.append(f"{i}: no source document holds it")
    for i, x in by.items():
        row = rows[i] = {}
        for ref in [r for m in MODES for r in x.get(m, [])] + x.get("page_refuses", []) + x.get("held_by", []):
            why = resolve(ref, cache)
            if why:
                problems.append(f"{i}: {why}")
        owe = {}
        for o in x.get("owed", []):
            if o.get("mode") not in MODES + ("both",) or not norm(o.get("why", "")):
                problems.append(f"{i}: an owed entry needs a mode (installed, page or both) and why: {o}")
                continue
            for m in (MODES if o["mode"] == "both" else (o["mode"],)):
                owe[m] = o["why"]
                owed.append((i, m, norm(o["why"])))
        if x.get("same_as"):
            for j in x["same_as"]:
                if j not in by:
                    problems.append(f"{i}: same_as names {j}, which the ledger does not hold")
            row.update({m: "same as " + ", ".join(x["same_as"]) for m in MODES})
            continue
        if x.get("outside_app"):
            if not x.get("held_by"):
                problems.append(f"{i}: outside the application, it still names the tests that hold it (held_by)")
            row.update({m: "outside the application" for m in MODES})
            if not owe:
                continue
        data = x.get("data", [])
        if not data or set(data) - set(DATA):
            problems.append(f"{i}: data must name the converted design, the example group or both (data = {data})")
        elif len(data) == 1 and not norm(x.get("data_why", "")):
            problems.append(f"{i}: driven on the {data[0]} data alone, and the ledger does not say why (data_why)")
        for m in MODES:
            tests = x.get(m, [])
            py = [r for r in tests if "::" in r]
            if tests and not py:
                problems.append(f"{i}: {m}: a browser test's title is named, and not the Python test that runs it")
            if py:
                row[m] = f"{len(py)} test(s)" + (f"; owed: {owe[m]}" if m in owe else "")
            elif m == "page" and x.get("page_refuses"):
                if not norm(x.get("page_refuses_why", "")):
                    problems.append(f"{i}: the page refuses it: page_refuses_why says why (D2)")
                row[m] = "refused by name in the page" + (f"; owed: {owe[m]}" if m in owe else "")
            elif m == "installed" and norm(x.get("installed_na", "")):
                row[m] = "not the installed app's: " + norm(x["installed_na"])
            elif m in owe:
                row[m] = "OWED: " + owe[m]
            else:
                problems.append(f"{i}: no test drives it {('installed (through the trinetra-app binary)' if m == 'installed' else 'as a page (apps/TRI-NETRA.html, file://)')}, "
                                "and the ledger does not say why not")
    # a line the same as others is owed where they are, naming them
    own = list(owed)
    for i, x in by.items():
        for m in MODES:
            through = [j for j in x.get("same_as", []) if any(o[0] == j and o[1] == m for o in own)]
            if through:
                owed.append((i, m, "through " + ", ".join(through)))
                rows[i][m] += "; owed through " + ", ".join(through)
    return problems, owed, rows


def counts(lines, owed):
    both = [x["id"] for x in lines if all(x.get(m) for m in MODES)]
    refused = [x["id"] for x in lines if x.get("page_refuses")]
    owed_ids = sorted({i for i, _, _ in owed})
    return {"lines": len(lines), "both modes": len(both), "page refusals": len(refused), "same as others": sum(1 for x in lines if x.get("same_as")),
            "outside the application": sum(1 for x in lines if x.get("outside_app")), "owed": len(owed_ids), "owed ids": owed_ids}


def check(strict=False, path=LEDGER):
    lines = load(path)
    problems, owed, _ = judge(lines, sources())
    for p in problems:
        print(f"REFUSED {p}")
    seen = set()
    for i, m, why in owed:
        if (i, m) not in seen:
            seen.add((i, m))
            print(f"OWED {i} ({m}): {why}")
    c = counts(lines, owed)
    # the owed first: check_all shows a check's last line cut short, and what is owed is what must not be missed
    print(f"done_when: {c['lines']} lines; " + (f"{len(problems)} REFUSED; " if problems else "")
          + (f"OWED {c['owed']}: {', '.join(c['owed ids'])}; " if c["owed"] else "nothing owed; ")
          + f"{c['both modes']} driven installed and as a page, {c['page refusals']} refused by name in the page, "
          f"{c['same as others']} the same as others, {c['outside the application']} outside the application")
    return 1 if problems or (strict and owed) else 0


def tests_named(lines):
    """Every Python test the ledger names, once, in ledger order: (file, Class, method)."""
    out = []
    for x in lines:
        for m in MODES + ("page_refuses", "held_by"):
            for r in x.get(m, []):
                if "::" in r:
                    t = tuple(r.split("::"))
                    if t not in out:
                        out.append(t)
    return out


def shard(named, k, n):
    """The tests of shard k of n (1-based): whole classes, dealt in turn, so every named test is in exactly one shard."""
    classes = list(dict.fromkeys((f, c) for f, c, _ in named))
    mine = {fc for i, fc in enumerate(classes) if i % n == k - 1}
    return [t for t in named if (t[0], t[1]) in mine]


def run(path=LEDGER, only=None, part=None):
    """Run the named tests (CI): each must pass, and a skipped test fails by name (a skip there is a mode not driven)."""
    import unittest
    sys.path.insert(0, str(ROOT / "tests"))
    named = tests_named(load(path))
    if part:
        named = shard(named, *part)
    names = [f"{pathlib_stem(f)}.{c}.{m}" for f, c, m in named if not only or any(o in f"{c}.{m}" for o in only)]
    print(f"done_when run: {len(names)} tests" + (f" (shard {part[0]} of {part[1]})" if part else ""), flush=True)
    os.environ.setdefault("TRINETRA_REQUIRE_OILS", "1")
    suite = unittest.defaultTestLoader.loadTestsFromNames(names)
    r = unittest.TextTestRunner(verbosity=2).run(suite)
    for t, why in r.skipped:
        print(f"SKIPPED {t.id()}: {why}: the done-when is not driven where it is skipped")
    print(f"done_when run: {r.testsRun} tests, {len(r.failures) + len(r.errors)} failed, {len(r.skipped)} skipped")
    return 0 if r.wasSuccessful() and not r.skipped else 1


def pathlib_stem(f):
    return f.rsplit("/", 1)[-1].removesuffix(".py")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("check")
    c.add_argument("--strict", action="store_true", help="a line still owed fails")
    sub.add_parser("list")
    r = sub.add_parser("run")
    r.add_argument("--only", nargs="+", metavar="TEXT", help="only the tests whose Class.method holds one of these")
    r.add_argument("--shard", metavar="K/N", help="only shard K of N (whole test classes, dealt in turn): CI runs the N in parallel")
    a = ap.parse_args(argv)
    if a.cmd == "check":
        return check(a.strict)
    if a.cmd == "run":
        part = None
        if a.shard:
            m = re.match(r"^(\d+)/(\d+)$", a.shard)
            if not m or not 1 <= int(m.group(1)) <= int(m.group(2)):
                ap.error(f"--shard {a.shard}: give K/N with 1 <= K <= N")
            part = (int(m.group(1)), int(m.group(2)))
        return run(only=a.only, part=part)
    lines = load()
    problems, owed, rows = judge(lines, sources())
    for x in lines:
        print(f"{x['id']:<14} installed: {rows.get(x['id'], {}).get('installed', '?')}\n{'':<14} page:      {rows.get(x['id'], {}).get('page', '?')}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
