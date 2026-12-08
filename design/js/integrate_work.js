// integrate_work.js -- the screens of the integration stage (docs/S8_INVENTORY.md S8.12; docs/OPERATING_2_0.md section 11, W6, W7, W11, W16),
// shown inside the System workspace (design/js/work.js) and My work (design/js/mywork.js). The logic is integrate_edit.js; every control is tn_ui.js.
//
//   integrationSections(ctx, groups, reload)   System: the red marks traced to cause and owner (W6), raising an issue from one, every issue
//                                              with its state (W11), and the previews and answers, with the system engineer's decision (W7)
//   myIssuesSection(ctx)                       My work: the issues addressed to your groups, assigned to you or raised by you; assigning one
//   myPreviewsSection(ctx)                     My work: the releases that move a value your group reads, and your answer to each
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, banner, badge, table, section, toolbar, impactList } from "./tn_ui.js";
import { FileRefused } from "./tnfile.js";
import { entryOf } from "./drive_edit.js";
import { seenReleases } from "./seal_edit.js";
import { redMarks, issuesOf, raiseImpact, raiseIssue, assignImpact, assignIssue, assignable, previewsOf, answersOf, answerImpact, decideImpact, answer, SYSTEMS, DECISIONS } from "./integrate_edit.js";

const stamp = (t) => (t ? String(t).replace("T", " ").replace(/\.\d+Z$/, "Z") : "—");
const blocked = (items) => items.some((i) => i.level === "block");
const refusal = (e, testid) => h("div", { "data-testid": testid }, banner("error", "Not done.", e instanceof FileRefused ? e.message : `${e.message || e}`));
const reading = () => h("p", { class: "tn-help" }, "Reading the drive…");
const sigBadge = (r) => badge(r.verdictText || r.verdict, r.ok ? "ok" : "error");

const st = {
  raise: { group: "", node: "", title: "", body: "", evidence: "" }, raised: null,
  answer: { pick: "", verdict: "", because: "" }, answered: null,
  decide: { pick: "", verdict: "", because: "" }, decided: null,
  assign: { issue: "", who: "" }, assigned: null,
};

/** What everything below reads: the releases, the red marks, the issues. */
async function readAll(ctx, groups) {
  const rows = await seenReleases(ctx.drive, groups);
  const marks = redMarks(rows, groups, ctx.design);
  const issues = await issuesOf(ctx.drive, groups, ctx.design, marks);
  return { rows, marks, issues };
}

// ------------------------------------------------------------------ System: W6, W11, W7

/** The integration sections of the System workspace, for everyone who opens it with a key. */
export function integrationSections(ctx, groups, reload) {
  const marksBox = h("div", { "data-testid": "redmarks" }, reading());
  const raiseBox = h("div", { "data-testid": "raise" });
  const issuesBox = h("div", { "data-testid": "issues" }, reading());
  const answersBox = h("div", { "data-testid": "answers" }, reading());
  (async () => {
    const all = await readAll(ctx, groups);
    const drawRaise_ = () => drawRaise(raiseBox, ctx, groups, all.issues, reload);
    drawMarks(marksBox, all, (m) => {
      Object.assign(st.raise, { group: m.group, node: m.node, title: `${m.what.split("/").pop()} is refused`, body: "", evidence: m.evidence });
      st.raised = null;
      drawRaise_();
      raiseBox.scrollIntoView({ block: "start" });
    });
    drawRaise_();
    drawIssues(issuesBox, all.issues);
    await drawAnswers(answersBox, ctx, groups, reload);
  })().catch((e) => fill(marksBox, refusal(e, "integrate-refused")));
  return [
    section("Red marks", h("p", { class: "tn-help" }, "What is red in today's design and on the drive, each traced to its cause and its owner: a group's release that was refused (today's design keeps the last good one), and each refusal today's design names. Each is either understood, or raised as an issue. A node's own red marks are on the health map (Explore, Health)."), marksBox),
    section("Raise an issue", h("p", { class: "tn-help" }, "An issue is addressed to a group (and a node, when it is one node's), with its evidence. It is written into issues/ and signed with your key; the group's subsystem engineer sees it in My work and assigns it. It is resolved by a release of the group whose notes name it, and closes when today's design holds that release and the mark is no longer red."), raiseBox),
    section("Issues", h("p", { class: "tn-help" }, "Every issue of the drive, its state read now: open; resolved by the release whose notes name it; closed when today's design holds that release."), issuesBox),
    section("Previews and answers", h("p", { class: "tn-help" }, "A release that moves a value a node of another group reads is answered by that group's subsystem engineer: fine, or object, because…, signed. On an objection the system engineer decides: ask for the next version, change an allocation, or release anyway (the objection is kept and raised to the programme manager)."), answersBox),
  ];
}

