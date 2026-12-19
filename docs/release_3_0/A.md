# 3.0.0 — workstream A: the twin on Windows, release fixes, the MATLAB screen

Branch `feat/3.0-A-twin-matlab` (docs/PLAN_3_0.md §5 A). One section per stage, stitched into
`docs/RELEASE_NOTES.md` at the end.

## A1 · The MATLAB twin runs on Windows (F1, F1b)

**What was wrong.** The twin asked the engine for the flight software's blob with a POSIX shell line,
`ADCS_ROOT='…' 'adcs' params …` (`+asils/config.m`, `blob_`), quoted with POSIX single quotes (`shellq_`).
Windows' `cmd` reads `ADCS_ROOT=…` as a program's name: *'ADCS_ROOT' is not recognized as an internal or
external command* (seen in MATLAB R2025a). CI never caught it: the twin ran only in Octave on Linux.

**What changed.**
- `+asils/+util/shell.m` (new): the twin's one way to run a program. The variables the program reads are set
  with `setenv` for the call and put back as they were after it, also when the call fails. On Windows the line is
  wrapped in one more pair of double quotes, which `cmd /c` takes off (it removes the first and last quote of a
  line holding more than two, which broke a quoted program followed by quoted words).
- `+asils/config.m`: `shellq_` calls `asils.util.shellq` (double quotes on Windows). `blob_` sets `ADCS_ROOT` (and
  `TRINETRA_DESIGN` when a design is in use) through `asils.util.shell`, which restores them after `system()`.
- `+asils/+util/tndb.m` and `+trinetra/run.m` run `tndb` and `adcs` through `asils.util.shell`, for the same
  `cmd /c` quoting.
- `tests/run_all_tests.m`: the three engine runs the suite compares the twin against were POSIX lines
  (`ADCS_ROOT='…' '…' run …`). They now go through `asils.util.shell`. A new test, `t_shell`, checks that the
  variables reach the program and are put back (also when the call fails), and that a quoted program with quoted
  words runs.
- `tools/run_campaign_workers.m` (new): a campaign on N worker processes with nothing but MATLAB (`matlab -batch`)
  or GNU Octave (`octave-cli`), on Windows as on Linux and macOS. It does what `tools/run_campaign.sh` does without
  bash or python. Any run a worker didn't finish is flown in the calling process before it collects.
- `release.yml`: a new job, **`twin-windows`**. It runs on `windows-latest` with the GNU project's Octave 8.4.0 for
  Windows (the version CI's Linux twin uses) and the Windows engine the `windows` job cross-builds. It runs the twin
  suite through `cmd`, then runs a campaign on two workers with `run_campaign_workers`. `publish` waits for it. The
  `windows` job now also builds `tndb.exe` and puts it in the `bin-windows-x86_64` artifact (not the kit; that is
  A3), because the suite's `test_trinetra_open` needs it.

**How it was tested.** See the A1 hand-over to the PR session (the numbers are there and in the PR).

**What needs a person.** Aman runs `examples/ex1_detumble_ais` in MATLAB R2025a on Windows. CI's proof is Octave
only. MATLAB's `system()` on Windows also goes through `cmd /c`, so the same quoting applies, but only a MATLAB run
shows it.
