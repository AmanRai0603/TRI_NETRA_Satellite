# Referents: the engine against Basilisk and Orekit (S13.12)

Written by `python3 tools/referents.py` from the tests' own printed lines; a verdict is the test's outcome. The fixtures are the referents' (tests/data/basilisk_reference_make.py, tests/data/orekit_reference_make.py), and tests/test_referents.py holds each committed fixture to what its package writes today.

Packages: bsk 2.12.2, orekit-jpype 13.1.9.0, JPype1 1.8.1, astropy-iers-data 0.2026.11.30.0.36.9, numpy 2.5.3.

| item | referent | what | bound | verdict | measured (the test's line) |
|---|---|---|---|---|---|
| TS12-BSK | Basilisk | torque-free asymmetric body, 1,200 s | attitude within 0.1 deg | pass | basilisk torque_free: 121 rows to 1200 s; attitude worst 2.415e-6 deg, rate worst 8.748e-10 deg/s |
| TS12-BSK | Basilisk | gravity-gradient libration on a 550 km circle, two orbits | attitude within 0.1 deg | pass | basilisk gg_libration: 192 rows to 11460 s; attitude worst 1.252e-2 deg, rate worst 1.887e-5 deg/s |
| TS12-BSK | Basilisk | B-dot detumble in IGRF-14's centred dipole, 6,000 s | attitude within 0.1 deg; field within 1 nT | pass | basilisk bdot_dipole: 200 rows to 5970 s; attitude worst 2.010e-2 deg, rate worst 4.847e-4 deg/s, field difference worst [nT] 1.034e-7 |
| TS12-BSK | Basilisk | three-wheel PD hold from 20 deg, 300 s | attitude within 0.1 deg; initial momentum equal | pass | basilisk wheel_pd: 61 rows to 300 s; attitude worst 3.689e-3 deg, rate worst 5.023e-4 deg/s, wheel speed worst [rad/s] 8.870e-3 |
| TS12-OREKIT | Orekit | GCRF to ITRF, IERS 2010, 18 epochs of 2025 (with and without the tidal EOP) | under 1 mas | pass | orekit frame worst over 18 epochs: simple 0.4792 mas, tidal 0.4720 mas; EOP: UT1-UTC 3.21e-5 s, pole 0.0803 mas, dX/dY 0.0058 mas |
| TS12-OREKIT | Orekit | EGM2008 20x20 at 9 points; Schwarzschild at 3 states | 1e-12 relative | pass | orekit forces: EGM2008 20x20 1.369e-15, Schwarzschild 1.367e-16 (relative, worst) |
| TS12-OREKIT | Orekit | cannonball drag on Orekit's density at 3 states | 1e-12 relative (fails: an expected failure, a finding) | fails the bound (expected failure, a finding) | orekit drag: cannonball on a shared density 2.078e-8 relative (worst); the engine's /omega/ is 2.276e-7 of itself from Orekit's |
| TS12-OREKIT, VAL 3 | Orekit | 7-day orbit, the 20x20 field alone, hourly states | along-track within 100 m | pass | orekit 7-day orbit (169 states to 604800 s): worst radial 0.0019 m, along-track 0.6200 m, cross-track 0.0003 m, 3-D 0.6200 m |
| VAL 4 | Orekit | an OEM written by `adcs oem`, read by Orekit's OemParser (header, metadata, 121 epochs and states) | the states equal the written digits | pass | OEM through Orekit's OemParser: 121 states, worst relative difference 0.000e+00 |

## Not run, and why

| item | referent | why |
|---|---|---|
| TS12-42 | NASA 42 | GitHub only (github.com/nasa/42 answers 403 through the proxy); on no package registry |
| TS12-OREKIT (third body, SRP, solid tides) | Orekit with the Sun and Moon | Orekit reads JPL ephemerides only in its binary DE form (lnxp/unxp); no registry ships one and gitlab.orekit.org (orekit-data) is not reachable; the repository's DE440 (de440s.bsp, an SPK kernel) offered under its own name and as unxp2000.440 is refused: 'no JPL ephemerides binary files found' (the fixture's X lines) |
| TS12-BSK (SPICE, the WMM field) | Basilisk's SPICE kernels and downloaded fields | fetched through pooch from GitHub, not reachable; the four scenarios use none of them |
| VAL 1 | precise orbits of GRACE-FO and Swarm (ITSG kinematic orbits) | the hosts (ITSG, ESA, GFZ ISDC) are off the registries |
| VAL 2 | TU Delft accelerometer densities | thermosphere.tudelft.nl is off the registries |
| VAL 5 (SGP4 set) | the SGP4 verification set (AIAA 2006-6753) | not a network block: POP has no SGP4 to verify (the audit's 'once SGP4 exists'); the set itself ships in the sgp4 package |
| VAL 5 (frame reduction) | Vallado's chapter 3 worked example | the book is not reachable; the frames are held to ERFA and now Orekit |
| VAL 6 (DTM2020) | DTM2020's Fortran test outputs | the distribution site is off the registries (docs/references.toml env_dtm2020) |
| VAL 6 (DE440 to Horizons) | JPL Horizons / NAIF | ssd.jpl.nasa.gov and naif.jpl.nasa.gov are off the registries; DE440 is held to jplephem on the same kernel (env_de440) |

Copyright (c) 2026 Agastya. All rights reserved.
