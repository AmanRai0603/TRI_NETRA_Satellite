// seal_work.js -- the screens of the ownership stage's second half (docs/S8_INVENTORY.md S8.11b; docs/OPERATING_2_0.md section 11, W4 and W5),
// shown inside the System workspace (design/js/work.js) and the Node workspace's writing half. The logic is seal_edit.js; every control is tn_ui.js.
//
//   releasesSection(ctx, groups)                      every release of the drive: who sealed it, when, which version, whether its signature holds
//   contractSection(ctx, groups, g, owner, reload)    W4: change a contract; the readers are named first; the files are written together or none
//   sealSection(ctx, groups, g, owner, reload)        W5: seal the group; refused by name; then today's design is rebuilt (the installed app) or the page says it cannot
//   contractBox(session, ctx, g, n, who, again)       a node's own page: contract changes it must acknowledge, and the ask for one
//   contractWaiting(ctx, g, nid)                      the same, before the node is opened: what waits for its engineer
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, banner, badge, table, section, toolbar, impactList } from "./tn_ui.js";
import { FileRefused } from "./tnfile.js";
import { todayOf } from "./integrate_edit.js";
import { reviewersOf, reviewerCheck } from "./drive_edit.js";
import { look, contractOf, contractUsers, contractImpact, applyContract, contractRow, contractRequests, acknowledge, askContract, sealState, sealImpact, sealGroup, proposeVersion, seenReleases } from "./seal_edit.js";

const stamp = (t) => (t ? String(t).replace("T", " ").replace(/\.\d+Z$/, "Z") : "—");
const blocked = (items) => items.some((i) => i.level === "block");
const refusal = (e, testid) => h("div", { "data-testid": testid }, banner("error", "Not done.", e instanceof FileRefused ? e.message : `${e.message || e}`));

// ------------------------------------------------------------------ the seals everyone sees

/** Every release of the drive, read as it is: the table a second person opens the drive to. */
export function releasesSection(ctx, groups) {
  const box = h("div", { "data-testid": "releases" }, h("p", { class: "tn-help" }, "Reading the releases…"));
  seenReleases(ctx.drive, groups).then((seen) => {
    const rows = todayOf(seen, ctx.design);              // W16: what today's design does with each release; a refused one is marked red
    fill(box, table([
      { key: "group", label: "Group" }, { key: "version", label: "Version" },
      { label: "Sealed by", render: (r) => r.by || "—" }, { label: "When", render: (r) => stamp(r.at) },
      { label: "Nodes", render: (r) => String(r.nodes) },
      { label: "Signature", render: (r) => (r.ok === true ? badge(r.verdict.replace(/^signature holds/, "signature holds"), "ok") : r.ok === false ? badge(r.verdict, "error") : r.verdict) },
      { label: "Rules", render: (r) => (r.rules.length ? badge(`${r.rules.length} problem(s): ${r.rules[0]}`, "error") : badge("sound", "ok")) },
      { label: "Today's design", render: (r) => (r.today === "refused" ? h("span", { class: "tn-badge error", "data-testid": "today-refused" }, r.todayText) : r.today === "in" ? badge(r.todayText, "ok") : r.todayText) },
      { label: "Notes", render: (r) => (r.notes.known ? `Believed: ${r.notes.believed}. Tested: ${r.notes.tested}. Now known: ${r.notes.known}.${r.notes.issues ? ` Issues: ${r.notes.issues}.` : ""}` : "—") },
    ], rows, { testid: "release-table", empty: "No group of this drive has a release yet." }));
  }, (e) => fill(box, refusal(e, "releases-refused")));
  return section("Releases: who sealed what", h("p", { class: "tn-help" }, "Every group's sealed releases on this drive, each checked now: its rules (tools/release.py's) and its seal's signature, through the group's registry. A release whose rules fail is refused: today's design keeps the group's last good release, marked here in red, until the next one passes."), box);
}

// ------------------------------------------------------------------ W4: change a contract

const con = { key: "", node: "", output: "", unit: "", lower: "", upper: "", reasonLower: "", reasonUpper: "", why: "" };

/** "Change a contract": its form, what it does first, and the write. */
export function contractSection(ctx, groups, g, owner, reload) {
  const box = h("div", { "data-testid": "contract-box" }, h("p", { class: "tn-help" }, "Reading the nodes of the group…"));
  drawContract(box, ctx, groups, g, owner, reload);
  return section("Change a contract", h("p", { class: "tn-help" }, "A contract is what a node answers: its unit and its range. When it changes its version rises, every node that reads it is named before anything is written, and each of them is asked to acknowledge it."), box);
}