function drawMarks(box, all, raise) {
  const rows = all.marks.map((m, i) => ({ ...m, i, issues: all.issues.filter((x) => x.evidence.includes(m.what)).map((x) => x.id) }));
  fill(box, table([
    { label: "What is red", render: (r) => h("span", { class: "tn-mono" }, r.what) },
    { label: "Cause", key: "cause" },
    { label: "Owner", key: "owner" },
    { label: "Issues", render: (r) => (r.issues.length ? r.issues.join(", ") : "no issue yet") },
    { label: "", render: (r) => button("Raise issue", () => raise(r), { testid: `redmark-raise-${r.i}`, title: `Raise an issue on ${r.what}, with its evidence` }) },
  ], rows, { testid: "redmark-table", empty: "Nothing is red: no release is refused, and today's design names no refusal." }));
}

function drawRaise(box, ctx, groups, issues, reload) {
  const who = ctx.identity.who;
  const f = st.raise;
  const out = h("div", { "data-testid": "issue-impact" });
  const msg = h("div", {});
  let go = null;
  const impact = () => { const items = raiseImpact(f, groups, who, issues); fill(out, impactList(items)); if (go) go.disabled = blocked(items); return items; };
  const group = choice("Addressed to the group", [["", "(choose)"], ...groups.map((g) => [g.id, `${g.id}: ${g.label}`])], { value: f.group, testid: "issue-group", help: "The group whose work is to change; its subsystem engineer assigns the issue.", onChange: (v) => { f.group = v; impact(); } });
  const node = field("About the node", { value: f.node, testid: "issue-node", mono: true, help: "Optional: the node, when the issue is one node's.", onInput: (v) => { f.node = v; impact(); } });
  const title = field("Title", { value: f.title, testid: "issue-title", help: "One line that says what is wrong.", onInput: (v) => { f.title = v; impact(); } });
  const body = field("What is wrong", { value: f.body, testid: "issue-body", multiline: true, rows: 3, help: "What is wrong, and what would show it is put right.", onInput: (v) => { f.body = v; impact(); } });
  const evidence = field("Evidence", { value: f.evidence, testid: "issue-evidence", multiline: true, rows: 2, help: "The red mark, the file, the check that failed: it comes with the mark you raise it from.", onInput: (v) => { f.evidence = v; impact(); } });
  go = button("Raise the issue", async () => {
    if (blocked(impact())) return;
    fill(msg);
    try {
      const id = await raiseIssue(ctx.drive, who, f, groups, issues);
      const g = groups.find((x) => x.id === f.group);
      st.raised = `issues/${id}.tnissue is written, signed with your key: addressed to ${g.frame.engineer || "its subsystem engineer"} (${g.id}).`;
      st.raise = { group: "", node: "", title: "", body: "", evidence: "" };
      await reload(null);
    } catch (e) { fill(msg, refusal(e, "issue-refused")); }
  }, { kind: "primary", testid: "issue-apply", title: "Write the issue, signed with your key, or nothing" });
  fill(box, st.raised ? h("div", { "data-testid": "issue-done" }, banner("ok", "Raised.", st.raised)) : null,
    h("div", { class: "tn-stack" }, group.el, node.el, title.el, body.el, evidence.el), h("h3", {}, "What it does, and what stops it"), out, toolbar(go), msg);
  impact();
}

function issueColumns() {
  return [
    { label: "Issue", key: "id", mono: true }, { label: "Title", key: "title" },
    { label: "About", render: (r) => (r.node ? `${r.group}, ${r.node}` : r.group) },
    { label: "Raised by", render: (r) => `${r.by}, ${stamp(r.at)}` }, { label: "Addressed to", render: (r) => r.addressedTo || "—" },
    { label: "Assigned", render: (r) => r.assigned || "not assigned" },
    { label: "State", render: (r) => badge(r.state, r.closed ? "ok" : r.resolvedBy ? "" : "warn") },
    { label: "Signature", render: sigBadge },
  ];
}

function drawIssues(box, issues) {
  fill(box, table(issueColumns(), issues, { testid: "issue-table", empty: "No issue has been raised on this drive." }));
}

