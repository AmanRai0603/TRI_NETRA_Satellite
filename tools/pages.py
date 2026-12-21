#!/usr/bin/env python3
"""The offline pages (docs/RELEASE_PLAN.md P3): each one HTML file that runs from disk with nothing
fetched from anywhere, built from a template in design/pages/.

    python3 tools/pages.py build [--out DIR]   write every page (default build/pages/)
    python3 tools/pages.py check               build into a scratch folder and hold every page to
                                               the rules below; changes nothing
    python3 tools/pages.py app [--check]       write (or check) the installed app's page into its crate
                                               (engine/crates/trinetra-app/src/shell.html, compiled in)

The shell (S8.2) is written under the output folder as apps/TRI-NETRA.html: the same file the installed
app serves at /.

A template's directives:
    <!-- tn:generated -->          the "generated, do not edit" note, with what went in
    <!-- tn:css PATH -->           the stylesheet, its fonts (url("tn-font:NAME")) inlined from design/vendor/fonts
    <!-- tn:sqlite -->             SQLite in WebAssembly (design/vendor/sqljs): the script, and the wasm as base64
    <!-- tn:katex -->              KaTeX (design/vendor/katex): its stylesheet, each font inlined as woff2 only, and its script
    <!-- tn:three -->              three.js (design/vendor/three), WebGL for the 3D views: the script, which defines THREE
    <!-- tn:land -->               the land's outline (design/vendor/land, Natural Earth 1:110m TopoJSON), as JSON in #tn-land
    <!-- tn:module PATH -->        an ES module and everything it imports ("./x.js"), as one inline module

The rules (check):
    - every vendored file is the one design/vendor/VENDOR.toml pins (SHA-256);
    - one component set: a page's own code makes no control, style or markup of its own (no
      button, input, textarea, select, dialog or link element, no style attribute or .style, no
      innerHTML): those come from design/js/tn_ui.js and design/css/tn.css;
    - no outside hosts: nothing in a built page loads from http(s) (src, href, url(), @import,
      fetch, import());
    - each module of a page runs in a scope of its own, and takes from the others only what they export.

Built pages are not committed (they are built in CI and shipped in the kits), but for one: the
shell, which the installed app carries inside it, so it is written into the app's crate and
`check` holds it to a fresh build. The browser tests (tests/browser/*.test.mjs) run against a fresh build.
Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import base64
import hashlib
import pathlib
import re
import sys
import tempfile
import tomllib

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from common import write_text  # noqa: E402

# the one page: the application's shell (S8.2). The 1.0 pages (TRI-NETRA Files, Node and Group) were removed in S8.16b, when the
# Drive pack moved to 2.0 (tools/drive_pack.py ships this page with a 2.0 drive)
PAGES = {"shell": "design/pages/shell.template.html"}
# where a built page is written under the output folder: the shell is apps/TRI-NETRA.html (S8.2), any other by name
OUT_NAMES = {"shell": "apps/TRI-NETRA.html"}
# the installed app serves the shell, the one application's page, from inside the program (at /): built into the crate,
# and checked to be current (its earlier screens, /legacy, were removed in S8.16)
SHELL_PAGE = ROOT / "engine" / "crates" / "trinetra-app" / "src" / "shell.html"
VENDOR = ROOT / "design" / "vendor"
OUT = ROOT / "build" / "pages"
UI_FILES = {"design/js/tn_ui.js", "design/css/tn.css"}
# modules that never touch the page (the language, the generated tables): the component rules do not apply
LIBRARY_FILES = {"design/js/pcode.js", "design/js/node_catalog.js", "design/js/tndb_schema.js"}
MAX_PAGE_BYTES = 4 * 1024 * 1024

DIRECTIVE = re.compile(r"<!--\s*tn:(\w+)\s*([^>]*?)\s*-->")
IMPORT = re.compile(r'^\s*import\s*\{([^}]*)\}\s*from\s*"(\./[\w.]+)";?\s*$', re.M)
ANY_IMPORT = re.compile(r"^\s*import\b", re.M)
EXPORT = re.compile(r"^export\s+(?=(async\s+)?function|const|let|class)", re.M)
# a list of names a module exports (`export { a, b };`, as pcode_gen.js has): the names join its exports, the line goes
EXPORT_LIST = re.compile(r"^export\s*\{([^}]*)\};?\s*$", re.M)
FORBIDDEN = [
    (re.compile(r'\bh\(\s*"(button|input|textarea|select|dialog|a)"'), "makes a {0} element of its own"),
    (re.compile(r"createElement\("), "creates elements with createElement"),
    (re.compile(r"\.style\b|\bstyle\s*="), "sets a style of its own"),
    (re.compile(r"innerHTML|outerHTML|insertAdjacentHTML"), "writes markup as text"),
    (re.compile(r"<(button|input|textarea|select|dialog|style|script)\b", re.I), "has a <{0}> of its own"),
]
OUTSIDE = re.compile(r"""(?:\b(?:src|href)\s*=\s*["']?\s*https?:|url\(\s*["']?\s*https?:|@import\s+(?:url\()?\s*["']?https?:|\bfetch\(\s*["'`]https?:|\bimport\(\s*["'`]https?:)""", re.I)


class PageError(Exception):
    pass


def vendored(vendor=VENDOR):
    """The pinned vendored files, checked: {relative path: bytes}."""
    vendor = pathlib.Path(vendor)
    pins = tomllib.loads((vendor / "VENDOR.toml").read_text())
    out, errs = {}, []
    for lib, v in pins.items():
        for rel, want in v["files"].items():
            p = vendor / rel
            if not p.is_file():
                errs.append(f"design/vendor/{rel} ({lib}) is missing")
                continue
            b = p.read_bytes()
            got = hashlib.sha256(b).hexdigest()
            if got != want:
                errs.append(f"design/vendor/{rel} ({lib} {v['version']}) has SHA-256 {got}, VENDOR.toml pins {want}")
            out[rel] = b
    if errs:
        raise PageError("\n".join(errs))
    return out, pins


EXPORTED = re.compile(r"^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)", re.M)


def bundle(entry):
    """An ES module and what it imports, as one inline module: each module in a scope of its own
    (a function returning its exports), imports taken from the exports of the module they name,
    dependencies first. Returns (code, [files in order])."""
    order, seen = [], set()

    def key(rel):
        return "__m_" + re.sub(r"\W", "_", rel)

    def visit(rel):
        if rel in seen:
            return
        seen.add(rel)
        text = (ROOT / rel).read_text()
        deps = []
        for names, dep in IMPORT.findall(text):
            target = str(pathlib.PurePosixPath(rel).parent / dep[2:])
            visit(target)
            pairs = []
            for n in [x.strip() for x in names.split(",") if x.strip()]:
                a, _, b = n.partition(" as ")
                pairs.append(f"{a.strip()}: {b.strip()}" if b else a.strip())
            deps.append(f"const {{ {', '.join(pairs)} }} = {key(target)};")
        stripped = IMPORT.sub("", text)
        if ANY_IMPORT.search(stripped):
            raise PageError(f"{rel}: an import the page builder cannot inline (only `import {{ a, b }} from \"./x.js\";`)")
        exports = EXPORTED.findall(stripped)
        for names in EXPORT_LIST.findall(stripped):
            for n in [x.strip() for x in names.split(",") if x.strip()]:
                if " as " in n:
                    raise PageError(f"{rel}: `export {{ a as b }}` is not inlined by the page builder; export the name itself")
                exports.append(n)
        body = EXPORT.sub("", EXPORT_LIST.sub("", stripped))
        order.append((rel, f"const {key(rel)} = (() => {{\n{chr(10).join(deps)}\n{body}\nreturn {{ {', '.join(exports)} }};\n}})();"))

    visit(entry)
    code = "\n".join(f"// ---- {rel}\n{c}" for rel, c in order)
    return code, [rel for rel, _ in order]


def component_problems(rel):
    if rel in UI_FILES or rel in LIBRARY_FILES:
        return []
    text = (ROOT / rel).read_text()
    out = []
    for i, line in enumerate(text.splitlines(), 1):
        if line.lstrip().startswith("//"):
            continue
        for rx, msg in FORBIDDEN:
            m = rx.search(line)
            if m:
                out.append(f"{rel}:{i}: {msg.format(*(m.groups() or ['']))}; use design/js/tn_ui.js")
    return out


def build_page(template, files):
    t = (ROOT / template).read_text()
    used = [template]
    problems = []
    for m in DIRECTIVE.finditer(t):
        if m.group(1) == "module":
            problems += component_problems(m.group(2))
    leftover = DIRECTIVE.sub("", t)
    problems += [f"{template}: {p.split(': ', 1)[1]}" for p in component_problems_text(template, leftover)]
    if problems:
        raise PageError("\n".join(problems))

    def css(path):
        used.append(path)
        text = (ROOT / path).read_text()

        def font(m):
            rel = f"fonts/{m.group(1)}"
            if rel not in files:
                raise PageError(f"{path}: font {m.group(1)} is not vendored (design/vendor/VENDOR.toml)")
            return f'url("data:font/woff2;base64,{base64.b64encode(files[rel]).decode()}")'
        return "<style>\n" + re.sub(r'url\("tn-font:([\w.-]+)"\)', font, text) + "</style>"

    def module(path):
        code, deps = bundle(path)
        used.extend(deps)
        for d in deps:
            if d not in UI_FILES:
                problems.extend(component_problems(d))
        return f'<script type="module">\n{code}\n</script>'

    def sqlite():
        js, wasm = files["sqljs/sql-wasm.js"].decode(), files["sqljs/sql-wasm.wasm"]
        return (f"<script>\n{js}\n</script>\n"
                f'<script type="application/octet-stream" id="tn-sqlite-wasm">\n{base64.b64encode(wasm).decode()}\n</script>')

    def katex():
        # 3.0.0 C4: the Learn screen typesets a node's relation.latex. Each @font-face keeps its woff2 source only (the woff
        # and ttf ones are not vendored), inlined as data; the script sets globalThis.katex
        def face(m):
            rel = f"katex/fonts/{m.group(1)}.woff2"
            if rel not in files:
                raise PageError(f"design/vendor/katex/katex.min.css: font {m.group(1)} is not vendored (design/vendor/VENDOR.toml)")
            return f'src:url("data:font/woff2;base64,{base64.b64encode(files[rel]).decode()}") format("woff2")'
        css_text = re.sub(r'src:url\(fonts/([\w-]+)\.woff2\) format\("woff2"\)(?:,url\(fonts/[\w-]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\))*',
                          face, files["katex/katex.min.css"].decode())
        if "url(fonts/" in css_text:
            raise PageError("design/vendor/katex/katex.min.css: a font source is left that the page would fetch")
        used.append("design/vendor/katex")
        return f"<style>\n{css_text}\n</style>\n<script>\n{files['katex/katex.min.js'].decode()}\n</script>"
    def three():
        return f"<script>\n{files['three/three.min.js'].decode()}\n</script>"

    def directive(m):
        kind, arg = m.group(1), m.group(2)
        if kind == "css":
            return css(arg)
        if kind == "module":
            return module(arg)
        if kind == "sqlite":
            return sqlite()
        if kind == "katex":
            return katex()
        if kind == "land":
            used.append("design/vendor/land")
            return f'<script type="application/json" id="tn-land">{files["land/land-110m.json"].decode()}</script>'
        if kind == "three":
            used.append("design/vendor/three")
            return three()
        if kind == "generated":
            return "<!--GENERATED-->"
        if kind == "blob":
            return f'<script type="text/plain" id="{arg}"></script>'
        raise PageError(f"{template}: no directive tn:{kind}")

    page = DIRECTIVE.sub(directive, t)
    if problems:
        raise PageError("\n".join(problems))
    note = (f"<!-- Generated by tools/pages.py from {', '.join(used)}; do not edit. SQLite: sql.js "
            f"{files_version('sqljs')}; KaTeX {files_version('katex')} (MIT); three.js {files_version('three')} (MIT); land: Natural Earth 1:110m (public domain); fonts: Inter, JetBrains Mono (SIL OFL 1.1). Nothing is loaded from outside this file.\n"
            "     Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved. -->")
    page = page.replace("<!--GENERATED-->", note)
    for m in OUTSIDE.finditer(page):
        line = page.count("\n", 0, m.start()) + 1
        raise PageError(f"{template}: the built page loads from an outside host (line {line}: {page[m.start():m.start() + 60]!r})")
    if len(page.encode()) > MAX_PAGE_BYTES:
        raise PageError(f"{template}: the built page is {len(page.encode())} bytes, over {MAX_PAGE_BYTES}")
    return page


def component_problems_text(name, text):
    out = []
    for i, line in enumerate(text.splitlines(), 1):
        for rx, msg in FORBIDDEN:
            m = rx.search(line)
            if m:
                out.append(f"{name}:{i}: {msg.format(*(m.groups() or ['']))}")
    return out


_PINS = {}


def files_version(lib):
    return _PINS.get(lib, {}).get("version", "?")


def build(out=OUT):
    files, pins = vendored()
    _PINS.update(pins)
    out = pathlib.Path(out)
    written = {}
    for name, template in PAGES.items():
        page = build_page(template, files)
        p = out / OUT_NAMES.get(name, f"{name}.html")
        write_text(p, page)
        written[name] = (p, len(page.encode()))
    return written


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build", help="write every page")
    b.add_argument("--out", default=str(OUT))
    sub.add_parser("check", help="build into a scratch folder and hold every page to the rules")
    ap_ = sub.add_parser("app", help="write (or check) the installed app's page (the shell) into its crate")
    ap_.add_argument("--check", action="store_true")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "app":
            with tempfile.TemporaryDirectory() as d:
                w = build(d)
                made = {SHELL_PAGE: w["shell"][0].read_text()}
            if a.check:
                for target, page in made.items():
                    if not target.is_file() or target.read_text() != page:
                        raise PageError(f"{target.relative_to(ROOT)} is stale: python3 tools/pages.py app")
                print("pages: the app's page (the shell) is current")
            else:
                for target, page in made.items():
                    write_text(target, page)
                    print(f"pages: app -> {target.relative_to(ROOT)} ({len(page.encode())} bytes)")
        elif a.cmd == "build":
            for name, (p, n) in build(a.out).items():
                print(f"pages: {name} -> {p} ({n} bytes)")
        else:
            with tempfile.TemporaryDirectory() as d:
                w = build(d)
                made = {SHELL_PAGE: w["shell"][0].read_text()}
            for target, page in made.items():
                if not target.is_file() or target.read_text() != page:
                    raise PageError(f"{target.relative_to(ROOT)} is not the app page a fresh build makes: python3 tools/pages.py app")
            print(f"pages: {len(w)} page(s) built and checked: vendored files pinned, one component set, no outside hosts; the app's page is current")
    except PageError as e:
        for line in str(e).splitlines():
            print("pages: " + line, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
