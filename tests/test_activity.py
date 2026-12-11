"""The one activity table of DR-env-003 (S12.9b, P6; owner question 2): env_activity_table gives three long-term levels, low,
moderate and high, each F10.7 and its 81-day mean, Ap and the Kp of that Ap; the density bundle (m3_3) and the sizing survey
(survey_sweep) read it. THE TABLE'S VALUES ARE THE DEVELOPER'S RECOLLECTION OF ECSS-E-ST-10-04C Rev.1, NOT CHECKED AGAINST THE PAGE, and
its table number is not recalled: this file holds the table to its own rules (ordered levels, the mean equal to the daily value, the Kp
the standard Kp-ap table's nearest node of the Ap, the consumers reading it), not to the standard.
Copyright (c) 2026 Agastya. All rights reserved."""
import unittest

import _path  # puts tools/ on the import path
import engine
from design_call import call

_ = _path
LOW, MODERATE, HIGH = 0, 1, 2


def level(i):
    f107, f107a, ap, kp = call("activity::activity_level", i)
    return f107, f107a, ap, kp


def nearest_kp(ap):
    """interp1 'nearest' by midpoints over the standard Kp-ap table, as env's ap2kp does (a tie goes to the upper node)."""
    ap_nodes, kp_nodes = [float(x) for x in engine.AP_NODES], [float(x) for x in engine.KP_NODES]
    k = 0
    for i in range(len(ap_nodes) - 1):
        if (ap_nodes[i] + ap_nodes[i + 1]) / 2.0 <= ap:
            k = i + 1
        else:
            break
    return kp_nodes[k]


class ActivityTable(unittest.TestCase):
    def test_the_levels_are_ordered_and_the_mean_is_the_daily_value(self):
        lo, mo, hi = level(LOW), level(MODERATE), level(HIGH)
        for k in (0, 2, 3):                       # F10.7, Ap, Kp rise with the level
            self.assertLess(lo[k], mo[k])
            self.assertLess(mo[k], hi[k])
        for x in (lo, mo, hi):
            self.assertEqual(x[0], x[1])          # the 81-day mean is the daily value (a long-term level)

    def test_kp_is_the_nearest_node_of_the_standard_table_to_ap(self):
        for i in (LOW, MODERATE, HIGH):
            _, _, ap, kp = level(i)
            self.assertAlmostEqual(kp, nearest_kp(ap), delta=0.34 / 2 + 1e-9, msg=f"level {i}")
        # exactly the node's own Kp where Ap is a node (0 and 15), and 5o for Ap 45 (between 39: 4.67 and 48: 5.0)
        self.assertEqual(level(LOW)[3], 0.0)
        self.assertEqual(level(MODERATE)[3], 3.0)
        self.assertEqual(level(HIGH)[3], 5.0)

    def test_the_bundle_and_the_survey_read_the_one_table(self):
        for bundle_level, table_level in ((0, LOW), (1, MODERATE), (2, HIGH)):
            f107, f107a, kp = call("atmosbundle::bundle_activity", bundle_level)
            self.assertEqual((f107, f107a, kp), (level(table_level)[0], level(table_level)[1], level(table_level)[3]))
        for i in range(8):
            ep, f107, f107a, kp, ap = call("sizedemand::survey_sweep", i)
            want = level(HIGH if i % 2 else LOW)
            self.assertEqual((f107, f107a, ap, kp), (want[0], want[1], want[2], want[3]), f"survey {i}")
        # the high survey no longer keeps Kp 2
        self.assertNotEqual(call("sizedemand::survey_sweep", 1)[3], 2.0)

    def test_the_engines_manual_default_is_not_the_table(self):
        # the 1.0.0 default (F10.7 130, Kp 2, Ap 7) stays so that no present run moves; it is not the moderate level
        self.assertNotEqual(level(MODERATE)[:1], (130.0,))


if __name__ == "__main__":
    unittest.main()
