// release_work.js -- the screens of the release stage (docs/S8_INVENTORY.md S8.12b; docs/OPERATING_2_0.md section 11, W2, W8, W9, W10, W12, W13),
// shown inside the System workspace (design/js/work.js), the Programme workspace (design/js/shell_app.js) and My work (design/js/mywork.js).
// The logic is release_edit.js; every control is tn_ui.js.
//
//   issueSection(ctx, groups, g, owner, reload)          System: the owner issues nodes into its group (W2, the breakdown of a branch)
//   breakdownSections(ctx, groups, reload, onMount)      System: the breakdowns asked, a node broken down, whether its children reproduce it (W13)
//   releaseSections(ctx, groups, reload)                 System: the integration checks, the design released, every released design (W8)
//   baseSection(ctx, groups, g, owner, reload)           System: what moved under a group since its base, and its base updated (W12)
//   breakdownAskBox(session, n, who, redraw)             Node: the node engineer asks for the node to be broken down (W13)
//   programmeView(ctx)                                   Programme: the decisions, a decision made or taken back (W10)
//   myRequestsSection / myValveSection / myReviewSection / myDecisionsSection (ctx)   My work: the requests, the valve, the review (W9), decisions due
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, checks, banner, badge, table, section, toolbar, impactList } from "./tn_ui.js";
import { FileRefused } from "./tnfile.js";
import { entryOf, ownerCheck } from "./drive_edit.js";
import { look, bodyText, releasesOf, versionKey, sealState } from "./seal_edit.js";
import {
  parseSheet, issueImpact, issueNodes, breakdownRequests, askBreakdown, breakdownsAsked, breakdownImpact, breakDown, breakdownsOf,
  proposeDesignVersion, releaserIn, releasedDesigns, latestReleased, integrationChecks, releaseImpact, releaseDesign, reviewOf,
  baseChanges, updateBase, DECISION_KINDS, decisionsOf, decideImpact, decide, PROGRAMME, PROGRAMME_ROLE, TARGETS,
} from "./release_edit.js";
import { programmeSections } from "./recover_work.js";

const stamp = (t) => (t ? String(t).replace("T", " ").replace(/\.\d+Z$/, "Z") : "—");
const blocked = (items) => items.some((i) => i.level === "block");
const refusal = (e, testid) => h("div", { "data-testid": testid }, banner("error", "Not done.", e instanceof FileRefused ? e.message : `${e.message || e}`));
const reading = () => h("p", { class: "tn-help" }, "Reading the drive…");
const boxOf = ({ testid }, ...kids) => h("div", { "data-testid": testid }, ...kids);   // a box the tours (design/manual/tours.toml) point at
const SHEET_HELP = "One node a line: id | label | under | answer | node engineer | method. The first four are needed: its id, its name in words, the node or mounted block it sits under, the name of what it answers. The node engineer is someone registered in the group (optional); the method is a formula (optional), such as mag_ok = a * x^2 + b.";

const st = {
  issue: { sheet: "" }, issued: null,
  brk: { node: "", sheet: "" }, broken: null,
  rel: { version: "", changed: "", fails: "", targets: ["posix"] }, released: null,
  based: null,
  dec: { kind: "", what: "", because: "", withdraws: "" }, decided: null,
};

// ------------------------------------------------------------------ System: W2, nodes issued into a group