async function drawAnswers(box, ctx, groups, reload) {
  const who = ctx.identity.who;
  const [previews, answers] = [await previewsOf(ctx.drive, groups), await answersOf(ctx.drive, groups)];
  const rows = [...answers.map((a) => ({ ...a, waiting: false }))];
  for (const p of previews) for (const ag of p.asks) if (!answers.some((a) => a.release === p.release && a.answering === ag)) rows.push({ release: p.release, group: p.group, version: p.version, answering: ag, verdict: "not answered yet", because: "", by: "", waiting: true });
  const objections = answers.filter((a) => a.verdict === "object" && !answers.some((x) => x.release === a.release && x.answering === SYSTEMS));
  const tbl = table([
    { label: "Release", render: (r) => `${r.group} ${r.version}` },
    { label: "Answered for", render: (r) => (r.answering === SYSTEMS ? "the system engineer's decision" : r.answering) },
    { label: "Answer", render: (r) => badge(r.verdict, r.waiting ? "warn" : r.verdict === "fine" ? "ok" : r.verdict === "object" ? "error" : "") },
    { label: "Because", render: (r) => r.because || "—" },
    { label: "By", render: (r) => (r.by ? `${r.by}, ${stamp(r.at)}` : "—") },
    { label: "Signature", render: (r) => (r.waiting ? "—" : sigBadge(r)) },
  ], rows, { testid: "answers-table", empty: "No release on this drive moves a value another group reads." });
  const parts = [st.decided ? h("div", { "data-testid": "decide-done" }, banner("ok", "Decided.", st.decided)) : null, tbl];
  if (!objections.length) parts.push(h("p", { class: "tn-help" }, "No objection waits for a decision."));
  else {
    const mineToDecide = objections.filter((o) => { const g = groups.find((x) => x.id === o.group); const e = g && entryOf(g, who); return e && e.role === "system engineer"; });
    if (!mineToDecide.length) {
      parts.push(banner("info", `${objections.length} objection(s) wait for a decision.`, `${objections.map((o) => `${o.answering} objects to ${o.group} ${o.version}`).join("; ")}: only the system engineer decides an objection, and ${who.name} is not registered as the system engineer of ${[...new Set(objections.map((o) => o.group))].join(", ")}.`));
    } else parts.push(decideForm(ctx, groups, mineToDecide, answers, reload));
  }
  fill(box, ...parts);
}

function decideForm(ctx, groups, objections, answers, reload) {
  const who = ctx.identity.who;
  const f = st.decide;
  if (!objections.some((o) => o.file === f.pick)) f.pick = objections[0].file;
  const out = h("div", { "data-testid": "decide-impact" });
  const msg = h("div", {});
  let go = null;
  const cur = () => objections.find((o) => o.file === f.pick);
  const impact = () => { const items = decideImpact(cur(), groups, who, f, answers); fill(out, impactList(items)); if (go) go.disabled = blocked(items); return items; };
  const pick = choice("The objection", objections.map((o) => [o.file, `${o.answering} objects to ${o.group} ${o.version}: ${o.because}`]), { value: f.pick, testid: "decide-release", help: "Each objection waiting for your decision.", onChange: (v) => { f.pick = v; impact(); } });
  const verdict = choice("Decision", [["", "(choose)"], ...DECISIONS.map((d) => [d, d])], { value: f.verdict, testid: "decide-verdict", help: "Ask the releasing group for its next version; change an allocation in the frame; or release anyway, with the objection kept and raised to the programme manager.", onChange: (v) => { f.verdict = v; impact(); } });
  const because = field("Because", { value: f.because, testid: "decide-because", multiline: true, rows: 2, help: "Why: every later look at this release reads it.", onInput: (v) => { f.because = v; impact(); } });
  go = button("Sign the decision", async () => {
    if (blocked(impact())) return;
    fill(msg);
    const o = cur();
    try {
      const path = await answer(ctx.drive, who, { release: o.release, answering: SYSTEMS, verdict: f.verdict, because: f.because }, groups.find((x) => x.id === o.group));
      st.decided = `${path} is written, signed with your key: ${f.verdict}${f.verdict === "release anyway" ? "; the objection is kept in the record and raised to the programme manager" : ""}.`;
      st.decide = { pick: "", verdict: "", because: "" };
      await reload(null);
    } catch (e) { fill(msg, refusal(e, "decide-refused")); }
  }, { kind: "primary", testid: "decide-apply", title: "Write the decision, signed with your key, or nothing" });
  const box = h("div", { class: "tn-stack" }, h("h3", {}, "Decide on an objection"), pick.el, verdict.el, because.el, out, toolbar(go), msg);
  impact();
  return box;
}

