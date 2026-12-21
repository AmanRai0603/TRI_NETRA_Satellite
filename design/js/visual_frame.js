// visual_frame.js -- TRI-NETRA 3.0, B5 (docs/PLAN_3_0.md): what the Visualise screen draws, read from a run's channels.csv and
// manifest.json and nothing else. No page, no WebGL: tests/test_visualise.py runs it under Node against the engine's own runs.
//
// A frame is one recorded row, never an interpolation, so every value drawn at a sampled time is that row of channels.csv:
//   t_s; q_x..q_w, the truth attitude (scalar last), which takes a body-frame vector to the inertial frame: v_I = R(q) v_B
//   (the engine records sun_body = R(q)^T sun_I); r_x..z_m, the position, inertial; sun_x..z, the Sun's direction, inertial;
//   B_x..z_T, the field, body frame; m_x..z_Am2, the coil dipole, body frame; w_x..z_degps, the body rate, body frame.
// The nadir is -r/|r|. A body-frame vector is drawn in the inertial frame as R(q) v. The Earth (its turn, its radius, the ground
// track) is the open design's own model, run in the interpreter (visual_earth.js), never this file's.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

/** The rows a long run is drawn from (B6): every k-th row and the last, k = ceil(n / max), so at most max + 1 rows; every row when
 *  n <= max. The installed app thins by the same rule (routes_scenario.rs, thin) before it sends a run. */
export function thinRows(n, max) {
  const k = Number.isFinite(max) && max >= 1 && n > max ? Math.ceil(n / max) : 1;
  return { k, rows: everyKth(n, k) };
}
const everyKth = (n, k) => {
  const rows = [];
  for (let j = 0; j < n; j += k) rows.push(j);
  if (n && rows[rows.length - 1] !== n - 1) rows.push(n - 1);
  return rows;
};

/** channels.csv's text: { names, n, has(name), col(name), row(i), total, k }. A value is read as the engine wrote it (C's %.9g;
 *  NaN, Inf, -Inf). With max, only thinRows' rows are kept; with already = { total, k }, the text is one the app thinned by that
 *  rule. row(i) is the row of the run's channels.csv that kept row i is (0 the first after the names). */
export function parseChannels(text, { max = Infinity, already = null } = {}) {
  const all = String(text).split(/\r?\n/).filter((l) => l.length);
  if (!all.length) throw new Error("channels.csv is empty");
  const names = all[0].split(",").map((s) => s.trim());
  let rowsOf, lines = all.slice(1), total = lines.length, k = 1;
  if (already) {
    total = already.total; k = already.k;
    rowsOf = everyKth(total, k);
    if (rowsOf.length !== lines.length) throw new Error(`the app sent ${lines.length} rows, not every ${k}th row of ${total} and the last`);
  } else {
    const th = thinRows(total, max);
    k = th.k; rowsOf = th.rows;
    if (k > 1) lines = rowsOf.map((j) => lines[j]);
  }
  const idx = new Map(names.map((n, i) => [n, i]));
  const cols = names.map(() => new Float64Array(lines.length));
  for (let j = 0; j < lines.length; j++) {
    const f = lines[j].split(",");
    if (f.length !== names.length) throw new Error(`channels.csv row ${rowsOf[j] + 1}: ${f.length} values for ${names.length} names`);
    for (let i = 0; i < f.length; i++) cols[i][j] = num(f[i]);
  }
  return { names, n: lines.length, total, k, row: (i) => rowsOf[i], has: (name) => idx.has(name), col: (name) => (idx.has(name) ? cols[idx.get(name)] : null) };
}

/** The land's rings, [[lon, lat], ...] in degrees, from a TopoJSON topology (quantized, delta-encoded arcs; a negative arc index
 *  ~i is arc i reversed), its object `land` (Natural Earth 1:110m, design/vendor/land). */