async function drawContract(box, ctx, groups, g, owner, reload) {
  fill(box, h("p", { class: "tn-help" }, "Reading the nodes of the group…"));
  try {
    const nodes = [];
    for (const n of g.nodes.filter((x) => x.state !== "archived")) {
      const l = await look(ctx.drive, `groups/${g.id}/nodes`, `${n.id}.node.tndb`);
      if (!l) continue;
      try { const c = contractOf(l); if (c.outputs.length) nodes.push({ id: n.id, label: n.label, c }); } finally { l.close(); }
    }
    if (!nodes.length) { fill(box, banner("info", "", `No node of ${g.id} states an output yet: a contract is what a node answers.`)); return; }
    if (!nodes.some((n) => n.id === con.node)) { con.node = nodes[0].id; con.key = ""; }
    const cur = nodes.find((n) => n.id === con.node).c;
    if (!cur.outputs.some((o) => o.name === con.output)) { con.output = cur.outputs[0].name; con.key = ""; }
    const o = cur.outputs.find((x) => x.name === con.output);
    if (con.key !== `${g.id}/${con.node}/${con.output}`) { Object.assign(con, { key: `${g.id}/${con.node}/${con.output}`, unit: o.unit, lower: o.lower === null ? "" : String(o.lower), upper: o.upper === null ? "" : String(o.upper), reasonLower: o.reasonLower, reasonUpper: o.reasonUpper, why: "" }); }
    const row = await contractRow(ctx.drive, g.id, con.node, con.output);
    const users = await contractUsers(ctx.drive, groups, con.node, con.output, cur.outputs.map((x) => x.name));
    const held = [];
    for (const [file, path] of [[`${g.id}.group.tndb`, `groups/${g.id}`], [`${con.node}.node.tndb`, `groups/${g.id}/nodes`], ...users.map((u) => [`${u.node}.node.tndb`, `groups/${u.group}/nodes`])]) {
      const m = await ctx.drive.holder(path, file);
      if (m) held.push({ file: `${path}/${file}`, who: m.who, since: m.since });
    }
    const out = h("div", { "data-testid": "contract-impact" });
    const msg = h("div", {});
    let go = null;
    const impact = () => {
      const items = contractImpact({ g, nid: con.node, cur, row, after: { output: con.output, unit: con.unit, lower: con.lower, upper: con.upper, reasonLower: con.reasonLower, reasonUpper: con.reasonUpper, why: con.why }, users, held, writer: g.assigned.get(con.node) });
      fill(out, impactList(items));
      if (go) go.disabled = blocked(items);
      return items;
    };
    const again = () => drawContract(box, ctx, groups, g, owner, reload);
    const node = choice("The node", nodes.map((n) => [n.id, `${n.id}: ${n.label}`]), { value: con.node, testid: "contract-node",
      help: "A node of this group that states an output. Its contract is that output: its unit and its range, and the version the group's catalogue keeps.", onChange: (v) => { con.node = v; con.key = ""; again(); } });
    const outp = choice("Its output", cur.outputs.map((x) => [x.name, x.name]), { value: con.output, testid: "contract-output",
      help: "The answer whose contract changes.", onChange: (v) => { con.output = v; con.key = ""; again(); } });
    const unit = field("Unit", { value: con.unit, testid: "contract-unit", help: "The unit the output is stated in, as the catalogue writes it (empty for none stated).", onInput: (v) => { con.unit = v; impact(); } });
    const lower = field("Lowest value", { value: con.lower, testid: "contract-lower", mono: true, help: "The lowest value the output may take, a number (empty for none stated). Readers may rely on it.", onInput: (v) => { con.lower = v; impact(); } });
    const upper = field("Highest value", { value: con.upper, testid: "contract-upper", mono: true, help: "The highest value the output may take, a number (empty for none stated). Readers may rely on it.", onInput: (v) => { con.upper = v; impact(); } });
    const rlow = field("Why that lowest value", { value: con.reasonLower, testid: "contract-reason-lower", help: "A bound needs its reason, in one sentence: what makes the lowest value what it is. A node with a bound and no reason cannot be signed.", onInput: (v) => { con.reasonLower = v; impact(); } });
    const rhigh = field("Why that highest value", { value: con.reasonUpper, testid: "contract-reason-upper", help: "A bound needs its reason, in one sentence: what makes the highest value what it is.", onInput: (v) => { con.reasonUpper = v; impact(); } });
    const why = field("What changed and why", { value: con.why, testid: "contract-why", multiline: true, rows: 3, help: "In your words: the readers are given this sentence with their request, so say what they must check.", onInput: (v) => { con.why = v; impact(); } });
    go = button("Change the contract", async () => {
      const items = impact();
      if (blocked(items)) return;
      fill(msg);
      try {
        const to = await applyContract(ctx.drive, g.id, con.node, { output: con.output, unit: con.unit, lower: con.lower, upper: con.upper, reasonLower: con.reasonLower, reasonUpper: con.reasonUpper, why: con.why }, owner.name, users);
        const said = `The contract of ${con.node}.${con.output} is at version ${to}: the group file, ${con.node} and ${users.filter((u) => u.reads).length} reader(s) each have a revision; the readers' pages show it until they acknowledge it.`;
        con.key = "";
        await reload(said);
      } catch (e) { fill(msg, refusal(e, "contract-refused")); }
    }, { kind: "primary", testid: "contract-apply", title: "Write the contract, the node and every reader's request together, or none of them" });
    const asked = users.flatMap((u) => u.asks.map((a) => ({ from: u.node, by: a.by, body: a.body })));
    fill(box, h("div", { class: "tn-stack" }, node.el, outp.el, unit.el, lower.el, upper.el, rlow.el, rhigh.el, why.el),
      asked.length ? h("div", { "data-testid": "contract-requests" }, banner("info", `${asked.length} request(s) to change this contract.`, asked.map((a) => `${a.by} (${a.from}): ${a.body}`).join(" · "))) : null,
      h("h3", {}, "What it changes"), out, toolbar(go), msg);
    impact();
  } catch (e) { fill(box, refusal(e, "contract-refused")); }
}

