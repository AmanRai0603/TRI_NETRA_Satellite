"""What every tool shares: where the repository is, how a command is run and shown,
and how a file is written so it is whole or absent.

A tool writes through `write_text`, `write_bytes`, `write_json` or `atomic_path`,
never `Path.write_text`: each puts the content in a temporary file beside the target
and renames it into place, so an interrupted run (Ctrl-C, a full disk, a crash) leaves
the previous file or the new one, never a half-written ledger or report that a later
step would read as complete.

Copyright (c) 2026 Agastya. All rights reserved.
"""
import contextlib
import json
import os
import pathlib
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
# 1.0.0's design sources, archived at the end of S4 (docs/PLAN_2_0.md; archive/design-1.0/README.md). Only the
# 1.0.0 tools that made the conversion read them (seed, carry-over, conversion, catalogue export); everything
# else reads the design (tools/from_design.py).
V1 = ROOT / "archive" / "design-1.0"
ARCHIVED = ("spec", "catalogue", "scenarios", "campaigns", "trades")


def v1_root(rel):
    """Where a 1.0.0 source folder now is: the archive for the archived folders, else the repository."""
    return V1 if pathlib.PurePosixPath(rel).parts[0] in ARCHIVED else ROOT


def _rel(path):
    try:
        return pathlib.Path(path).resolve().relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def _tmp_beside(path):
    path = pathlib.Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix="." + path.name + ".", suffix=".tmp", dir=path.parent)
    # mkstemp makes the file private (0600); give it the mode the target has, or the mode a
    # new file gets, so writing whole never changes who can read the file
    try:
        mode = path.stat().st_mode & 0o7777
    except FileNotFoundError:
        umask = os.umask(0)
        os.umask(umask)
        mode = 0o666 & ~umask
    os.chmod(tmp, mode)
    return fd, pathlib.Path(tmp)


def write_bytes(path, data):
    """Write `data` to `path` whole: temporary file, flushed to disk, renamed over it."""
    fd, tmp = _tmp_beside(path)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    except BaseException:
        with contextlib.suppress(OSError):
            tmp.unlink()
        raise
    trace(f"wrote {_rel(path)} ({len(data)} bytes)")
    return len(data)


def write_text(path, text, encoding="utf-8", errors=None, newline=None):
    """`Path.write_text`, whole or not at all. Newlines are written as given."""
    return write_bytes(path, text.encode(encoding, errors or "strict")) and len(text)


def write_json(path, obj, **kw):
    """JSON, whole or not at all (a trailing newline, like the ledgers already have)."""
    return write_text(path, json.dumps(obj, **kw) + "\n")


@contextlib.contextmanager
def atomic_path(path):
    """For a writer that wants a file name (zipfile, say): yields a temporary
    path beside `path` and renames it into place only when the block succeeds."""
    fd, tmp = _tmp_beside(path)
    os.close(fd)
    try:
        yield tmp
        os.replace(tmp, path)
        trace(f"wrote {_rel(path)}")
    except BaseException:
        with contextlib.suppress(OSError):
            tmp.unlink()
        raise


TRACE = ROOT / ".trace" / "trinetra.log"


def trace(what):
    """One line in .trace/trinetra.log: which tool, what it ran or wrote, when. Every
    command started through `sh` and every file written through `write_*` lands here, so
    `tail .trace/trinetra.log` says what the last run of any tool actually did.
    TRINETRA_TRACE=0 turns it off."""
    if os.environ.get("TRINETRA_TRACE", "1") == "0":
        return
    import datetime
    import sys
    tool = pathlib.Path(sys.argv[0]).name if sys.argv and sys.argv[0] else "python"
    try:
        TRACE.parent.mkdir(parents=True, exist_ok=True)
        with open(TRACE, "a", encoding="utf-8") as f:
            f.write(f"{datetime.datetime.now(datetime.timezone.utc):%Y-%m-%dT%H:%M:%SZ} {os.getpid()} {tool}: {what}\n")
    except OSError:
        pass


def parse_level(text, where):
    """The probability a level column states: a percentage, a plain number from 0 to 100 (A11). A comma, a percent sign, a word,
    a sign or a number outside 0 .. 100 is refused by name, never read as something near it. Blank is not a level (the caller
    reads each run). kpistats' p is a fraction in 0 .. 1."""
    import re
    t = str(text or "").strip()
    x = float(t) if re.fullmatch(r"[0-9]+(\.[0-9]*)?|\.[0-9]+", t) else float("nan")
    if not (0.0 <= x <= 100.0):
        raise SystemExit(f"{where}: the level {t!r} is not a percentage: a plain number from 0 to 100 (for example 99.73), no comma, sign or percent sign")
    return round(x / 100.0, 12)


def case_rows(case):
    """Every row of a case (matlab_sils/cases/<case>.csv, adcs-case/1) as a dict of its nine
    columns, in file order. The one reader of the case format in the tools; a missing case or a
    file without the adcs-case/1 header is refused by name."""
    import csv
    p = ROOT / "matlab_sils" / "cases" / f"{case}.csv"
    if not p.exists():
        raise SystemExit(f"no case {case}: {_rel(p)} does not exist")
    need = ["section", "key", "label", "unit", "value", "lo", "hi", "level", "note"]
    with open(p, newline="", encoding="utf-8") as f:
        r = csv.DictReader(f)
        if (r.fieldnames or [])[:9] != need:
            raise SystemExit(f"case {_rel(p)}: the header must be {','.join(need)}")
        rows = [{k: (row.get(k) or "") for k in need} | {"_line": n} for n, row in enumerate(r, 2)]
    for row in rows:
        if row["level"].strip():
            parse_level(row["level"], f"case {_rel(p)} line {row['_line']} ({row['key'].strip()})")
    return rows


