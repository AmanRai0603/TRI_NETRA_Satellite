// work.js -- TRI-NETRA, writing the drive (docs/S8_INVENTORY.md S8.11a; docs/OPERATING_2_0.md section 11, W1 to W3): the System workspace
// (a group's frame and mounts, a group started, a node given to an engineer) and the Node workspace's writing half (a node edited with
// its checks as you type, saved as a revision in place, signed with your key). The logic is drive_edit.js; the node's fields and
// checks are node_model.js, the same as the earlier Node page; every control is tn_ui.js.
//
//   systemView(ctx)      ctx: { drive, identity, design, screen(name) }  the System workspace
//   nodeEditView(ctx)    ctx: { drive, identity, design, id, screen(name) }  "Write this node", under the node's page
//   closeEditing()       lets go of the node being written (its marker goes), as the page does on leaving it
// Every change shows its impact first and is made whole or not at all; a refusal says by name what stops it.
// S8.13 (docs/OPERATING_2_0.md sections 7 and 8): the node being written also brings data in (data_in_view.js), names its one next step,
// says each check and each test vector in plain words, shows each field's example, and is worked out live inside today's design.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, checks, banner, badge, table, section, toolbar, spacer, kv, impactList, tabs } from "./tn_ui.js";
import { FileRefused } from "./tnfile.js";
import { stepsFor, readDoc, list, setField, setInputs, check, pcodeCheck, fieldShown, tryIt, KIND_LABEL, FIXED, STEPS } from "./node_model.js";
import { plainProblem, vectorWords, nodeNextStep } from "./ease.js";
import { nodeDataIn, liveView } from "./data_in_view.js";
import { CATALOG } from "./node_catalog.js";
import { releasesSection, contractSection, sealSection, contractWaiting, contractBox } from "./seal_work.js";
import { integrationSections } from "./integrate_work.js";
import { issueSection, breakdownSections, releaseSections, baseSection, breakdownAskBox } from "./release_work.js";
import { nodeWaitsBox, downloadBox, unreachableBox, unchangedSection, reReleaseSection } from "./recover_work.js";
import { ownerCheck, frameImpact, applyFrame, startImpact, startGroup, assignImpact, assignNode, writeCheck, openToWrite, signaturesOf, signBlockers, signNode, checkerState, entryOf, CHECKER_ROLE, WRITER_ROLE } from "./drive_edit.js";

const stamp = (t) => (t ? String(t).replace("T", " ").replace(/\.\d+Z$/, "Z") : "—");
const blocked = (items) => items.some((i) => i.level === "block");

/** Why nothing can be written yet: no design, no drive folder with write access, no key. Null when it can. */
function gate(ctx) {
  if (!ctx.design) return banner("info", "Open a design first.", "Writing the drive checks what you write against today's design: open a design database or the shared drive's folder above.");
  if (!ctx.drive) {
    return banner("info", "Writing needs the drive's folder.", ctx.mode === "app"
      ? "Build today's design from your drive folder first (above): the application then writes that folder."
      : "Open the drive's folder (Open a drive folder…) and let the browser change its files when it asks. A design.tndb opened on its own can be read, not written.");
  }
  if (!ctx.identity.who) return banner("info", "Open your key first.", "What you may write is what your key is registered for. Open it under My work, then come back.");
  return null;
}

function refusal(e, testid) {
  const msg = e instanceof FileRefused ? e.message : `${e.message || e}`;
  return h("div", { "data-testid": testid }, banner("error", "Not done.", msg));
}

function parseMounts(text) {
  const mounts = [], problems = [];
  String(text).split("\n").forEach((line, i) => {
    if (!line.trim()) return;
    const p = line.split("|").map((x) => x.trim());
    if (p.length !== 3) { problems.push({ level: "block", text: `Mount line ${i + 1} reads "block | what passes through it | contract version" (three parts, with | between).` }); return; }
    mounts.push({ on_block: p[0], via: p[1], contract_version: p[2] === "" ? 0 : Number(p[2]) });
  });
  return { mounts, problems };
}
const mountsText = (ms) => ms.map((m) => `${m.on_block} | ${m.via} | ${m.contract_version}`).join("\n");

// ------------------------------------------------------------------ System: W1 and W2

const sys = { gid: "", form: null, assign: { node: "", engineer: "" }, start: { id: "", label: "", team: "", parent: "", base: "", mounts: "" }, done: null };

