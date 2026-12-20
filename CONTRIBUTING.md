# Contributing to TRI-NETRA ADCS

**In one line:** anyone may propose a change: to the design as a proposal in the application (the Edit screen), to the code as a pull request here. Reviewers alone make it official: a **design reviewer** accepts a design proposal and seals its group, and a **code reviewer** merges a pull request once it passes `python3 tools/check_all.py` and CI. The design and the code meet only through sealed group releases (`docs/OPERATING_3_0.md`).

## Say it simply

Two workshops share one building. In the drawing office, anyone may draw a change to any part and put it in the tray; a reviewer reads it and, if it is right, stamps a numbered edition. In the machine shop, the developers build exactly what the stamped editions say, and test it against the drawings' own numbers. The machine shop never redraws a part; it sends it back to the drawing office.

**Where the story lies:** a machine shop can measure a part and adjust it. Here the developers may not adjust a number to make a test pass: an expected value never comes from the code under test.

## Who changes what

| You are | You change | Where | How it is checked | Made official by |
|---|---|---|---|---|
| A **learner** (anyone, no key) | nothing: you read, learn and fly | the application | | |
| An **editor** (anyone with a key) | anything in the design, as your own proposal: a value or model, a new node, a contract, pseudocode, a case or scenario, Learn text, a requirement or budget; or a request for code | the application, **Edit**: *Save version*, *Share for review* (`docs/PROPOSALS.md`) | the checks as you type; the impact shown before you share; the stamp of your key | a design reviewer |
| A **design reviewer** (on the programme file's reviewers list, kind design) | answers proposals: needs change, accept, decline; seals groups; releases the design; adds reviewers | the application, **Review**; the seal and the release in System | the library refuses a seal or a release by anyone else (`design/rules_3_0.toml` R01, R09) | (they are the valve) |
| A **developer** (anyone) | the code, the tools, the data, the apps, the manuals | this repository, by pull request | `python3 tools/check_all.py` and CI | a code reviewer |
| A **code reviewer** (on the reviewers list, kind code) | merges pull requests; releases the application | GitHub | CI green, the pull request template's checks | (they are the valve) |

The tree's roles of 2.0.0 (programme manager, system engineer, subsystem engineer, node engineer, checker) still say who looks after which part; on 3.0.0 they prepare seals and releases, and a design reviewer signs them (`docs/OPERATING_3_0.md` §2).

## In the repository

1. **Branch, change, check.** Work on a branch. `docs/CHANGING.md` says, for every kind of change, which file is the source, which command regenerates what follows, and which check proves it. Run `python3 tools/check_all.py` before you push; CI runs the same.
2. **Say before you run.** `python3 tools/trinetra.py explain <command>` (or `dry-run <command>`) says what any command does, what it reads and writes, what it checks, how to undo it and where its code is (`docs/COMMANDS.md`).
3. **Never edit a generated file.** Each says so in its header, and its `--check` finds a hand edit.
4. **The twin moves with the engine**, and the C flight software with the Rust, in the same change.
5. **Node content is never edited here.** It arrives only as a sealed release: `python3 tools/group.py verify DIR` checks every group's latest release, `merge DIR` takes them into `design.tndb`.
6. **Pull requests** follow `.github/pull_request_template.md`. Only a code reviewer merges one, and never their own; a change goes to the release branch of its release (such as `release/3.0.0`), then to `main`.

## The rules nothing bends

1. **A node's content comes only from its group's sealed release**, and on 3.0.0 only a design reviewer seals.
2. **An expected value never comes from the code under test.** A computing node without a test vector whose answer comes from outside the code is never sealed as confirmed.
3. **Every formula lives in one place** (the physics in `spec/physics/`, translated by `tools/pcode.py`; the flight algorithms in `fsw/pseudocode/`, held to C and Rust).
4. **A refusal is never a substitution.** A value that cannot be used is refused by name, never clamped, defaulted or guessed.
5. **What is not known is shown, not hidden.** A gap stays a visible gap, with its owner team, until a person fills it.

## Toward 2.0.0

The repository is moving to hold **code only** (`docs/PLAN_2_0.md`). Until the switch-over (S10), the rules above
stay in use. These hold already, and become the only rules after it:

- **The code's rules** are in `docs/CODE_ARCHITECTURE.md` §4:
  - refuse, never guess;
  - never edit a generated file;
  - the twin moves with the engine;
  - every toolbox formula is traced;
  - an expected value never comes from the code under test;
  - **no design in code**;
  - an application release gives the released design's answers unchanged;
  - a part calls only the parts below it.
- **The design's rules** are `design/rules_3_0.toml` (R01–R16; 3.0.0 changed R01, R08 and R09). Each becomes a check in the one library (S2) and is
  described for people in `docs/OPERATING_3_0.md` (2.0.0's page, `docs/OPERATING_2_0.md`, is kept as its record).
- **The roles** are programme manager, system engineer, subsystem engineer (today's *lead*), node engineer
  (today's *author*), checker and developer (`docs/GLOSSARY.md`, "The words of 2.0.0"); 3.0.0 adds editor, design
  reviewer and code reviewer (`docs/OPERATING_3_0.md` §2).
- **The design data in this repository** (`spec/`, `catalogue/`, `scenarios/`, `campaigns/`, `trades/`,
  `matlab_sils/cases`, `fsw/params/`, the flight algorithms in `fsw/pseudocode/03`–`09`) is frozen at S3. After
  that, until the switch-over (S19, after 2.0.0), the developer changes the design in the database and the code
  in parallel: a revision of the database with its source, and the generated code regenerated in the same commit
  (`tools/from_design.py`, `tools/flight_build.py`), marked as not yet signed by a person. From S19 it changes
  only in the application, by its owners (docs/PLAN_2_0.md, "Who may change the design").
- **A design names the toolbox and the application it needs** (`design_inputs.TOOLBOX`, `meta.needs_application`).
  When you change what a design's relations may call, raise the toolbox version in
  `engine/crates/adcs-sim/src/source.rs`, `tools/design_inputs.py` and `python/trinetra_adcs/design.py` together.
