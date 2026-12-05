"""S13.7, margins (docs/S13_INVENTORY.md T1; DR-ctl-002). Each test was written to fail first.

The design's relations (ctl_margin_loops, module margins) are asked of the engine (`adcs design call margins::...`). Every
expected value comes from a referent that is not the code under test:

- a closed form of a textbook loop: a PD law on a double integrator with a delay, L(s) = (Kd s + Kp) e^(-s Td) / (J s^2),
  whose gain crossover is the root of J^2 w^4 = Kp^2 + Kd^2 w^2, w^2 = (Kd^2 + sqrt(Kd^4 + 4 J^2 Kp^2)) / (2 J^2), phase margin
  atan(Kd wc / Kp) - wc Td and delay margin PM / wc (Franklin, Powell and Emami-Naeini, Feedback Control of Dynamic Systems,
  chapter 6; Astrom and Murray, Feedback Systems, section 9.3);
- an integrator with a delay, L(s) = K e^(-s T) / s: wc = K, PM = pi/2 - K T, phase crossover pi / (2 T), gain margin
  pi / (2 K T) (the same texts);
- numpy's complex arithmetic and scipy.optimize.brentq on a dense independent evaluation of a PID law with a rate filter,
  scipy.signal.freqs for the rational part;
- the small-angle form of the flight law: e = sin(theta / 2) -> theta / 2, so the torque per radian is Kp / 2 (05_control.md).

Copyright (c) 2026 Agastya. All rights reserved."""
import math
import unittest

import numpy as np
from scipy import optimize, signal

import _path  # puts tools/ on the import path
from design_call import ENGINE, call

_ = _path  # imported for its effect

OK, NO_MARGIN, NO_CROSSING, NO_LOOP = 0, 1, 2, 3
DEG = math.pi / 180.0


def margins(n, j, kp, ki, kd, tf, td):
    status, wc, pm, dm, wpc, gup, glo, mm, wmm = call("margins::mg_margins", n, j, kp, ki, kd, tf, td)
    return {"status": int(status), "wc": wc, "pm_deg": pm, "dm_s": dm, "wpc": wpc, "gm_up_db": gup, "gm_low_db": glo, "mm": mm, "w_mm": wmm}


def pd_closed_form(j, kp, kd, td):
    wc = math.sqrt((kd ** 2 + math.sqrt(kd ** 4 + 4 * j ** 2 * kp ** 2)) / (2 * j ** 2))
    pm = math.atan(kd * wc / kp) - wc * td
    return wc, pm / DEG, pm / wc


def reference_loop(n, j, kp, ki, kd, tf, td):
    """L(jw) by numpy's complex arithmetic (the independent evaluation)."""
    def L(w):
        s = 1j * w
        return (kp + ki / s + kd * s / (tf * s + 1.0)) * np.exp(-s * td) / (j * s ** n)
    return L


