# Sizing laws (node `size`, `engine/crates/adcs-design/src/lib.rs`)

**Owner: Agastya.** What each actuator's size comes from, with every constant and margin the
code uses. A constant marked **no source stated** is a working value the code carries without a
reference; it is listed here so it can be confirmed or replaced, not because it is endorsed.
Since S12.12 (Y14) the sizing takes **no default for a line the case leaves blank**: it refuses, by name, every
line it needs and the case does not state (`req.dump`, `req.ake`, `req.detumble`, `req.slew`, `req.wmax`,
`mission.sangle`, `mission.spd`, `mission.life` and the tip-off range `mission.w0` lo and hi), before it flies anything; the
closure reads "not stated". A value the developer's reference proposes (a `proposal.<key>` row of the case, UNCONFIRMED)
is not a stated line: it is not sized on (decision DR-design-004).
The MATLAB twin's `+asils/+sizing` holds the same laws for one survey; the season and solar-activity sweep (B2.3) is the engine's only.

## 1. Demand survey (`demand`)

One orbit of the case's own orbit, 10 s steps, the engine's environment and torque models (gravity
gradient, aerodynamic, solar pressure, residual dipole), at four attitudes: +X, +Y, +Z boresight to
nadir, and Sun-pointing (−Z to the Sun). The survey is flown at four seasons (the case epoch and
+91.3, +182.6, +273.9 days: the Sun's direction against the orbit plane, so the beta angle and the
eclipses) and at the long-term low and high solar activity (F10.7 = F10.7a = 65 and 250 sfu,
ECSS-E-ST-10-04C), eight surveys in all; every quantity below is the worst of them, each attitude
and axis on its own, and the eight are recorded as `survey_sweep`. At the shipped cases' 550 km the
season moves the peak torque by about 25 % and the solar activity by under 2 %.

| Quantity | Law | Notes |
|---|---|---|
| peak disturbance `tau_dist` | the largest ‖τ‖ over the orbit, worst attitude | |
| cyclic momentum `h_cyclic` | max over the orbit of ‖h(t) − (t/T)·h(T)‖ | the secular trend removed |
| secular momentum per orbit `h_secular` | ‖h(T)‖ | |
| design disturbance momentum `h_dist` | max over attitudes of h_cyclic + n·h_secular, n = `req.dump`·3600/T orbits held between dumps | blank `req.dump`: **refused** (the quarter orbit is gone) |
| detumble momentum `h_detumble` | J_max · the top of `mission.w0`'s range (its `hi`) | the tip-off is a range: blank, or one number, is **refused** until the launch provider states it (DR-gdn-002); the developer's proposal 0 to 30 °/s per axis would be sized at 30, and is never flown as a requirement |
| reference slew | **cycloidal** over `mission.sangle` in `req.slew`: peak rate ω = 2θ/T, peak acceleration α = 2πθ/T² (π/2, 57 % more, than bang-bang's 4θ/T², `gw_4`); the sizing is for the profile `slew_img` flies | blank `req.slew`, `req.wmax`, `mission.sangle` or `mission.spd`: **refused**, no slew is sized; a slew whose peak rate exceeds `req.wmax` is refused |
| momentum margin `k_h` | 1/(1 − `req.hsat`) when 0 < hsat < 1, else **2** | the factor 2: **no source stated** (the floor, DR-design-003) |
| torque margin `k_tau` | the knob, 1.5 unless a caller sets it; no node of the design loop raises it (`looprules` has no `k_tau` event) | the 1.5: **no source stated** |
| need | h_req = k_h·(h_dist + h_slew) (the sum, S11.8, Y4); τ_req = k_tau·max(τ_dist, τ_slew) | |
| life | `mission.life` | blank: **refused** (the 3 years are gone) |
| fine class | a stated `req.ake` at most 0.05° | blank `req.ake`: **refused** (it was read as coarse) |

## 2. Magnetorquers (`mtq`, our product)

The dipole is the largest of three needs, never under 0.05 A m²:

| Need | Law | Margin |
|---|---|---|
| dumping the peak disturbance | m = 2·τ_dist / (0.5·B_min) | ×2, and only half the weakest field usable: **no source stated** |
| removing the secular momentum each orbit | m = 2·h_secular / (0.3·B_mean·T) | ×2, 30 % average effectiveness: **no source stated** |
| detumble in half the allowed time | m = h_detumble / (0.3·B_mean·0.5·t_det) | t_det = `req.detumble`; blank: **refused** (the three orbits are gone) |
| coils-only pointing coil (`MTQP`) | max(m, 2·m_dump) | |

Power and volume scale linearly with the dipole from the SYN-CT-1 anchor (0.45 A m²: 0.3 W,
0.012 L); 4.5 A m² per A, 30 Ω, 5 ms time constant. The anchor is invented, not a datasheet's.

**Mass (S12.13, Y3)** is the copper's, the least an air-core coil of its side, dipole and power can weigh:

    M = ρ_cu ρ_e (4a)² (m/A)² / P        (A = a², the coil's area; derived in sizemtq.pc's mtq_copper_mass)

N turns of wire round the square have length L = N·4a and carry I with N·I·A = m, so L·I = 4a·m/A;
the wire's section S gives R = ρ_e L/S and P = I²R, and M = ρ_cu S L = ρ_cu ρ_e (L I)²/P. It is copper
only (no former, insulation, core or terminals), so it is a floor. ρ_cu = 8960 kg/m³ and ρ_e =
1.678e-8 Ω m are the CRC Handbook's values **quoted from memory, for the owner to check**; the side
a is 0.9 of the body's shortest side (0.09 m of the 3U's 0.10 m), **the developer's, unsourced**.
For 0.08 A m² at 0.053 W: about 36 g (the anchor gave 5.3 g).

