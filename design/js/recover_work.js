// recover_work.js -- the screens of what a person asks of others and of what goes wrong (docs/S8_INVENTORY.md S8.15b; docs/OPERATING_2_0.md
// section 4, My work and Programme; section 11, W14 and W16). The logic is recover_edit.js and release_edit.js; every control is tn_ui.js.
//
//   myContractsSection(ctx)            My work: the contract requests addressed to you (to acknowledge, to answer, asked by you)
//   myDeveloperSection(ctx)            My work, Requests: a request for the developer, with its example (W14); every one on the drive
//   nodeWaitsBox(ctx, g, nid)          Node: what the node waits for from the developer (W14)
//   downloadBox(session, nid, gid)     Node: the node saved by downloading, named, and where it goes (W16)
//   unreachableBox(ctx, e)             Node: a save that failed because the drive cannot be reached, said by name with what to do (W16)
//   unchangedSection(ctx, g)           System: each signed node unchanged since its last signature, or changed since (W16)
//   reReleaseSection(ctx, groups, reload)  System: a released design is wrong, the last good one released again (W16)
//   programmeSections(ctx, groups, released, decisions)  Programme: mission health per case and customer, gates, risks, the organisation
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, checks, banner, badge, table, section, toolbar, impactList, download } from "./tn_ui.js";
import { FileRefused } from "./tnfile.js";
import { ownerCheck, OWNER_ROLES } from "./drive_edit.js";
import { healthOf } from "./see.js";
import { releasedDesigns, latestReleased, archivedGood, reReleaseImpact, reReleaseDesign, proposeDesignVersion, TARGETS } from "./release_edit.js";
import { DEV_KINDS, nodesWritten, developerImpact, askDeveloper, developerRequests, contractWork, unchangedSince, unchangedWords, reachable, unreachableWords, downloadBytes } from "./recover_edit.js";

const stamp = (t) => (t ? String(t).replace("T", " ").replace(/\.\d+Z$/, "Z") : "—");
const blocked = (items) => items.some((i) => i.level === "block");
const refusal = (e, testid) => h("div", { "data-testid": testid }, banner("error", "Not done.", e instanceof FileRefused ? e.message : `${e.message || e}`));
const reading = () => h("p", { class: "tn-help" }, "Reading the drive…");
const st = { dev: { node: "", kind: "", what: "", example: "" }, asked: null, again: { from: "", version: "", why: "", targets: ["posix"] }, released: null };

const boxOf = ({ testid }, ...kids) => h("div", { "data-testid": testid }, ...kids);   // a box the tours (design/manual/tours.toml) point at
function later(ctx, { testid }, title, what, draw) {
  if (!ctx.drive || !ctx.identity.who) return h("div", { "data-testid": testid }, section(title, banner("info", `${title}: needs the drive's folder.`, `${what} Open the drive's folder (or build today's design from it in the installed app).`)));
  const box = h("div", { "data-testid": testid }, section(title, reading()));
  const redraw = async () => { const groups = await ctx.drive.groups(); fill(box, section(title, ...(await draw(groups, redraw)))); };
  redraw().catch((e) => fill(box, section(title, refusal(e, `${testid}-refused`))));
  return box;
}

// ------------------------------------------------------------------ My work: the contract requests addressed to you

const KIND_WORDS = { acknowledge: "to acknowledge", answer: "to answer", asked: "asked by you" };

/** My work: every contract request addressed to this key, read from the node files of the drive. */
export function myContractsSection(ctx) {
  return later(ctx, { testid: "mywork-contracts" }, "Contract requests", "They are read from the node files of the drive.", async (groups) => {
    const rows = await contractWork(ctx.drive, groups, ctx.identity.who);
    return [h("p", { class: "tn-help" }, "A contract a node you write reads has changed (acknowledge it on that node's page); a node engineer asks a change of a contract your group owns (answer it in System, Change a contract); a change you asked, and where it stands."),
      table([{ label: "", render: (r) => badge(KIND_WORDS[r.kind], r.kind === "asked" ? "" : "warn") },
        { label: "Contract", render: (r) => `${r.about}${r.output ? `.${r.output}` : ""}${r.version ? ` (version ${r.version})` : ""}` },
        { label: "In", render: (r) => button(r.node, () => ctx.go(r.node), { kind: "quiet", title: `Open ${r.node}` }) },
        { label: "From", render: (r) => `${r.by}, ${stamp(r.at)}` }, { label: "What it says", key: "body" }, { label: "Next step", key: "next" }],
      rows, { empty: "No contract request is addressed to you." })];
  });
}

// ------------------------------------------------------------------ My work, Requests: W14, a request for the developer