/** The owner of a group issues node files into it: the sheet, what it does, every file or none. */
export function issueSection(ctx, groups, g, owner, reload) {
  const who = ctx.identity.who;
  const out = h("div", { "data-testid": "issue-nodes-impact" });
  const msg = h("div", {});
  let go = null;
  const impact = () => {
    const p = parseSheet(st.issue.sheet);
    const items = [...p.problems, ...issueImpact(g, p.rows, groups, ctx.design, who)];
    fill(out, impactList(items));
    if (go) go.disabled = blocked(items);
    return { items, rows: p.rows };
  };
  const sheet = field("The nodes to issue", { value: st.issue.sheet, multiline: true, mono: true, rows: 4, testid: "issue-sheet", help: SHEET_HELP, onInput: (v) => { st.issue.sheet = v; impact(); } });
  go = button("Issue the nodes", async () => {
    const r = impact();
    if (blocked(r.items)) return;
    fill(msg);
    try {
      await issueNodes(ctx.drive, g.id, r.rows, who);
      st.issued = `${r.rows.map((x) => x.id).join(", ")} ${r.rows.length > 1 ? "are" : "is"} issued into ${g.id}: groups/${g.id}/nodes/ holds ${r.rows.length > 1 ? "their files" : "its file"}, and the group file names ${r.rows.length > 1 ? "them" : "it"}.`;
      st.issue.sheet = "";
      await reload(st.issued);
    } catch (e) { fill(msg, refusal(e, "issue-nodes-refused")); }
  }, { kind: "primary", testid: "issue-nodes-apply", title: "Write the node files and the group file, every one or none" });
  impact();
  return section("Issue nodes", h("p", { class: "tn-help" }, `The breakdown of ${g.id}'s branch: each node is issued as its own file, open, under the node or mounted block it belongs to, and given to its node engineer. Each joins today's design with ${g.id}'s next release.`),
    st.issued ? h("div", { "data-testid": "issue-nodes-done" }, banner("ok", "Issued.", st.issued)) : null,
    h("div", { class: "tn-stack" }, sheet.el), h("h3", {}, "What it does, and what stops it"), out, toolbar(go), msg);
}

// ------------------------------------------------------------------ System: W13, a node broken down further

/** The breakdowns asked on the drive, and, for an owner, a node broken down into children; whether they reproduce it. onMount(gid, nid) starts a group mounted on the node. */
export function breakdownSections(ctx, groups, reload, onMount) {
  const who = ctx.identity.who;
  const mine = groups.filter((g) => ownerCheck(g, who).ok);
  const askedBox = h("div", { "data-testid": "breakdown-requests" }, reading());
  const formBox = h("div", {});
  const tableBox = h("div", { "data-testid": "breakdown-table" }, reading());
  (async () => {
    const asked = await breakdownsAsked(ctx.drive, groups);
    const rows = asked.map((r, i) => ({ ...r, i }));
    fill(askedBox, table([
      { label: "Node", render: (r) => `${r.node} (${r.group})` }, { label: "Asked by", render: (r) => `${r.by}, ${stamp(r.at)}` }, { label: "Why", key: "body" },
      { label: "State", render: (r) => badge(r.mounted.length ? `${r.state}; mounted: ${r.mounted.join(", ")}` : r.state, r.state === "asked" && !r.mounted.length ? "warn" : "ok") },
      { label: "", render: (r) => (mine.some((g) => g.id === r.group) && r.state === "asked" && !r.mounted.length
        ? button("Mount a new group on it", () => onMount(r.group, r.node), { kind: "quiet", testid: `breakdown-mount-${r.i}`, title: `Start a new group whose mount is ${r.node}: the other answer to the request` }) : null) },
    ], rows, { empty: "No node has been asked to be broken down." }));
    const done = [];
    for (const g of groups) for (const b of await breakdownsOf(ctx.drive, g)) done.push({ group: g.id, ...b });
    fill(tableBox, table([
      { label: "Node", render: (r) => `${r.node} (${r.group})` }, { label: "Its children", render: (r) => r.children.join(", ") },
      { label: "Its cases", render: (r) => badge(r.result.verdict, r.result.verdict === "reproduces" ? "ok" : "error") },
      { label: "What was found", render: (r) => h("ul", { class: "tn-problems" }, r.result.lines.map((l) => h("li", {}, l))) },
    ], done, { empty: "No node of this drive is broken down." }));
    if (mine.length) await drawBreakdown(formBox, ctx, groups, mine, asked, reload);
  })().catch((e) => fill(askedBox, refusal(e, "breakdown-refused")));
  return [
    section("Breakdowns asked", h("p", { class: "tn-help" }, "A node engineer asks for a node to be broken down further. Its subsystem engineer answers: breaks it down into children here, or mounts a new group on it (the group's mount is the node)."), askedBox),
    mine.length ? section("Break a node down", h("p", { class: "tn-help" }, "The node's behaviour becomes its children: each is issued as its own node under it; its method is kept as its estimate. Its cases are run against the children (beside the estimate), and the release of the design checks they reproduce them."), formBox) : null,
    section("Broken-down nodes", h("p", { class: "tn-help" }, "Each node broken down on this drive, its children, and whether they reproduce its cases, case by case."), tableBox),
  ].filter(Boolean);
}

