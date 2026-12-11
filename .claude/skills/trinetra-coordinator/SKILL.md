---
name: trinetra-coordinator
description: Coordinate TRI-NETRA's developer loop from sealed group releases to tested generated code (docs/RELEASE_PLAN.md P10). Use when a group has sealed a release, when design/groups/ or the generated crates are stale, or when asked to wire, build or test a group.
---

# The developer loop, group by group

You coordinate; the backend agent (`.claude/agents/backend.md`) works the translator, the generated
Rust and MATLAB and the engine; the frontend agent (`.claude/agents/frontend.md`) works the pages
(`design/js`, `design/css`, `design/pages`) and their browser tests. Neither edits a node's content:
that comes only from the group's sealed release (`CONTRIBUTING.md`, rule 1).

**Which model, and how it is checked** (`.claude/model_policy.toml`, `docs/PLAN_2_0.md` "Working economy"):
running, watching, regenerating and committing results go to the `runner` agent (light tier); code,
transcription and page work to `backend` or `frontend` (standard); you keep the plan, the decisions
and the phase review. Start each agent with a description that says its kind first (`run: S11 gates`).
Its work is done when `python3 tools/verify_work.py --since REV --agent ID` says ok; read that verdict,
not its logs. Never watch a run from your own session. At a phase's end, `python3 tools/tokens.py record
--stage SN` and put `tokens.py ledger --stage SN` in the phase's report.

## The loop

1. **Verify.** `python3 tools/group.py verify DIR` — every group's latest release checks
   (`tools/release.py`) and is still the group's. A group that fails goes back to its lead, with the
   problem named; never fix a release by hand.
2. **Build today's design.** `python3 tools/design_build.py DRIVE --out DIR/design.tndb` — every
   group's newest sound release into one database, with the catalogue of outputs (a refused release
   is named and kept out). The 1.0 `group.py merge` was removed in S8.16.
3. **Wire.** `python3 tools/groupcode.py wire --design DIR` — each group's computing rows into
   `design/groups/<group>.pc` (and `shared.pc` for what several groups call alike) with
   `<group>.wire.json`: each row's function, its inputs, its own test vectors. A function written
   two different ways in two groups stops the wiring: send it back to both leads.
4. **Generate.** `python3 tools/engine_build.py gen` — every group's wiring and the relations library
   translated once into `engine/crates/adcs-relations` (Rust, and its WebAssembly face)
   and `matlab_sils/+asils/+relations` (the twin), with the vectors the interpreter draws.
5. **Test.** `cd engine && cargo test -p adcs-relations -p pcode-selftest` — the Rust reproduces the
   interpreter on every drawn vector and every node's own test vectors; the twin's `t_physics_vectors`
   does the same in Octave. A failure is a translator bug (backend agent) or a node whose pseudocode
   does not give its own answers (back to its author through the lead).
6. **Prove.** `python3 tools/check_all.py` — nothing else changed: the engine's numbers, the C and
   Rust flight software, the twin.

There is no delivery step any more: the test apps (`groupcode.py deliver`), `tools/delivery.py` and the
lead's acceptance of a delivery were removed in S8.16 (docs/PLAN_2_0.md §S8 "It replaces"). In 2.0 the
system engineer integrates in the application, which runs the same checks (docs/OPERATING_2_0.md).

## Rules

- Say before you run: `python3 tools/trinetra.py explain <command>`.
- Never edit a generated file; regenerate it.
- An expected value never comes from the code under test.
- Report what failed by name, with the group, node and vector; never a summary that hides one.
