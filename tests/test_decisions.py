"""The decision records (S11.2): design/decisions/DR-*.toml are complete and unsigned, cover the decisions S11 names, and the
regression copy holds one node of kind decision per file, in the file's group, with its choice and an empty signature."""
import json
import pathlib
import re
import sqlite3
import tomllib

ROOT = pathlib.Path(__file__).resolve().parents[1]
FILES = sorted((ROOT / "design" / "decisions").glob("DR-*.toml"))
# S13.1: the records of stage S13 are the developer's proposals; a revision carries them into the design in the S13 step that
# lands each (docs/S13_INVENTORY.md section 5), so until then the regression copy does not hold them.
NOT_YET_IN_DESIGN = "S13"
CARRIED_BY_A_REVISION = {"DR-design-006", "DR-kpi-002", "DR-nav-002", "DR-ctl-002", "DR-env-012", "DR-vv-010", "DR-vv-008", "DR-kpi-003", "DR-vv-011", "DR-pnt-001", "DR-pnt-002", "DR-vv-006", "DR-vv-007", "DR-design-007"}          # S13.16 carries DR-design-007 ((a), the owner's 20 % allowance); S13.13 (T3) carries DR-vv-007; S13.10 (Y6) carries DR-design-006; S13.9 (T2, A9) carries DR-vv-006; S13.6 (A4, D2) carries DR-pnt-001 and DR-pnt-002; S13.8 (S3, TS9) carries DR-kpi-003 and DR-vv-011; S13.4 (A15) carries DR-vv-008; S13.2 (A6) carries DR-kpi-002, S13.5 DR-nav-002, S13.7 (T1) DR-ctl-002, S13.11 DR-env-012 and DR-vv-010 as nodes of kind decision; each S13 step adds the records it lands
REQUIRED = ["schema", "id", "decisions", "title", "group", "parent", "owner_team", "status", "context", "current", "choice",
            "rationale", "consequences", "signature", "option"]
COVER = ["DD8", "DD2", "DD39", "DD15", "DD40", "DD50", "DD12", "DD59", "DD60", "DD9", "DD61", "DD14", "DD19", "DD46", "DD47",
         "DD22", "DD23", "DD33", "DD35", "DD57", "DD52", "DD1", "DD38"]


def load():
    return {f: tomllib.loads(f.read_text(encoding="utf-8")) for f in FILES}


def test_records_complete_and_unsigned():
    recs = load()
    assert len(recs) == 36 + 15 + 8
    for f, d in recs.items():
        assert not [k for k in REQUIRED if k not in d], f.name
        # S13.16: a record the owner stated in session is "owner-stated" with its owner_statement; it is not a signature
        assert d["status"] in ("proposed", "owner-stated"), f.name
        assert (d["status"] != "owner-stated") or d.get("owner_statement"), f.name
        assert not d["signature"], f.name
        assert len(d["option"]) >= 2, f.name


def test_coverage():
    recs = load()
    dds = {x for d in recs.values() for x in d["decisions"]}
    assert not set(COVER) - dds, sorted(set(COVER) - dds)
    qs = {d["owner_question"] for d in recs.values() if "owner_question" in d and d.get("owner_question_stage", "S11") == "S11"}
    assert set(range(1, 10)) <= qs, sorted(qs)
    text = (ROOT / "docs" / "DESIGN_DECISIONS.md").read_text(encoding="utf-8")
    for x in sorted(dds):
        if re.fullmatch(r"DD\d+", x):
            assert re.search(rf"\b{x}\b", text), f"{x} is not in docs/DESIGN_DECISIONS.md"


def test_s12_questions_carried_once():
    """S12.1: every owner question 1-24 of docs/S12_INVENTORY.md section 5 is carried by exactly one record, on its default,
    proposed and unsigned. A record that also carries an S11 question holds its S12 ones in owner_question_s12."""
    carried = []
    for f, d in load().items():
        if d.get("owner_question_stage") == "S12":
            n = d["owner_question"]
            carried += n if isinstance(n, list) else [n]
        carried += d.get("owner_question_s12", [])
    assert sorted(carried) == list(range(1, 25)), sorted(carried)


def test_s13_questions_carried_once():
    """S13.1: every owner decision 1-18 of docs/S13_INVENTORY.md section 3 is carried by exactly one record, on its default,
    proposed and unsigned; the two owner asks of S12.19 (DR-design-007) carry no default and no question number."""
    carried = []
    recs = load()
    for d in recs.values():
        if d.get("owner_question_stage") == "S13" and "owner_question" in d:
            n = d["owner_question"]
            carried += n if isinstance(n, list) else [n]
    assert sorted(carried) == list(range(1, 19)), sorted(carried)
    ask = recs[ROOT / "design" / "decisions" / "DR-design-007.toml"]
    # S13.16: (a) is the owner's 20 % allowance, stated in session; (b) req.ppk stays a proposal
    assert ask["owner_ask"] == ["S12.19-mass", "S12.19-power"] and ask["choice"].startswith("(a) The electronics, harness and brackets")
    assert ask["choice"].endswith("(b) none: req.ppk stays a proposal.")
    pnt = recs[ROOT / "design" / "decisions" / "DR-pnt-002.toml"]
    assert pnt["choice"].startswith("Refused by name until the owner states the values; the developer proposes none")


def test_s8_decisions_carried_once():
    """S8.1: every owner decision D1-D8 of docs/S8_INVENTORY.md section 2 is carried by exactly one record (DR-app-001..008),
    on the developer's default as the owner stated it in session on 7 Dec 2026; the status stays proposed and the signature empty
    (no key exists yet)."""
    recs = {d["id"]: d for d in load().values() if d.get("owner_question_stage") == "S8"}
    assert sorted(recs) == [f"DR-app-{i:03d}" for i in range(1, 9)]
    for i in range(1, 9):
        d = recs[f"DR-app-{i:03d}"]
        assert d["owner_question"] == i and d["items"] == ["S8.1", f"D{i}"]
        assert "7 Dec 2026" in d["stated_by_owner"] and "7 Dec 2026" in d["choice"]
        assert d["choice"] and d["status"] == "proposed" and not d["signature"]


def test_regression_copy_holds_them():
    c = sqlite3.connect(ROOT / "tests" / "regression" / "design.tndb")
    got = {r[0]: r[1] for r in c.execute("SELECT id, group_id FROM design_node WHERE kind = 'decision'")}
    recs = {f: d for f, d in load().items() if d.get("owner_question_stage") not in (NOT_YET_IN_DESIGN, "S8") or d["id"] in CARRIED_BY_A_REVISION}
    assert len(got) == len(recs)
    for f, d in recs.items():
        nid = d["id"].lower().replace("-", "_")
        assert got.get(nid) == d["group"], f.name
        rows = {r[1]: r[2] for r in json.loads(c.execute("SELECT content FROM design_node WHERE id = ?", (nid,)).fetchone()[0])["body"]["content"]
                if r[0] == "decision"}
        assert rows["choice"] == d["choice"], f.name
        assert rows["signature"] == "", f.name