async function drawBreakdown(box, ctx, groups, mine, asked, reload) {
  const who = ctx.identity.who;
  const f = st.brk;
  const nodes = mine.flatMap((g) => g.nodes.filter((n) => n.state !== "archived").map((n) => ({ g, n })));
  const askedFirst = [...nodes.filter((x) => asked.some((a) => a.node === x.n.id)), ...nodes.filter((x) => !asked.some((a) => a.node === x.n.id))];
  if (!askedFirst.some((x) => x.n.id === f.node)) f.node = (askedFirst[0] || { n: { id: "" } }).n.id;
  const out = h("div", { "data-testid": "breakdown-impact" });
  const msg = h("div", {});
  let go = null, node = null;
  const cur = () => askedFirst.find((x) => x.n.id === f.node);
  const readNode = async () => {
    const c = cur();
    if (!c) { node = null; return; }
    const l = await look(ctx.drive, `groups/${c.g.id}/nodes`, `${c.n.id}.node.tndb`);
    if (!l) { node = null; return; }
    try { node = { id: c.n.id, body: JSON.parse(bodyText(l.db)) }; } finally { l.close(); }
  };
  const impact = () => {
    const c = cur();
    const p = parseSheet(f.sheet);
    const items = c ? [...p.problems, ...breakdownImpact(c.g, node, p.rows, groups, ctx.design, who)] : [{ level: "block", text: "Choose the node to break down." }];
    fill(out, impactList(items));
    if (go) go.disabled = blocked(items);
    return { items, rows: p.rows };
  };
  const pick = choice("The node", askedFirst.map((x) => [x.n.id, `${x.n.id} (${x.g.id})${asked.some((a) => a.node === x.n.id) ? ": asked" : ""}`]), { value: f.node, testid: "breakdown-node",
    help: "A node of a group whose subsystem engineer you are; those asked come first.", onChange: async (v) => { f.node = v; await readNode(); impact(); } });
  const sheet = field("Its children", { value: f.sheet, multiline: true, mono: true, rows: 4, testid: "breakdown-sheet", help: `${SHEET_HELP} Each sits under the node broken down; one of them answers what it answers.`, onInput: (v) => { f.sheet = v; impact(); } });
  go = button("Break it down", async () => {
    const r = impact();
    if (blocked(r.items)) return;
    fill(msg);
    const c = cur();
    try {
      await breakDown(ctx.drive, c.g.id, c.n.id, r.rows, who);
      st.broken = `${c.n.id} is broken down into ${r.rows.map((x) => x.id).join(", ")}: its file, theirs and ${c.g.id}'s group file are written; its method is kept as its estimate.`;
      st.brk = { node: "", sheet: "" };
      await reload(st.broken);
    } catch (e) { fill(msg, refusal(e, "breakdown-apply-refused")); }
  }, { kind: "primary", testid: "breakdown-apply", title: "Write the node, its children and the group file, every one or none" });
  await readNode();
  fill(box, st.broken ? h("div", { "data-testid": "breakdown-done" }, banner("ok", "Broken down.", st.broken)) : null,
    h("div", { class: "tn-stack" }, pick.el, sheet.el), h("h3", {}, "What it does, and what stops it"), out, toolbar(go), msg);
  impact();
}

