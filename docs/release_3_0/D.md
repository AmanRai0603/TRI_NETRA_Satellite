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
