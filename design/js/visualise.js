// visualise.js -- TRI-NETRA 3.0, Visualise (docs/PLAN_3_0.md B5; workstream B's own file, registered once on the shell's rail).
//
// A run in 2D and 3D on one time slider, drawn from its channels.csv and manifest.json alone (visual_frame.js):
//   Orbit, 3D       the Earth (turned to the time), the run's orbit, the satellite where it is, the Sun's direction
//   Attitude, 3D    the satellite as a box at its case's size (the uniform box with the case's mass and inertias), turned by
//                   the recorded attitude, with its body axes; the field, the coil dipole and the body rate (each recorded in the
//                   body frame, drawn turned into the inertial frame), the Sun and the nadir
//   Ground track    the sub-satellite point, the whole run and where it is now
// The Earth -- its turn to Earth-fixed, its radius, the latitude and longitude -- is the open design's own model run in the page's
// interpreter (visual_earth.js: env_time_frames' eci2ecef and geodetic); without it there is no Earth and no track, said by name.
//   Time series     the body rate, the pointing errors, the field and the coil dipole, with the slider's time marked
// Every value drawn at a time is one recorded row (the slider moves row by row, never between rows). What the scene holds is
// read back from it into the view's data-drawn (its quaternion, positions and arrow directions, the track's and the figures'
// marks), which tests/browser/visualise.test.mjs holds to channels.csv.
// The installed app lists the store's runs (GET /v1/runs) and reads one (GET /v1/scenario/visual); a page, and the app too,
// opens a run folder's channels.csv and manifest.json. three.js r147 is vendored (design/vendor/three, tools/pages.py tn:three).
//
// The contract every 3.0 screen keeps with the shell:
//   SCREEN = { id, label, workstream, what }: its place on the rail (id is also its data-screen and its testid, screen-<id>);
//   view(ctx) returns the screen's element. ctx is the shell's: { design (the open design, see.js's model, or null), db (its
//   sql.js database, or null), SQL, mode ("page" | "app"), identity, groups, drive (the drive the editing code writes, or null),
//   go(nodeKey) (open a node's page), screen(name) (name the screen for its tour and guide) }.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, fileButton, banner, section, toolbar, kv, slider, svg } from "./tn_ui.js";
import { parseChannels, frameAt, boxSize, julian, thin, norm, unit, landRings } from "./visual_frame.js";
import { keptRuns } from "./engine_wasm.js";
import { earthOf, mv } from "./visual_earth.js";

export const SCREEN = { id: "visualise", label: "Visualise", workstream: "B",
  what: "A run in 2D and 3D: the orbit, the satellite and its attitude, the ground track and the time series, on one time slider." };

const enc = encodeURIComponent;
const COLOUR = { x: 0xd0473b, y: 0x2e9b57, z: 0x2f6fb3, B: 0x8a5ab8, m: 0xc2418f, w: 0x1fa0a8, sun: 0xe0a800, nadir: 0x8c8c8c };
const LABEL = { x: "body x", y: "body y", z: "body z", B: "field", m: "coil dipole", w: "body rate", sun: "Sun", nadir: "nadir" };
const LINE = ["#2f6fb3", "#d0473b", "#2e9b57", "#8a5ab8"];
const css = (c) => "#" + c.toString(16).padStart(6, "0");
// the time series: [id, title, unit, [[channel, label]], scale]
const SERIES = [
  ["rate", "Body rate", "deg/s", [["w_x_degps", "x"], ["w_y_degps", "y"], ["w_z_degps", "z"]], 1],
  ["error", "Pointing error", "deg", [["ape_los_deg", "line of sight"], ["ape_3ax_deg", "three-axis"]], 1],
  ["field", "Field, body frame", "µT", [["B_x_T", "x"], ["B_y_T", "y"], ["B_z_T", "z"]], 1e6],
  ["dipole", "Coil dipole, body frame", "A m²", [["m_x_Am2", "x"], ["m_y_Am2", "y"], ["m_z_Am2", "z"]], 1],
];
let live = [];                             // the renderers of the run drawn now, released when another is drawn
let land;                                  // the land's rings (the page carries them, #tn-land: Natural Earth 1:110m), read once