/** The System workspace: a group's frame and mounts (W1), a group started, a node given to an engineer (W2). */
export function systemView(ctx) {
  const box = h("div", { "data-testid": "system-edit" });
  const gone = gate(ctx);
  if (gone) { box.append(gone); return box; }
  ctx.screen("system-edit");
  box.append(h("p", { class: "tn-help" }, "Reading the drive's groups…"));
  ctx.drive.groups().then((groups) => draw(box, ctx, groups), (e) => fill(box, refusal(e, "system-refused")));
  return box;
}

function draw(box, ctx, groups) {
  const who = ctx.identity.who;
  const redraw = () => draw(box, ctx, groups);
  const reload = async (msg) => { sys.done = msg; sys.form = null; groups = await ctx.drive.groups(); if (ctx.changed) await ctx.changed(); redraw(); };
  const mine = groups.filter((g) => ownerCheck(g, who).ok);
  const parts = [];
  if (sys.done) parts.push(h("div", { "data-testid": "system-done" }, banner("ok", "Written.", sys.done)));
  if (!groups.length) { fill(box, banner("warn", "This drive has no groups.", "A drive holds groups/<group>/<group>.group.tndb. Open the shared drive's folder.")); return; }
  if (!mine.length) {
    parts.push(h("div", { "data-testid": "system-notowner" }, banner("warn", `${who.name} sets no group's frame here.`,
      groups.map((g) => ownerCheck(g, who).why).join(" "))));
    parts.push(releasesSection(ctx, groups));            // the seals are everyone's to see (W5)
    parts.push(...integrationSections(ctx, groups, reload));   // the red marks, issues, previews and answers are everyone's (W6, W7, W11)
    parts.push(...breakdownSections(ctx, groups, reload, null));   // the breakdowns asked and made are everyone's to see (W13)
    parts.push(...releaseSections(ctx, groups, reload));      // the integration checks and the released designs (W8; only the system engineer releases)
    parts.push(reReleaseSection(ctx, groups, reload));        // W16: the last good design released again (recover_work.js)
    fill(box, ...parts);
    return;
  }
  if (!mine.some((g) => g.id === sys.gid)) { sys.gid = mine[0].id; sys.form = null; }
  const g = groups.find((x) => x.id === sys.gid);
  const owner = ownerCheck(g, who);
  const pick = choice("The group", mine.map((x) => [x.id, `${x.id}: ${x.label}`]), { value: sys.gid, testid: "sys-group",
    help: "The groups whose frame your key is registered to set (you are their subsystem engineer, or the system engineer).", onChange: (v) => { sys.gid = v; sys.form = null; sys.done = null; redraw(); } });
  parts.push(section("The group", pick.el));
  parts.push(frameSection(ctx, groups, g, owner, reload, redraw));
  parts.push(baseSection(ctx, groups, g, owner, reload));          // W12 (release_work.js)
  parts.push(issueSection(ctx, groups, g, owner, reload));         // W2: the breakdown of the branch, its nodes issued
  parts.push(assignSection(ctx, groups, g, owner, reload, redraw));
  parts.push(contractSection(ctx, groups, g, owner, reload));      // W4 (seal_work.js)
  parts.push(sealSection(ctx, groups, g, owner, reload));          // W5
  parts.push(unchangedSection(ctx, g));                             // W16: each signed node unchanged since its signature, or not
  parts.push(releasesSection(ctx, groups));
  parts.push(...integrationSections(ctx, groups, reload));   // W6, W7, W11 (integrate_work.js)
  const mountOn = (gid, nid) => { Object.assign(sys.start, { parent: gid, mounts: `${nid} | ` }); sys.done = null; redraw(); const el = box.querySelector('[data-testid="start-id"]'); if (el) el.scrollIntoView({ block: "start" }); };
  parts.push(...breakdownSections(ctx, groups, reload, mountOn));   // W13 (release_work.js)
  parts.push(...releaseSections(ctx, groups, reload));             // W8
  parts.push(reReleaseSection(ctx, groups, reload));               // W16
  parts.push(startSection(ctx, groups, owner, reload, redraw));
  fill(box, ...parts);
}