// ------------------------------------------------------------------ W5: seal

const seal = { version: "", notes: { believed: "", tested: "", known: "", issues: "" }, done: null, gid: "" };

/** "Seal the group": its state read from the drive's files, what stops it named, and the release written. */
export function sealSection(ctx, groups, g, owner, reload) {
  const box = h("div", { "data-testid": "seal-box" }, h("p", { class: "tn-help" }, "Reading every node of the group…"));
  drawSeal(box, ctx, groups, g, owner, reload);
  return section("Seal the group", h("p", { class: "tn-help" }, "Sealing writes the group's release: every node as its engineer last signed it, the group's frame, contracts and mounts, and your signature as a design reviewer (only a key on the programme file's reviewers list seals). It is refused, by name, while a node is unsigned, behind, waiting for its checker or for an acknowledgement. The release joins today's design when that is rebuilt."), box);
}

async function drawSeal(box, ctx, groups, g, owner, reload) {
  try {
    const state = await sealState(ctx.drive, g.id, groups);
    const sealer = reviewerCheck(await reviewersOf(groups), ctx.identity.who);   // 3.0.0: a design reviewer seals (R09)
    if (seal.gid !== g.id) { Object.assign(seal, { gid: g.id, version: "", notes: { believed: "", tested: "", known: "", issues: "" }, done: null }); }
    if (!seal.version || (state.releases.some((r) => r.version === seal.version) && !seal.done)) seal.version = proposeVersion(state.releases);
    const out = h("div", { "data-testid": "seal-impact" });
    const msg = h("div", {});
    let go = null;
    const impact = () => {
      const items = sealImpact(state, sealer, { version: seal.version, notes: seal.notes });
      fill(out, impactList(items));
      if (go) go.disabled = blocked(items);
      return items;
    };
    const version = field("Version", { value: seal.version, testid: "seal-version", mono: true, help: "MAJOR.MINOR. The application proposes the next after the newest release of the group; a release that exists is never replaced.", onInput: (v) => { seal.version = v; impact(); } });
    const believed = field("What was believed", { value: seal.notes.believed, testid: "seal-believed", multiline: true, rows: 2, help: "The release notes are a record of what the work moved: what the group believed when it started this release.", onInput: (v) => { seal.notes.believed = v; impact(); } });
    const tested = field("What was tested", { value: seal.notes.tested, testid: "seal-tested", multiline: true, rows: 2, help: "What was done to test the belief: the cases flown, the checks made, the evidence gathered.", onInput: (v) => { seal.notes.tested = v; impact(); } });
    const known = field("What is now known", { value: seal.notes.known, testid: "seal-known", multiline: true, rows: 2, help: "What the group knows now that it did not: a sentence others can rely on.", onInput: (v) => { seal.notes.known = v; impact(); } });
    const issues = field("Issues it resolves", { value: seal.notes.issues, testid: "seal-issues", multiline: true, rows: 2, help: "Optional: the issues this release closes, by their ids.", onInput: (v) => { seal.notes.issues = v; impact(); } });
    go = button("Seal the group", async () => {
      if (blocked(impact())) return;
      fill(msg);
      try {
        const r = await sealGroup(ctx.drive, g.id, ctx.identity.who, { version: seal.version, notes: seal.notes });
        let said = `${g.id} ${r.version} is sealed: groups/${g.id}/releases/${r.name} holds ${r.nodes} nodes, signed with your key.`;
        const rebuilt = ctx.rebuild ? await ctx.rebuild() : { ok: false, text: "needs the installed app" };
        said += rebuilt.ok ? ` ${rebuilt.text}` : ` Today's design was not rebuilt: ${rebuilt.text}`;
        seal.done = said;
        seal.notes = { believed: "", tested: "", known: "", issues: "" };
        seal.version = "";
        if (ctx.rerender) ctx.rerender(); else await reload(null);
      } catch (e) { fill(msg, refusal(e, "seal-refused")); }
    }, { kind: "primary", testid: "seal-apply", title: "Write the release file, signed with your key, or nothing" });
    fill(box,
      seal.done ? h("div", { "data-testid": "seal-done" }, banner("ok", "Sealed.", seal.done)) : null,
      h("div", { class: "tn-stack" }, version.el, believed.el, tested.el, known.el, issues.el),
      h("h3", {}, "What it does, and what stops it"), out, toolbar(go), msg);
    impact();
  } catch (e) { fill(box, refusal(e, "seal-refused")); }
}