/** My work: a request for the developer, with its example, written into the node it holds up; and every request on the drive. */
export function myDeveloperSection(ctx) {
  return later(ctx, { testid: "mywork-developer" }, "Requests for the developer", "They are read from the node files of the drive.", async (groups, redraw) => {
    const who = ctx.identity.who;
    const mine = nodesWritten(groups, who);
    const all = await developerRequests(ctx.drive, groups);
    const f = st.dev;
    if (f.node && !mine.some((x) => `${x.group}/${x.node}` === f.node)) f.node = "";
    const out = h("div", { "data-testid": "dev-impact" });
    const msg = h("div", {});
    let go = null;
    const impact = () => { const items = developerImpact(groups, who, f); fill(out, impactList(items)); if (go) go.disabled = blocked(items); return items; };
    const node = choice("The node it holds up", [["", "(choose)"], ...mine.map((x) => [`${x.group}/${x.node}`, `${x.node} (${x.group})`])], { value: f.node, testid: "dev-node",
      help: "One of the nodes you write: the request is written into it, and its page says what it waits for.", onChange: (v) => { f.node = v; impact(); } });
    const kind = choice("What the code needs", [["", "(choose)"], ...DEV_KINDS.map((k) => [k, k])], { value: f.kind, testid: "dev-kind",
      help: "A toolbox function, a port type, a picture or a check, a flight target or a rig channel; or a fault in the application, the engine's core, a translator, the flight software's runtime or the rigs.", onChange: (v) => { f.kind = v; impact(); } });
    const what = field("What is needed", { value: f.what, multiline: true, rows: 2, testid: "dev-what", help: "In words: what the developer builds.", onInput: (v) => { f.what = v; impact(); } });
    const example = field("Its example", { value: f.example, multiline: true, rows: 3, mono: true, testid: "dev-example",
      help: "The numbers that go in and what should come out, or the steps that show the fault. A request without its example is not written.", onInput: (v) => { f.example = v; impact(); } });
    go = button("Write the request", async () => {
      if (blocked(impact())) return;
      fill(msg);
      try {
        await askDeveloper(ctx.drive, groups, who, f);
        st.asked = `The request is written into ${f.node.split("/")[1]}'s file: the developer builds it in an application release (W15); until then ${f.node.split("/")[1]} says what it waits for.`;
        st.dev = { node: "", kind: "", what: "", example: "" };
        await redraw();
      } catch (e) { fill(msg, refusal(e, "dev-refused")); }
    }, { kind: "primary", testid: "dev-apply", title: "Write the request into the node it holds up, one revision" });
    const done = st.asked ? h("div", { "data-testid": "dev-done" }, banner("ok", "Written.", st.asked)) : null;
    st.asked = null;
    const tbl = table([{ label: "Node", render: (r) => button(`${r.node} (${r.group})`, () => ctx.go(r.node), { kind: "quiet", title: `Open ${r.node}` }) }, { label: "Needs", key: "kind" },
      { label: "What", key: "what" }, { label: "Its example", render: (r) => h("pre", { class: "tn-mono" }, r.example) }, { label: "Asked by", render: (r) => `${r.by}, ${stamp(r.at)}` }, { label: "State", key: "state" }],
    all, { testid: "dev-table", empty: "No request for the developer is on this drive." });
    const parts = [h("p", { class: "tn-help" }, "Something the code must do that it cannot yet (W14): you write the request here, with its example; the developer builds it in an application release (W15). Until then the node stays open, or keeps its estimate, and says what it waits for."), done];
    if (mine.length) parts.push(h("div", { class: "tn-stack" }, node.el, kind.el, what.el, example.el), h("h3", {}, "What it does, and what stops it"), out, toolbar(go), msg);
    else parts.push(h("p", { class: "tn-help", "data-testid": "dev-none" }, `${who.name} writes no node on this drive: a request for the developer is written by the engineer of the node it holds up.`));
    parts.push(h("h3", {}, "Every request for the developer"), tbl);
    if (mine.length) impact();
    return parts;
  });
}

/** Node: what the node waits for from the developer, or nothing. */
export function nodeWaitsBox(ctx, g, nid) {
  const box = h("div", { "data-testid": "node-waits" });
  if (!ctx.drive) return box;
  developerRequests(ctx.drive, [{ ...g, nodes: g.nodes.filter((n) => n.id === nid) }]).then((rs) => {
    const open = rs.filter((r) => r.state === "asked");
    if (open.length) fill(box, banner("warn", `${nid} waits for the developer.`, open.map((r) => `${r.kind}: ${r.what} (asked by ${r.by}, ${stamp(r.at)}; its example: ${r.example.split("\n")[0]}). Until an application release builds it (W15), ${nid} stays open or keeps its estimate.`).join(" ")));
  }, () => {});
  return box;
}

