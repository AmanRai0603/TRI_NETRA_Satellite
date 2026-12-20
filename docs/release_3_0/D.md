# 3.0.0 — workstream D: open editing and review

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
