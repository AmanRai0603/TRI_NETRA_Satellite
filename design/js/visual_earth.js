// visual_earth.js -- TRI-NETRA 3.0, B5 (docs/PLAN_3_0.md): the Earth the Visualise screen draws, taken from the open design and run in
// the page's interpreter (pcode.js), never written here: a published model is design, not application code (tools/boundary.py).
//
//   eci2ecef(jd, eop)   the design's J2000 to Earth-fixed rotation (env_time_frames, fsw/pseudocode/02_time_frames_models.pc:
//                       IAU 2006/2000B precession-nutation, the IAU 2006 sidereal time, polar motion), at the UTC Julian date,
//                       with the Earth orientation taken as zero (UT1 = UTC, no polar motion: under 0.01 deg on the ground track)
//   geodetic(r)         the design's WGS-84 latitude, longitude and height of an Earth-fixed position (the same module)
//   the radius          the equatorial radius the design's geodetic uses: the height it gives a point on the equator, taken
//                       from that point's distance
// Without a design, or with one that lacks the module, the screen draws no Earth and no ground track, and says why.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { readDesign } from "./health.js";
import { compile, makeInterpreter } from "./pcode.js";
import { TOOLBOX } from "./toolbox.js";

const FRAMES = "env_time_frames";
const TOOLBOX_PREFIX = "fsw/pseudocode/01";

/** The design's Earth: { radius [m], toFixed(jd) -> 3x3 (inertial to Earth-fixed), geodetic(r_fixed) -> [lat, lon, h] (rad, rad, m),
 *  from: what it ran }. Throws, saying why, when the open design cannot give it. */
export function earthOf(db) {
  if (!db) throw new Error("no design is open");
  const design = readDesign(db);
  const node = design.nodes.get(FRAMES);
  const text = node && node.content["code.pseudocode"];
  if (!text) throw new Error(`the open design has no ${FRAMES} pseudocode (its frames)`);
  const byPath = new Map();
  for (const n of design.nodes.values()) if (n.content["code.pseudocode"]) byPath.set((n.origin["code.pseudocode"] || "").split(" ")[0], n.content);
  const path = (node.origin["code.pseudocode"] || "").split(" ")[0] || `${FRAMES}.pc`;
  const files = new Map(), todo = [[path, text, node.content["code.uses"]]];
  while (todo.length) {
    const [p, t, uses] = todo.shift();
    if (files.has(p)) continue;
    files.set(p, t);
    for (const q of uses ? JSON.parse(uses) : []) {
      if (files.has(q)) continue;
      if (q.startsWith(TOOLBOX_PREFIX) && Object.prototype.hasOwnProperty.call(TOOLBOX, q)) todo.push([q, TOOLBOX[q], null]);
      else if (byPath.has(q)) todo.push([q, byPath.get(q)["code.pseudocode"], byPath.get(q)["code.uses"]]);
      else if (design.held.has(q)) todo.push([q, design.held.get(q), null]);
      else throw new Error(`the open design holds no ${q}, which its frames use`);
    }
  }
  const c = compile([...files].map(([file, t]) => ({ file, text: t })));
  if (!c.program) throw new Error(`its frames do not compile: ${c.errors.map((e) => e.message).join("; ").slice(0, 300)}`);
  const I = makeInterpreter(c.program);
  const one = (v) => (Array.isArray(v) && v.length === 1 && Array.isArray(v[0]) && Array.isArray(v[0][0]) ? v[0] : v);
  const geodetic = (r) => I.call("geodetic", [r]);
  const probe = 7e6;
  const radius = probe - geodetic([probe, 0, 0])[2];
  return { radius, from: `${FRAMES} (${path})`, toFixed: (jd) => one(I.call("eci2ecef", [jd, [0, 0, 0]])), geodetic };
}

/** M v, a 3x3 matrix by a vector. */
export const mv = (M, v) => M.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