// ------------------------------------------------------------------ Node: W16, saved by downloading; the drive cannot be reached

/** The node as it is now saved by downloading: a file in the engineer's Downloads, named; and where it goes. */
export function downloadBox(session, nid, gid) {
  const msg = h("div", {});
  const go = button("Save by downloading", () => {
    try {
      const bytes = downloadBytes(session);
      const name = `${nid}.node.tndb`;
      download(name, bytes, "application/vnd.sqlite3");
      fill(msg, h("div", { "data-testid": "node-downloaded" }, banner("info", `Saved by downloading: ${name}.`,
        `It is in your Downloads folder, named ${name}, and not on the drive. Put it in its place on the drive, groups/${gid}/nodes/${name}, replacing the one there, when the drive is back; until then the subsystem engineer sees ${nid} as unchanged since its last signature.`)));
    } catch (e) { fill(msg, refusal(e, "node-download-refused")); }
  }, { testid: "node-download", title: "Download the node as it is now, with your unsaved changes, as one file" });
  return h("div", {}, h("p", { class: "tn-help" }, "When the drive cannot be written, the node can be saved by downloading: one file, with your changes as a revision, to put in its place on the drive later."), toolbar(go), msg);
}

/** What a failed save says: when the drive cannot be reached, by name with what to do; otherwise the refusal as it is. */
export async function unreachableBox(ctx, e) {
  if (!ctx.drive || await reachable(ctx.drive)) return null;
  return h("div", { "data-testid": "node-drive-unreachable" }, banner("error", "The drive cannot be reached.", unreachableWords(ctx.drive, e)));
}

// ------------------------------------------------------------------ System: W16, unchanged since its last signature

/** System: the group's signed nodes, each unchanged since its last signature or changed since. */
export function unchangedSection(ctx, g) {
  const box = boxOf({ testid: "sys-unchanged" }, reading());
  unchangedSince(ctx.drive, g).then((rows) => fill(box,
    table([{ label: "Node", key: "node" }, { label: "Node engineer", render: (r) => r.writer || "—" }, { label: "", render: (r) => badge(r.unchanged ? "unchanged since signed" : "changed since signed", r.unchanged ? "warn" : "") },
      { label: "What it says", render: (r) => unchangedWords(r) }], rows, { empty: `No node of ${g.id} is signed yet.` })), (e) => fill(box, refusal(e, "sys-unchanged-refused")));
  return section("Since each signature", h("p", { class: "tn-help" }, "Each signed node of the group: unchanged since its last signature, or changed since. A node you expected to move that reads unchanged may have been saved by downloading: its file is in its engineer's Downloads folder, named, until it is put in its place."), box);
}

// ------------------------------------------------------------------ System: W16, a released design released again

