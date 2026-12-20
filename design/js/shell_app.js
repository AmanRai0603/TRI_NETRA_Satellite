// shell_app.js -- TRI-NETRA, the one shell (docs/S8_INVENTORY.md S8.2; docs/OPERATING_2_0.md section 4):
// the same screens installed and as a page. It opens a design database (a .tndb, format 3) or a 2.0
// drive folder, names the design it opened, and holds the five workspaces' frame (My work, Node,
// System, Programme, Explore), each saying honestly which later step fills it. Since 3.0 (docs/PLAN_3_0.md §4.3) a rail
// above them holds the screens of 3.0, each registered once below and written in its own module, with the five workspaces
// kept whole under its first entry, Workspaces.
//
// One code path for the screens, two thin adapters for where the database comes from:
//   - the page, from file://: sql.js reads the .tndb the person opens, or the newest built design in
//     the drive folder they open (File System Access API);
//   - the installed app (found by POST /v1/ping): GET /v1/design/file gives the database the app has
//     open, and POST /v1/design/build {drive} makes today's design from a drive folder on the computer.
// Built by tools/pages.py into apps/TRI-NETRA.html and into the installed app (shell.html).
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, fileButton, field, banner, badge, section, toolbar, spacer, kv, shell, manualDialog, tour } from "./tn_ui.js";
import { searchBox } from "./search.js";
import { checkBytes } from "./tnfile.js";
import { MANUAL } from "./manual.js";
import { loadDesign, exploreView, nodeView } from "./see.js";
import { createIdentity, myWorkView, readGroupFile, rolesOf } from "./mywork.js";
import { Journal } from "./tnfile.js";
import { Drive, AppFolder } from "./drive_edit.js";
import { systemView as systemEditView, nodeEditView, closeEditing } from "./work.js";
import { systemView as budgetView } from "./system.js";
import { caseIn } from "./data_in_view.js";
import { programmeView } from "./release_work.js";
import { pageFor } from "./ease.js";
// the screens of 3.0 (docs/PLAN_3_0.md §4.3): each registered once, here, from its own module; each workstream fills only its own
import { SCREEN as homeScreen, view as homeView } from "./home.js";
import { SCREEN as learnScreen, view as learnView } from "./learn.js";
import { SCREEN as connectionsScreen, view as connectionsView } from "./connections.js";
import { SCREEN as casesScenariosScreen, view as casesScenariosView } from "./cases_scenarios.js";
import { SCREEN as visualiseScreen, view as visualiseView } from "./visualise.js";
import { SCREEN as matlabScreen, view as matlabView } from "./matlab.js";
import { SCREEN as editScreen, view as editView } from "./edit.js";
import { SCREEN as reviewScreen, view as reviewView } from "./review.js";
import { SCREEN as caseScreen, view as caseView } from "./case.js";
import { SCREEN as catalogueScreen, view as catalogueView } from "./catalogue.js";

const canFolders = typeof window.showDirectoryPicker === "function";
const { main, status } = shell("TRI-NETRA", "One application, the same screens installed and as a page. Nothing leaves this computer.", { onHelp: () => help() });
const app = { see: null, groups: null, node: null, tabs: null, SQL: null, mode: "page", design: null, screen: "shell-start", building: false, root: null, appDrive: false, profile: null };
const journal = new Journal();
const sessionId = crypto.getRandomValues(new Uint32Array(2)).join("-");

function remembered(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function remember(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private window: shown again next time */ } }
const firstTime = !remembered("trinetra.tour.shell-start");
function help() { return manualDialog(MANUAL, { first: pageFor(app.screen), onTour: () => runTour(app.screen) }); }      // the guide for this screen (8.7)
function runTour(name) {
  const t = MANUAL.tours[name];
  if (!t) return Promise.resolve();
  remember(`trinetra.tour.${name}`, "seen");
  return tour(t.steps, { name });
}
const tourWaiting = new Set();           // a tour named twice while a screen is drawn (the rail, then the screen itself) is shown once
function screen(name) {
  app.screen = name;
  if (firstTime && !remembered(`trinetra.tour.${name}`) && !document.querySelector(".tn-tour") && !tourWaiting.has(name)) {
    tourWaiting.add(name);
    setTimeout(() => { tourWaiting.delete(name); if (!remembered(`trinetra.tour.${name}`)) runTour(name); }, 0);
  }
}
const setStatus = (t) => fill(status, h("span", { "data-testid": "status" }, t));