function frameSection(ctx, groups, g, owner, reload, redraw) {
  if (!sys.form || sys.form.gid !== g.id) sys.form = { gid: g.id, frame: { ...g.frame }, mounts: mountsText(g.mounts) };
  const f = sys.form;
  const out = h("div", { "data-testid": "sys-impact" });
  const msg = h("div", {});
  const names = g.keys.map((k) => [k.name, k.name]);
  let go = null;
  const impact = () => {
    const m = parseMounts(f.mounts);
    const items = [...m.problems, ...frameImpact(g, { frame: f.frame, mounts: m.mounts }, groups, ctx.design)];
    fill(out, impactList(items));
    if (go) go.disabled = blocked(items);
    return { items, after: { frame: f.frame, mounts: m.mounts } };
  };
  const parent = choice("Mounts under group", [["", "none"], ...groups.filter((x) => x.id !== g.id).map((x) => [x.id, `${x.id}: ${x.label}`])], { value: f.frame.parent, testid: "sys-parent",
    help: "The group this group hangs under in the tree: where its branch is mounted.", onChange: (v) => { f.frame.parent = v; impact(); } });
  const base = field("Based on", { value: f.frame.base, testid: "sys-base", help: "The design this group's work is based on (a released design's version). Leave empty until there is one.", onInput: (v) => { f.frame.base = v.trim(); impact(); } });
  const eng = choice("Subsystem engineer", names, { value: f.frame.engineer, testid: "sys-engineer",
    help: "Who sets this group's frame and seals its releases: one of the people registered in this group.", onChange: (v) => { f.frame.engineer = v; impact(); } });
  const dep = choice("Deputy", [["", "none"], ...names], { value: f.frame.deputy, testid: "sys-deputy",
    help: "Who may act for the subsystem engineer when they are away: one of the people registered in this group.", onChange: (v) => { f.frame.deputy = v; impact(); } });
  const chk = checks("Checker", [["required", "Its nodes need a checker's signature too"]], { values: f.frame.checker ? ["required"] : [], testid: "sys-checker",
    help: "When it is on, a node of this group waits for a second person, the checker, to sign it after its node engineer.", onChange: (v) => { f.frame.checker = v.includes("required"); impact(); } });
  const ms = field("Mounts", { value: f.mounts, multiline: true, mono: true, rows: 4, testid: "sys-mounts",
    help: "One per line: the block of today's design it mounts on | what passes through that contract, in words | the contract version (a whole number from 1). A block that nodes of this group sit under cannot be taken away.",
    onInput: (v) => { f.mounts = v; impact(); } });
  go = button("Set the frame", async () => {
    const r = impact();
    if (blocked(r.items)) return;
    fill(msg);
    try { await applyFrame(ctx.drive, g.id, r.after, owner.name); await reload(`${g.id}'s frame is set: groups/${g.id}/${g.id}.group.tndb has a new revision.`); }
    catch (e) { fill(msg, refusal(e, "sys-refused")); }
  }, { kind: "primary", testid: "sys-apply", title: "Write the frame to the group file, or nothing" });
  impact();
  return section(`The frame of ${g.id}`, h("p", { class: "tn-help" }, `${g.label}. What this changes is shown below before anything is written; a line marked "Stops it" must be put right first.`),
    h("div", { class: "tn-stack" }, parent.el, base.el, eng.el, dep.el, chk.el, ms.el), h("h3", {}, "What it changes"), out, toolbar(go), msg);
}

function assignSection(ctx, groups, g, owner, reload) {
  const a = sys.assign;
  if (!g.nodes.some((n) => n.id === a.node)) { a.node = g.nodes[0] ? g.nodes[0].id : ""; }
  const engineers = g.keys.filter((k) => [WRITER_ROLE, CHECKER_ROLE].includes(k.role));
  if (!engineers.some((k) => k.name === a.engineer)) a.engineer = engineers[0] ? engineers[0].name : "";
  const out = h("div", { "data-testid": "assign-impact" });
  const msg = h("div", {});
  let go = null;
  const impact = async () => {
    const signed = await signedCount(ctx.drive, g.id, a.node);
    const items = assignImpact(g, a.node, a.engineer, signed);
    fill(out, impactList(items));
    if (go) go.disabled = blocked(items);
    return items;
  };
  const node = choice("The node", g.nodes.map((n) => [n.id, `${n.id}: ${n.label}${g.assigned.get(n.id) ? ` (${g.assigned.get(n.id)})` : ""}`]), { value: a.node, testid: "assign-node",
    help: "A node of this group. Whoever it is given to is the one person who writes it; the one it had is told so below.", onChange: (v) => { a.node = v; impact(); } });
  const who = choice("The node engineer", engineers.map((k) => [k.name, `${k.name} (${k.role})`]), { value: a.engineer, testid: "assign-engineer",
    help: "A person registered in this group as a node engineer: the registry is what the signatures are later checked against.", onChange: (v) => { a.engineer = v; impact(); } });
  go = button("Give the node", async () => {
    const items = await impact();
    if (blocked(items)) return;
    fill(msg);
    try { await assignNode(ctx.drive, g.id, a.node, a.engineer, owner.name); await reload(`${a.node} is ${a.engineer}'s: the group file and the node file both say so.`); }
    catch (e) { fill(msg, refusal(e, "assign-refused")); }
  }, { kind: "primary", testid: "assign-apply", title: "Write who writes this node in the group file and the node file, or neither" });
  impact();
  return section("Give a node to an engineer", h("p", { class: "tn-help" }, "Each node has one writer. Giving it writes the group file and the node file together, or neither."),
    g.nodes.length ? h("div", { class: "tn-stack" }, node.el, who.el) : banner("info", "", `${g.id} has no nodes yet.`), h("h3", {}, "What it changes"), out, toolbar(go), msg);
}