/** System: the system engineer releases the last good design again, from design/archive/, under a new version, saying why. */
export function reReleaseSection(ctx, groups, reload) {
  const box = h("div", { "data-testid": "rerelease" }, reading());
  (async () => {
    const released = await releasedDesigns(ctx.drive, groups);
    const good = archivedGood(released);
    const f = st.again;
    if (!f.version) f.version = proposeDesignVersion(released, new Date());
    if (!good.some((r) => r.version === f.from)) f.from = good.length ? good[0].version : "";
    const out = h("div", { "data-testid": "rerelease-impact" });
    const msg = h("div", {});
    let go = null;
    const impact = () => { const items = reReleaseImpact(groups, ctx.identity.who, f, released, ctx.mode); fill(out, impactList(items)); if (go) go.disabled = blocked(items); return items; };
    const from = choice("The design released again", [["", "(choose)"], ...good.map((r) => [r.version, `${r.version} (${r.verdict}, released ${stamp(r.at)})`])], { value: f.from, testid: "rerelease-from",
      help: "An earlier released design, from design/archive/, whose signature holds: the last good one.", onChange: (v) => { f.from = v; impact(); } });
    const version = field("Its new version", { value: f.version, testid: "rerelease-version", mono: true, help: "year.month.sequence, after every design released on this drive: a release is never replaced.", onInput: (v) => { f.version = v.trim(); impact(); } });
    const why = field("Why", { value: f.why, multiline: true, rows: 2, testid: "rerelease-why", help: "What is wrong with the design released last, and why this one is the last good one: NOTES.md says it to everyone.", onInput: (v) => { f.why = v; impact(); } });
    const targets = checks("Flight images", TARGETS.map((t) => [t, t]), { values: f.targets, testid: "rerelease-targets", help: "The targets the flight build makes an image for, from the design released again.", onChange: (v) => { f.targets = v; impact(); } });
    go = button("Release it again", async () => {
      if (blocked(impact())) return;
      fill(msg, h("p", { class: "tn-help" }, "Releasing again: building and checking the flight images…"));
      go.disabled = true;
      try {
        const r = await reReleaseDesign({ drive: ctx.drive, groups, who: ctx.identity.who, mode: ctx.mode, base: "" }, f);
        st.released = `Design ${r.from} is released again as ${r.version}: ${r.file}, signed with your key, with ${r.images} flight image(s); the design released last is in design/archive/; NOTES.md says why.`;
        st.again = { from: "", version: "", why: "", targets: ["posix"] };
        await reload(st.released);
      } catch (e) { fill(msg, refusal(e, "rerelease-refused")); go.disabled = false; }
    }, { kind: "primary", testid: "rerelease-apply", title: "Write the design released again and its flight images, every file or none" });
    const done = st.released ? h("div", { "data-testid": "rerelease-done" }, banner("ok", "Released again.", st.released)) : null;
    st.released = null;
    fill(box, done, good.length ? null : banner("info", "No earlier released design is in design/archive/.", "A design released again is one released before: there is none to choose yet."),
      h("div", { class: "tn-stack" }, from.el, version.el, why.el, targets.el), h("h3", {}, "What it does, and what stops it"), out, toolbar(go), msg);
    impact();
  })().catch((e) => fill(box, refusal(e, "rerelease-read-refused")));
  return section("Release a good design again", h("p", { class: "tn-help" }, "A released design is wrong (W16): every earlier one is in design/archive/. The system engineer releases the last good one again under a new version, with its flight images, and the notes say why."), box);
}

// ------------------------------------------------------------------ Programme: mission health, customers, gates, risks, the organisation

/** The order lifecycle and the review gates (docs/OPERATING_2_0.md section 4, the Programme workspace). */
export const LIFECYCLE = ["enquiry", "quote", "PO", "built", "calibrated", "OILS", "HILS", "certificate", "delivery"];
const absent = (testid, what, why) => h("p", { "data-testid": testid, class: "tn-help" }, badge("absent", "warn"), ` ${what}: ${why}`);
const content = (n, sec) => ((n.body && n.body.content) || []).filter((c) => c[0] === sec);
const meta = (rows, key) => { const r = (rows || []).find((x) => x.section === "meta" && x.key === key); return r ? String(r.value ?? "") : ""; };