/** The land's rings, [[lon, lat], ...] in degrees, or null when the page carries none. */
function landOf() {
  if (land === undefined) {
    try { const el = globalThis.document && document.getElementById("tn-land"); land = el ? landRings(JSON.parse(el.textContent)) : null; }
    catch (e) { land = null; }
  }
  return land;
}

async function get(path) {
  const r = await fetch(path);
  const j = await r.json().catch(() => ({ ok: false, error: `${r.status} ${r.statusText}` }));
  if (!r.ok || j.ok === false) throw new Error(j.error || `${r.status} ${r.statusText}`);
  return j;
}

export function view(ctx) {
  const body = h("div", {});
  const root = h("div", { "data-testid": "screen-visualise" }, section(SCREEN.label, h("p", {}, SCREEN.what),
    ctx && ctx.db ? h("p", { class: "tn-help" }, "It draws the satellite at the size of its case in the design that is open now.")
      : h("p", { class: "tn-help" }, "Open a design above to draw the satellite at its case's size; a run can be drawn without one, as a 10 cm cube."),
    body));
  start(ctx || {}, body).catch((e) => fill(body, banner("error", "Visualise did not open.", e.message)));
  return root;
}

// how many rows a run is drawn from at most, unless the person says otherwise (B6): a long run is thinned to every k-th row and the
// last (visual_frame.js thinRows; the app thins by the same rule before it sends one), so a day at 1 Hz stays quick to draw
const MAX_ROWS = 20000;

async function start(ctx, body) {
  const app = ctx.mode === "app";
  const holder = h("div", { "data-testid": "vis-body" });
  const status = h("div", { "data-testid": "vis-status" });
  let again = null, drawnAt = null;                  // the run drawn now, to draw again when "at most" changes, and the count it was drawn at
  const max = field("Draw at most [rows]", { value: String(MAX_ROWS), testid: "vis-max", mono: true,
    help: "a run with more rows is drawn from every k-th row and the last; each value drawn is still a recorded row, named by its row",
    onChange: () => {                  // a change event also comes when the field loses focus: draw again only for a new count
      let n = null;
      try { n = most(); } catch (e) { max.setError(e.message); return; }
      if (again && n !== drawnAt) again();
    } });
  const most = () => { const n = Math.floor(Number(max.value)); if (!(n >= 1)) throw new Error(`"Draw at most" is ${JSON.stringify(max.value)}: a whole number of rows, 1 or more`); max.setError(""); return n; };
  const shown = (name, load) => {
    fill(status);
    again = () => shown(name, load);
    let n;
    try { n = most(); } catch (e) { max.setError(e.message); return; }
    drawnAt = n;
    load(n).then((run) => draw(ctx, holder, run, n)).catch((e) => fill(status, banner("error", `${name} cannot be drawn.`, e.message)));
  };
  const files = fileButton("Open a run folder's files", (fs) => shown("The files", () => readFiles(fs)), { accept: ".csv,.json", multiple: true, testid: "vis-files" });
  let pick = null;
  if (app) {
    const runs = (await get("/v1/runs")).runs || [];
    pick = choice("Run", [["", runs.length ? "(pick a run)" : "(no runs in the store yet)"], ...runs.map((r) => [r.run, `${r.scenario} on ${r.case}, ${r.created || ""} (${r.run})`])],
      { testid: "vis-run", help: "a run in the store; one kept without its time series (thinned) cannot be drawn",
        onChange: (run) => { if (run) shown(run, (n) => get(`/v1/scenario/visual?run=${enc(run)}&max=${n}`).then((j) => ({ name: run, manifest: j.manifest, text: j.channels, already: { total: j.rows_total, k: j.step } }))); } });
  } else {
    // a page keeps the runs it flies in this browser (engine_wasm.js keptRuns, Explore, Run): each with its channels and manifest
    let kept = [], why = "";
    try { kept = await keptRuns.all(); } catch (e) { why = e.message; }
    pick = choice("Run flown in this page", [["", kept.length ? "(pick a run)" : "(none kept in this browser yet)"], ...kept.map((r) => [r.kept_id, `${r.scenario} on ${r.case}, ${r.kept_id}`])],
      { testid: "vis-kept", help: why ? `this browser keeps no runs for this page (${why}); open a run's files instead` : "a run flown in Explore, Run and kept in this browser",
        onChange: (id) => { const r = kept.find((x) => x.kept_id === id); if (r) shown(`${r.scenario} (flown in this page)`, async () => ({ name: `${r.scenario} (flown in this page, ${r.kept_id})`, manifest: r.manifest || {}, text: r.channels_csv || "" })); } });
  }
  fill(body, pick.el, toolbar(files), h("p", { class: "tn-help" }, "Or pick a run folder's channels.csv and manifest.json together (the store's, or one the MATLAB twin wrote). Without the manifest there is no epoch, so no ground track."),
    max.el, status, holder);
}