// ------------------------------------------------------------------ the design, read with sql.js
function rowsOf(db, sql) {
  const st = db.prepare(sql);
  try { const out = []; while (st.step()) out.push(st.get()); return out; } finally { st.free(); }
}

/** What a design database says about itself: its meta, its groups and their node counts. */
function summary(db, meta) {
  const groups = rowsOf(db, 'SELECT g."id", g."version", (SELECT COUNT(*) FROM design_node n WHERE n."group_id" = g."id") FROM design_group g ORDER BY g."id"')
    .map(([id, version, nodes]) => ({ id, version, nodes }));
  const nodes = rowsOf(db, "SELECT COUNT(*) FROM design_node")[0][0];
  let refused = [];
  try { refused = JSON.parse(meta.refused || "[]"); } catch (e) { refused = []; }
  return { id: meta.id, kind: meta.design_kind, fingerprint: meta.inputs_fingerprint || "", toolbox: meta.toolbox, groups, nodes, refused };
}

/** Open a design database from its bytes; a file that is not one is refused by its name. */
function openBytes(name, bytes, quiet = false) {
  if (app.design && app.design.db) app.design.db.close();
  app.design = null;
  app.see = null;
  app.groups = null;
  closeEditing();
  const r = checkBytes(app.SQL, bytes, { name, expectKind: "design" });
  if (r.problems.length) { if (r.db) r.db.close(); return refuse(r.problems.join("\n")); }
  app.design = { name, db: r.db, ...summary(r.db, r.meta) };
  app.see = loadDesign(r.db, r.meta);
  setStatus(`Opened ${name}`);
  app.chapter = null;
  app.runs = [];
  if (app.mode === "app") { app.see.evidenceWaiting = fetchEvidence(app.see); fetchRuns(); }
  return quiet ? undefined : render();
}

/** The installed app serves the runs that judge each case (GET /v1/evidence): the Health view reads them; a design the app
 *  has none for is shown as "evidence not in the opened design", by name. */
async function fetchEvidence(see) {
  const cases = [...see.cases.keys()].filter((c) => c !== "case_template");
  if (!cases.length) return;
  try {
    const r = await fetch(`/v1/evidence?${cases.map((c) => `case=${encodeURIComponent(c)}`).join("&")}`);
    if (!r.ok) return;
    const j = await r.json();
    if (app.see === see && j && j.files && Object.keys(j.files).length) { see.evidence = { bundle: j, from: "the installed application" }; see.healthCache.clear(); }
  } catch (e) { /* the app has none: the Health view says so */ }
}

function refuse(text, ...actions) { app.refused = { text, actions }; setStatus("Not opened"); return render(); }

// ------------------------------------------------------------------ the page's adapter: a file, a drive folder
const DESIGN_FILE = "design.tndb";

async function onFile(files) {
  const f = files[0];
  app.refused = null;
  openBytes(f.name, new Uint8Array(await f.arrayBuffer()));
}

async function pickDrive() {
  let dir;
  try { dir = await window.showDirectoryPicker({ id: "trinetra-drive", mode: "readwrite" }); } catch (e) {
    if (e && e.name === "AbortError") return undefined;
    return refuse(`The folder could not be opened (${e.message}).`);
  }
  return openDrive(dir);
}

async function child(dir, name) {
  try { return await dir.getDirectoryHandle(name); } catch (e) { return null; }
}

/** A 2.0 drive folder: groups/ holds the groups. Opening one reads the newest built design.tndb in it:
 *  design.tndb beside groups/, or design/ or daily/ (today's design, one snapshot a day). */