@unittest.skipUnless(ENGINE.is_file(), "the engine is not built (cargo build --release -p adcs-cli)")
class ClosedForms(unittest.TestCase):
    J, KP, KD, TD = 0.05, 0.2, 0.5, 0.1               # one tick of 0.1 s of delay

    def test_a_pd_loop_with_a_delay_has_the_analytic_crossover_and_phase_margin(self):
        m = margins(2, self.J, self.KP, 0.0, self.KD, 0.0, self.TD)
        wc, pm, dm = pd_closed_form(self.J, self.KP, self.KD, self.TD)
        self.assertEqual(m["status"], OK)
        self.assertAlmostEqual(m["wc"] / wc, 1.0, delta=1e-3)
        self.assertAlmostEqual(m["pm_deg"] / pm, 1.0, delta=1e-3)

    def test_the_delay_margin_is_the_phase_margin_over_the_crossover(self):
        m = margins(2, self.J, self.KP, 0.0, self.KD, 0.0, self.TD)
        wc, pm, dm = pd_closed_form(self.J, self.KP, self.KD, self.TD)
        self.assertAlmostEqual(m["dm_s"] / dm, 1.0, delta=1e-3)
        self.assertAlmostEqual(m["dm_s"], m["pm_deg"] * DEG / m["wc"], delta=1e-9)

    def test_the_pd_loop_gain_margin_is_where_the_phase_reaches_minus_180(self):
        m = margins(2, self.J, self.KP, 0.0, self.KD, 0.0, self.TD)
        # phase of L: atan(Kd w / Kp) - w Td - pi = -pi  =>  atan(Kd w / Kp) = w Td, found by bisection of numpy's atan
        f = lambda w: math.atan(self.KD * w / self.KP) - w * self.TD   # noqa: E731
        wpc = optimize.brentq(f, 1.0, 1e3)
        mag = math.hypot(self.KP, self.KD * wpc) / (self.J * wpc ** 2)
        self.assertAlmostEqual(m["wpc"] / wpc, 1.0, delta=1e-3)
        self.assertAlmostEqual(m["gm_up_db"], -20 * math.log10(mag), delta=1e-2)

    def test_a_pd_loop_with_no_derivative_returns_no_margin(self):
        for td in (0.0, 0.1):
            m = margins(2, self.J, self.KP, 0.0, 0.0, 0.0, td)
            self.assertEqual(m["status"], NO_MARGIN, msg=f"td {td}")

    def test_an_integrator_with_a_delay(self):
        k, t = 2.0, 0.2
        m = margins(1, 1.0, k, 0.0, 0.0, 0.0, t)
        pm = math.pi / 2 - k * t
        self.assertEqual(m["status"], OK)
        self.assertAlmostEqual(m["wc"], k, delta=k * 1e-3)
        self.assertAlmostEqual(m["pm_deg"], pm / DEG, delta=0.01)
        self.assertAlmostEqual(m["dm_s"], pm / k, delta=1e-3)
        self.assertAlmostEqual(m["wpc"], math.pi / (2 * t), delta=1e-2)
        self.assertAlmostEqual(m["gm_up_db"], 20 * math.log10(math.pi / (2 * k * t)), delta=1e-2)

    def test_an_integrator_without_a_delay_has_a_quarter_turn_and_no_gain_margin(self):
        m = margins(1, 1.0, 2.0, 0.0, 0.0, 0.0, 0.0)
        self.assertAlmostEqual(m["pm_deg"], 90.0, delta=1e-3)
        self.assertTrue(math.isinf(m["gm_up_db"]))

    def test_a_loop_that_never_reaches_unit_gain_is_refused_by_status(self):
        m = margins(1, 1.0, 1e-12, 0.0, 0.0, 0.0, 0.0)
        self.assertEqual(m["status"], NO_CROSSING)
        self.assertTrue(math.isnan(m["wc"]) and math.isnan(m["pm_deg"]))


@unittest.skipUnless(ENGINE.is_file(), "the engine is not built (cargo build --release -p adcs-cli)")
class AgainstAnIndependentEvaluation(unittest.TestCase):
    """A PID law with a rate filter and a delay: no closed form, so numpy's complex L(jw) and brentq."""
    CASES = [(2, 0.0067, 0.0054, 0.00073, 0.0241, 0.3, 0.15), (2, 0.042, 0.034, 0.0046, 0.1512, 0.3, 0.15),
             (2, 0.01, 0.4, 0.0, 0.2, 0.05, 0.02), (1, 0.02, 0.01, 0.0, 0.0, 0.0, 0.5)]

    def test_crossover_phase_gain_and_modulus_margins(self):
        for case in self.CASES:
            n, j, kp, ki, kd, tf, td = case
            L = reference_loop(*case)
            m = margins(*case)
            w = np.logspace(-5, 3, 400001)
            mag = np.abs(L(w))
            idx = np.nonzero((mag[:-1] - 1) * (mag[1:] - 1) <= 0)[0]
            self.assertTrue(len(idx), msg=str(case))
            crossings = [optimize.brentq(lambda x: abs(L(x)) - 1.0, w[i], w[i + 1], xtol=1e-14) for i in idx]
            # the phase unwrapped by construction: the rational part's argument in (-pi/2, pi/2), the plant's -n pi/2, the delay
            def phase(x):
                s = 1j * x
                return np.angle(kp + ki / s + kd * s / (tf * s + 1.0)) - n * math.pi / 2 - x * td
            pms = [math.pi + phase(c) for c in crossings]
            dms = [p / c for p, c in zip(pms, crossings)]
            k = int(np.argmin(dms))
            self.assertAlmostEqual(m["wc"] / crossings[k], 1.0, delta=1e-6, msg=str(case))
            self.assertAlmostEqual(m["pm_deg"], pms[k] / DEG, delta=1e-4, msg=str(case))
            self.assertAlmostEqual(m["dm_s"] / dms[k], 1.0, delta=1e-6, msg=str(case))
            self.assertAlmostEqual(m["mm"], float(np.min(np.abs(1 + L(w)))), delta=1e-4, msg=str(case))

    def test_the_rational_part_agrees_with_scipy_signal(self):
        n, j, kp, ki, kd, tf = 2, 0.0067, 0.0054, 0.00073, 0.0241, 0.3
        # L = (kp + ki/s + kd s/(tf s + 1)) / (j s^2) = ((kp tf + kd) s^2 + (kp + ki tf) s + ki) / (j s^3 (tf s + 1))
        num = [kp * tf + kd, kp + ki * tf, ki]
        den = np.polymul([j, 0.0, 0.0, 0.0], [tf, 1.0])
        w = np.array([0.1, 0.5, 1.0, 3.0, 10.0])
        _, h = signal.freqs(num, den, w)
        L = reference_loop(n, j, kp, ki, kd, tf, 0.0)(w)
        np.testing.assert_allclose(h, L, rtol=1e-10)
        # and the design's margins of it are those of that transfer function: at the design's own crossover |h| = 1
        m = margins(n, j, kp, ki, kd, tf, 0.0)
        _, hc = signal.freqs(num, den, [m["wc"]])
        self.assertAlmostEqual(abs(hc[0]), 1.0, delta=1e-6)
        self.assertAlmostEqual(180.0 + math.degrees(np.angle(hc[0])), m["pm_deg"], delta=1e-3)