/** A run from files a person picked: channels.csv (any .csv) and manifest.json (any .json). */
async function readFiles(fs) {
  const list = [...fs];
  const csv = list.find((f) => f.name === "channels.csv") || list.find((f) => /\.csv$/i.test(f.name));
  if (!csv) throw new Error("no channels.csv among the files picked");
  const js = list.find((f) => f.name === "manifest.json") || list.find((f) => /\.json$/i.test(f.name));
  let manifest = {};
  if (js) { try { manifest = JSON.parse(await js.text()); } catch (e) { throw new Error(`${js.name} is not JSON: ${e.message}`); } }
  return { name: csv.name, manifest, text: await csv.text() };
}

/** The case's mass and inertias from the open design: { dims [m], said }. */
function caseSize(db, caseId) {
  const v = {};
  if (db && caseId) {
    let st = null;
    try {
      st = db.prepare("SELECT \"key\", \"value\" FROM design_case WHERE \"case_id\" = ? AND \"key\" IN ('mass.m', 'mass.imin', 'mass.iint', 'mass.imax')");
      st.bind([caseId]);
      while (st.step()) { const [k, x] = st.get(); v[k.slice(5)] = Number(x); }
    } catch (e) { /* no such table: no case */ } finally { if (st) st.free(); }
  }
  const dims = boxSize(v);
  return dims ? { dims, said: `${caseId}: a uniform box of ${v.m} kg with its inertias, ${dims.map((d) => (d * 100).toFixed(1)).join(" × ")} cm (x × y × z)` }
    : { dims: [0.1, 0.1, 0.1], said: caseId ? `${caseId} is not in the open design, or does not state its mass and inertias: drawn as a 10 cm cube` : "no case named: drawn as a 10 cm cube" };
}

