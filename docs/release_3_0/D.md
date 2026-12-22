# 3.0.0 — workstream D: open editing and review

Branch `feat/3.0-D-editing-review` (docs/PLAN_3_0.md §5 D). Seven stages, each its own pull request into
`release/3.0.0`; one section per stage below, in the order they merged. Stitched into `docs/RELEASE_NOTES.md` at the end.

## In short

**Anyone may propose a change to the design; only a design reviewer makes it official.** In 2.0.0 a node's engineer
and its group's subsystem engineer changed and sealed the design. In 3.0.0 anyone with a key writes a proposal, and a
design reviewer on the programme file's list answers it. On Accept, the reviewer applies it, signs it and seals it in one
step. Today's design is still in front of everyone; nothing official changes without a reviewer's signature.

| Stage | Pull request | What a person gets |
|---|---|---|
| D1 | #16 | The proposal file, `.tnproposal`: one version of a change, stamped by its author's key, kept on the drive in `proposals/` |
| D2 | #20 | The reviewers list in the programme file, and the rule that only a design reviewer seals a group or releases a design |
| D3 | #25 | The **Edit** screen: "I want to change…", eight paths, each saved as a stamped, numbered version and shared for review |
| D4 | #27 | The **Review** screen: the queue, *behind* and *overlap*, the difference and its N2 impact, and Needs change, Decline or Accept |
| D5 | #23 | The rows the Learn screen shows, declared once in the schema, with the four a node lacked |
| D6 | #29 | `docs/OPERATING_3_0.md`, the proposal flow as W17 and W18, and `proposals/` in the Drive pack |
| D7 | #31 | *Reviewers* on the Review screen: the list, each row checked, and Add a reviewer |

D7 was added at Aman's request after D6. The plan's own "D7" is the decision on the drive's folder rights, which no
stage changes.

## What changes for files and older drives

- **Two format changes, both decided by Aman:** the group file goes to **format 3** (it gains the `reviewer` table; an
  older group file is upgraded by adding the empty table, and its original is kept beside it as `<file>.v2.bak`), and the
  new **proposal** format starts at version 1. Node, release and design files keep their versions.
- **A 2.0 application refuses a format-3 group file by name**, as the plan accepts for 3.0.0.
- **Seals made under 2.0's rules stay valid.** A release a subsystem engineer sealed, or a design the system engineer
  released, before 3.0.0 is still checked through its group's registry and shown as "sealed under 2.0's rules". Every new
  seal is a design reviewer's.
- **A drive with no programme file has no reviewers**, so nothing on it can be sealed or released. The screens say so,
  and the programme manager adds the first reviewer (the Review screen's *Reviewers*, or `tndb add-reviewer`).
- **No stored result moves.** No run, campaign, golden result or ledger changes in any D stage, and the W15 regression
  (`tests/regression/design.tndb`) is unchanged.

## Still open after D

- **The drive's folder rights** (the plan's decision D7): official folders writable by reviewers only, and `proposals/`
  by everyone. IT sets them on the Synology master before the release goes on the drive. The application and the library
  refuse a non-reviewer's seal either way.
- **A reviewer added to the list is not yet in a programme release.** The list row holds as soon as it is written, but
  sealing it into a release of the programme group is still a separate step, as it is for `tndb add-reviewer`.
- **`docs/OPERATING_2_0.md` is kept beside the 3.0.0 page** rather than replaced, because S8's done-when ledger reads
  it (D6 below).
- **Where the flow stops** is set out in `docs/OPERATING_3_0.md` §18. A proposal is checked against today's design,
  not against the one it is accepted into. Design review is one reviewer's reading. The drive enforces folders, not files:
  inside `proposals/`, the stamp is what stops one person changing another's version.

## D1 — the proposal format

- **New file kind `.tnproposal`** (format `proposal`, version 1): one version of a proposed change, holding
  the author's name and key, the base design fingerprint, the version number, the content hash of the
  version before, the changes (node revisions, new nodes, contracts, cases, scenarios, Learn rows,
  requirements, requests) and an impact summary. Described in `docs/PROPOSALS.md`.
- **Stamped by its author's key.** Each version carries exactly one Ed25519 stamp by its author over its
  content. A proposal changed after it was stamped, stamped by another key, or stamped twice is refused by
  name (as a sealed release is, R07).
- **The drive layout** `proposals/<id>/<author>_<title>_v<n>.tnproposal`, with `review_<n>.json` notes and a
  `status.json` that keeps its history. Nothing in a proposal folder is deleted.
- The same format and checks in the installed application (`trinetra-design::proposal`) and the page
  (`design/js/tnproposal.js`), held alike by a cross-language test.
- D1 changes no existing format: node, group, release and design files keep their versions (D2 raises the group format).

## D2 — rules for 3.0: reviewers seal

Aman's decisions (19 Dec 2026): the group format is raised to 3; the list lives in the programme file only; the
programme manager adds the first reviewer; any design reviewer may seal any group; only design reviewers seal and
release designs.

