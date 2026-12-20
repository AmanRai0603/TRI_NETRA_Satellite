// scenario_edit.js -- TRI-NETRA 3.0, the scenario editor's logic (docs/PLAN_3_0.md B2), kept apart from the screen
// (cases_scenarios.js) so it is tested without a browser (tests/test_scenario_edit.py):
//   getPath(s, "fsw.algorithms.detumble") / setPath(s, path, value)   a dotted path into a scenario; setting undefined removes the key
//                                                                     (and any section it leaves empty), so the engine's default applies
//   parseField(type, text, name)   a field's text as the scenario schema's type (num, numorcase, vec3, str, one_of) says; "" is
//                                  undefined (not given); a value the type does not take is refused by name
//   setLines(base, edited)         what makes `adcs run <base> --set k=v ...` fly as the edited scenario: { sets: [[k, v]], not: [why] };
//                                  a list (faults, metrics, schedule), the case or the product changed is named in `not`, as --set
//                                  cannot say it (the engine's settable keys are leaves, schema.rs)
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

export function getPath(s, path) {
  let cur = s;
  for (const p of path.split(".")) { if (cur === null || typeof cur !== "object" || Array.isArray(cur)) return undefined; cur = cur[p]; }
  return cur;
}

export function setPath(s, path, value) {
  const parts = path.split(".");
  const chain = [s];
  let cur = s;
  for (const p of parts.slice(0, -1)) {
    if (cur[p] === undefined || cur[p] === null || typeof cur[p] !== "object" || Array.isArray(cur[p])) {
      if (value === undefined) return s;
      cur[p] = {};
    }
    cur = cur[p];
    chain.push(cur);
  }
  const last = parts[parts.length - 1];
  if (value === undefined) {
    delete cur[last];
    // a section left empty goes too
    for (let i = chain.length - 1; i > 0; i--) { if (Object.keys(chain[i]).length) break; delete chain[i - 1][parts[i - 1]]; }
  } else cur[last] = value;
  return s;
}

const NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

function num(text, name) {
  const t = text.trim();
  if (!NUM.test(t)) throw new Error(`${name}: ${JSON.stringify(text)} is not a number`);
  return Number(t);
}

export function parseField(type, text, name, values = []) {
  const t = String(text ?? "").trim();
  if (t === "") return undefined;
  switch (type) {
    case "num": return num(t, name);
    case "numorcase":
      if (t.startsWith("case:")) { if (!/^case:[A-Za-z0-9_.]+$/.test(t)) throw new Error(`${name}: ${JSON.stringify(t)} is not a case key (case:<key>)`); return t; }
      return num(t, name);
    case "vec3": {
      const p = t.split(/[,\s]+/).filter(Boolean);
      if (p.length !== 3) throw new Error(`${name}: three numbers, x, y, z (${JSON.stringify(t)} has ${p.length})`);
      return p.map((x) => num(x, name));
    }
    case "one_of":
      if (!values.includes(t)) throw new Error(`${name}: ${JSON.stringify(t)} is not one of ${values.filter((v) => v !== "").join(", ")}`);
      return t;
    case "bool":
      if (t !== "true" && t !== "false") throw new Error(`${name}: true or false`);
      return t === "true";
    default: return t;
  }
}

/** Every leaf of a scenario as [path, value]; a list is one leaf. */
function leaves(v, prefix, out) {
  if (v !== null && typeof v === "object" && !Array.isArray(v)) {
    for (const k of Object.keys(v).sort()) leaves(v[k], prefix ? `${prefix}.${k}` : k, out);
  } else out.set(prefix, v);
  return out;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NOT_FLOWN = new Set(["id", "label", "schema"]);

export function setLines(base, edited) {
  const a = leaves(base, "", new Map()), b = leaves(edited, "", new Map());
  const sets = [], not = [];
  for (const k of [...new Set([...a.keys(), ...b.keys()])].sort()) {
    if (NOT_FLOWN.has(k) || same(a.get(k), b.get(k))) continue;
    if (k === "case") { not.push(`the case: ${a.get(k)} -> ${b.get(k)} (that is --case, not --set)`); continue; }
    if (k === "product") { not.push(`the product: ${a.get(k)} -> ${b.get(k)} (a scenario's product is not a setting)`); continue; }
    const v = b.get(k);
    if (Array.isArray(v) || Array.isArray(a.get(k)) && v !== undefined && !Array.isArray(v)) {
      if (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number") && Array.isArray(a.get(k)) && a.get(k).length === 3) { sets.push([k, JSON.stringify(v)]); continue; }
      not.push(`${k}: a list (faults, metrics or a schedule); --set takes one value`);
      continue;
    }
    if (v === undefined) { not.push(`${k}: removed (--set gives a value; it cannot take one away)`); continue; }
    sets.push([k, typeof v === "string" ? v : JSON.stringify(v)]);
  }
  return { sets, not };
}