/** Node: the node engineer asks for this node to be broken down; the request is saved in the node file at once. */
export function breakdownAskBox(session, n, who, redraw) {
  const list = (() => { try { return breakdownRequests(session); } catch (e) { return []; } })();
  const msg = h("div", {});
  const body = field("Why, and into what", { multiline: true, rows: 2, testid: "breakdown-ask-body", help: `What ${n.id} should be broken into, and why one node is not enough: its subsystem engineer reads it, and answers by breaking it down or mounting a new group on it.` });
  const ask = button("Ask for it to be broken down", async () => {
    fill(msg);
    try { await askBreakdown(session, body.value, who); redraw(); } catch (e) { fill(msg, refusal(e, "breakdown-ask-refused")); }
  }, { testid: "breakdown-ask", title: "Write the request into the node file, saved at once" });
  return h("div", {},
    list.length ? h("div", { "data-testid": "breakdown-asked" }, table([{ label: "Asked", render: (r) => `${r.by}, ${stamp(r.at)}` }, { label: "Why", key: "body" }, { label: "State", render: (r) => badge(r.state, r.state === "asked" ? "warn" : "ok") }], list)) : null,
    h("div", { class: "tn-stack" }, body.el), toolbar(ask), msg);
}

// ------------------------------------------------------------------ System: W8, the design released

const releasedColumns = () => [
  { label: "Design", render: (r) => `${r.version}${r.current ? " (the one released last)" : r.folder === "design/archive" ? " (archived)" : ""}${r.againFrom ? `, released again from design ${r.againFrom}` : ""}` },
  { label: "File", render: (r) => h("span", { class: "tn-mono" }, r.file) },
  { label: "Released", render: (r) => `${r.by || "—"}, ${stamp(r.at)}` },
  { label: "Signature", render: (r) => badge(r.verdict, r.ok ? "ok" : "error") },
  { label: "Groups", render: (r) => Object.entries(r.groups).map(([g, v]) => `${g} ${v}`).join(", ") },
  { label: "Flight images", render: (r) => (r.images.length ? r.images.map((x) => x.split("/").pop()).join(", ") : "none") },
];

/** The integration checks on today's design, releasing it (the system engineer, in the installed app), and every released design. */
export function releaseSections(ctx, groups, reload) {
  const checksBox = boxOf({ testid: "release-checks" }, reading());
  const formBox = h("div", {});
  const listBox = h("div", {}, reading());
  (async () => {
    const [checks_, released] = [await integrationChecks(ctx.drive, ctx.design, groups), await releasedDesigns(ctx.drive, groups)];
    fill(checksBox, table([
      { label: "Check", key: "check" }, { label: "Verdict", render: (r) => badge(r.ok ? "passes" : "refused", r.ok ? "ok" : "error") },
      { label: "What it found", render: (r) => h("ul", { class: "tn-problems" }, r.lines.map((l) => h("li", {}, l))) },
    ], checks_));
    fill(listBox, table(releasedColumns(), released, { testid: "released-table", empty: "No design is released on this drive yet." }));
    drawRelease(formBox, ctx, groups, checks_, released, reload);
  })().catch((e) => fill(checksBox, refusal(e, "release-checks-refused")));
  return [
    section("The integration checks", h("p", { class: "tn-help" }, "Each check of the release on today's design, with what it found. One that is refused refuses the release whole, by name; nothing is tuned to pass."), checksBox),
    section("Release the design", h("p", { class: "tn-help" }, "A design reviewer releases today's design: a signed file with its integration record, the flight images built from it, the release before it archived, NOTES.md and readable/. Every file or none."), formBox),
    section("Released designs", h("p", { class: "tn-help" }, "Every design released on this drive, its signature checked now, the groups' releases it holds, and its flight images."), listBox),
  ];
}