- **Group format 3** (`.group.tndb`): a new `reviewer` table, the **reviewers list** (name, design or code, public
  key, fingerprint, when, added by, signature). An older group file is upgraded by adding the empty table (the
  original kept beside it, `<file>.v2.bak`); a 2.0 application refuses a format-3 group file by name (R15), as the
  plan accepts for 3.0.0.
- **Only the programme file's list counts** (`groups/programme/programme.group.tndb`). A row holds when it is signed
  by who added it, and that is the programme manager the programme file registers or a reviewer whose own row holds:
  the programme manager adds the first reviewer, then any reviewer (design or code) extends the list. Nothing on the
  list is changed or taken off.
- **Only a design reviewer seals a group or releases a design** (R01, R09). The seal and the design release are signed
  as `design reviewer` and checked against the list by the library (`keys.rs` `check_reviewer_seal`, `chain.rs`
  `verify_seal`) and the page (`tnkeys.js` `checkReviewerSeal`, used by the seal and the release screens). A drive with
  no programme file has no reviewers, so nothing on it can be sealed or released; the screens say so by name.
- **Rules** `design/rules_2_0.toml` is now `design/rules_3_0.toml`: R01 (anyone proposes; only a reviewer's key
  seals), R08 (a parameter changes only through a reviewer accepting a proposal), R09 (a reviewer controls every
  valve). R02, R03, R04 and R07 are unchanged.
- **Seals made under 2.0's rules are kept as they were made**: a release signed by a group's subsystem engineer (or a
  design released by the system engineer) before 3.0.0 is still checked through its group's registry and shown as
  "sealed under 2.0's rules". Every new seal is a design reviewer's.
- The example test drive (`tests/fixtures/example_group`) gains the programme file, cut to no node: its test owner is
  the programme manager and the first design reviewer.
- No existing format changes: node, group, release and design files keep their versions.

## D5 — Learn rows in the schema

- **The Learn rows are declared once**, in `design/schema.toml` (`[[learn]]`): every field of a node the Learn screen
  (C4) shows, in its order, with the part it belongs to (learn, algorithm, validate), how its value is read and what it
  is. The page has them generated (`design/js/tndb_schema.js`, `TNDB_SCHEMA.learn`); the library reads them
  (`Schema::learn`, refusing a row named twice or of an unknown part or type).
- **Four rows are new**, so a node can hold everything C4 shows:
  - `explain.worked_example`: the relation worked through once with numbers;
  - `validity`: each input's valid range (input, from, to, unit, why);
  - `relation.latex`: the relation in LaTeX, for C4 to typeset offline with KaTeX (`relation.expression` stays what
    the code computes);
  - `sources.new` gains authors, venue and year, so a new source can be cited in IEEE style.
  The rest were there already: the explanation (`explain.*`), `assumptions`, the relation and its derivation,
  `relation.source`, `value.source`, `sources.cited`, `code.pseudocode`, the test vectors and the results. The fourth
  part, simulate (the scenarios that use the node), is found in the design, not written in a node.
- **Reading them**: `content::learn_of` / `learn_of_node` (library) and `learnOf` / `learnOfNode` (`tncontent.js`) give
  every Learn row of a node with its value, and name each one not written as a gap, alike in both (a cross-language test).
- **Existing nodes stay valid**: the new rows are optional content rows a node file already holds room for; no format
  version changes and no node check changes. The node app writes the new fields (`node_model.js`).

## D3 — the Edit screen