@unittest.skipUnless(ENGINE.is_file(), "the engine is not built (cargo build --release -p adcs-cli)")
class Linearisation(unittest.TestCase):
    """The flight laws about zero error, per axis, as torque per radian of rotation (05_control.md; the flight law's finite
    differences are held in fsw-rs/tests/margins_linearisation.rs)."""
    KP, KI, KD = [0.010854, 0.06804, 0.06804], [0.00146529, 0.0091854, 0.0091854], [0.02412, 0.1512, 0.1512]
    KLQR = [[0.0097686, 0.01905626, 0.01707966], [0.061236, 0.11945716, 0.10706653], [0.061236, 0.11945716, 0.10706653]]
    J = [[0.0067, 0, 0], [0, 0.042, 0], [0, 0, 0.042]]
    GS, LAM, PHI = [0.00072] * 3, 0.45, 0.0002

    def gains(self, law, ax):
        return call("margins::mg_attitude_gains", law, ax, self.KP, self.KI, self.KD, self.KLQR, self.LAM, self.PHI, self.GS, self.J)

    def test_pid_the_error_is_half_the_rotation(self):
        for ax in range(3):
            kp, ki, kd = self.gains(0, ax)
            self.assertAlmostEqual(kp, self.KP[ax] / 2, delta=1e-15)
            self.assertAlmostEqual(ki, self.KI[ax] / 2, delta=1e-15)
            self.assertAlmostEqual(kd, self.KD[ax], delta=1e-15)

    def test_lqr_takes_twice_the_error_as_the_rotation(self):
        for ax in range(3):
            kp, ki, kd = self.gains(1, ax)
            self.assertAlmostEqual(ki, self.KLQR[ax][0], delta=1e-15)
            self.assertAlmostEqual(kp, self.KLQR[ax][1], delta=1e-15)
            self.assertAlmostEqual(kd, self.KLQR[ax][2], delta=1e-15)

    def test_sliding_mode_inside_its_boundary_layer(self):
        # tau = -J (lam e_dot + Gs s/phi), e_dot = w/2, s = w + lam theta/2: Kd = J (lam/2 + Gs/phi), Kp = J Gs lam / (2 phi)
        for ax in range(3):
            kp, ki, kd = self.gains(2, ax)
            j = self.J[ax][ax]
            self.assertAlmostEqual(kd, j * (self.LAM / 2 + self.GS[ax] / self.PHI), delta=1e-12)
            self.assertAlmostEqual(kp, j * self.GS[ax] * self.LAM / (2 * self.PHI), delta=1e-12)
            self.assertEqual(ki, 0.0)

    def test_the_law_numbers_are_the_flight_softwares(self):
        for v in self.gains(3, 0):                      # not 0, 1 or 2: no law, no gains (never another law's)
            self.assertTrue(math.isnan(v))

    def test_the_zero_order_hold_is_half_a_period_of_delay(self):
        # the hold (1 - e^(-sT)) / (sT) has the phase -w T / 2 exactly: numpy
        t = 0.1
        for w in (0.1, 1.0, 5.0):
            s = 1j * w
            self.assertAlmostEqual(np.angle((1 - np.exp(-s * t)) / (s * t)), -w * t / 2, delta=1e-12)
        self.assertAlmostEqual(call("margins::mg_rotor_delay", t)[0], 1.5 * t, delta=1e-15)

    def test_the_bdot_torque_averages_to_two_thirds_of_the_gain(self):
        # tau = -k (w - (w.u) u): the mean of I - u u^T over the sphere is (2/3) I (Gauss-Legendre in cos, uniform in phi)
        x, wgt = np.polynomial.legendre.leggauss(64)
        mean = np.zeros((3, 3))
        for c, g in zip(x, wgt):
            s = math.sqrt(1 - c * c)
            for ph in np.linspace(0, 2 * math.pi, 256, endpoint=False):
                u = np.array([s * math.cos(ph), s * math.sin(ph), c])
                mean += g * (np.eye(3) - np.outer(u, u)) / (2 * 256)
        np.testing.assert_allclose(mean, 2 / 3 * np.eye(3), atol=1e-12)
        k, period, meas = 8.76e-5, 1.0, 0.2
        for law, halves in ((0, 1.5), (1, 2.0)):
            status, gain, td = call("margins::mg_detumble_loop", law, k, period, meas)
            self.assertEqual(int(status), OK)
            self.assertAlmostEqual(gain, 2 / 3 * k * (1 - meas / period), delta=1e-15)
            self.assertAlmostEqual(td, halves * period, delta=1e-15)

    def test_the_relay_and_the_generalised_law_have_no_linear_loop(self):
        for law in (2, 3):
            self.assertEqual(int(call("margins::mg_detumble_loop", law, 8.76e-5, 1.0, 0.2)[0]), NO_LOOP)