async function signedCount(drive, gid, nid) {
  if (!nid) return 0;
  try {
    const s = await drive.openNode(gid, nid, "reading", { readOnly: true });
    try { return s.query("SELECT count(*) FROM key_signature")[0][0]; } finally { await s.close(); }
  } catch (e) { return 0; }
}

function startSection(ctx, groups, owner, reload) {
  const s = sys.start, who = ctx.identity.who;
  if (!s.parent) s.parent = groups[0].id;
  const out = h("div", { "data-testid": "start-impact" });
  const msg = h("div", {});
  let go = null;
  const spec = () => { const m = parseMounts(s.mounts); return { id: s.id.trim(), label: s.label.trim(), leadTeam: s.team.trim(), parent: s.parent, base: s.base.trim(), mounts: m.mounts, problems: m.problems }; };
  const impact = () => {
    const sp = spec();
    const items = [...sp.problems, ...startImpact(sp, who, groups, ctx.design)];
    fill(out, impactList(items));
    if (go) go.disabled = blocked(items);
    return { items, sp };
  };
  const id = field("The new group's id", { value: s.id, testid: "start-id", mono: true, help: "Lower-case letters, digits and _, starting with a letter: fdir, power_2. It names the folder groups/<id> and the file in it, and it cannot change later.", onInput: (v) => { s.id = v; impact(); } });
  const label = field("Its name", { value: s.label, testid: "start-label", help: "What people call it, in words: Flight software and OBC.", onInput: (v) => { s.label = v; impact(); } });
  const team = field("Its team", { value: s.team, testid: "start-team", help: "The team that leads it (optional): gnc, avionics.", onInput: (v) => { s.team = v; impact(); } });
  const parent = choice("Mounts under group", groups.map((x) => [x.id, `${x.id}: ${x.label}`]), { value: s.parent, testid: "start-parent",
    help: "The group this new group hangs under in the tree.", onChange: (v) => { s.parent = v; impact(); } });
  const base = field("Based on", { value: s.base, testid: "start-base", help: "The design its work is based on (a released design's version). Leave empty until there is one.", onInput: (v) => { s.base = v; impact(); } });
  const ms = field("Its mount", { value: s.mounts, multiline: true, mono: true, rows: 3, testid: "start-mounts",
    help: "One per line: the block of today's design it mounts on | what passes through that contract, in words | the contract version (a whole number from 1). A group starts with its mount.", onInput: (v) => { s.mounts = v; impact(); } });
  go = button("Start group", async () => {
    const r = impact();
    if (blocked(r.items)) return;
    fill(msg);
    try {
      await startGroup(ctx.drive, who, r.sp);
      Object.assign(s, { id: "", label: "", team: "", base: "", mounts: "" });
      await reload(`${r.sp.id} is started: groups/${r.sp.id}/ holds its group file, nodes/ and releases/; ${who.name} is its subsystem engineer.`);
    } catch (e) { fill(msg, refusal(e, "start-refused")); }
  }, { kind: "primary", testid: "start-apply", title: "Write the new group's folder and file, or nothing" });
  impact();
  return section("Start a group", h("p", { class: "tn-help" }, `A new group is written in the drive's layout with you, ${who.name}, as its subsystem engineer. Its mount comes first.`),
    h("div", { class: "tn-stack" }, id.el, label.el, team.el, parent.el, base.el, ms.el), h("h3", {}, "What it changes"), out, toolbar(go), msg);
}

// ------------------------------------------------------------------ Node: W3

const LIVE_KEYS = ["value.number", "code.pseudocode", "code.function", "output.symbol", "output.unit"];   // what the health map reads of a node
let ed = null;       // the node being written: { id, gid, session, g, doc, tab, ... }

/** Lets go of the node being written: its marker goes and the next writer may have it. */
export async function closeEditing() {
  const e = ed;
  ed = null;
  if (e && e.session) await e.session.close().catch(() => {});
}

const nodesCtx = (design) => {
  const nodes = new Map();
  for (const n of design.nodes.values()) {
    const spec = CATALOG.rows[n.id];
    nodes.set(n.id, { label: n.label, group: n.group, layer: n.layer, kind: n.kind, quantity: spec ? spec[2] : null, unit: spec ? spec[3] : null });
  }
  return { nodes };
};

