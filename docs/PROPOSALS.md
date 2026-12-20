# Proposals (`.tnproposal`)

**In one line:** anyone may propose a change to the design as a proposal file, stamped with their own key; a
reviewer reads it, asks for changes or accepts it, and only a reviewer's key makes it official
(docs/PLAN_3_0.md D1, D5, D6).

This page describes the file and its folder on the drive (stage D1 of 3.0.0). The Edit screen that writes a
proposal (D3), the Review screen that reads the queue (D4) and the reviewers list that decides who may seal
(D2) build on it.

## What a proposal file holds

A proposal is one SQLite file of the design-file family (`design/schema.toml`, format `proposal`, format
version 1, extension `.tnproposal`). Each **version** is its own file; a version is never changed after it is
written.

| Table | What it holds |
|---|---|
| `meta` | the format, its version, the proposal's id, the program that wrote it |
| `proposal` | one row: the id, the title, the author's name, the author's public key and its fingerprint, the **base design fingerprint**, the version number n, the content hash of version n-1 (empty for version 1), the reviewer it is shared with, when, a summary |
| `proposal_change` | one row per change: its kind, what it changes (`target`), the field, the value before and after (JSON text), and why |
| `proposal_impact` | the impact summary: what else the changes reach (a node, an edge, a contract, a closure, a case) and how |
| `key_signature` | **exactly one** stamp: the author, as `proposal author`, on revision n, over the file's content hash |

A change's kind is one of:

| Kind | What it changes |
|---|---|
| `node_revision` | a value, a model, pseudocode or any field of a node that exists |
| `node_new` | a new node (a breakdown) |
| `contract` | an interface or contract between groups |
| `case` | a case, or a variation of one |
| `scenario` | a scenario |
| `learn` | a Learn row of a node (its explanation, assumptions, equations, sources, ...) |
| `requirement` | a requirement or a budget |
| `request` | something that needs code: a request to the developers |

**The base design fingerprint** is the `trinetra-content/1` hash (`content.rs`, `tncontent.js`) of the
`design.tndb` the author worked from. The Review screen compares it with today's design: a proposal on an
older design is shown as **behind**.

**Versions chain.** Version n (n > 1) names the content hash of version n-1 in `previous`, so a version
cannot be swapped for another one without it showing.

## The stamp, and what is refused

Every version is stamped with its author's personal key (the key made once in the app, docs/OPERATING_2_0.md
§14). The stamp is an Ed25519 signature over the fixed statement text of `keys.rs` and `tnkeys.js`: role
`proposal author`, the author's name, revision = the version, the file's content hash, the time, and
`I propose <id> version <n>`.

A proposal is **refused by name**, by the installed application and by the page alike, when:

- it has no stamp, or more than one;
- the stamp is not the author's, not as `proposal author`, or not on its own version;
- the stamp is made with another key than the one the proposal names;
- the stamp does not match what it says (its statement changed);
- the file's content is not what was stamped: **a proposal changed after it was stamped is refused**, as a
  sealed release is (R07);
- it is not a proposal: no change, a change of an unknown kind, a value that is not JSON, a version that does
  not name the one before.

The stamp says only *who wrote it*. It does not let anyone seal anything: whether a key may seal a group or
release a design is the reviewers list (D2).

## Where it is kept

- **Saved locally** (Save version): the file goes in the person's own folder, wherever they choose, named
  `<author>_<title>_v<n>.tnproposal`.
- **Shared for review** (Share for review): the same file is copied to the drive's `proposals/` folder,
  which everyone may write:

```text
proposals/
  <id>/                                  one folder per proposal: p-<yyyymmddhhmm>-<author's fingerprint, 8 hex>
    <author>_<title>_v1.tnproposal       each version, never changed
    review_1.json                        the reviewer's note on version 1
    <author>_<title>_v2.tnproposal
    review_2.json
    status.json                          where the proposal stands, with its whole history
```

Names are lower case, letters and digits, with `-` between words.

`review_<n>.json` is the reviewer's note on version n: `{id, version, by, at, verdict, note}`, the verdict one
of `needs_change`, `accept`, `decline`. A `needs_change` or `decline` note says why.

`status.json` is `{id, status, version, reviewer, at, history}`, the status one of `draft`, `shared`,
`changes_asked`, `accepted`, `declined`. Each new state is added to `history`; none is dropped.

**Nothing in a proposal folder is ever deleted.** A new version is a new file, a note is a new file, and the
status keeps every earlier state.

## Making one: the Edit screen

The Edit screen (`design/js/edit.js`, D3) asks "I want to change…" and offers eight paths: a value or model, a new node,
an interface or contract, algorithm pseudocode, a case or scenario, Learn text, a requirement or budget, and something that
needs code (a Request). Each path reads today's design, is checked as the existing editors check it, and shows the change,
what else it reaches and what stops it. **Save version** stamps the version with your key and keeps it on this computer
(the installed app's `/v1/proposal/local`, which reads it back with the library before keeping it) or hands it to you as a
file in a page. **Share for review** writes it to the drive's `proposals/<id>/` and moves `status.json` to "shared". The next
save after one is version n+1 of the same proposal.

## Answering one: the Review screen

The Review screen (`design/js/review.js`, D4) reads every proposal on the drive's `proposals/`: each version checked (a
tampered one is named, never used), its status and its notes. A proposal written on another design than today's is marked
**behind** and recomputed: each change still applies, is new, or was changed since by someone else. Two open proposals
that touch the same node, case line or contract are flagged as **overlapping**. Only a design reviewer on the programme
file's list answers:

- **Needs change** writes `review_<n>.json` with the note and moves the status to "changes asked"; the author continues
  the proposal as version n+1 from the Edit screen.
- **Decline** writes the note with its reason and moves the status to "declined".
- **Accept** applies every change to the drive's files, signs each file it changed with the reviewer's key as design
  reviewer (naming the proposal), seals each group touched, and moves the status to "accepted", naming the releases. The
  proposal stays in its folder.

## In the code

| | Installed application, tools | Page |
|---|---|---|
| The format | `design/schema.toml` (`[formats.proposal]`) | `design/js/tndb_schema.js` (generated by `tools/tndb.py gen`) |
| Write, read, check | `engine/crates/trinetra-design/src/proposal.rs` | `design/js/tnproposal.js` |
| The two held alike | `engine/crates/trinetra-design/tests/proposal_cross.rs` with `design/js/tnproposal_cli.mjs` | |
| Making one | `engine/crates/trinetra-app/src/routes_proposal.rs` (a person's own, kept on this computer) | `design/js/edit.js` (the Edit screen), held by `tests/js/edit.test.mjs` |
| Answering one | | `design/js/review.js` (the Review screen), held by `tests/js/review.test.mjs` and `tests/browser/review.test.mjs` |