async function openDrive(dir) {
  app.refused = null;
  const name = dir.name || "the folder";
  app.root = null;
  if (!(await child(dir, "groups"))) {
    return refuse(`${name} is not a TRI-NETRA drive: it has no groups folder. Open the shared drive's folder (the one with groups, cases and design in it), or open a design.tndb.`);
  }
  const found = [];
  const scan = async (d, label) => {
    for await (const [n, e] of d.entries()) {
      if (e.kind === "file" && n.endsWith(".tndb") && !n.endsWith(".node.tndb") && !n.endsWith(".group.tndb")) {
        const f = await (await d.getFileHandle(n)).getFile();
        found.push({ label: label + n, file: f, at: f.lastModified });
      }
    }
  };
  await scan(dir, "");
  for (const sub of ["design", "daily"]) { const d = await child(dir, sub); if (d) await scan(d, `${sub}/`); }
  if (!found.length) {
    return refuse(`${name} holds no built ${DESIGN_FILE}. Building today's design from the drive needs the installed app (TRI-NETRA): open this drive there, or open a ${DESIGN_FILE} that was built from it.`);
  }
  found.sort((a, b) => b.at - a.at || (a.label < b.label ? 1 : -1));
  const best = found[0];
  await openBytes(best.label, new Uint8Array(await best.file.arrayBuffer()), true);      // one render, with the people already read (a second one later wipes what a person has begun to type)
  if (app.design) { app.root = dir; app.groups = await groupsOfFolder(dir); render(); }
}

/** After a write: the people of the drive, read again, so My work and the roles say what the files now say. */
async function reloadGroups() {
  if (app.root) app.groups = await groupsOfFolder(app.root);
  else if (app.appDrive) await groupsFromApp(true);
}

/** The drive as the editing code writes it: the folder the person picked (a page), or the installed app's routes; null when neither. */
let driveFor = null;
function editingDrive() {
  const root = app.root || (app.appDrive ? appFolder : null);
  if (!root) return null;
  if (!driveFor || driveFor.root !== root) driveFor = new Drive({ SQL: app.SQL, root, journal, session: sessionId, profile: app.profile, locks: navigator.locks || null });
  driveFor.where = app.root ? `the drive folder ${app.root.name}` : `the drive ${app.driveWhere || app.drivePath || ""}`.trim();   // its name, as a person knows it (W16)
  return driveFor;
}
const appFolder = new AppFolder("", "the drive");

/** The people of the drive: every group's file, groups/<id>/<id>.group.tndb, read with sql.js; one that cannot be read is named. */
async function groupsOfFolder(dir) {
  const g = await child(dir, "groups");
  const files = [], unread = [];
  for await (const [n, e] of g.entries()) {
    if (e.kind !== "directory") continue;
    try {
      const f = await (await (await g.getDirectoryHandle(n)).getFileHandle(`${n}.group.tndb`)).getFile();
      files.push(readGroupFile(app.SQL, n, new Uint8Array(await f.arrayBuffer())));
    } catch (err) { unread.push(`${n}: ${err.message || err}`); }
  }
  files.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { files, unread };
}

// ------------------------------------------------------------------ the installed app's adapter
const enc = { "Content-Type": "application/json", "X-Trinetra": "1" };

async function detectApp() {
  if (!/^https?:$/.test(location.protocol)) return false;
  try {
    const r = await fetch("/v1/ping", { method: "POST", headers: enc, body: "{}" });
    return r.ok && (await r.json()).ok === true;
  } catch (e) { return false; }
}

async function appDesignFile() {
  const r = await fetch("/v1/design/file");
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  const v = await (await fetch("/v1/version")).json();
  const file = (v.design && v.design.file) || DESIGN_FILE;
  return { name: file.split(/[\\/]/).pop(), bytes: new Uint8Array(await r.arrayBuffer()) };
}