export function landRings(topo) {
  const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;
  const arcs = topo.arcs.map((a) => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
  const arc = (i) => (i >= 0 ? arcs[i] : arcs[~i].slice().reverse());
  const ring = (ids) => { const out = []; ids.forEach((i, n) => { const a = arc(i); out.push(...(n ? a.slice(1) : a)); }); return out; };
  const rings = [];
  const geom = (g) => {
    if (g.type === "GeometryCollection") g.geometries.forEach(geom);
    else if (g.type === "Polygon") g.arcs.forEach((r) => rings.push(ring(r)));
    else if (g.type === "MultiPolygon") g.arcs.forEach((p) => p.forEach((r) => rings.push(ring(r))));
  };
  geom(topo.objects.land);
  return rings;
}

function num(s) {
  const t = s.trim();
  if (t === "Inf") return Infinity;
  if (t === "-Inf") return -Infinity;
  return t === "NaN" || t === "" ? NaN : Number(t);
}

// what a frame needs, by name: a run without them cannot be drawn in 3D
export const NEEDS = ["t_s", "q_x", "q_y", "q_z", "q_w", "r_x_m", "r_y_m", "r_z_m"];
const vec = (ch, i, pre, post) => ["x", "y", "z"].map((a) => { const c = ch.col(`${pre}${a}${post}`); return c ? c[i] : NaN; });

/** The rotation of q = [x, y, z, w] applied to v: R(q) v (body to inertial). */
export function rotate(q, v) {
  const [x, y, z, w] = q;
  return [
    (1 - 2 * (y * y + z * z)) * v[0] + 2 * (x * y - z * w) * v[1] + 2 * (x * z + y * w) * v[2],
    2 * (x * y + z * w) * v[0] + (1 - 2 * (x * x + z * z)) * v[1] + 2 * (y * z - x * w) * v[2],
    2 * (x * z - y * w) * v[0] + 2 * (y * z + x * w) * v[1] + (1 - 2 * (x * x + y * y)) * v[2]];
}
export const norm = (v) => Math.hypot(v[0], v[1], v[2]);
export const unit = (v) => { const n = norm(v); return n > 0 && Number.isFinite(n) ? v.map((x) => x / n) : null; };

/** Row i as drawn: the recorded values, and the body-frame ones turned into the inertial frame. */
export function frameAt(ch, i) {
  const missing = NEEDS.filter((n) => !ch.has(n));
  if (missing.length) throw new Error(`channels.csv has no ${missing.join(", ")}: fly the run again with this version to draw it in 3D`);
  const q = ["x", "y", "z", "w"].map((a) => ch.col(`q_${a}`)[i]);
  const r = vec(ch, i, "r_", "_m");
  const body = { B_T: vec(ch, i, "B_", "_T"), m_Am2: vec(ch, i, "m_", "_Am2"), w_degps: vec(ch, i, "w_", "_degps"), sun: vec(ch, i, "sun_body_", "") };
  const sun = vec(ch, i, "sun_", "");
  const nadir = r.map((x) => -x / norm(r));
  const mode = ch.has("mode") ? ch.col("mode")[i] : NaN;
  return { i, row: ch.row ? ch.row(i) : i, t: ch.col("t_s")[i], q, r_m: r, sun_I: sun, nadir_I: nadir, mode, body,
    inertial: { x: rotate(q, [1, 0, 0]), y: rotate(q, [0, 1, 0]), z: rotate(q, [0, 0, 1]),
      B: rotate(q, body.B_T), m: rotate(q, body.m_Am2), w: rotate(q, body.w_degps), sun, nadir } };
}

/** The satellite drawn as the uniform box with the case's mass and principal inertias (body x: the smallest, y: the
 *  intermediate, z: the largest, as the engine takes them): a side is sqrt(6/m (I_b + I_c - I_a)). Null when the case does not say. */
export function boxSize({ m, imin, iint, imax }) {
  const I = [imin, iint, imax].map(Number);
  if (!(Number(m) > 0) || I.some((x) => !(x > 0))) return null;
  const s = [0, 1, 2].map((a) => 6 / Number(m) * (I[(a + 1) % 3] + I[(a + 2) % 3] - I[a]));
  return s.some((x) => !(x > 0)) ? null : s.map(Math.sqrt);
}

/** The Julian date of a UTC epoch [Y, M, D, h, m, s] plus t seconds (the calendar's arithmetic, Vallado, Algorithm 14). The
 *  Earth's turn and the ground track are the design's (visual_earth.js). */
export function julian(epoch, t = 0) {
  const [Y, M, D, h, mi, s] = epoch.map(Number);
  return 367 * Y - Math.floor(7 * (Y + Math.floor((M + 9) / 12)) / 4) + Math.floor(275 * M / 9) + D + 1721013.5
    + ((s + t) / 60 + mi) / 60 / 24 + h / 24;
}

/** At most max row indices spread over n rows, the first and the last kept (a figure's line, never a drawn value). */
export function thin(n, max) {
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  const out = [];
  for (let k = 0; k < max; k++) out.push(Math.round(k * (n - 1) / (max - 1)));
  return [...new Set(out)];
}