function drawRelease(box, ctx, groups, checks_, released, reload) {
  const who = ctx.identity.who;
  const f = st.rel;
  if (!f.version) f.version = proposeDesignVersion(released, new Date());
  const out = h("div", { "data-testid": "release-impact" });
  const msg = h("div", {});
  let go = null;
  const impact = () => { const items = releaseImpact(checks_, groups, who, f, released, ctx.mode); fill(out, impactList(items)); if (go) go.disabled = blocked(items); return items; };
  const version = field("Version", { value: f.version, testid: "release-version", mono: true, help: "year.month.sequence, after every design released on this drive: proposed, and yours to change.", onInput: (v) => { f.version = v.trim(); impact(); } });
  const changed = field("What changed", { value: f.changed, multiline: true, rows: 2, testid: "release-changed", help: "In words, for everyone: it goes with the release and into NOTES.md.", onInput: (v) => { f.changed = v; impact(); } });
  const fails = field("What still fails", { value: f.fails, multiline: true, rows: 2, testid: "release-fails", help: "What is still red, with its issues, or that nothing is: everyone reads it with the release.", onInput: (v) => { f.fails = v; impact(); } });
  const targets = checks("Flight images", TARGETS.map((t) => [t, t]), { values: f.targets, testid: "release-targets", help: "The targets the flight build makes an image for, from the released design, into design/flight/.", onChange: (v) => { f.targets = v; impact(); } });
  go = button("Release the design", async () => {
    if (blocked(impact())) return;
    fill(msg, h("p", { class: "tn-help" }, "Releasing: building and checking the flight images…"));
    go.disabled = true;
    try {
      const r = await releaseDesign({ drive: ctx.drive, design: ctx.design, groups, who, mode: ctx.mode, base: "" }, f);
      st.released = `${r.file} is written, signed with your key, with ${r.images} flight image(s) in design/flight/; design/design.tnrel is the same; NOTES.md and readable/ say so.`;
      st.rel = { version: "", changed: "", fails: "", targets: ["posix"] };
      await reload(st.released);
    } catch (e) { fill(msg, refusal(e, "release-refused")); go.disabled = false; }
  }, { kind: "primary", testid: "release-apply", title: "Write the released design and its flight images, every file or none" });
  fill(box, st.released ? h("div", { "data-testid": "release-done" }, banner("ok", "Released.", st.released)) : null,
    h("div", { class: "tn-stack" }, version.el, changed.el, fails.el, targets.el), h("h3", {}, "What it does, and what stops it"), out, toolbar(go), msg);
  impact();
}

// ------------------------------------------------------------------ System: W12, a group's base moves

/** What changed under the group since the design it is based on, and its base updated to the design released last. */
export function baseSection(ctx, groups, g, owner, reload) {
  const box = boxOf({ testid: "base-changes" }, reading());
  const msg = h("div", {});
  const done = st.based ? h("div", { "data-testid": "base-done" }, banner("ok", "Updated.", st.based)) : null;
  (async () => {
    const released = await releasedDesigns(ctx.drive, groups);
    const last = latestReleased(released);
    const change = await baseChanges(ctx.drive, g, released);
    if (!change) { fill(box, banner("ok", last ? `${g.id} is based on the design released last, ${last.version}.` : "No design is released on this drive yet.", last ? "Nothing moved under it since." : "A group's base is a released design (W8).")); return; }
    const go = button(`Update the base to ${change.to}`, async () => {
      fill(msg);
      try { const s = await updateBase(ctx.drive, g.id, change, ctx.identity.who); st.based = `${g.id}'s base: ${s}.`; await reload(st.based); }
      catch (e) { fill(msg, refusal(e, "base-refused")); }
    }, { kind: "primary", testid: "base-apply", title: "Write the new base to the group file, one revision" });
    go.disabled = !owner.ok;
    fill(box, banner("warn", `${g.id} is based on ${change.from || "nothing released"}; the design released last is ${change.to}.`, `What moved, from ${change.from || "nothing"} to ${change.to}:`),
      h("ul", { class: "tn-problems" },
        change.mount.map((m) => h("li", {}, `its mount: ${m}`)),
        change.inputs.map((x) => h("li", {}, `${x.node} reads ${x.reads}: ${x.was} before, ${x.now} now; its node engineer checks it`)),
        !change.mount.length && !change.inputs.length ? h("li", {}, "no value a node of this group reads changed in meaning") : null),
      toolbar(go));
  })().catch((e) => fill(box, refusal(e, "base-read-refused")));
  return section("Its base", h("p", { class: "tn-help" }, "The released design a group's work is based on. When a new design is released, its subsystem engineer sees what moved under the group and updates its base: the inputs that changed in meaning are named for their node engineers."), done, box, msg);
}

