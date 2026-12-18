"""The flight build in the installed app (docs/S8_INVENTORY.md S8.9): the app builds the opened design's flight software to try
in a scratch folder of its store, seals the images there, and records a signature made with a person's key (in the browser; here
with the page's key code, design/js/tnkeys_cli.mjs) once it has checked it against the drive's registry.

What is compared is what `python3 tools/flight_build.py gen --design ... --out <tmp>` and `verify` say, run here: the app is
not given the answer. The repository's own fsw/ tree is never written (the build is in the store).

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
"""
import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest
import urllib.request

import _path  # puts tools/ on the import path
from test_pages import APP, EXAMPLE, REGRESSION, ROOT, start_app

_ = _path  # imported for its effect: tools/ on sys.path
NODE = shutil.which("node")
FLIGHT = ROOT / "tools" / "flight_build.py"
TNDB = ROOT / "engine" / "target" / "release" / "tndb"
ADCS = ROOT / "engine" / "target" / "release" / "adcs"
READY = APP.is_file() and os.access(APP, os.X_OK) and ADCS.is_file() and shutil.which("make") and shutil.which("gcc")


def post(url, path, body, timeout=900):
    req = urllib.request.Request(url + path, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "X-Trinetra": "1"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def get(url, path):
    with urllib.request.urlopen(url + path, timeout=60) as r:
        return json.loads(r.read())


@unittest.skipUnless(READY, "the app, the engine, make and gcc are needed (cargo build --release -p trinetra-app -p adcs-cli -p trinetra-design)")
class FlightBuildInApp(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = pathlib.Path(tempfile.mkdtemp(prefix="flight_app_"))
        cls.store = cls.tmp / "store"
        cls.app, cls.url = start_app(cls.tmp, env={"TRINETRA_DESIGN": str(REGRESSION), "TRINETRA_STORE": str(cls.store), "TRINETRA_DRIVE": str(EXAMPLE),
                                                   "TRINETRA_ADCS": str(ADCS)})

    @classmethod
    def tearDownClass(cls):
        cls.app.terminate()
        cls.app.wait(timeout=10)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_1_the_build_gives_what_gen_gives_and_stays_in_the_store(self):
        before = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / "fsw").rglob("*") if p.is_file() and "build" not in p.parts)
        code, j = post(self.url, "/v1/flight/build", {"target": "posix"})
        self.assertEqual(code, 200, j)
        self.assertTrue(j["passed"], j["result"]["checks"])
        out = self.tmp / "gen"
        r = subprocess.run([sys.executable, str(FLIGHT), "gen", "--design", str(REGRESSION), "--out", str(out)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        algorithms = r.stdout.split("algorithms ")[1].split(",")[0]
        self.assertEqual(j["result"]["algorithms"], algorithms)
        want = {p.relative_to(out).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in out.rglob("*") if p.is_file()}
        self.assertEqual(j["result"]["generated"], want, "the app's generated file set is the one gen writes")
        self.assertTrue(j["result"]["build_id"].endswith(f"alg {algorithms}"))
        self.assertEqual([c["name"] for c in j["result"]["checks"]][:1], ["flight_build gen --check"])
        work = pathlib.Path(j["result"]["work"])
        self.assertTrue(work.is_relative_to(self.store), f"the build is in the app's store: {work}")
        # the generated files are in the scratch folder, and the repository's own fsw/ tree was not written
        for rel, h in want.items():
            self.assertEqual(hashlib.sha256((work / rel).read_bytes()).hexdigest(), h, rel)
        after = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / "fsw").rglob("*") if p.is_file() and "build" not in p.parts)
        self.assertEqual(before, after)
        # it is shown again by the overview
        self.assertEqual(get(self.url, "/v1/flight")["last_build"]["posix"]["algorithms"], algorithms)

    def test_2_a_target_not_named_or_not_buildable_is_refused_by_name(self):
        code, j = post(self.url, "/v1/flight/build", {"target": "vax"})
        self.assertEqual(code, 400)
        self.assertIn("vax", j["error"])
        code, j = post(self.url, "/v1/flight/build", {})
        self.assertEqual(code, 400)
        req = urllib.request.Request(self.url + "/v1/flight/build", data=b"{}", headers={"Content-Type": "application/json"})
        with self.assertRaises(urllib.error.HTTPError) as e:
            urllib.request.urlopen(req, timeout=5)
        self.assertEqual(e.exception.code, 403, "a change carries the app's own header")

    def test_3_the_seal_gives_an_image_that_flight_build_verify_accepts_and_the_app_shows_its_identity(self):
        code, j = post(self.url, "/v1/flight/seal", {"target": "posix"})
        self.assertEqual(code, 200, j)
        img = j["image"]
        path = self.store / "flight" / "images" / img["file"]
        self.assertTrue(path.is_file())
        r = subprocess.run([sys.executable, str(FLIGHT), "verify", "--no-blobs", str(path)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("every hash holds", r.stdout)
        self.assertIn("not signed", r.stdout)
        self.assertEqual(img["target"], "posix")
        self.assertEqual(img["algorithms"], j["result"]["algorithms"])
        self.assertEqual(img["build_id"], j["result"]["build_id"])
        self.assertTrue(any(f["path"].startswith("blob/") for f in img["files"]) and any(f["path"] == "fsw/build/libadcs_fsw.a" for f in img["files"]))
        self.assertTrue(all(c["passed"] for c in img["checks"]), img["checks"])
        self.assertFalse(img["signed"])
        self.assertEqual([i["file"] for i in get(self.url, "/v1/flight/images")["images"]], [img["file"]])

    def sign_body(self, key, passphrase, name, role, file, at="2026-12-07T10:00:00Z"):
        st = get(self.url, f"/v1/flight/statement?file={file}")
        statement = {"role": role, "signer": name, "revision": st["revision"], "content_hash": st["content_hash"], "at": at, "statement": "the flight image"}
        sig = subprocess.run([NODE, str(ROOT / "design" / "js" / "tnkeys_cli.mjs"), "sign", pathlib.Path(key).read_text(), passphrase, json.dumps(statement)],
                             capture_output=True, text=True, check=True).stdout.strip()
        return {"file": file, "role": role, "signer": name, "at": at, "statement": "the flight image", "content_hash": st["content_hash"],
                "key_fingerprint": json.loads(pathlib.Path(key).read_text())["fingerprint"], "signature": sig}

    @unittest.skipUnless(NODE, "Node.js signs as the page does")
    def test_4_a_registered_key_signs_the_image_and_a_stranger_is_refused_by_name(self):
        file = get(self.url, "/v1/flight/images")["images"][0]["file"]
        keys = EXAMPLE / "keys"
        # a key made here, registered nowhere in the drive
        stranger = self.tmp / "stranger.tnkey"
        stranger.write_text(subprocess.run([NODE, str(ROOT / "design" / "js" / "tnkeys_cli.mjs"), "make-key", "Test Stranger", "test-only stranger passphrase", "1000"],
                                           capture_output=True, text=True, check=True).stdout)
        code, j = post(self.url, "/v1/flight/sign", self.sign_body(stranger, "test-only stranger passphrase", "Test Stranger", "node engineer", file))
        self.assertEqual(code, 403, j)
        self.assertIn("Test Stranger is not registered", j["error"])
        # a registered person who says a role they do not hold
        code, j = post(self.url, "/v1/flight/sign", self.sign_body(keys / "test_engineer.tnkey", "test-only engineer passphrase", "Test Engineer", "subsystem engineer", file))
        self.assertEqual(code, 403, j)
        self.assertIn("registered as node engineer", j["error"])
        # a changed signature is not theirs
        body = self.sign_body(keys / "test_owner.tnkey", "test-only owner passphrase", "Test Owner", "subsystem engineer", file)
        bad = {**body, "statement": "something else"}
        code, j = post(self.url, "/v1/flight/sign", bad)
        self.assertEqual(code, 403, j)
        self.assertFalse(get(self.url, "/v1/flight/images")["images"][0]["signed"], "nothing was recorded")
        # the registered owner, as the role they hold
        code, j = post(self.url, "/v1/flight/sign", body)
        self.assertEqual(code, 200, j)
        self.assertTrue(j["image"]["signed"])
        self.assertEqual([(s["signer"], s["role"], s["holds"]) for s in j["image"]["signatures"]], [("Test Owner", "subsystem engineer", True)])
        # the library says the same
        if TNDB.is_file():
            groups = [a for g in sorted((EXAMPLE / "groups").iterdir()) for a in ("--group", str(g / f"{g.name}.group.tndb"))]
            r = subprocess.run([str(TNDB), "verify-image", str(self.store / "flight" / "images" / file), *groups], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("Test Owner", r.stdout)


if __name__ == "__main__":
    unittest.main()