function draw(ctx, holder, run, most) {
  for (const r of live) r.dispose();
  live = [];
  const ch = parseChannels(run.text, run.already ? { already: run.already } : { max: most });
  if (!ch.n) throw new Error("channels.csv has no rows");
  frameAt(ch, 0);
  const man = run.manifest || {};
  const epoch = Array.isArray(man.epoch_utc) && man.epoch_utc.length === 6 ? man.epoch_utc : null;
  const size = caseSize(ctx.db, man.case);
  let earth = null, whyEarth = "";
  try { earth = earthOf(ctx.db); } catch (e) { whyEarth = e.message; }
  // the point under the satellite at a row: [lon, lat] in degrees, and the height [m], by the design's frames
  const ground = earth && epoch ? (r, tt) => { const [lat, lon, hh] = earth.geodetic(mv(earth.toFixed(julian(epoch, tt)), r)); return [lon * 180 / Math.PI, lat * 180 / Math.PI, hh]; } : null;
  let whyTrack = !epoch ? "the run's manifest gives no epoch (open its manifest.json with its channels.csv)" : !earth ? `the Earth is the open design's, and ${whyEarth}` : "";
  let track = null;
  if (ground) { try { track = trackView(ch, ground); } catch (e) { whyTrack = `the design's frames refused this run's dates: ${e.message}`; } }
  const t = ch.col("t_s");
  const out = h("div", { "data-testid": "vis-view" });
  const THREE = globalThis.THREE;
  let orbit = null, att = null, why3d = "";
  if (!THREE) why3d = "three.js is not in this page.";
  else {
    try { orbit = orbitView(THREE, ch, earth, epoch); att = attitudeView(THREE, size.dims); }
    catch (e) { orbit = att = null; why3d = `This browser offers no WebGL (${e.message}).`; }
  }
  const series = SERIES.filter(([, , , cols]) => cols.every(([c]) => ch.has(c)) && cols.some(([c]) => ch.col(c).some(Number.isFinite))).map((s) => seriesView(ch, s, (i) => time.set(i)));
  const readout = h("div", { "data-testid": "vis-readout" });
  let player = null;
  const play = button("Play", () => toggle(), { testid: "vis-play" });
  const time = slider("Time", { min: 0, max: ch.n - 1, step: 1, value: 0, testid: "vis-time", onInput: (i) => show(i),
    help: ch.k > 1 ? `one step is every ${ch.k}th recorded row of channels.csv (and the last): ${ch.n} of its ${ch.total} rows, ${t[0]} s to ${t[ch.n - 1]} s`
      : `one step is one recorded row of channels.csv: ${ch.n} rows, ${t[0]} s to ${t[ch.n - 1]} s` });
  function toggle() {
    if (player) { clearInterval(player); player = null; play.textContent = "Play"; return; }
    const step = Math.max(1, Math.round(ch.n / 400));
    play.textContent = "Pause";
    player = setInterval(() => {
      if (!out.isConnected || time.value >= ch.n - 1) { clearInterval(player); player = null; play.textContent = "Play"; return; }
      time.set(Math.min(ch.n - 1, time.value + step));
    }, 50);
  }
  function show(i) {
    const f = frameAt(ch, i);
    const d = { i, row: f.row, t: f.t, orbit: orbit ? orbit.set(f) : null, attitude: att ? att.set(f) : null, track: track ? track.set(i) : null,
      series: Object.fromEntries(series.map((s) => [s.id, s.set(i)])) };
    fill(readout, kv(readoutPairs(f, track ? ground : null)));
    out.setAttribute("data-drawn", JSON.stringify(d));
    out.setAttribute("data-row", String(i));
  }
  const legend = h("ul", { class: "tn-help", "data-testid": "vis-legend" }, Object.keys(COLOUR).map((k) => h("li", {},
    svg("svg", { width: 12, height: 12, viewBox: "0 0 12 12", "aria-hidden": "true" }, svg("rect", { width: 12, height: 12, rx: 2, fill: css(COLOUR[k]) })), ` ${LABEL[k]}`)));
  fill(out,
    h("p", { class: "tn-help", "data-testid": "vis-run-said" }, `${run.name}: ${man.scenario || "a run"}${man.case ? ` on ${man.case}` : ""}${man.product ? ` (${man.product})` : ""}, ${ch.total} rows${ch.k > 1 ? `, drawn from every ${ch.k}th and the last (${ch.n})` : ""}. ${size.said}.`),
    toolbar(play), time.el,
    why3d ? banner("warn", "No 3D here.", `${why3d} The ground track, the time series and the values are below.`) : null,
    orbit ? section("Orbit, 3D", h("p", { class: "tn-help", "data-testid": "vis-orbit-said" }, `The engine's inertial frame (z up). ${earth && epoch ? `The Earth is turned to the time by the open design's frames (${earth.from}); its prime meridian is marked.` : `No Earth: ${whyTrack || whyEarth}.`} Drag to turn the view, scroll to zoom.`), orbit.el) : null,
    att ? section("Attitude, 3D", h("p", { class: "tn-help" }, "The satellite turned by its recorded attitude, in the inertial frame, with its body axes. Each other arrow is a direction: the field, the coil dipole and the body rate as recorded in the body frame and turned with the attitude; the Sun; the nadir. An arrow is hidden while its vector is zero."), att.el, legend) : null,
    track ? section("Ground track", h("p", { class: "tn-help" }, `Longitude and geodetic latitude (WGS-84) of the point under the satellite, by the open design's frames (${earth.from}), with the Earth's orientation taken as zero (UT1 = UTC, no polar motion).`), track.el)
      : section("Ground track", h("p", { class: "tn-help", "data-testid": "vis-track-none" }, `Not drawn: ${whyTrack}.`)),
    section("Time series", h("p", { class: "tn-help" }, "Click a figure to move the time there."), series.map((s) => s.el)),
    section("At this time", readout));
  fill(holder, out);
  show(0);
}

function readoutPairs(f, ground) {
  const g = (x, p = 6) => (Number.isFinite(x) ? Number(x.toPrecision(p)) : "—");
  const v = (a, s = 1, p = 5) => `(${a.map((x) => g(x * s, p)).join(", ")})`;
  const pairs = [["t [s]", g(f.t, 9)], ["Row of channels.csv", String(f.row + 1)], ["Mode", Number.isFinite(f.mode) ? String(f.mode) : "—"], ["Attitude q (x, y, z, w)", v(f.q, 1, 9)],
    ["Position, inertial [km]", v(f.r_m, 1e-3, 8)], ["Distance from the Earth's centre [km]", g(norm(f.r_m) / 1e3)]];
  if (ground) { const [lon, lat, hh] = ground(f.r_m, f.t); pairs.push(["Longitude, latitude [deg]", `${g(lon)}, ${g(lat)}`], ["Height above WGS-84 [km]", g(hh / 1e3)]); }
  pairs.push(["Body rate, body frame [deg/s]", `${v(f.body.w_degps)}, |w| ${g(norm(f.body.w_degps))}`],
    ["Field, body frame [µT]", `${v(f.body.B_T, 1e6)}, |B| ${g(norm(f.body.B_T) * 1e6)}`], ["Coil dipole, body frame [A m²]", v(f.body.m_Am2)],
    ["Sun, body frame", v(f.body.sun)], ["Sun, inertial", v(f.sun_I)], ["Nadir, inertial", v(f.nadir_I)]);
  return pairs;
}

// ------------------------------------------------------------------------------------------------------------- the 3D views
/** A scene on a canvas of its own, a camera that turns about the origin (drag) and zooms (wheel), drawn on demand. */
function stage(THREE, testid, dist, near, far) {
  const canvas = h("canvas", { class: "tn-figure-img", width: 640, height: 440, "data-testid": testid, role: "img", "aria-label": testid === "vis-orbit" ? "the orbit in 3D" : "the attitude in 3D" });
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(640, 440, false);
  live.push(renderer);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(40, 640 / 440, near, far);
  cam.up.set(0, 0, 1);
  let az = -0.9, el = 0.45, d = dist, drag = null;
  const render = () => renderer.render(scene, cam);
  const place = () => { cam.position.set(d * Math.cos(el) * Math.cos(az), d * Math.cos(el) * Math.sin(az), d * Math.sin(el)); cam.lookAt(0, 0, 0); render(); };
  canvas.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    az -= (e.clientX - drag[0]) * 0.01; el = Math.max(-1.5, Math.min(1.5, el + (e.clientY - drag[1]) * 0.01)); drag = [e.clientX, e.clientY]; place();
  });
  canvas.addEventListener("pointerup", () => { drag = null; });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); d = Math.max(near * 20, Math.min(far / 2, d * Math.exp(e.deltaY * 0.001))); place(); }, { passive: false });
  place();
  return { canvas, scene, render };
}