// ------------------------------------------------------------------ Programme: W10

/** The Programme workspace: the decisions on the released designs, one made or taken back, sealed in the programme's branch. */
export function programmeView(ctx) {
  const box = h("div", { "data-testid": "programme" });
  if (!ctx.drive || !ctx.identity.who) {
    fill(box, banner("info", "The programme's decisions need the drive and your key.", "They are read from groups/programme: open the drive's folder (or build today's design from it in the installed app), and your key in My work."));
    return box;
  }
  ctx.screen("programme");
  fill(box, reading());
  drawProgramme(box, ctx).catch((e) => fill(box, refusal(e, "programme-refused")));
  return box;
}

async function drawProgramme(box, ctx) {
  const who = ctx.identity.who;
  const groups = await ctx.drive.groups();
  const [released, decisions] = [await releasedDesigns(ctx.drive, groups), await decisionsOf(ctx.drive, groups)];
  const rel = latestReleased(released);
  const state = groups.some((g) => g.id === PROGRAMME) ? await sealState(ctx.drive, PROGRAMME, groups) : null;
  const f = st.dec;
  const tbl = table([
    { label: "Decision", key: "id", mono: true }, { label: "Kind", key: "kind" }, { label: "What", key: "what" }, { label: "Because", key: "because" },
    { label: "On design", key: "on" }, { label: "By", key: "by" }, { label: "Sealed in", key: "release" },
    { label: "State", render: (r) => badge(r.inForce ? "in force" : r.takenBackBy ? `taken back by ${r.takenBackBy}` : `takes back ${r.withdraws}`, r.inForce ? "ok" : "") },
  ], decisions, { testid: "decision-table", empty: "The programme has decided nothing on this drive yet." });
  const out = h("div", { "data-testid": "decide-impact" });
  const msg = h("div", {});
  let go = null;
  const impact = () => { const items = decideImpact(groups, who, f, decisions, rel, state); fill(out, impactList(items)); if (go) go.disabled = blocked(items); return items; };
  const kind = choice("Kind", [["", "(choose)"], ...DECISION_KINDS.map((k) => [k, k])], { value: f.kind, testid: "decide-kind", help: "A gate passed or not, a risk accepted, a case or KPI changed, a margin policy, a new case taken on; or a decision taken back.", onChange: (v) => { f.kind = v; impact(); } });
  const what = field("What is decided", { value: f.what, multiline: true, rows: 2, testid: "decide-what", help: "In words, for everyone it concerns. Taking a decision back names it below instead.", onInput: (v) => { f.what = v; impact(); } });
  const withdraws = choice("Takes back", [["", "(none)"], ...decisions.filter((d) => d.inForce).map((d) => [d.id, `${d.id}: ${d.what}`])], { value: f.withdraws, testid: "decide-withdraws", help: "With the kind take back: the decision in force it takes back. Nothing is deleted: the later decision names it.", onChange: (v) => { f.withdraws = v; impact(); } });
  const because = field("Because", { value: f.because, multiline: true, rows: 2, testid: "decide-because", help: "Why: read with the decision, and the design it was made on.", onInput: (v) => { f.because = v; impact(); } });
  go = button("Sign and seal the decision", async () => {
    if (blocked(impact())) return;
    fill(msg);
    try {
      const r = await decide(ctx.drive, who, f, rel);
      st.decided = `${r.id} is written, signed with your key, and sealed in ${PROGRAMME} ${r.version}: on design ${rel.version}.`;
      st.dec = { kind: "", what: "", because: "", withdraws: "" };
      if (ctx.changed) await ctx.changed(true);
      await drawProgramme(box, ctx);
    } catch (e) { fill(msg, refusal(e, "decide-refused")); }
  }, { kind: "primary", testid: "decide-apply", title: "Write the decision, signed, and seal the programme's branch with it, or nothing" });
  const more = await programmeSections(ctx, groups, released, decisions);    // mission health per case and customer, gates, risks, the organisation
  fill(box,
    section("Programme", h("p", {}, "The programme's decisions on the released designs: gates, risks, cases and KPIs, margin policy, new cases. Each is a node of the programme's branch, signed by the programme manager and sealed; taking one back is a later decision that names it."),
      rel ? kv_(`The design released last: ${rel.version} (${rel.verdict}).`) : banner("info", "No design is released on this drive yet.", "A decision is made on a released design (W8).")),
    section("Decisions", st.decided ? h("div", { "data-testid": "decide-done" }, banner("ok", "Decided.", st.decided)) : null, tbl),
    section("Decide", h("div", { class: "tn-stack" }, kind.el, what.el, withdraws.el, because.el), h("h3", {}, "What it does, and what stops it"), out, toolbar(go), msg),
    ...more);
  impact();
}
const kv_ = (t) => h("p", { class: "tn-help" }, t);