// ------------------------------------------------------------------ My work: W11 and W7

function needsDrive(ctx, testid, title) {
  if (ctx.drive && ctx.identity.who) return null;
  return h("div", { "data-testid": testid }, section(title, banner("info", `${title}: needs the drive's folder.`, "They are read from the drive's issues/ and integration/ folders: open the drive's folder (or build today's design from it in the installed app).")));
}

/** My work: the issues addressed to the groups you answer for, assigned to you, or raised by you; the subsystem engineer assigns them. */
export function myIssuesSection(ctx) {
  const gone = needsDrive(ctx, "mywork-issues", "Issues");
  if (gone) return gone;
  const box = h("div", { "data-testid": "mywork-issues" }, section("Issues", reading()));
  const draw = async () => {
    const groups = await ctx.drive.groups();
    const who = ctx.identity.who;
    const all = await readAll(ctx, groups);
    const nameIn = (gid) => { const g = groups.find((x) => x.id === gid); const e = g && entryOf(g, who); return e ? e.name : null; };
    const owns = (gid) => { const g = groups.find((x) => x.id === gid); const e = g && entryOf(g, who); return !!(e && ["subsystem engineer", "system engineer"].includes(e.role)); };
    const mine = all.issues.filter((i) => owns(i.group) || (nameIn(i.group) && i.assigned === `assigned to ${nameIn(i.group)}`) || groups.some((g) => entryOf(g, who) && entryOf(g, who).name === i.by));
    const parts = [st.assigned ? h("div", { "data-testid": "issue-assigned" }, banner("ok", "Assigned.", st.assigned)) : null,
      table(issueColumns(), mine, { testid: "issue-mine-table", empty: "No issue is addressed to a group you answer for, assigned to you, or raised by you." })];
    const toAssign = mine.filter((i) => owns(i.group) && !i.closed);
    if (toAssign.length) {
      const f = st.assign;
      if (!toAssign.some((i) => i.id === f.issue)) f.issue = toAssign[0].id;
      const out = h("div", { "data-testid": "issue-assign-impact" });
      const msg = h("div", {});
      let go = null;
      const cur = () => toAssign.find((i) => i.id === f.issue);
      const g = () => groups.find((x) => x.id === cur().group);
      if (!assignable(g()).includes(f.who)) f.who = "";
      const impact = () => { const items = assignImpact(cur(), f.who, groups, who); fill(out, impactList(items)); if (go) go.disabled = blocked(items); return items; };
      const pick = choice("The issue", toAssign.map((i) => [i.id, `${i.id}: ${i.title}`]), { value: f.issue, testid: "issue-assign-issue", help: "The open issues addressed to a group whose subsystem engineer you are.", onChange: (v) => { f.issue = v; f.who = ""; draw(); } });
      const whom = choice("Assign it to", [["", "(choose)"], ...assignable(g()).map((n) => [n, n])], { value: f.who, testid: "issue-assign-who", help: "Someone registered in the group: they work on it, and the release that resolves it names it.", onChange: (v) => { f.who = v; impact(); } });
      go = button("Assign", async () => {
        if (blocked(impact())) return;
        fill(msg);
        try { await assignIssue(ctx.drive, cur(), f.who, groups, who); st.assigned = `${cur().id} is assigned to ${f.who}: the group's file says so.`; st.assign = { issue: "", who: "" }; await draw(); }
        catch (e) { fill(msg, refusal(e, "issue-assign-refused")); }
      }, { kind: "primary", testid: "issue-assign", title: "Write who works on it into the group's file, or nothing" });
      parts.push(h("div", { class: "tn-stack" }, h("h3", {}, "Assign an issue"), pick.el, whom.el, out, toolbar(go), msg));
      impact();
    }
    fill(box, section("Issues", h("p", { class: "tn-help" }, "Issues addressed to a group you answer for, assigned to you, or raised by you; each resolved by the release whose notes name it."), ...parts));
  };
  draw().catch((e) => fill(box, section("Issues", refusal(e, "mywork-issues-refused"))));
  return box;
}

