# The example group (TEST ONLY)

A small drive for CI to drive the editing workflows W1-W13 on (docs/OPERATING_2_0.md §11; decision DR-app-005). It is cut from the
converted design by `tools/example_group.py` and rebuilt the same every time: `python3 tools/example_group.py check` says whether
this folder is what the script makes. Nothing here is a real design value, and nothing here is signed by a real person.

| path | holds |
|---|---|
| `groups/fdir/` | the group FDIR: its frame, its mount on `gq`, 6 nodes (three with methods) and the baseline release 0.1 |
| `groups/fsw/` | the flight software's group cut to its parameter-table block, which `tools/design_build.py` needs |
| `groups/programme/` | the programme file, cut to no node: Test Owner is its programme manager and the first design reviewer on its reviewers list (3.0.0) |
| `cases/` | the case `ais_3u` |
| `keys/` | three test keys, one file each (`<name>.tnkey`: the public half and the private half locked with its passphrase) |
| `design/ daily/ integration/ issues/ results/` | as on the drive, empty but for their NOTE.txt |

Build it: `python3 tools/design_build.py tests/fixtures/example_group --out design.tndb`.

## The people and their passphrases (TEST ONLY: never use these for a real key)

The keys were made with the page's key code (`design/js/tnkeys_cli.mjs make-key`, Ed25519, locked by PBKDF2 600000 and AES-GCM) and
registered in `groups/fdir/fdir.group.tndb` (`member_key`), registered by Test Owner.

| name | role | passphrase |
|---|---|---|
| Test Owner | subsystem engineer | `test-only owner passphrase` |
| Test Engineer | node engineer | `test-only engineer passphrase` |
| Test Second | node engineer | `test-only second passphrase` |

The seal of the baseline release is the conversion's, not a person's: `sealed 0.1, the converted baseline`. Every node is
`unconfirmed`, as converted.