## 3. Wheels, CMG, VSCMG (benchmarks, `rotor`)

Bought, not sized: the lightest selectable catalogue model (`matlab_sils/data/catalogue`,
`docs/CATALOGUE.md`) that holds h_req and gives τ_req per unit, ties broken by steady power, then
volume. Three orthogonal wheels carry the full need each; a four-unit pyramid unit half of it (two
units act on any axis). When no model meets the need the largest is fitted and the gap recorded.

## 4. Fluid momentum loop (`fmr`, our product)

Each axis is a galinstan ring around 80 % of the face perimeter, designed together with its DC
conduction pump (electromagnet, no permanent magnet) by `empump::design`: least mass + λ × steady
power for momentum max(h_req, 2e-4 N m s) and torque max(τ_req, 1e-5 N m). λ [kg/W] is a knob;
`empump::pareto` records the trade.

## 5. Cold-gas RCS (`rcs`, our product)

| Quantity | Law | Notes |
|---|---|---|
| lever arms | 0.45 × the box side across which the couple acts | |
| thrust | F = max_i J_i·α / (2·arm_i), α = max(τ_req/J_max, h_detumble/(`rcs_detumble_time`·J_max)), rounded up to a class (5, 10, 20, 50, 100 mN) | `rcs_detumble_time` = 600 s: the developer's, **unsourced, unsigned** (DR-design-003) |
| total impulse | detumble `rcs_detumble_count`·h_detumble/arm + dumping h_secular·orbits/arm over the life | arm: harmonic mean of the three; `rcs_detumble_count` = 2: the detumble after separation (LEOP) and one recovery (DR-design-003, the developer's, unsigned) |
| propellant | `rcs_propellant_margin` × impulse / (Isp·g0), at least 0.01 kg | `rcs_propellant_margin` = 1.2: the developer's, **unsourced, unsigned** (DR-design-003) |
| Isp | **60 s** budget; the part states 70 s nominal, 60–80 s dispersed | the low end of the dispersion, so the budget holds for every draw |
| slews | **left out** of the propellant; reported as `propellant_if_slews_on_rcs_kg` | slews are flown on the momentum devices |
| tank | 1.25 × propellant volume (N2O 745 kg/m³), Al-7075 sphere, 70 bar MEOP, allowable stress 250 MPa, wall ≥ 0.5 mm | 250 MPa is about half the alloy's T6 yield; the factor is **not stated** in the code |
| dry mass | tank + 12 valves × 10 g + 50 g | |

## 6. Products and budgets (`size_all`)

One product per family from the sized and the bought parts; each family's ADCS steady power and
volume is the sum over its fill. **Mass (S12.13, Y3)** is the parts' current best estimate
(`mass_cbe_kg`) plus a growth allowance by maturity (`growth_kg`), and the electronics, harness and
brackets only where stated: `mass_kg` (gb_0) = parts + growth (+ electronics when stated).

| Maturity (the part's `made`) | Growth on its mass | Source |
|---|---|---|
| new design (`in-house`: every sized part and our own boards) | 30 % | AIAA S-120A-2015, mass growth allowance by maturity: **from memory, for the owner to check against the standard** |
| existing, off the shelf (`bought`: the catalogue's wheels and CMGs, the bought sensors) | 5 % | the same, **from memory** |

The standard's table also splits by kind of component and mass range and has finer maturity codes
(layout, pre-release, released drawing, actual); the catalogue has none of that (no TRL or heritage
field, only `made`), so the two rows are the coarse ends. A propellant is measured, not estimated:
it is not grown. A part that states no `made` is refused by name.

The **electronics, harness and brackets** line is `electronics_harness_kg`: the sum of each part's
`nominal.electronics_harness_mass_kg` when every part's datasheet states it, otherwise null, "not
stated". No catalogue datasheet does today, so every family's budget says so, `mass_kg` is parts and
growth only, and the design loop does not call a family inside a stated mass limit ("budget: mass_kg
not closed: electronics, harness and brackets not stated"). The owner states the line, or a datasheet
does; no number of ours stands in for it. The box is **0.34 × 0.10 × 0.10 m** (3U) for every case today
(B2.7 takes it from the case's class). Every family carries the same sensor suite (B2.5); the gyro
grade and the star tracker are the converge node's knobs.

## 7. Selection

`select` takes the lightest feasible solution family, then the lower steady power, then the smaller
volume (`matlab_sils/data/pipeline/nodes.json`, `select.rank_feasible`). SPEC §8.6 ranks by worst
margin first; that is owed (`docs/ADCS_GAPS.md`, D10).