/** "Write this node": the node's own page edited in place. Shown under the read-only page of the Node workspace. */
export function nodeEditView(ctx) {
  const box = h("div", { "data-testid": "node-edit" });
  const gone = gate(ctx);
  if (gone) { box.append(section("Write this node", gone)); return box; }
  const n = ctx.design.nodes.get(ctx.id);
  if (!n) return box;
  if (ed && ed.id !== ctx.id) closeEditing();
  ctx.screen("node-edit");
  box.append(h("p", { class: "tn-help" }, "Reading the group file…"));
  ctx.drive.groups().then((groups) => {
    const g = groups.find((x) => x.id === n.group);
    if (!g) { fill(box, section("Write this node", banner("warn", `${n.group} has no group file on this drive.`, "A node is written by the engineer its group file names."))); return; }
    drawNode(box, ctx, n, g);
  }, (e) => fill(box, refusal(e, "node-edit-refused")));
  return box;
}

function drawNode(box, ctx, n, g) {
  const who = ctx.identity.who;
  const nodeAuthor = n.body && n.body.node ? n.body.node.author : null;
  const can = writeCheck(g, n.id, nodeAuthor, who);
  const parts = [];
  if (ed && ed.id === n.id && ed.session) { fill(box, section("Write this node", ...editor(box, ctx, n, g))); return; }
  if (ed && ed.id === n.id && ed.held) parts.push(h("div", { "data-testid": "node-held" }, banner("warn", "Someone else is writing this node.", ed.held)));
  if (ed && ed.id === n.id && ed.refused) parts.push(h("div", { "data-testid": "node-edit-refused" }, banner("error", "Not opened.", ed.refused)));
  parts.push(nodeWaitsBox(ctx, g, n.id));                    // W14: what it waits for from the developer
  if (!can.ok) {
    parts.push(h("div", { "data-testid": "node-notyours" }, banner("warn", `${n.id} is not yours to write.`, can.why)));
  } else {
    parts.push(contractWaiting(ctx, g, n.id));
    parts.push(can.deputy
      ? h("p", { class: "tn-help", "data-testid": "node-deputy" }, `${can.writer} writes ${n.id}, and is away: ${can.name}, ${can.writer}'s deputy in ${g.id}, writes and signs it for them, as ${can.role} (W16). Writing it takes the file for you alone until you close it.`)
      : h("p", { class: "tn-help" }, `${n.id} is yours: ${can.name} is its node engineer in ${g.id}. Writing it takes the file for you alone (a marker beside it says so to everyone else) until you close it.`));
    parts.push(toolbar(button("Write this node", async () => {
      const path = `groups/${g.id}/nodes`, name = `${n.id}.node.tndb`;
      try {
        const s = await ctx.drive.openNode(g.id, n.id, can.name);
        if (s.readOnly) {
          const m = await ctx.drive.holder(path, name);
          const why = m ? `${m.who} has ${n.id} open for editing since ${stamp(m.since)} (last seen ${stamp(m.beat)}). One person writes a node at a time: nothing was changed, and you can look.` : `${n.id} is ${s.readOnlyWhy}.`;
          await s.close();
          ed = { id: n.id, held: why };
        } else ed = { id: n.id, gid: g.id, session: s, g, who: can.name, tab: 0, refused: null, statement: "the day's work" };
      } catch (e) { ed = { id: n.id, refused: e.message || String(e) }; }
      drawNode(box, ctx, n, g);
    }, { kind: "primary", testid: "node-edit-open", title: "Open this node for writing: you alone write it until you close it" })));
  }
  fill(box, section("Write this node", ...parts));
}