const dirOf = (THREE, obj) => { obj.updateWorldMatrix(true, false); return new THREE.Vector3(0, 1, 0).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion())).toArray(); };

/** Orbit, 3D: drawn in metres inside a group scaled to megametres, so the satellite's position is the recorded one. The Earth, when
 *  the open design gives it, is a sphere of its equatorial radius turned from Earth-fixed to inertial by its frames at each time. */
function orbitView(THREE, ch, E, epoch) {
  const { canvas, scene, render } = stage(THREE, "vis-orbit", 30, 0.1, 400);
  const world = new THREE.Group();
  world.scale.setScalar(1e-6);
  scene.add(world);
  const rx = ch.col("r_x_m"), ry = ch.col("r_y_m"), rz = ch.col("r_z_m");
  const reach = norm([rx[0], ry[0], rz[0]]) || 7e6;
  const earth = new THREE.Group();
  if (E && epoch) {
    const R = E.radius;
    earth.add(new THREE.Mesh(new THREE.SphereGeometry(R, 48, 24), new THREE.MeshBasicMaterial({ color: 0x2f6fb3, transparent: true, opacity: 0.18 })));
    const grat = [];
    const ring = (f) => { for (let k = 0; k < 96; k++) { grat.push(...f(k / 96 * 2 * Math.PI), ...f((k + 1) / 96 * 2 * Math.PI)); } };
    for (let lat = -60; lat <= 60; lat += 30) { const c = Math.cos(lat * Math.PI / 180) * R, z = Math.sin(lat * Math.PI / 180) * R; ring((a) => [c * Math.cos(a), c * Math.sin(a), z]); }
    for (let lon = 0; lon < 180; lon += 30) { const l = lon * Math.PI / 180; ring((a) => [R * Math.cos(a) * Math.cos(l), R * Math.cos(a) * Math.sin(l), R * Math.sin(a)]); }
    earth.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(grat, 3)), new THREE.LineBasicMaterial({ color: 0x6f8aa8 })));
    // the prime meridian, marked: the Earth's turn is seen
    const pm = [];
    for (let k = 0; k <= 48; k++) { const a = -Math.PI / 2 + k / 48 * Math.PI; pm.push(R * 1.003 * Math.cos(a), 0, R * 1.003 * Math.sin(a)); }
    earth.add(new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pm, 3)), new THREE.LineBasicMaterial({ color: COLOUR.x })));
    // the coastlines, Earth-fixed, on the sphere (a picture of where the land is, at 1:110m)
    const coast = [], d2r = Math.PI / 180, on = (lon, lat) => [R * 1.002 * Math.cos(lat * d2r) * Math.cos(lon * d2r), R * 1.002 * Math.cos(lat * d2r) * Math.sin(lon * d2r), R * 1.002 * Math.sin(lat * d2r)];
    for (const r of landOf() || []) for (let k = 1; k < r.length; k++) coast.push(...on(...r[k - 1]), ...on(...r[k]));
    if (coast.length) earth.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(coast, 3)), new THREE.LineBasicMaterial({ color: 0x2e9b57 })));
    world.add(earth);
  }
  const pts = [];
  for (const i of thin(ch.n, 4000)) pts.push(rx[i], ry[i], rz[i]);
  world.add(new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: 0x8c8c8c })));
  const sat = new THREE.Mesh(new THREE.SphereGeometry(reach / 45, 16, 12), new THREE.MeshBasicMaterial({ color: COLOUR.x }));
  world.add(sat);
  const sun = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 0), 1.6 * reach, COLOUR.sun, reach / 11, reach / 22);
  world.add(sun);
  const turn = new THREE.Matrix4();
  return {
    el: canvas,
    set(f) {
      sat.position.set(f.r_m[0], f.r_m[1], f.r_m[2]);
      const s = unit(f.sun_I);
      sun.visible = !!s;
      if (s) sun.setDirection(new THREE.Vector3(...s));
      let fixed = null;
      if (E && epoch) {
        const M = E.toFixed(julian(epoch, f.t));            // inertial to Earth-fixed; the Earth is drawn turned by its transpose
        turn.set(M[0][0], M[1][0], M[2][0], 0, M[0][1], M[1][1], M[2][1], 0, M[0][2], M[1][2], M[2][2], 0, 0, 0, 0, 1);
        earth.quaternion.setFromRotationMatrix(turn);
        fixed = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => new THREE.Vector3(...e).applyQuaternion(earth.quaternion).toArray());
      }
      render();
      return { r_m: sat.position.toArray(), sun: s ? dirOf(THREE, sun) : null, earth_axes: fixed };
    },
  };
}