// ------------------------------------------------------------------ My work: requests, the valve, the review (W9), decisions due

function needsDrive(ctx, testid, title, what) {
  if (ctx.drive && ctx.identity.who) return null;
  return h("div", { "data-testid": testid }, section(title, banner("info", `${title}: needs the drive's folder.`, `${what} Open the drive's folder (or build today's design from it in the installed app).`)));
}
function later(ctx, { testid }, title, what, draw) {
  const gone = needsDrive(ctx, testid, title, what);
  if (gone) return gone;
  const box = h("div", { "data-testid": testid }, section(title, reading()));
  (async () => { const groups = await ctx.drive.groups(); fill(box, section(title, ...(await draw(groups)))); })().catch((e) => fill(box, section(title, refusal(e, `${testid}-refused`))));
  return box;
}
const named = (g, who) => { const e = entryOf(g, who); return e ? e.name : null; };

/** My work: the breakdowns asked of a group you answer for, or by you (contract requests: recover_work.js myContractsSection). */
export function myRequestsSection(ctx) {
  return later(ctx, { testid: "mywork-requests" }, "Requests", "They are read from the node files of the drive.", async (groups) => {
    const who = ctx.identity.who;
    const asked = (await breakdownsAsked(ctx.drive, groups)).filter((r) => {
      const g = groups.find((x) => x.id === r.group);
      return (ownerCheck(g, who).ok && r.state === "asked" && !r.mounted.length) || r.by === named(g, who);
    });
    return [h("p", { class: "tn-help" }, "A node asked to be broken down, in a group you answer for (answer it in System, Break a node down) or asked by you. Contract changes addressed to you are gathered above (Contract requests)."),
      table([{ label: "Node", render: (r) => `${r.node} (${r.group})` }, { label: "Asked by", render: (r) => `${r.by}, ${stamp(r.at)}` }, { label: "Why", key: "body" },
        { label: "State", render: (r) => (r.mounted.length ? `mounted: ${r.mounted.join(", ")}` : r.state) }], asked, { empty: "No breakdown asked waits for you." })];
  });
}