/** Programme: what the design and the drive hold at the programme level, read, never invented; what they do not hold yet, named. */
export async function programmeSections(ctx, groups, released, decisions) {
  const m = ctx.design;
  const rel = latestReleased(released);
  const cases = m ? [...m.cases.keys()].filter((c) => c !== "case_template") : [];
  // mission health per case: today's design (the released one is named beside it)
  const rows = [];
  for (const c of cases) {
    const got = healthOf(m, c);
    if (got.error) { rows.push({ case: c, kpi: "—", answer: "refused", verdict: got.error, by: "—", margin: "—" }); continue; }
    for (const cl of got.result.closures) rows.push({ case: c, kpi: cl.kpi || cl.id, answer: cl.answer, verdict: cl.verdict || "—", by: cl.by === "evidence" ? "by evidence" : "by analysis", margin: cl.range || cl.why || "—" });
    if (!got.result.closures.length) rows.push({ case: c, kpi: "—", answer: "none", verdict: "no KPI is closed in this case", by: "—", margin: "—" });
  }
  const health = boxOf({ testid: "programme-health" },
    h("p", {}, `Today's design: ${cases.length} case(s). ${rel ? `The design released last is ${rel.version} (${rel.verdict}); the health here is worked out on today's design, which holds it and what came in since.` : "No design is released on this drive yet."}`),
    table([{ label: "Case", key: "case", mono: true }, { label: "KPI", key: "kpi" }, { label: "Closes", render: (r) => badge(r.answer, r.answer === "pass" ? "ok" : r.answer === "fail" || r.answer === "refused" ? "error" : "warn") },
      { label: "Verdict", key: "verdict" }, { label: "How", key: "by" }, { label: "Margin, or why", key: "margin" }], rows, { empty: "Today's design holds no case." }),
    absent("programme-cost", "Cost and price against target", "the design holds no cost or price target (no node or case line names one)"));
  // per customer: the case lines that name one
  const custs = new Map();
  for (const c of cases) { const who = meta(m.cases.get(c), "customer"); if (who) { if (!custs.has(who)) custs.set(who, []); custs.get(who).push(c); } }
  const unnamed = cases.filter((c) => !meta(m.cases.get(c), "customer"));
  const customer = boxOf({ testid: "programme-customers" },
    custs.size ? table([{ label: "Customer", key: "who" }, { label: "Cases", render: (r) => r.cases.join(", ") }], [...custs].map(([who, cs]) => ({ who, cases: cs }))) : null,
    unnamed.length ? absent("programme-customer-absent", "The customer", `${unnamed.join(", ")} name${unnamed.length === 1 ? "s" : ""} no customer (no meta.customer line in the case), so mission health is shown per case only`) : null);
  // gates: the lifecycle and the programme's gate decisions
  const gateDecisions = decisions.filter((d) => d.kind === "gate");
  const gates = boxOf({ testid: "programme-gates" },
    table([{ label: "Gate", key: "id" }, { label: "Decided", render: (r) => r.decided }], [
      ...gateDecisions.map((d) => ({ id: `${d.id}, on design ${d.on}`, decided: `${d.what} (${d.inForce ? "in force" : d.takenBackBy ? `taken back by ${d.takenBackBy}` : "taken back"}; ${d.by})` })),
    ], { empty: "No gate is decided on this drive yet." }),
    absent("programme-gates-absent", `The order lifecycle (${LIFECYCLE.join(" → ")}) and the review gates`, "the drive holds no gate criteria yet (nothing says what each gate asks), so which branches meet each is not shown; a gate passed is a programme decision, listed above"));
  // risks: the programme's risk decisions, and the beliefs the nodes record
  const beliefs = [];
  if (m) for (const n of m.nodes.values()) {
    const b = Object.fromEntries(content(n, "belief").map((c) => [c[1], c[2]]));
    if (b.believed || b.status) beliefs.push({ node: n.id, group: n.group, area: b.area || "—", believed: b.believed || "—", status: b.status || "not said", tested: b.tested || "—" });
  }
  const riskDecisions = decisions.filter((d) => d.kind === "risk");
  const risks = boxOf({ testid: "programme-risks" },
    table([{ label: "Risk decision", key: "id" }, { label: "What", key: "what" }, { label: "Because", key: "because" }, { label: "State", render: (r) => (r.inForce ? "in force" : `taken back by ${r.takenBackBy}`) }], riskDecisions, { empty: "The programme has decided on no risk yet." }),
    h("h3", {}, "Beliefs the nodes record"),
    table([{ label: "Node", key: "node", mono: true }, { label: "Group", key: "group" }, { label: "Area", key: "area" }, { label: "Believed", key: "believed" }, { label: "Tested", render: (r) => `${r.status}: ${r.tested}` }],
      beliefs, { testid: "programme-beliefs", empty: "No node of today's design records a belief yet." }),
    absent("programme-register-absent", "The risk register", "the drive holds no register (no risk file and no risk node); what is shown is the programme's risk decisions and each node's own belief record"));
  // the organisation: from the group files
  const people = [];
  for (const g of groups) {
    for (const k of g.keys) {
      const nodes = g.nodes.filter((n) => n.state !== "archived" && g.assigned.get(n.id) === k.name).map((n) => n.id);
      people.push({ name: k.name, group: g.id, role: k.role, deputy: k.deputyOf ? `deputy of ${k.deputyOf}` : (g.frame.deputy && OWNER_ROLES.includes(k.role) && g.frame.engineer === k.name ? `deputy: ${g.frame.deputy}` : "—"), nodes: nodes.length ? nodes.join(", ") : "—" });
    }
  }
  const org = boxOf({ testid: "programme-org" },
    table([{ label: "Person", key: "name" }, { label: "Group", key: "group" }, { label: "Role", key: "role" }, { label: "Deputy", key: "deputy" }, { label: "Nodes", key: "nodes" }], people, { empty: "No key is registered in any group of this drive." }),
    h("p", { class: "tn-help" }, `${groups.length} group(s): ${groups.map((g) => `${g.id} (subsystem engineer ${g.frame.engineer || "not named"}${g.frame.deputy ? `, deputy ${g.frame.deputy}` : ""})`).join("; ")}.`),
    absent("programme-file-absent", "The programme file", "the drive holds no programme file naming the programme manager's and the system engineer's deputies; the roles here are the groups' own"));
  return [
    section("Mission health", h("p", { class: "tn-help" }, "Each case's KPIs, closed or not, with their margins, by analysis and by evidence, worked out on today's design."), health),
    section("Per customer", customer),
    section("Gates", gates),
    section("Risks", risks),
    section("The organisation", org),
  ];
}
