#!/usr/bin/env python3
"""The engine in the page (S8.14 in docs/S8_INVENTORY.md; decision D2): the time engine with the Rust flight software built for
WebAssembly (engine/crates/adcs-web, for wasm32-unknown-unknown) and carried inside apps/TRI-NETRA.html, so a page opened from
disk, with no installed application, flies a case of the design it has open.

    python3 tools/engine_wasm.py build [--out FILE]   build the engine for wasm32-unknown-unknown (default: print where it is)
    python3 tools/engine_wasm.py page [--out DIR]     the offline pages (tools/pages.py build), with the engine in the shell:
                                                     DIR/apps/TRI-NETRA.html (default build/pages)

The engine goes into the shell's place for it (<script type="text/plain" id="tn-engine-wasm">, which tools/pages.py leaves
empty) gzip-compressed and base64-encoded; the page decompresses it with the browser's own DecompressionStream. The installed
application's copy of the shell (engine/crates/trinetra-app/src/shell.html) keeps the place empty: the installed application
flies the native engine. The same toolchain as the relations crate's WebAssembly (tools/groupcode.py): cargo and rustup's
wasm32-unknown-unknown target, nothing else; a missing target is refused by name. tests/test_engine_wasm.py holds what this
engine flies to the native engine.
Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import argparse
import base64
import gzip
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import pages  # noqa: E402
from common import write_text  # noqa: E402

WASM = ROOT / "engine" / "target" / "wasm32-unknown-unknown" / "release" / "adcs_web.wasm"
PLACE = '<script type="text/plain" id="tn-engine-wasm"></script>'
# a page that carries the engine may be this large (the shell, sql.js and the engine compressed); tools/pages.py's limit is for
# the pages without it
MAX_PAGE_BYTES = 6 * 1024 * 1024


class EngineWasmError(Exception):
    pass


def build_wasm():
    """The engine for wasm32-unknown-unknown, built now: its bytes."""
    r = subprocess.run(["cargo", "build", "--locked", "--release", "--target", "wasm32-unknown-unknown", "-p", "adcs-web", "--lib"],
                       cwd=ROOT / "engine", capture_output=True, text=True)
    if r.returncode:
        missing = "wasm32-unknown-unknown" in r.stderr and ("target may not be installed" in r.stderr or "can't find crate for `std`" in r.stderr)
        raise EngineWasmError("the engine for WebAssembly did not build" + (
            ": the wasm32-unknown-unknown target is not installed (rustup target add wasm32-unknown-unknown)" if missing else "") + "\n" + r.stderr[-3000:])
    return WASM.read_bytes()


def blob(wasm):
    """The engine as the page carries it: gzip (no time stamp, so the same engine gives the same page), then base64."""
    return base64.b64encode(gzip.compress(wasm, compresslevel=9, mtime=0)).decode()


def fill(html, wasm):
    """The shell's page with the engine in its place; refused by name when the page has no place for it."""
    if html.count(PLACE) != 1:
        raise EngineWasmError("the shell has no place for the engine (<script type=\"text/plain\" id=\"tn-engine-wasm\">): rebuild it with tools/pages.py")
    page = html.replace(PLACE, f'<script type="text/plain" id="tn-engine-wasm">{blob(wasm)}</script>', 1)
    m = pages.OUTSIDE.search(page)
    if m:
        raise EngineWasmError(f"the page with the engine loads from an outside host: {page[m.start():m.start() + 60]!r}")
    if len(page.encode()) > MAX_PAGE_BYTES:
        raise EngineWasmError(f"the page with the engine is {len(page.encode())} bytes, over {MAX_PAGE_BYTES}")
    note = re.sub(r"Nothing is loaded from outside this file\.", "The engine (adcs-web, WebAssembly, gzip) by tools/engine_wasm.py. "
                  "Nothing is loaded from outside this file.", page, count=1)
    return note


def page(out=pages.OUT, wasm=None):
    """Every offline page into `out`, the shell with the engine in it; the shell's path."""
    wasm = build_wasm() if wasm is None else wasm
    built = pages.build(out)
    p = built["shell"][0]
    write_text(p, fill(p.read_text(encoding="utf-8"), wasm))
    return p


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build")
    b.add_argument("--out")
    pg = sub.add_parser("page")
    pg.add_argument("--out", default=str(pages.OUT))
    a = ap.parse_args(argv)
    try:
        wasm = build_wasm()
        if a.cmd == "build":
            if a.out:
                pathlib.Path(a.out).write_bytes(wasm)
            print(f"engine_wasm: {a.out or WASM} ({len(wasm)} bytes; {len(blob(wasm))} in a page)")
        else:
            p = page(pathlib.Path(a.out), wasm)
            print(f"engine_wasm: {p} ({p.stat().st_size} bytes, the engine {len(blob(wasm))} of them)")
    except (EngineWasmError, pages.PageError) as e:
        for line in str(e).splitlines():
            print("engine_wasm: " + line, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