/** My work, the system engineer: the group releases sealed since the design released last, waiting at the main valve. */
export function myValveSection(ctx) {
  return later(ctx, { testid: "mywork-valve" }, "Releases waiting at your valve", "They are read from the groups' releases/ and design/.", async (groups) => {
    const who = ctx.identity.who;
    const all = await releasedDesigns(ctx.drive, groups);
    if (!releaserIn(all.reviewers, who)) return [h("p", { class: "tn-help" }, "Only a design reviewer takes the groups' releases into a released design: your key is not a design reviewer on the programme file's reviewers list.")];
    const rel = latestReleased(all);
    const lines = [];
    for (const g of groups) {
      const inRel = rel ? rel.groups[g.id] : null;
      for (const r of await releasesOf(ctx.drive, g.id)) {
        if (inRel && !newer(r.version, inRel)) continue;
        lines.push(`${g.id} ${r.version} is sealed and not in a released design yet${rel ? ` (design ${rel.version} holds ${inRel ? `${g.id} ${inRel}` : `no release of ${g.id}`})` : ""}`);
      }
    }
    return [h("p", { class: "tn-help" }, "Each group release sealed after the design released last: it joins the next release of the design when it passes the integration checks (System, Release the design)."),
      lines.length ? h("ul", { class: "tn-problems" }, lines.map((l) => h("li", {}, l))) : banner("ok", "Nothing waits at your valve.", rel ? `Design ${rel.version} holds every release sealed.` : "No group release is sealed.")];
  });
}
const newer = (a, b) => { const x = versionKey(a), y = versionKey(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

/** My work (W9): what each of your levels looks at in the design released last. */
export function myReviewSection(ctx) {
  return later(ctx, { testid: "mywork-review" }, "The released design, reviewed", "It is read from the drive's design/ and your groups' node files.", async (groups) => {
    const who = ctx.identity.who;
    const rel = latestReleased(await releasedDesigns(ctx.drive, groups));
    if (!rel) return [banner("info", "No design is released on this drive yet.", "Each level reviews a release once the system engineer releases the design (W8).")];
    const myNodes = [];
    for (const g of groups) {
      const me = named(g, who);
      if (!me) continue;
      for (const n of g.nodes.filter((x) => x.state !== "archived" && g.assigned.get(x.id) === me)) {
        const l = await look(ctx.drive, `groups/${g.id}/nodes`, `${n.id}.node.tndb`);
        if (!l) continue;
        try { myNodes.push({ group: g.id, id: n.id, body: JSON.parse(bodyText(l.db)) }); } finally { l.close(); }
      }
    }
    const rows = reviewOf(rel, groups, who, ctx.design, myNodes);
    return [h("p", { class: "tn-help" }, `Design ${rel.version}, as each of your roles looks at it: the node engineer whether each node holds as written, the subsystem engineer whether the group holds and its base, the system engineer the integration record and the flight images.`),
      table([{ label: "As", key: "level" }, { label: "What", key: "what" }, { label: "What it says", key: "says" }], rows, { testid: "review-table", empty: "None of your roles has anything in this release to look at." })];
  });
}

/** My work, the programme manager: the released designs without a decision of the programme. */
export function myDecisionsSection(ctx) {
  return later(ctx, { testid: "mywork-decisions" }, "Decisions due", "They are read from the drive's design/ and groups/programme.", async (groups) => {
    const who = ctx.identity.who;
    const pg = groups.find((g) => g.id === PROGRAMME);
    const e = pg && entryOf(pg, who);
    if (!e || e.role !== PROGRAMME_ROLE) return [h("p", { class: "tn-help" }, "Only the programme manager decides: your key is not registered in the programme's group as the programme manager.")];
    const rel = latestReleased(await releasedDesigns(ctx.drive, groups));
    if (!rel) return [banner("ok", "No decision is due.", "No design is released on this drive yet.")];
    const decisions = await decisionsOf(ctx.drive, groups);
    if (decisions.some((d) => d.on === rel.version)) return [banner("ok", "No decision is due.", `The programme has decided on design ${rel.version}.`)];
    return [banner("warn", `Decide on design ${rel.version}.`, "It is released and the programme has not decided on it yet: a gate, a risk, a case or KPI, a margin policy (Programme).")];
  });
}