async function buildFromDrive(drive, quiet = false) {
  const path = drive.trim();
  app.refused = null;
  if (!path) return refuse("Which drive? Type the folder of the shared drive on this computer.");
  app.building = true;
  setStatus(`Building today's design from ${path}…`);
  try {
    const r = await fetch("/v1/design/build", { method: "POST", headers: enc, body: JSON.stringify({ drive: path }) });
    const j = await r.json();
    if (!r.ok || j.ok === false) return refuse(j.error || `${r.status} ${r.statusText}`);
    const f = await appDesignFile();
    if (!f) return refuse(`The app built today's design from ${path} but has no file to give back.`);
    await openBytes(f.name, f.bytes, true);      // one render, with the drive's groups already read: a second one a moment later would wipe what a person had begun to type
    await groupsFromApp(true);
    return quiet ? undefined : render();
  } catch (e) {
    return refuse(`The app did not answer (${e.message}).`);
  } finally { app.building = false; }
}

/** The same group files, from the installed app: it names the drive it built from and gives each group's file. */
async function groupsFromApp(quiet = false) {
  const r = await fetch("/v1/drive");
  if (!r.ok) return undefined;
  app.appDrive = true;
  const j = await r.json();
  app.driveWhere = j.drive || "";
  const files = [], unread = [];
  for (const id of j.groups || []) {
    try {
      const g = await fetch(`/v1/drive/group?id=${encodeURIComponent(id)}`);
      if (!g.ok) throw new Error(`${g.status} ${g.statusText}`);
      files.push(readGroupFile(app.SQL, id, new Uint8Array(await g.arrayBuffer())));
    } catch (err) { unread.push(`${id}: ${err.message || err}`); }
  }
  app.groups = { files, unread };
  if (!quiet) render();
  return undefined;
}

