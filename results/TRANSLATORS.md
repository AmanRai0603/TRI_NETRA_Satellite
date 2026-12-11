# The translators, held to the interpreter

**In one line:** every package of pseudocode translated to each language, built, and run on every vector the interpreter drew; an exact function bit for bit, any other within 1e-12 relative, or within the tolerance its documentation states relative to its largest output (a central difference, `## tolerance:`) (`tools/translators.py`, `docs/PLAN_2_0.md` S5).

| Package | Language | Functions | Values | Bit for bit | Worst relative error | Failing |
|---|---|---|---|---|---|---|
| physics | rust | 41 | 540 | 530 | 7.21e-16 | 0 |
| physics | c | 41 | 540 | 530 | 7.21e-16 | 0 |
| physics | matlab | 41 | 540 | 530 | 7.21e-16 | 0 |
| selftest | rust | 29 | 2988 | 2979 | 2.02e-16 | 0 |
| selftest | c | 29 | 2988 | 2979 | 2.02e-16 | 0 |
| selftest | matlab | 29 | 2988 | 2979 | 2.02e-16 | 0 |
| fsw | rust | 101 | 50113 | 50027 | 5.66e-14 | 0 |
| fsw | c | 101 | 50113 | 50027 | 5.66e-14 | 0 |
| fsw | matlab | 101 | 50113 | 50027 | 5.66e-14 | 0 |
| groups | rust | 83 | 20772 | 20760 | 1.31e-15 | 0 |
| groups | c | 83 | 20772 | 20760 | 1.31e-15 | 0 |
| groups | matlab | 83 | 20772 | 20760 | 1.31e-15 | 0 |
| env | rust | 696 | 2316155 | 2312340 | 6.92e-10 | 1 |
| env | c | 696 | 2316155 | 2312340 | 6.92e-10 | 1 |
| env | matlab | 696 | 2316155 | 2312340 | 6.92e-10 | 1 |

**env, rust:**

- jb2008::dtsub: 0.11792914311242342 against 0.11792914311219604 (relative 1.93e-12)

**env, c:**

- jb2008::dtsub: 0.11792914311242342 against 0.11792914311219604 (relative 1.93e-12)

**env, matlab:**

- jb2008::dtsub: 0.11792914311242342 against 0.11792914311219604 (relative 1.93e-12)