/** Attitude, 3D: the body (its box and axes) turned by q; the other arrows are inertial directions at the origin. */
function attitudeView(THREE, dims) {
  const { canvas, scene, render } = stage(THREE, "vis-attitude", 6, 0.01, 100);
  const k = 1 / Math.max(...dims);
  const body = new THREE.Group();
  const geo = new THREE.BoxGeometry(dims[0] * k, dims[1] * k, dims[2] * k);
  body.add(new THREE.Mesh(geo, new THREE.MeshNormalMaterial({ transparent: true, opacity: 0.85 })));
  body.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x5b6675 })));
  const axes = {};
  for (const [a, d] of [["x", [1, 0, 0]], ["y", [0, 1, 0]], ["z", [0, 0, 1]]]) {
    axes[a] = new THREE.ArrowHelper(new THREE.Vector3(...d), new THREE.Vector3(0, 0, 0), 1.25, COLOUR[a], 0.14, 0.07);
    body.add(axes[a]);
  }
  scene.add(body);
  const arrows = {};
  for (const a of ["B", "m", "w", "sun", "nadir"]) {
    arrows[a] = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 0), 1.7, COLOUR[a], 0.16, 0.08);
    scene.add(arrows[a]);
  }
  return {
    el: canvas,
    set(f) {
      body.quaternion.set(f.q[0], f.q[1], f.q[2], f.q[3]);
      const vectors = {};
      for (const [a, arrow] of Object.entries(arrows)) {
        const u = unit(f.inertial[a]);
        arrow.visible = !!u;
        if (u) arrow.setDirection(new THREE.Vector3(...u));
        vectors[a] = u ? dirOf(THREE, arrow) : null;
      }
      render();
      const axis = (a) => { axes[a].updateWorldMatrix(true, false); return new THREE.Vector3(0, 1, 0).applyQuaternion(axes[a].getWorldQuaternion(new THREE.Quaternion())).toArray(); };
      return { q: body.quaternion.toArray(), axes: { x: axis("x"), y: axis("y"), z: axis("z") }, vectors };
    },
  };
}