// ------------------------------------------------------------------ the rail: every screen, grouped Learn · Design · Run · Change · Manage
// The 3.0 screens are registered once here, each written in its own module (docs/PLAN_3_0.md §4.3): home, learn, connections, case,
// catalogue (C);
// cases_scenarios, visualise (B); matlab (A); edit, review (D). The five workspaces of 2.0 are entries of their own (the owner's choice
// for C2): Node and System under Design, Explore under Run, My work under Change, Programme under Manage; each keeps its name as its
// data-tab, so a link or a tour that names a workspace still finds it. The application opens on My work, as before. A screen's link
// is #screen=<id>; a node's is #node=<key>.
const START = "mywork";
const ws = (id, name, view, tour) => ({ id, label: name, tab: name, tour, view: () => view(WORKSPACES.find((w) => w[0] === name)) });
const sc = (SCREEN, view) => ({ id: SCREEN.id, label: SCREEN.label, tour: `screen-${SCREEN.id}`, view: () => view(screenCtx()) });
const RAIL = [
  ["Learn", [sc(homeScreen, homeView), sc(learnScreen, learnView), sc(connectionsScreen, connectionsView)]],
  ["Design", [ws("node", "Node", nodeWorkspace, "node"), ws("system", "System", systemWorkspace, "system"), sc(caseScreen, caseView), sc(casesScenariosScreen, casesScenariosView),
    sc(catalogueScreen, catalogueView)]],
  ["Run", [ws("explore", "Explore", exploreWorkspace, "see"), sc(visualiseScreen, visualiseView), sc(matlabScreen, matlabView)]],
  ["Change", [ws("mywork", "My work", myWorkWorkspace, "mywork-key"), sc(editScreen, editView), sc(reviewScreen, reviewView)]],
  ["Manage", [ws("programme", "Programme", programmeWorkspace, "programme")]],
];
const ENTRIES = RAIL.flatMap(([, items]) => items);
const entryOf = (id) => ENTRIES.find((e) => e.id === id);
app.rail = START;
function screenHash() { const m = /(?:^#|&)screen=([^&]*)/.exec(window.location.hash); return m ? m[1] : null; }
const screenCtx = () => ({ design: app.see, db: app.design ? app.design.db : null, SQL: app.SQL, mode: app.mode, identity, groups: app.groups,
  drive: editingDrive(), go, show: showScreen, screen, rolesOf, chapter: app.chapter || null, rerender: () => showScreen(app.rail),
  handoff: handTo, handed: app.handoff || null });
/** 3.0.0 C4: open another screen with what this one hands it, e.g. the Learn screen's gap { path: "learn", node, key } for the
 *  Edit screen, or a scenario { scenario, case } for Run and Visualise. The screen shown reads it as ctx.handed
 *  ({ to, from, ...hint }); one that does not read it yet opens as it always does. */
function handTo(id, hint = {}) {
  app.handoff = { to: id, from: app.rail, ...hint };
  return showScreen(id);
}

/** Show a rail entry by its id; an id the rail does not hold is refused by name. The rail and the screen are drawn again, the rest
 *  of the page (what a person has typed above) is kept. */
function showScreen(id) {
  if (!entryOf(id)) { setStatus(`There is no screen called ${id}.`); return false; }
  app.rail = id;
  const keepNode = id === "node" && nodeHash();
  if (!keepNode && screenHash() !== id) {      // the link follows the rail, without a hashchange (which would show it twice)
    try { history.replaceState(null, "", `${location.pathname}${location.search}#screen=${id}`); } catch (e) { /* a page that cannot: the rail still shows it */ }
  }
  if (!app.railEl || !app.railEl.isConnected) { render(); return true; }
  drawRail();
  return true;
}
function railGroups() {
  return RAIL.map(([name, items]) => h("div", { class: "tn-rail-group", role: "group", "aria-label": name, "data-testid": `rail-group-${name.toLowerCase()}` },
    h("div", { class: "tn-rail-label" }, name),
    h("div", { class: "tn-rail-items" }, items.map((e) => {
      const b = button(e.label, () => showScreen(e.id), { kind: app.rail === e.id ? "primary" : "quiet", testid: `rail-${e.id}` });
      b.setAttribute("data-screen", e.id);
      if (e.tab) b.setAttribute("data-tab", e.tab);
      b.setAttribute("aria-selected", app.rail === e.id ? "true" : "false");
      return b;
    }))));
}
/** The current entry's screen: a workspace in its frame (data-testid workspace), a 3.0 screen in its own (screen-<id>). */
function railScreen() {
  const e = entryOf(app.rail);
  screen(!app.see && e.tab ? "shell-start" : e.tour);           // a screen's own view may name a narrower tour (a node being written)
  return h("div", { "data-testid": "screen", "data-screen": e.id }, e.view());
}
function drawRail() {
  fill(app.railEl, ...railGroups());
  fill(app.screenEl, railScreen());
}

// ------------------------------------------------------------------ the theme: as the computer's, light or dark, remembered
const THEMES = [["auto", "Theme: as this computer"], ["light", "Theme: light"], ["dark", "Theme: dark"]];
function theme() { const t = remembered("trinetra.theme"); return THEMES.some(([k]) => k === t) ? t : "auto"; }
function applyTheme(t) { if (t === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", t); }
function nextTheme() {
  const i = THEMES.findIndex(([k]) => k === theme());
  const t = THEMES[(i + 1) % THEMES.length][0];
  remember("trinetra.theme", t);
  applyTheme(t);
  render();
}
applyTheme(theme());

// ------------------------------------------------------------------ search, opened with "/" from anywhere on the page
function openHit(x) {
  if (x.kind === "node") { go(x.id); return; }
  if (x.kind === "chapter") app.chapter = x.id;
  showScreen(x.to);
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target, tag = t && t.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable) || document.querySelector("dialog[open]")) return;
  const box = document.querySelector('[data-testid="search"]');
  if (box) { e.preventDefault(); box.focus(); }
});
/** The installed app's kept runs, for the search (GET /v1/runs); a page has none. */
async function fetchRuns() {
  try { const r = await fetch("/v1/runs"); if (r.ok) { const j = await r.json(); app.runs = j.runs || []; } } catch (e) { app.runs = []; }
}

// ------------------------------------------------------------------ the screens
const identity = createIdentity(() => render());
const WORKSPACES = [
  ["My work", "Everything that needs you now: your nodes behind, failing or unsigned, requests and issues addressed to you, previews to answer, releases waiting at your valve, decisions due.",
    "My work needs a design open: it lists your nodes from it, and opens on the one thing that needs you first."],
  ["Node", "One node, edited in its live page: its six parts, the answer, the curve, the method running line by line, and the source it comes from.",
    "Open a design first: a node is read here, and written here when it is yours (open the drive's folder and your key), bringing its data in as you have it."],
  ["System", "A branch as a tree, its map, its valve above and below, today's view of it, every ADCS budget, and its release.",
    "A group's frame, mounts and nodes' engineers, and every ADCS budget with the declared loop, are here once a design is open (editing needs your key); the tree and every value are in Explore, See; the health map is in Explore (Health); the integration checks and releasing the design (in the installed app) are here too."],
  ["Programme", "Mission health per case and customer, gates, risks, the organisation and decisions.",
    "The programme's decisions, and taking one back, are here once a design is open with the drive (deciding needs your key as the programme manager); the health it would show is in Explore (Health)."],
  ["Explore", "Today's design or any released one: run, sweep, campaign, compare, the health map, trace to cause.",
    "See and the health map (with trace to cause, each closure's range verdict and tornado) are here now (Explore). Running a case is here too (Explore, Run; a page that carries the engine flies the Rust flight software), with campaigns, sweeps and soft OILS (installed). Variations of a case and their impact on the closures, budgets and KPIs are here too (Explore, Variations). A released design is opened, and any two designs compared, in Explore, Released and compare."],
];

function placeholder([name, what, fills]) {
  return h("div", { "data-testid": "workspace" },
    section(name, h("p", {}, what),
      banner("info", "Not filled yet.", fills),
      app.design ? h("p", { class: "tn-help" }, `It will open on ${app.design.name}: ${app.design.groups.length} groups, ${app.design.nodes} nodes.`)
        : h("p", { class: "tn-help" }, "Open a design above first.")));
}

// ------------------------------------------------------------------ See: Explore, and the Node workspace's read-only view
function nodeHash() { const m = /(?:^#|&)node=([^&]*)/.exec(window.location.hash); try { return m ? decodeURIComponent(m[1]) : null; } catch (e) { return m ? m[1] : null; } }
function applyHash() {
  const id = nodeHash();
  if (id && app.see) { if (app.rail !== "node" || app.node !== id) { app.node = id; showScreen("node"); } return; }
  const sid = screenHash();
  if (sid && sid !== app.rail && entryOf(sid)) showScreen(sid);
}
/** Open a node's page: its link is #node=<key>, so a later screen, or a person, can link to it. */
function go(id) {
  const want = `#node=${encodeURIComponent(id)}`;
  if (window.location.hash === want) applyHash(); else window.location.hash = want;
}
window.addEventListener("hashchange", applyHash);

function exploreWorkspace(w) {
  if (!app.see) return placeholder(w);
  screen("see");
  return h("div", { "data-testid": "workspace" }, section("Explore", h("p", {}, "See: the tree, every value with its state, maturity, range and source, the methods, wires, closures, loops and cases of the open design."), exploreView(app.see, go, { screen, mode: app.mode, SQL: app.SQL, fingerprint: app.design ? app.design.fingerprint : "", identity, groups: app.groups, rolesOf,
    drive: editingDrive(), design: app.design, openDesign: openReleased })));
}

/** S8.15b: a released design (the drive's design/ or design/archive/, or a file) opened in Explore as the open design, the drive kept. */
async function openReleased(name, bytes) {
  const keep = { root: app.root, groups: app.groups, appDrive: app.appDrive };
  app.refused = null;
  openBytes(name, bytes, true);
  if (!app.design) return render();
  Object.assign(app, keep);
  app.design.openedFrom = name;
  render();
  showScreen("explore");
  return undefined;
}

function myWorkWorkspace(w) {
  if (!app.see) return placeholder(w);
  return h("div", { "data-testid": "workspace" }, section("My work", myWorkView({ model: app.see, identity, groups: app.groups, go, screen, drive: editingDrive(), design: app.see })));
}

const editCtx = () => ({ drive: editingDrive(), identity, design: app.see, mode: app.mode, screen, changed: reloadGroups, rebuild: rebuildToday, rerender: app.mode === "app" ? () => { app.rail = "system"; render(); } : null });

/** After a seal (S8.11b): today's design is rebuilt from the drive when the installed app is here; the page says by name that it needs it. */
async function rebuildToday() {
  if (app.mode !== "app") return { ok: false, text: "building today's design needs the installed app (it runs tools/design_build.py): open this drive there and build it, and the release joins today's design for everyone." };
  const path = (app.drivePath || "").trim();
  if (!path) return { ok: false, text: "the drive's folder on this computer is not known: type it above and build today's design." };
  app.refused = null;
  await buildFromDrive(path, true);
  if (app.refused) return { ok: false, text: app.refused.text };
  return { ok: true, text: "The installed app rebuilt today's design from the drive: the release is in it." };
}

function nodeWorkspace(w) {
  if (!app.see) return placeholder(w);
  return h("div", { "data-testid": "workspace" }, section("Node",
    app.node ? [nodeView(app.see, app.node, go), nodeEditView({ ...editCtx(), id: app.node })]
      : banner("info", "No node chosen.", "Find one in Explore, See, or follow a link that ends in #node=<key>. A node that is yours is written from its page: opened with your key, its data brought in, saved as revisions, signed.")));
}

// S8.12b (W10, release_work.js): the Programme workspace
function programmeWorkspace(w) {
  if (!app.see) return placeholder(w);
  return h("div", { "data-testid": "workspace" }, section("Programme", programmeView(editCtx())));
}

// S8.8 (budgets, system.js) and S8.11 (frame, mounts, groups, work.js): the System workspace
function systemWorkspace(w) {
  if (!app.see) return placeholder(w);
  return h("div", { "data-testid": "workspace" },
    section("System", h("p", {}, "Every ADCS budget of a case in one view: mass, power, volume, pointing, loop margins, the flight software's CPU and deadline, and the declared loop. Each line gives its value, its limit, the margin, a verdict in words and where it comes from."),
      budgetView(app.see, { go, screen })),
    section("Groups and frames", h("p", {}, "A group's frame and mounts, a group started, a node given to an engineer, a contract changed, a group sealed: each shows what it changes before it writes, and writes every file or none."),
      systemEditView(editCtx())),
    section("A customer's case", caseIn({ design: app.see, drive: editingDrive(), identity, SQL: app.SQL, changed: reloadGroups })));
}

function designHeader() {
  const d = app.design;
  const num = (testid, v) => h("span", { "data-testid": testid }, String(v));
  return h("div", { "data-testid": "design-header" },
    section("The open design",
      kv([["Design", `${d.id || "design"} (${d.name})`], ["Kind", h("span", { "data-testid": "design-kind" }, d.kind || "—")],
        ...(d.openedFrom ? [["Opened from", h("span", { class: "tn-mono", "data-testid": "design-opened-from" }, d.openedFrom)]] : []),
        ["Fingerprint", h("span", { class: "tn-mono", "data-testid": "fingerprint" }, d.fingerprint)],
        ["Groups", num("count-groups", d.groups.length)], ["Nodes", num("count-nodes", d.nodes)], ["Toolbox", d.toolbox || "—"]]),
      d.refused.length ? banner("warn", "Left out of this design.", `${d.refused.length} release(s) failed their checks and were kept out: ${d.refused.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join("; ")}`) : null,
      h("p", { class: "tn-help" }, d.groups.map((g) => `${g.id} ${g.version || ""} (${g.nodes})`).join(" · "))));
}

function openStrip() {
  const items = [fileButton("Open a design database…", onFile, { accept: ".tndb", testid: "open-file" })];
  if (canFolders) items.push(button("Open a drive folder…", pickDrive, { testid: "open-folder", title: "The shared drive's folder (with groups and cases in it); the newest built design.tndb in it is read" }));
  const strip = [toolbar(...items, spacer(), button(THEMES.find(([k]) => k === theme())[1], nextTheme, { kind: "quiet", testid: "theme", title: "Light, dark, or as this computer's setting; this computer remembers it" }), app.mode === "app" ? button("Quit", async () => { await fetch("/v1/quit", { method: "POST", headers: enc, body: "{}" }).catch(() => {}); fill(main, banner("info", "TRI-NETRA has ended.", "You can close this tab.")); }, { kind: "quiet", testid: "quit", title: "End the application" }) : null)];
  if (app.mode === "app") {
    const drive = field("Build today's design from a drive folder", { testid: "drive-path", mono: true, placeholder: "/path/to/the/shared/drive",
      value: app.drivePath || "", onInput: (v) => { app.drivePath = v; },
      help: "The folder of the shared drive on this computer (the one with groups and cases in it). The application builds today's design from every group's latest sealed release, and opens it." });
    strip.push(h("div", { class: "tn-stack" }, drive.el, button("Build today's design", () => buildFromDrive(drive.value), { kind: "primary", testid: "build-design", disabled: app.building, title: "Build today's design from this drive and open it" })));
  } else if (!canFolders) {
    strip.push(banner("warn", "This browser cannot open folders.", "Open a design.tndb instead, or use Chrome or Edge to open a drive folder."));
  }
  return strip;
}

function render() {
  const parts = [...openStrip()];
  if (app.refused) parts.push(h("div", { "data-testid": "refused" }, banner("error", "Not opened.", app.refused.text)));
  if (app.design) parts.push(designHeader());
  else if (!app.refused) parts.push(banner("info", "Open a design database to begin.", app.mode === "app"
    ? "This application has no design open yet: build today's design from your drive folder, or open a design.tndb."
    : "Open a design database (a .tndb) or the shared drive's folder. Building today's design from a drive needs the installed app."));
  app.search = searchBox({ see: () => app.see, runs: () => app.runs || [], open: openHit });
  app.railEl = h("div", { class: "tn-rail-groups" });
  app.screenEl = h("div", {});
  parts.push(h("nav", { class: "tn-rail", "data-testid": "rail", "aria-label": "Screens" }, app.search.el, app.railEl));
  parts.push(app.screenEl);
  parts.push(h("p", {}, badge(app.mode === "app" ? "installed" : "page", app.mode === "app" ? "ok" : "")));
  fill(main, ...parts);
  screen(app.design ? "shell-open" : "shell-start");          // the rail's own tour, once; the screen drawn next names its own
  drawRail();
  applyHash();
}

// SQLite in WebAssembly, from the bytes inlined in this page (tools/pages.py): no outside hosts
const wasm = Uint8Array.from(atob(document.getElementById("tn-sqlite-wasm").textContent.trim()), (c) => c.charCodeAt(0));
async function profileId() {
  let p = await journal.pref("profile").catch(() => null);
  if (!p) { p = crypto.getRandomValues(new Uint32Array(4)).join("-"); await journal.setPref("profile", p).catch(() => {}); }
  return p;
}
app.ready = (async () => {
  app.SQL = await window.initSqlJs({ wasmBinary: wasm });
  app.profile = await profileId();
  if (await detectApp()) {
    app.mode = "app";
    setInterval(() => fetch("/v1/ping", { method: "POST", headers: enc, body: "{}" }).catch(() => {}), 20000);
    try {
      const f = await appDesignFile();
      if (f) { await openBytes(f.name, f.bytes); await groupsFromApp(); return; }
    } catch (e) { app.refused = { text: `The app's design could not be read (${e.message}).` }; }
  }
  render();
  setStatus(app.mode === "app" ? "Ready · the installed application" : "Ready · as a page");
})();

// for the browser tests (tests/browser/shell.test.mjs) and for anyone automating the page
window.tnShell = { app, identity, ready: app.ready, openBytes, openDrive, buildFromDrive, showScreen, rail: () => RAIL.map(([group, items]) => ({ group, screens: items.map((e) => e.id) })), get mode() { return app.mode; } };