// ------------------------------------------------------------------ the node's own page: W4's acknowledgement

/** Before the node is opened: the contract changes waiting for its engineer. Returns an element (filled when read). */
export function contractWaiting(ctx, g, nid) {
  const box = h("div", {});
  look(ctx.drive, `groups/${g.id}/nodes`, `${nid}.node.tndb`).then((l) => {
    if (!l) return;
    let open = [];
    try { open = contractRequests(l).filter((r) => r.state === "open"); } finally { l.close(); }
    if (open.length) fill(box, h("div", { "data-testid": "node-contract-waiting" }, banner("warn", `${open.length} contract change(s) wait for you.`, `${open.map((r) => `${r.node}.${r.output} is at version ${r.version}`).join("; ")}. Open the node to read each and acknowledge it: the group cannot be sealed until you do.`)));
  }, () => {});
  return box;
}

/** The node's contract part, inside its editor: the changes to acknowledge (until they are), and the ask for one. { el, refresh }. */
export function contractBox(s, ctx, g, n, who, again) {
  const el = h("div", { "data-testid": "node-contracts" });
  const msg = h("div", {});
  const ask = { node: "", text: "" };
  const refresh = () => {
    const reqs = contractRequests(s);
    const reads = [...new Set(s.query("SELECT from_node FROM input WHERE from_node <> ''").map((r) => r[0]))];
    if (!reads.includes(ask.node)) ask.node = reads[0] || "";
    const open = reqs.filter((r) => r.state === "open");
    const rest = reqs.filter((r) => r.state !== "open");
    const askFrom = choice("The node whose contract you ask to change", reads.map((r) => [r, r]), { value: ask.node, testid: "contract-ask-node",
      help: "One of the nodes this node reads. Its owner sees your request in the System workspace and changes the contract, or answers it.", onChange: (v) => { ask.node = v; } });
    const askText = field("What you ask for", { value: ask.text, testid: "contract-ask-text", multiline: true, rows: 2, help: "In your words: the range or the unit you need, and why.", onInput: (v) => { ask.text = v; } });
    const askGo = button("Ask for a contract change", async () => {
      fill(msg);
      try { await askContract(s, ask.node, ask.text, who); ask.text = ""; if (ctx.changed) await ctx.changed(); again(); }
      catch (e) { fill(msg, refusal(e, "contract-ask-refused")); }
    }, { testid: "contract-ask", title: "Write your request in this node's file, for the owner of that contract" });
    fill(el,
      open.length ? banner("warn", `${open.length} contract change(s) to acknowledge.`, "Read each, check this node against it, and acknowledge it. The group is sealed only when every reader has.") : banner("ok", "No contract change waits for you.", ""),
      ...open.map((r) => h("div", { class: "tn-stack" }, h("p", {}, `${r.by} changed the contract of ${r.node}.${r.output} to version ${r.version} (${stamp(r.at)}): ${r.body}`),
        button("Acknowledge", async () => {
          fill(msg);
          try { await acknowledge(s, r, who); if (ctx.changed) await ctx.changed(); again(); }
          catch (e) { fill(msg, refusal(e, "contract-ack-refused")); }
        }, { kind: "primary", testid: "contract-ack", title: "Say you have read this change and checked this node against it; it is written in this node's file" }))),
      ...rest.map((r) => h("p", { class: "tn-help" }, `${r.state === "acknowledged" ? "Acknowledged" : r.state === "asked" ? "Asked" : "Answered"}: ${r.node}${r.output ? `.${r.output}` : ""}${r.version ? ` version ${r.version}` : ""} (${stamp(r.at)}, ${r.by}).`)),
      reads.length ? h("div", { class: "tn-stack" }, askFrom.el, askText.el, toolbar(askGo)) : null, msg);
  };
  refresh();
  return { el, refresh };
}