// ------------------------------------------------------------------------------------------------------------- the 2D figures
const W = 720;

/** The ground track: longitude -180..180 across, latitude 90..-90 down, 2 px a degree; ground(r, t) is the design's point under r. */
function trackView(ch, ground) {
  const t = ch.col("t_s"), rx = ch.col("r_x_m"), ry = ch.col("r_y_m"), rz = ch.col("r_z_m");
  const at = (i) => ground([rx[i], ry[i], rz[i]], t[i]);
  const X = (lon) => (lon + 180) * 2, Y = (lat) => (90 - lat) * 2;
  const root = svg("svg", { viewBox: "0 0 720 360", width: 720, height: 360, class: "tn-figure-img", "data-testid": "vis-track", role: "img", "aria-label": "the ground track" });
  root.append(svg("rect", { x: 0, y: 0, width: 720, height: 360, fill: "none", stroke: "currentColor", "stroke-opacity": 0.4 }));
  const rings = landOf();
  if (rings) {
    // a ring that crosses the 180th meridian is unwrapped (its longitudes made continuous) and drawn again 360 degrees either side;
    // the figure's edge clips what falls outside it
    const pt = ([lon, lat]) => `${X(lon).toFixed(1)},${Y(lat).toFixed(1)}`;
    const ds = [];
    for (const r of rings) {
      let off = 0, crossed = false;
      const u = r.map((p, k) => { if (k) { const d = p[0] - r[k - 1][0]; if (d > 180) { off -= 360; crossed = true; } else if (d < -180) { off += 360; crossed = true; } } return [p[0] + off, p[1]]; });
      for (const s of crossed ? [0, -360, 360] : [0]) ds.push("M" + u.map(([lon, lat]) => pt([lon + s, lat])).join("L") + "Z");
    }
    root.append(svg("path", { d: ds.join(""), fill: "currentColor", "fill-opacity": 0.12, stroke: "currentColor", "stroke-opacity": 0.45, "stroke-width": 0.7, "data-testid": "vis-land" }));
  }
  for (let lon = -150; lon <= 150; lon += 30) root.append(svg("line", { x1: X(lon), y1: 0, x2: X(lon), y2: 360, stroke: "currentColor", "stroke-opacity": lon === 0 ? 0.45 : 0.15 }));
  for (let lat = -60; lat <= 60; lat += 30) root.append(svg("line", { x1: 0, y1: Y(lat), x2: 720, y2: Y(lat), stroke: "currentColor", "stroke-opacity": lat === 0 ? 0.45 : 0.15 }));
  let seg = [], prev = null;
  const flush = () => { if (seg.length > 1) root.append(svg("polyline", { points: seg.join(" "), fill: "none", stroke: LINE[0], "stroke-width": 1.5 })); seg = []; };
  for (const i of thin(ch.n, 4000)) {
    const [lon, lat] = at(i);
    if (prev !== null && Math.abs(lon - prev) > 180) flush();
    seg.push(`${X(lon)},${Y(lat)}`);
    prev = lon;
  }
  flush();
  const mark = svg("circle", { r: 5, fill: LINE[1], stroke: "currentColor", "stroke-width": 1, "data-testid": "vis-track-mark" });
  root.append(mark);
  return {
    el: root,
    set(i) {
      const [lon, lat] = at(i);
      mark.setAttribute("cx", String(X(lon)));
      mark.setAttribute("cy", String(Y(lat)));
      return { lon: Number(mark.getAttribute("cx")) / 2 - 180, lat: 90 - Number(mark.getAttribute("cy")) / 2 };
    },
  };
}