@unittest.skipUnless(ENGINE.is_file(), "the engine is not built (cargo build --release -p adcs-cli)")
class Tool(unittest.TestCase):
    """tools/margins.py: the loops of a scenario's modes, from the blob the flight software boots with."""

    def test_the_fine_hold_loop_is_the_blobs_gains_in_the_independent_evaluation(self):
        import margins as T
        res = T.run(["fine_hold_img"])["fine_hold_img"]["modes"]["nadir_fine"]
        self.assertEqual(res["law"], "pid")
        with __import__("tempfile").TemporaryDirectory() as tmp:
            P = T.blob("fine_hold_img", "ais_img_3u", tmp)
        for a, ax in zip(range(3), res["axes"]):
            kp, ki, kd = P["rw_Kp"][a] / 2, P["rw_Ki"][a] / 2, P["rw_Kd"][a]
            td = 1.5 * P["rw_dt"]                          # one sample and the hold's half sample
            L = reference_loop(2, P["J"][a][a], kp, ki, kd, P["rate_lpf_s"], td)
            w = np.logspace(-5, 3, 400001)
            mag = np.abs(L(w))
            i = np.nonzero((mag[:-1] - 1) * (mag[1:] - 1) <= 0)[0][-1]
            wc = optimize.brentq(lambda x: abs(L(x)) - 1.0, w[i], w[i + 1], xtol=1e-14)
            self.assertAlmostEqual(ax["wc_rad_s"] / wc, 1.0, delta=1e-6)
            self.assertAlmostEqual(ax["pm_deg"], 180.0 + math.degrees(np.angle(L(wc))) + (0 if np.angle(L(wc)) < 0 else -360.0), delta=1e-3)

    def test_a_relay_and_a_thruster_detumble_are_refused_by_name_not_given_a_number(self):
        import margins as T
        r = T.run(["detumble_ais_bangbang", "detumble_rcs"])
        self.assertIn("no linear loop", r["detumble_ais_bangbang"]["modes"]["detumble"]["none"])
        self.assertIn("outside DR-ctl-002", r["detumble_rcs"]["modes"]["detumble_rcs"]["none"])
        self.assertNotIn("axes", r["detumble_ais_bangbang"]["modes"]["detumble"])

    def test_the_magnetic_pointing_loop_is_the_floquet_certificates(self):
        import margins as T
        d = T.run(["nadir_hold_ais"])["nadir_hold_ais"]["modes"]["nadir_mtq"]
        self.assertNotIn("axes", d)
        self.assertLess(d["floquet"]["max_mu"], 1.0)
        self.assertTrue(d["floquet"]["certified"])

    def test_the_committed_report_is_the_tools_output(self):
        import json
        import margins as T
        stored = T.OUT / "MARGINS.json"
        if not stored.is_file():
            self.skipTest("results/MARGINS.json is not written")
        names = ["fine_hold_img", "slew_img_smc", "detumble_ais_mag", "fine_hold_img_lqr"]
        fresh = json.loads(json.dumps(T.run(names)))
        old = json.loads(stored.read_text())
        for n in names:
            self.assertEqual(fresh[n], old[n], msg=f"{n}: results/MARGINS.json is stale (python3 tools/margins.py)")


if __name__ == "__main__":
    unittest.main()