def case_values(case):
    """The numbers a case states (matlab_sils/cases/<case>.csv, adcs-case/1): {key: float}.
    A blank value is not stated and is left out; text is allowed only in meta.* rows; any other
    value that is not a finite number is refused by name, as the engine and the twin refuse it."""
    import math
    rel = _rel(ROOT / "matlab_sils" / "cases" / f"{case}.csv")
    out = {}
    for r in case_rows(case):
        k, v = r["key"].strip(), r["value"].strip()
        if not k or not v or k.startswith("meta.") or k.startswith("proposal."):
            continue        # a proposal row is the developer's UNCONFIRMED reference value, not a stated one (S12.12, DR-design-004)
        try:
            x = float(v)
        except ValueError:
            x = math.nan
        if not math.isfinite(x):
            raise SystemExit(f"case {rel} line {r['_line']}: {k} = {v!r} is not a finite number (leave it blank if it is not stated)")
        out[k] = x
    return out


def case_proposals(case):
    """The developer's UNCONFIRMED reference values of a case, its `proposal.<key>` rows (S12.12, DR-design-004 and DR-gdn-002):
    {key: (value, lo, hi)}, each a float or None when blank. Not requirements: case_values never holds them."""
    def num(x):
        x = x.strip()
        return float(x) if x else None
    return {r["key"].strip()[len("proposal."):]: (num(r["value"]), num(r["lo"]), num(r["hi"]))
            for r in case_rows(case) if r["key"].strip().startswith("proposal.")}


def case_flown(case, key):
    """(value, unconfirmed) a run flies or is judged against: the case's stated value, else the developer's proposal marked unconfirmed,
    else None (the engine's Case::flown)."""
    v = case_values(case)
    if key in v:
        return v[key], False
    p = case_proposals(case).get(key)
    return (p[0], True) if p and p[0] is not None else None


def case_span(case, key):
    """(lo, hi, unconfirmed): the range a person states on a case line (its lo and hi columns), else the developer's proposal's, marked
    unconfirmed; a line with neither is refused by name (S12.12, Y15)."""
    for r in case_rows(case):
        if r["key"].strip() == key and r["lo"].strip() and r["hi"].strip():
            return float(r["lo"]), float(r["hi"]), False
    p = case_proposals(case).get(key)
    if p and p[1] is not None and p[2] is not None:
        return p[1], p[2], True
    raise SystemExit(f"case {case}: {key} states no range (lo and hi) and the developer's reference proposes none: a campaign that draws it from the case is refused")


class Steps:
    """A command's steps as docs/commands.toml lists them, announced as the command reaches
    each one: `[2/4] one `adcs run` per run: mc_nadir_ais`. The registry is the one place a
    step is described; `python3 tools/trinetra.py explain` prints the same list before a
    run, and tests/test_steps.py holds every announcement in the tools to it.
    show=False makes every call silent (a ledger written as the last step of another command)."""

    def __init__(self, tool, name, show=True):
        import tomllib
        cs = tomllib.loads((ROOT / "docs" / "commands.toml").read_text())["command"]
        c = next((c for c in cs if c["tool"] == tool and c["name"] == name), None)
        if c is None:
            raise SystemExit(f"{tool} {name} is not in docs/commands.toml")
        self.tool, self.name, self.steps, self.show = tool, name, c["steps"], show
        if show:
            print(f"{tool} {name}: {len(self.steps)} steps (python3 tools/trinetra.py explain {name})", flush=True)

    def __call__(self, n, detail=""):
        if not 1 <= n <= len(self.steps):
            raise ValueError(f"{self.tool} {self.name} has {len(self.steps)} steps, not {n}")
        if self.show:
            line = f"[{n}/{len(self.steps)}] {self.steps[n - 1]}" + (f": {detail}" if detail else "")
            print(line, flush=True)
            trace(f"{self.tool} {self.name} {line}")


def source_date():
    """The date a generated document carries: $SOURCE_DATE_EPOCH (the reproducible-builds
    convention) when set, else the time of the last commit, so the same commit always gives
    the same document; the wall clock only outside a git checkout."""
    import datetime
    s = os.environ.get("SOURCE_DATE_EPOCH", "").strip()
    if s and not s.isdigit():
        raise SystemExit(f"SOURCE_DATE_EPOCH={s} is not a whole number of seconds since 1970")
    if not s:
        s = subprocess.run(["git", "log", "-1", "--format=%ct"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    try:
        return datetime.datetime.fromtimestamp(int(s), datetime.timezone.utc)
    except ValueError:
        return datetime.datetime.now(datetime.timezone.utc)


def sh(cmd, cwd=ROOT, check=True, **kw):
    """Run a command, showing it first, so every step a tool takes is on the screen."""
    print("$", " ".join(map(str, cmd)), flush=True)
    trace("ran " + " ".join(map(str, cmd)))
    return subprocess.run(cmd, cwd=cwd, check=check, **kw)


def design_folder(d):
    """The design folder a tool was given, as a Path: DIR itself when it holds design.tndb or node
    files, else DIR/Design (the 1.0 Drive pack's root). Anything else is refused by name."""
    import pathlib
    d = pathlib.Path(d)
    if not d.exists():
        raise SystemExit(f"{d}: no such folder")
    if d.is_file():
        raise SystemExit(f"{d}: a file; give the design folder that holds it ({d.parent})")
    for c in (d, d / "Design"):
        if (c / "design.tndb").is_file() or any((c / "nodes").glob("*.node.tndb")):
            return c
    raise SystemExit(f"{d}: not a design folder (no design.tndb and no nodes/*.node.tndb in it or in {d / 'Design'})")