- **"I want to change…"** (`design/js/edit.js`): eight paths, each reading today's design and checked as the existing
  editors check it:
  - a value or model (the stated value, the relation or the source of either; a value outside the answer's bounds is
    refused, O04);
  - a new node (the node id rule of structure.js and release_edit.js; the group and the node it breaks down);
  - an interface or contract (the output's unit and bounds, each bound with its reason; the nodes that read it);
  - algorithm pseudocode (checked by the language's own checker, as the node app checks it);
  - a case line or a scenario (the case rows the engine flies; a scenario as JSON);
  - Learn text (the Learn rows D5 declares in the schema);
  - a requirement or budget (a case's `req.*` or `resources.*` line, with the closure that judges against it);
  - something that needs code (a Request to the developers).
  Each shows the change, what else it reaches and what stops it before anything is written.
- **Save version**: the version is stamped with your key; in the installed app it is kept on this computer
  (`<store>/proposals/`, `engine/crates/trinetra-app/src/routes_proposal.rs`: the library reads it back and refuses a
  tampered one before it is put in place; never written over); in a page it is handed to you as a file.
- **Share for review**: the version is written to the drive's `proposals/<id>/`, and `status.json` moves to "shared"
  with its history kept. Sharing the same version again is refused; version 2 goes beside version 1.
- **Version n+1**: after a save, the next save is the next version of the same proposal, naming the one before by its
  content hash.

## D4 — the Review screen

Aman's decisions (20 Dec 2026): on Accept the reviewer signs each changed file and seals in one step; an accepted proposal
stays in `proposals/<id>/`, its status naming the releases.

- **The queue** (`design/js/review.js`): every proposal on the drive's `proposals/`, each version read and checked (a
  tampered one is named, never used), its `status.json` and its notes.
- **Behind**: a proposal whose base is not today's design is marked behind and recomputed on today's: each change applies,
  is new, or was changed since by someone else (then it is not accepted until a new version).
- **Overlap**: two open proposals that touch the same node, case line or contract are flagged, each naming the other.
- **The difference**: each change before and after, what else it reaches, and the notes so far. **The impact on the N2** uses
  C3's components: each change to a node's field is worked out in the case by the live impact Connections uses (`ease.js`
  `liveImpact`), the group N2 (`connections.js` `groupN2`) is drawn with the cells marked whose wires feed a node it changes or
  moves, and the nodes and closures it moves are listed.
- **Needs change** (a note, `review_<n>.json`; the status moves to "changes asked" and the author continues it as version
  n+1 from the Edit screen), **Decline** (with its reason). Only a design reviewer on the list answers; a note is written once.
- **Accept**: every change is applied to the drive's files (a node's field, a new node through the node issue of W2, a
  contract through W4's, a case line); the reviewer signs each file changed as design reviewer, naming the proposal; each
  group touched is sealed (the seal takes a node signed by a design reviewer who accepted a proposal in place of its node
  engineer and its checker); the status moves to accepted and names the releases. A scenario is recorded for B2, a
  Request goes to the code reviewers.
- **Nothing is ever deleted**: a version, a note and a status are each written once, and the status keeps its history.
- The Edit screen gains **"Continue a proposal a reviewer asked to change"**, read from the drive.

## D6 — docs and drive

- **`docs/OPERATING_3_0.md`**: how 3.0.0 operates, with the same section numbers as 2.0.0's page. New: the roles that write
  and review (learner, editor, design reviewer, code reviewer) beside the tree's roles (§2); what 3.0.0 changes from 2.0.0
  (§3); the Edit and Review workspaces (§4); the proposal, review note and status files (§10); the proposal flow as **W17**
  (anyone proposes) and **W18** (a design reviewer answers: needs change, decline, accept), and sealing and releasing as a
  design reviewer's (§11); their hand-offs (§12); the reviewers list, `tndb add-reviewer` and `tndb verify-seal` (§14); the
  drive with `proposals/` and the folder rights of D7 (§15); the code reviewer's side (§17).
- **`docs/OPERATING_2_0.md` is kept**, unchanged below a banner that points to 3.0.0's page. The plan said 2.0.0's page
  "becomes" 3.0.0's; it is kept beside it because S8's done-when ledger (`tools/done_when.py`, `tests/test_done_when.py`)
  reads its §4, §7, §8 and §11, and about 60 files cite it by section.
- **`CONTRIBUTING.md`**: who changes what on 3.0.0: anyone proposes (a design proposal in Edit, code by pull request); a
  design reviewer accepts and seals; a code reviewer merges.
- **`docs/START_HERE.md`** gains *The shared drive, and changing the design*: the drive's layout with `proposals/`, and the
  proposal flow in a paragraph.
- **The Drive pack** (`tools/drive_pack.py`) adds `proposals/` with its `NOTE.txt`, copies 3.0.0's guides
  (`OPERATING_3_0.md`, `PLAN_3_0.md`, `PROPOSALS.md`) into `guides/`, says in `START HERE.txt` how to propose and who may
  write which folder, and takes a proposal written on the drive as the application's (a note, not a problem, in `--verify`).
  The zip 1 drive of 2.0.0 (`tools/drive.py`) and the example group are unchanged.
- **`docs/GLOSSARY.md`** gains *The words of 3.0.0*: learner, editor, reviewer, design reviewer, code reviewer, the reviewers
  list, proposal, stamp, Save version and Share for review, the three answers, behind, overlap, and `proposals/`.

## D7 — the reviewers screen

- **The Review screen gains *Reviewers*** (`design/js/reviewers.js`, drawn by `review.js`; the rail and `shell_app.js` are
  unchanged): the programme file's reviewers list, each row checked as `tnkeys.js` checks it (who added it, and whether their
  signature holds), shown as soon as a drive is open, with or without a design.
- **Add a reviewer**: the programme manager the programme file registers, or a reviewer whose row holds (design or code), found
  by public key, picks the person's `.tnkey` file. Only its public half is read, and its fingerprint is checked against its public
  key and shown to read back to the person. They choose *design* or *code* and add: one row, signed with their key, checked with
  the whole list before it is written to `groups/programme/programme.group.tndb` (every file or none). The same row
  `tndb add-reviewer` writes.
- **Refused by name**: no key open; a key on neither the registry nor the list; a person already listed for that kind; a key
  file whose fingerprint is not its key's. Nothing on the list is ever changed or taken off.
- **Tests**: `tests/js/reviewers.test.mjs` (under Node), `tests/browser/reviewers.test.mjs` (in Chromium), both driven by
  `tests/test_reviewers_screen.py`, which then holds the library to what the page wrote: `tndb add-reviewer` accepts a row signed
  by the reviewer the page added, and refuses once a row the page wrote is altered.
- **`docs/OPERATING_3_0.md`** §4 and §14 and **`docs/GLOSSARY.md`** say where a reviewer is added.
