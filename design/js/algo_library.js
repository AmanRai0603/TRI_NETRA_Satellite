// algo_library.js -- TRI-NETRA 3.0, the algorithm library and its compare (docs/PLAN_3_0.md B3), kept apart from the screen
// (cases_scenarios.js) so it is tested without a browser (tests/test_algo_library.py):
//   library(algs, scens, products, trades, flown, slots)   one row per algorithm of the registry: its slot, label, what it needs, its
//       source, whether the engine flies it (flown: {slot: [ids]} from the installed app, or null from a page: not known), and where
//       it is used (the scenarios that name it in fsw.algorithms, the products that list it, the trades that compare it); ordered
//       by the schema's slots, then the registry's number
//   tradeFor(trades, slot, scenario)   the trade (data/trades) that compares this slot, on this scenario when one is given
//   rank(rows, objective, tieBreak)    the compared algorithms in the trade's order: by its objective metric (sense min | max),
//       then its tie-break; a row without the metric comes last and is not ranked
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

const list = (v) => (Array.isArray(v) ? v.map(String) : typeof v === "string" && v ? [v] : []);

export function library(algs, scens, products, trades, flown, slots) {
  const order = new Map((slots || []).map((s, i) => [s, i]));
  const rows = algs.map((a) => ({
    slot: a.slot || "", id: a.id, label: a.label || a.id, needs: list(a.needs), source: a.source || "", number: a.number ?? 0,
    flown: flown ? (flown[a.slot] || []).includes(a.id) : null,
    scenarios: scens.filter((s) => s.fsw && s.fsw.algorithms && Object.values(s.fsw.algorithms).includes(a.id)).map((s) => s.id).sort(),
    products: products.filter((p) => list(p.algorithms).includes(a.id)).map((p) => p.id).sort(),
    trades: trades.filter((t) => (t.candidates || []).some((c) => c.algorithms && Object.values(c.algorithms).includes(a.id))).map((t) => t.id).sort(),
  }));
  const at = (s) => (order.has(s) ? order.get(s) : order.size);
  return rows.sort((x, y) => at(x.slot) - at(y.slot) || (x.slot < y.slot ? -1 : x.slot > y.slot ? 1 : 0) || x.number - y.number || (x.id < y.id ? -1 : 1));
}

export function tradeFor(trades, slot, scenario) {
  const of = trades.filter((t) => t.slot === slot);
  return (scenario ? of.find((t) => t.scenario === scenario) : null) || of[0] || null;
}

export function rank(rows, objective, tieBreak) {
  if (!objective || !objective.metric) return { order: rows.map((r) => r.id), ranked: false };
  const val = (r, m) => { const v = r.metrics ? r.metrics[m] : undefined; return typeof v === "number" && Number.isFinite(v) ? v : null; };
  const cmp = (m, sense) => (a, b) => { const x = val(a, m), y = val(b, m); if (x === null || y === null) return (x === null) - (y === null); return sense === "max" ? y - x : x - y; };
  const by = cmp(objective.metric, objective.sense), tie = tieBreak && tieBreak.metric ? cmp(tieBreak.metric, tieBreak.sense) : () => 0;
  const sorted = [...rows].sort((a, b) => by(a, b) || tie(a, b) || (a.id < b.id ? -1 : 1));
  return { order: sorted.map((r) => r.id), best: sorted.find((r) => val(r, objective.metric) !== null)?.id ?? null, ranked: true,
    unranked: sorted.filter((r) => val(r, objective.metric) === null).map((r) => r.id) };
}