/** My work: each release that moves a value a node of a group you are the subsystem engineer of reads, and your answer. */
export function myPreviewsSection(ctx) {
  const gone = needsDrive(ctx, "mywork-previews", "Previews to answer");
  if (gone) return gone;
  const box = h("div", { "data-testid": "mywork-previews" }, section("Previews to answer", reading()));
  const draw = async () => {
    const groups = await ctx.drive.groups();
    const who = ctx.identity.who;
    const [previews, answers] = [await previewsOf(ctx.drive, groups), await answersOf(ctx.drive, groups)];
    const asked = [];
    for (const p of previews) {
      for (const ag of p.asks) {
        const g = groups.find((x) => x.id === ag);
        const e = g && entryOf(g, who);
        if (!e || e.role !== "subsystem engineer") continue;
        const a = answers.find((x) => x.release === p.release && x.answering === ag);
        asked.push({ p, ag, a, key: `${p.release}|${ag}`, moves: p.moves.map((m) => ({ ...m, readers: m.readers.filter((r) => r.group === ag) })).filter((m) => m.readers.length) });
      }
    }
    const intro = h("p", { class: "tn-help" }, "A release that moves a value a node of your group reads: see what moves and which of your nodes read it, then answer fine, or object, because…, signed.");
    if (!asked.length) { fill(box, section("Previews to answer", intro, h("div", { "data-testid": "answer-none" }, banner("ok", "No release waits for your answer.", "None moves a value that a node of a group whose subsystem engineer you are reads.")))); return; }
    const tbl = table([
      { label: "Release", render: (r) => `${r.p.group} ${r.p.version} (after ${r.p.from})` },
      { label: "What moves", render: (r) => r.moves.map((m) => `${m.node}.${m.output}: ${m.was} in ${r.p.from}, ${m.now} now`).join("; ") },
      { label: "Read by", render: (r) => [...new Set(r.moves.flatMap((m) => m.readers.map((x) => `${x.node} (${x.group})`)))].join(", ") },
      { label: "Your answer", render: (r) => (r.a ? badge(`${r.a.verdict}${r.a.because ? `: ${r.a.because}` : ""} (${r.a.by})`, r.a.verdict === "fine" ? "ok" : "error") : badge("not answered", "warn")) },
    ], asked, { testid: "answer-table" });
    const open = asked.filter((r) => !r.a);
    const parts = [st.answered ? h("div", { "data-testid": "answer-done" }, banner("ok", "Answered.", st.answered)) : null, tbl];
    if (!open.length) parts.push(h("p", { class: "tn-help" }, "Every release that asks you is answered."));
    else {
      const f = st.answer;
      if (!open.some((r) => r.key === f.pick)) f.pick = open[0].key;
      const out = h("div", { "data-testid": "answer-impact" });
      const msg = h("div", {});
      let go = null;
      const cur = () => open.find((r) => r.key === f.pick);
      const impact = () => { const items = answerImpact(cur().p, cur().ag, groups, who, f, answers); fill(out, impactList(items)); if (go) go.disabled = blocked(items); return items; };
      const pick = choice("The release", open.map((r) => [r.key, `${r.p.group} ${r.p.version}, for ${r.ag}`]), { value: f.pick, testid: "answer-release", help: "Each release that waits for your answer.", onChange: (v) => { f.pick = v; impact(); } });
      const verdict = choice("Your answer", [["", "(choose)"], ["fine", "fine"], ["object", "object"]], { value: f.verdict, testid: "answer-verdict", help: "Fine: your group still holds with the change. Object: say what it breaks.", onChange: (v) => { f.verdict = v; impact(); } });
      const because = field("Because", { value: f.because, testid: "answer-because", multiline: true, rows: 2, help: "An objection says what the change would break; a fine may say what you checked.", onInput: (v) => { f.because = v; impact(); } });
      go = button("Sign the answer", async () => {
        if (blocked(impact())) return;
        fill(msg);
        const r = cur();
        try {
          const path = await answer(ctx.drive, who, { release: r.p.release, answering: r.ag, verdict: f.verdict, because: f.because }, groups.find((x) => x.id === r.ag));
          st.answered = `${path} is written, signed with your key: ${f.verdict}.`;
          st.answer = { pick: "", verdict: "", because: "" };
          await draw();
        } catch (e) { fill(msg, refusal(e, "answer-refused")); }
      }, { kind: "primary", testid: "answer-apply", title: "Write the answer, signed with your key, or nothing" });
      parts.push(h("div", { class: "tn-stack" }, h("h3", {}, "Answer a release"), pick.el, verdict.el, because.el, out, toolbar(go), msg));
      impact();
    }
    fill(box, section("Previews to answer", intro, ...parts));
  };
  draw().catch((e) => fill(box, section("Previews to answer", refusal(e, "mywork-previews-refused"))));
  return box;
}