/** A time series figure: each channel's line, the slider's time as a vertical line and each channel's value there as a dot. */
function seriesView(ch, [id, title, unitName, cols, scale], onPick) {
  const t = ch.col("t_s");
  const H = 200, L = 64, R = 10, T = 22, B = 26;
  const t0 = t[0], t1 = t[ch.n - 1] > t0 ? t[ch.n - 1] : t0 + 1;
  let lo = Infinity, hi = -Infinity;
  for (const [c] of cols) for (const x of ch.col(c)) if (Number.isFinite(x)) { lo = Math.min(lo, x * scale); hi = Math.max(hi, x * scale); }
  if (!(hi > lo)) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.05; lo -= pad; hi += pad;
  const X = (x) => L + (x - t0) / (t1 - t0) * (W - L - R), Y = (y) => T + (hi - y) / (hi - lo) * (H - T - B);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: "tn-figure-img", "data-testid": `vis-series-${id}`, role: "img", "aria-label": `${title} against time` });
  root.append(svg("text", { x: L, y: 15, fill: "currentColor", "font-size": 13 }, `${title} [${unitName}]`));
  root.append(svg("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: "none", stroke: "currentColor", "stroke-opacity": 0.4 }));
  for (let k = 0; k <= 4; k++) {
    const y = lo + (hi - lo) * k / 4;
    root.append(svg("line", { x1: L, y1: Y(y), x2: W - R, y2: Y(y), stroke: "currentColor", "stroke-opacity": 0.12 }));
    root.append(svg("text", { x: L - 6, y: Y(y) + 4, fill: "currentColor", "font-size": 11, "text-anchor": "end" }, String(Number(y.toPrecision(3)))));
  }
  for (const k of [0, 0.5, 1]) root.append(svg("text", { x: X(t0 + (t1 - t0) * k), y: H - 8, fill: "currentColor", "font-size": 11, "text-anchor": k === 0 ? "start" : k === 1 ? "end" : "middle" }, `${Number((t0 + (t1 - t0) * k).toPrecision(5))} s`));
  const idx = thin(ch.n, 2000);
  cols.forEach(([c, label], j) => {
    const y = ch.col(c);
    const pts = idx.filter((i) => Number.isFinite(y[i])).map((i) => `${X(t[i]).toFixed(2)},${Y(y[i] * scale).toFixed(2)}`);
    root.append(svg("polyline", { points: pts.join(" "), fill: "none", stroke: LINE[j % LINE.length], "stroke-width": 1.3 }));
    root.append(svg("text", { x: W - R - 4 - (cols.length - 1 - j) * 90, y: 15, fill: LINE[j % LINE.length], "font-size": 12, "text-anchor": "end" }, label));
  });
  const cursor = svg("line", { y1: T, y2: H - B, stroke: "currentColor", "stroke-width": 1, "data-testid": `vis-cursor-${id}` });
  root.append(cursor);
  const dots = cols.map(([c], j) => { const d = svg("circle", { r: 3.5, fill: LINE[j % LINE.length], "data-channel": c }); root.append(d); return d; });
  root.addEventListener("click", (e) => {
    const box = root.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width * W;
    const want = t0 + (x - L) / (W - L - R) * (t1 - t0);
    let a = 0, b = ch.n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (t[m] < want) a = m; else b = m; }
    onPick(Math.abs(t[a] - want) <= Math.abs(t[b] - want) ? a : b);
  });
  return {
    id, el: root,
    set(i) {
      const x = X(t[i]);
      cursor.setAttribute("x1", String(x)); cursor.setAttribute("x2", String(x));
      const values = {};
      cols.forEach(([c], j) => {
        const v = ch.col(c)[i];
        const shown = Number.isFinite(v);
        dots[j].setAttribute("visibility", shown ? "visible" : "hidden");
        if (shown) { dots[j].setAttribute("cx", String(x)); dots[j].setAttribute("cy", String(Y(v * scale))); }
        values[c] = shown ? (hi - (Number(dots[j].getAttribute("cy")) - T) / (H - T - B) * (hi - lo)) / scale : null;
      });
      return { t: t0 + (Number(cursor.getAttribute("x1")) - L) / (W - L - R) * (t1 - t0), values };
    },
  };
}