function editor(box, ctx, n, g) {
  const e = ed, s = e.session, who = ctx.identity.who;
  ctx.screen("data-in");                                   // its guide and its tour: writing the node, bringing its data in
  const nctx = nodesCtx(ctx.design);
  const live = { next: h("div", { "data-testid": "node-next" }), tried: h("div", { "data-testid": "node-tryit" }), problems: h("div", { "data-testid": "node-problems" }), status: h("div", { "data-testid": "node-status" }), sig: h("div", { "data-testid": "node-signatures" }), revs: h("div", { "data-testid": "node-revisions" }), msg: h("div", {}) };
  let save, sign, undo, redo;
  const cbox = contractBox(s, ctx, g, n, e.who, () => drawNode(box, ctx, n, g));
  const doc = () => readDoc(s);
  let painted = 0;                                         // the newest refresh paints; an older one that finishes later does not
  const refreshLive = async () => {
    const mine = ++painted;
    e.doc = doc();
    const problems = check(e.doc, nctx);
    const bad = problems.filter((p) => p.level === "!");
    fill(live.problems, bad.length ? h("p", { "data-testid": "node-bad-count" }, `${bad.length} check(s) to fix before it can be signed:`) : badge("every check passes", "ok"),
      h("ul", { class: "tn-problems" }, problems.map((p) => h("li", { "data-check": `${p.code} ${p.step}` }, badge(p.level === "!" ? "fix" : "note", p.level === "!" ? "error" : "warn"), ` ${plainProblem(p, STEPS)}`))));
    const unit = ((CATALOG.units.find((u) => u[0] === e.doc.content["output.unit"]) || [])[1] || "").replace(/\./g, " ");
    const t = e.doc.kind === "computed" && e.doc.fixtures.length && e.doc.content["code.pseudocode"] ? tryIt(e.doc) : null;
    fill(live.tried, t && t.runs.length ? h("ul", { class: "tn-problems" }, t.runs.map((r) => h("li", {}, badge(r.pass ? "agrees" : "differs", r.pass ? "ok" : "error"), " ", vectorWords(r, unit)))) : null);
    if (dataIn && dataIn.refresh) dataIn.refresh();
    liveBox.update(Object.fromEntries(LIVE_KEYS.filter((k) => e.doc.content[k] !== undefined).map((k) => [k, e.doc.content[k]])), e.doc.inputs);
    fill(live.status, s.dirty ? `${s.pending.length} change(s) not saved yet, kept in this browser until they are` : s.lastSaved ? `Saved at ${stamp(s.lastSaved.at)} as revision ${s.lastSaved.n}, read back and checked` : "Nothing changed yet");
    const sigs = await signaturesOf(s, g);
    if (mine !== painted) return;                            // a change was made meanwhile: its own refresh paints, not this older one
    const savedRev = e.doc.revisions.length ? e.doc.revisions[e.doc.revisions.length - 1].n : 0;
    const held = sigs.filter((x) => x.ok && x.signer === e.who);
    fill(live.next, h("p", {}, h("b", {}, "Next step: "), h("span", { "data-testid": "node-next-step" }, nodeNextStep({ bad: bad.length, dirty: s.dirty, saved: savedRev, signedAt: held.length ? held[held.length - 1].revision : null }))));
    const deputyOf = (name) => { const k = g.keys.find((x) => x.name === name); return k && k.deputyOf ? ` (deputy of ${k.deputyOf})` : ""; };
    fill(live.sig, table([{ key: "n", label: "#" }, { label: "Signed by", render: (r) => `${r.signer}${deputyOf(r.signer)}` }, { key: "role", label: "As" }, { label: "When", render: (r) => stamp(r.at) }, { key: "statement", label: "What" },
      { label: "Holds", render: (r) => (r.ok ? badge("holds", "ok") : badge(r.problem, "error")) }], sigs, { testid: "node-signature-table", empty: "Nobody has signed this node yet." }),
    (() => { const c = checkerState(g, sigs); return c.asked ? banner(c.done ? "ok" : "info", c.done ? "Checked." : "Waiting for a checker.", c.done ? `A checker has signed ${n.id}.` : `${g.id} asks for a checker: ${n.id} waits for the checker's signature too.`) : null; })());
    fill(live.revs, table([{ key: "n", label: "#" }, { label: "When", render: (r) => stamp(r.at) }, { key: "by", label: "By" }, { key: "summary", label: "What" }], [...e.doc.revisions].reverse().slice(0, 8), { testid: "node-revision-table", empty: "No revision yet." }));
    if (save) { save.disabled = s.readOnly || !s.dirty; undo.disabled = !s.undoStack.length; redo.disabled = !s.redoStack.length; sign.disabled = signBlockers(s, g, who, nctx).length > 0; }
  };
  const onSet = async (fd, val) => {
    fill(live.msg);
    try {
      await s.change(fd.label.toLowerCase(), (db) => (fd.type === "inputs" ? setInputs(db, val) : setField(db, fd.key, val, e.who)));
      await refreshLive();
    } catch (err) { fill(live.msg, refusal(err, "node-edit-refused")); }
  };
  e.doc = doc();
  const liveBox = liveView({ design: ctx.design, nodeId: n.id });
  let dataIn = null;                                       // "Bring data in", made below; told when a field of the node changes
  const kind = e.doc.kind;
  const steps = stepsFor(kind).filter((st) => st.fields.some((f) => fieldShown(f, kind, e.doc.node)));
  const stepTabs = tabs(steps.map((st) => [st.title, () => h("div", { class: "tn-stack" }, st.fields.filter((f) => fieldShown(f, kind, e.doc.node)).map((f) => fieldEditor(e, f, s.readOnly || (FIXED.has(kind) && st.id === "identity"), onSet)))]), { testid: "node-steps" });
  if (steps[e.tab]) stepTabs.show(Math.min(e.tab, steps.length - 1));
  for (const [i, b] of [...stepTabs.el.querySelectorAll(".tn-tab")].entries()) b.addEventListener("click", () => { e.tab = i; });
  const act = async (fn, okText) => {
    fill(live.msg);
    try { await fn(); if (ctx.changed) await ctx.changed(); if (okText) fill(live.msg, h("div", { "data-testid": "node-done" }, banner("ok", "Done.", okText))); await refreshLive(); }
    catch (err) { fill(live.msg, refusal(err, "node-edit-refused")); const away = await unreachableBox(ctx, err); if (away) live.msg.append(away); await refreshLive(); }
  };
  undo = button("Undo", () => act(async () => { await s.undo(); e.doc = doc(); stepTabs.show(stepTabs.current); }), { testid: "node-undo", title: "Take back your last change" });
  redo = button("Redo", () => act(async () => { await s.redo(); e.doc = doc(); stepTabs.show(stepTabs.current); }), { testid: "node-redo", title: "Put back what you took back" });
  save = button("Save a revision", () => act(() => s.save(), "Saved in place as a new revision, read back and checked. Nothing else was touched."), { kind: "primary", testid: "node-save", title: "Write the node's file as a new revision; if it changed on disk meanwhile, nothing is overwritten" });
  const statement = field("What you sign", { value: e.statement, testid: "node-sign-statement", help: "A sentence that goes into the signature beside your name: what you stand behind, for example the day's work.", onInput: (v) => { e.statement = v; } });
  sign = button("Sign the day's work", () => act(async () => { await signNode(ctx.drive, s, g, who, e.statement, nctx); }, "Signed with your key: the signature is in the node's file, and checks against the registry."), { kind: "primary", testid: "node-sign", title: "Sign what is saved, with your key, when its checks pass" });
  const close = button("Close the node", async () => { await closeEditing(); drawNode(box, ctx, n, g); }, { testid: "node-close", title: "Let go of the node: the next person may write it" });
  refreshLive();
  const again = () => drawNode(box, ctx, n, g);
  dataIn = nodeDataIn({ doc, who: e.who, readOnly: s.readOnly, design: ctx.design, nodeId: n.id,
    change: async (summary, fn) => {
      try { await s.change(summary, fn); e.taken = summary; } catch (err) { e.taken = null; e.takeRefused = err.message || String(err); }
      again();
    } });
  const taken = e.taken ? h("div", { "data-testid": "di-done" }, banner("ok", "Taken.", `${e.taken}: one change, kept in this browser until you save a revision; Undo takes it back.`))
    : e.takeRefused ? refusal(new Error(e.takeRefused), "di-refused") : null;
  e.taken = null; e.takeRefused = null;
  const recovery = !s.recovery ? null : h("div", { "data-testid": "node-recovery" }, s.recovery.stale
    ? banner("warn", "Unsaved work from before, made on an older version.", `Changes from ${stamp(s.recovery.at)} were made before ${n.id} changed on the drive, so they are not put back over it.`,
      button("Keep them as a copy", async () => { await act(async () => { await s.restoreAsCopy(); }, "Kept as a copy beside the node's file; the node itself is untouched."); again(); }, { testid: "node-recovery-copy", title: "Write the unsaved work as a copy beside the node's file" }),
      button("Let them go", async () => { await s.discardRecovery(); again(); }, { kind: "quiet", testid: "node-recovery-discard", title: "Forget the unsaved work" }))
    : banner("warn", "Unsaved work from before.", `Changes from ${stamp(s.recovery.at)} were kept in this browser and never saved.`,
      button("Restore them", async () => { await act(async () => { await s.restore(); }); again(); }, { kind: "primary", testid: "node-recovery-restore", title: "Put the unsaved changes back into the node" }),
      button("Let them go", async () => { await s.discardRecovery(); again(); }, { kind: "quiet", testid: "node-recovery-discard", title: "Forget the unsaved work" })));
  return [
    h("p", { class: "tn-help" }, `You are writing ${n.id} as ${e.who}. Every change is checked as you type, kept at once in this browser, and written only when you save a revision.`),
    kv([["Node", n.id], ["Kind", KIND_LABEL[kind] || "not chosen yet"], ["Group", g.id]]),
    s.notes.length ? banner("info", "", s.notes.join(" ")) : null,
    recovery,
    toolbar(undo, redo, spacer(), save), live.next, live.status, live.msg, taken,
    section("Checks", live.problems, live.tried),
    stepTabs.el,
    section("Bring data in", dataIn),
    section("Live in today's design", liveBox.el),
    section("Contract changes", cbox.el),
    section("Break it down", breakdownAskBox(s, n, e.who, () => drawNode(box, ctx, n, g))),
    section("Save by downloading", downloadBox(s, n.id, g.id)),
    section("Sign", statement.el, toolbar(sign), live.sig),
    section("Revisions", live.revs),
    toolbar(close),
  ];
}

