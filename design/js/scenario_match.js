// scenario_match.js -- TRI-NETRA, which scenarios fly a case (docs/PLAN_3_0.md D3, stage B1). A scenario's case is its default, not a
// lock: the scenario flies on any case whose class its product fits, as the product's catalogue record states them (its classes,
// catalogue/products/*.toml). The engine decides the same (engine/crates/adcs-sim/src/config.rs, check_fits) and refuses any other
// pairing by name; these lists only offer what it flies. A list shows the case's own scenarios first, then the others that fit it.
//
//   scenariosFor(scens, caseId, caseClass)   { own, fits }: scens are { id, case, classes, ... }; own name the case, fits are the others
//                                            whose product fits caseClass, each in the order given
//   scenarioOptions(scens, caseId, caseClass, label)   [[id, text]] for a choice: own first, then fits, each marked with its own case
//   fitsWhy(s, caseId, caseClass)            null when s flies on the case, else why not, by name (the engine's words)
//   productClasses(db)                       Map product id -> the classes it fits, from a design database's engine inputs
//   withClasses(scens, classes)              scens, each with the classes of its product (s.product) from that Map
//   caseClass(rows)                          a case's meta.class from its rows ({ key, value }), "" when it states none
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

/** The case's own scenarios, then the others whose product fits the case's class. */
export function scenariosFor(scens, caseId, caseClass) {
  const own = scens.filter((s) => s.case === caseId);
  const fits = caseClass ? scens.filter((s) => s.case !== caseId && (s.classes || []).includes(caseClass)) : [];
  return { own, fits };
}

/** The options of a scenario choice for a case: its own scenarios, then the ones that fit it, each of these marked with its own case. */
export function scenarioOptions(scens, caseId, caseClass, label = (s) => s.label || "") {
  const { own, fits } = scenariosFor(scens, caseId, caseClass);
  return [...own.map((s) => [s.id, `${s.id} — ${label(s)}`]), ...fits.map((s) => [s.id, `${s.id} — ${label(s)} (made for ${s.case}; fits ${caseClass})`])];
}

/** null when the scenario flies on the case, else why not, by name. */
export function fitsWhy(s, caseId, caseClass) {
  if (s.case === caseId) return null;
  const cls = s.classes || [];
  if (!cls.length) return `scenario ${s.id}: its product ${s.product || "(none named)"} states no class it fits (its classes), so it flies on no case`;
  if (!cls.includes(caseClass)) return `scenario ${s.id} does not fit case ${caseId}: its product ${s.product} fits ${cls.join(", ")}, and the case is a ${caseClass || "(no class)"} (meta.class)`;
  return null;
}

/** Map product id -> the classes it fits, from a design database's engine inputs (data/products/*.json). */
export function productClasses(db) {
  const out = new Map();
  let st = null;
  try { st = db.prepare("SELECT \"path\", \"body\" FROM engine_input WHERE \"path\" LIKE 'data/products/%.json' ORDER BY \"path\""); } catch (e) { return out; }
  try {
    while (st.step()) {
      const [p, body] = st.get();
      try {
        const j = JSON.parse(typeof body === "string" ? body : new TextDecoder().decode(body));
        out.set(j.id || p.slice("data/products/".length, -".json".length), Array.isArray(j.classes) ? j.classes.map(String) : []);
      } catch (e) { /* a product that is not JSON fits nothing: the engine refuses it by name if it is flown */ }
    }
  } finally { st.free(); }
  return out;
}

/** The scenarios, each with the classes its product fits. */
export function withClasses(scens, classes) {
  return scens.map((s) => ({ ...s, classes: classes.get(s.product) || [] }));
}

/** A case's meta.class from its rows. */
export function caseClass(rows) {
  const r = (rows || []).find((x) => x.key === "meta.class");
  return r && r.value !== null && r.value !== undefined ? String(r.value).trim() : "";
}