function fieldEditor(e, fd, ro, onSet) {
  const d = e.doc, v = d.content[fd.key] ?? "";
  const tid = `f-${fd.key}`;
  const more = `${fd.ask}${fd.why ? ` ${fd.why}` : ""}`;
  const set = (val) => onSet(fd, val);
  switch (fd.type) {
    case "choice": return choice(fd.label, [["", "—"], ...fd.choices.map((x) => [x, x])], { value: v, testid: tid, help: `${more}${fd.example ? ` For example: ${fd.example}.` : ""}`, onChange: set, disabled: ro }).el;
    case "multi": return checks(fd.label, fd.choices.map((x) => [x, x]), { values: list(d, fd.key), testid: tid, help: more, onChange: (vals) => set(JSON.stringify(vals)), disabled: ro }).el;
    case "list": return field(fd.label, { value: list(d, fd.key).join("\n"), multiline: true, readOnly: ro, testid: tid, placeholder: fd.example || "", help: `${more} One per line.`, onChange: (val) => set(JSON.stringify(val.split("\n").map((l) => l.trim()).filter(Boolean))) }).el;
    case "pairs": {
      const keys = fd.pair;
      return field(fd.label, { value: list(d, fd.key).map((o) => keys.map((kk) => o[kk] ?? "").join(" | ")).join("\n"), multiline: true, readOnly: ro, testid: tid,
        placeholder: fd.example || "", help: `${more} One per line: ${keys.join(" | ")}.`, onChange: (val) => set(JSON.stringify(val.split("\n").filter((l) => l.trim()).map((l) => Object.fromEntries(keys.map((kk, i) => [kk, (l.split("|")[i] || "").trim()]))))) }).el;
    }
    case "inputs": return field(fd.label, { value: d.inputs.map((i) => [i.name, i.from_node, i.quantity || ""].join(" | ")).join("\n"), multiline: true, readOnly: ro, testid: "f-inputs", mono: true, placeholder: "n_turns | gm_0 | Ratio",
      help: `${more} One per line: binding | node id | quantity.`,
      onChange: (val) => set(val.split("\n").filter((l) => l.trim()).map((l) => { const [name, from_node, quantity] = l.split("|").map((p) => (p || "").trim()); return { name, from_node, quantity: quantity || (CATALOG.rows[from_node] || [])[2] || null, unit: null }; })) }).el;
    case "fixtures": case "results": case "pictures":
      return banner("info", fd.label, `Brought in under Bring data in, below: ${fd.type === "fixtures" ? "a worked example's numbers or your own results, pasted or dropped as a CSV" : fd.type === "results" ? "your own results, pasted or dropped as a CSV" : "a PDF, a picture or a datasheet dropped beside the node"}. ${fd.type === "fixtures" ? `It holds ${d.fixtures.length} test vector(s).` : fd.type === "pictures" ? `It keeps ${d.attachments.length} file(s).` : ""}`);
    case "code": {
      const liveBox = h("div", { "data-testid": "pcode-problems" });
      const show = (text) => {
        const p = pcodeCheck(text, d.content["output.symbol"], d.inputs);
        fill(liveBox, p.problems.length ? h("ul", { class: "tn-problems" }, p.problems.map((x) => h("li", {}, badge("fix", "error"), " ", x))) : badge("the language's checker finds nothing", "ok"));
      };
      const x = field(fd.label, { value: v, multiline: true, mono: true, readOnly: ro, testid: tid, rows: 10, placeholder: fd.example || "", help: more, onInput: show, onChange: set });
      show(v);
      return h("div", { class: "tn-stack" }, x.el, liveBox);
    }
    default: {
      const x = field(fd.label, { value: v, multiline: fd.type === "long", readOnly: ro, testid: tid, mono: fd.type === "number", placeholder: fd.example || "", help: `${more}${fd.example ? ` For example: ${fd.example}.` : ""}`, onChange: set });
      if (fd.type === "number") x.input.setAttribute("inputmode", "decimal");
      return x.el;
    }
  }
}
