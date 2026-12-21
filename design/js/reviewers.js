// reviewers.js -- TRI-NETRA 3.0, the reviewers list on the Review screen (D7; docs/PLAN_3_0.md D5, D6; docs/OPERATING_3_0.md §14).
// The same list `tndb add-reviewer` writes, in the page and the installed app:
//
//   the list        the programme file's reviewer table (groups/programme/programme.group.tndb), each row checked as tnkeys.js checks
//                   it (verifyReviewers): who added it, and whether their signature holds
//   who may add     the programme manager the programme file registers, or a reviewer whose own row holds (design or code),
//                   matched by public key, never by the name a key says
//   their key       the new reviewer's .tnkey file: only its public half is read (name, public key, fingerprint); the fingerprint
//                   is checked against the public key and shown, to read back to the person before they are added
//   adding          one row, signed with the adder's key (tnkeys.signReviewer), checked with the whole list before it is written;
//                   a person already listed for that kind is refused. Nothing on the list is ever changed or taken off.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, section, banner, button, toolbar, table, badge, choice, fileButton, kv } from "./tn_ui.js";
import { FileRefused } from "./tnfile.js";
import { REVIEWER_KINDS, PROGRAMME_MANAGER, signReviewer, verifyReviewers, fingerprint, readable } from "./tnkeys.js";
import { PROGRAMME_GROUP, registryOf, openToWrite, writeAll } from "./drive_edit.js";

const PATH = `groups/${PROGRAMME_GROUP}`;
const FILE = `${PROGRAMME_GROUP}.group.tndb`;
const text = (v) => (v === null || v === undefined ? "" : String(v));

/** The programme group of the drive's groups (read), or null. */
export const programmeOf = (groups) => groups.find((g) => g.id === PROGRAMME_GROUP) || null;

/** The name the open key may add a reviewer under, or why not: { ok, name, as, why }. The programme manager the programme file
 *  registers, or a reviewer whose row holds, found by public key. */
export async function adderOf(groups, who) {
  if (!who || !who.key) return { ok: false, why: "Open your key: only the programme manager or a reviewer on the list adds a reviewer." };
  const p = programmeOf(groups);
  if (!p) return { ok: false, why: `This drive holds no programme file (${PATH}/${FILE}), so no reviewers list.` };
  const pm = p.keys.find((k) => k.publicKey === who.public_key && k.role === PROGRAMME_MANAGER);
  if (pm) return { ok: true, name: pm.name, as: PROGRAMME_MANAGER };
  const verdicts = await verifyReviewers(p.reviewers || [], registryOf(p));
  const mine = verdicts.filter((v) => v.reviewer.public_key === who.public_key);
  const v = mine.find((x) => !x.problem);
  if (v) return { ok: true, name: v.reviewer.name, as: `${v.reviewer.kind} reviewer` };
  if (mine.length) return { ok: false, why: `${who.name}'s row on the reviewers list does not hold: ${mine[0].problem}` };
  return { ok: false, why: `${who.name}'s key is neither the programme manager's nor a reviewer's on the list: only they add a reviewer.` };
}

/** The public half of a .tnkey file's text: { name, public_key, fingerprint }, or a FileRefused naming what is wrong. The private
 *  half is never read. */
export async function publicHalf(fileText) {
  let k;
  try { k = JSON.parse(fileText); } catch (e) { throw new FileRefused("This is not a key file (.tnkey): it is not JSON.", "format"); }
  const name = text(k && k.name).trim(), pub = text(k && k.public_key);
  if (!name) throw new FileRefused("This key file names nobody.", "format");
  let raw = null;
  try { raw = Uint8Array.from(atob(pub), (c) => c.charCodeAt(0)); } catch (e) { raw = null; }
  if (!raw || raw.length !== 32) throw new FileRefused(`${name}'s key file: its public key is not 32 bytes of base64.`, "format");
  const fp = await fingerprint(raw);
  if (text(k.fingerprint) !== fp) throw new FileRefused(`${name}'s key file: the fingerprint it states is not its public key's.`, "format");
  return { name, public_key: pub, fingerprint: fp };
}

/** Add a reviewer to the drive's list: one row signed by the open key, checked with the whole list, written to the programme
 *  file (every file or none). person: publicHalf(); kind: design or code. Returns the row written. */
export async function addReviewer(drive, who, person, kind, at) {
  if (!REVIEWER_KINDS.includes(kind)) throw new FileRefused(`A reviewer reviews ${REVIEWER_KINDS.join(" or ")}, not ${JSON.stringify(kind)}.`, "blocked");
  const groups = await drive.groups();
  const by = await adderOf(groups, who);
  if (!by.ok) throw new FileRefused(by.why, "identity");
  const p = programmeOf(groups);
  if ((p.reviewers || []).some((r) => r.name === person.name && r.kind === kind)) {
    throw new FileRefused(`${person.name} is already on the list as a ${kind} reviewer; nothing is written over a row.`, "blocked");
  }
  const row = await signReviewer(who.key, { name: person.name, kind, public_key: person.public_key, fingerprint: person.fingerprint, added_at: at, added_by: by.name, signature: "" });
  const check = await verifyReviewers([...(p.reviewers || []), row], registryOf(p));
  const last = check[check.length - 1];
  if (last.problem) throw new FileRefused(`Not added: ${last.problem}`, "identity");
  const s = await openToWrite(drive, PATH, FILE, by.name);
  try {
    const summary = `adds ${row.name} as a ${kind} reviewer (key ${readable(row.fingerprint)}), signed by ${by.name} as ${by.as}`;
    await s.change(summary, (db) => db.run("INSERT INTO reviewer VALUES (?, ?, ?, ?, ?, ?, ?)",
      [row.name, row.kind, row.public_key, row.fingerprint, row.added_at, row.added_by, row.signature]));
    await writeAll([s], [summary]);
  } finally { await s.close(); }
  return row;
}

// ------------------------------------------------------------------ the panel

const st = { person: null, kind: "design", msg: null };

/** The reviewers list and the add form, for a drive (ctx.drive) and the open key (ctx.identity.who). */
export function panel(ctx) {
  const box = h("div", { "data-testid": "reviewers" }, h("p", { class: "tn-help" }, "Reading the reviewers list…"));
  draw(box, ctx).catch((e) => box.replaceChildren(section("Reviewers", banner("error", "The reviewers list could not be read.", e.message))));
  return box;
}

async function draw(box, ctx) {
  const groups = await ctx.drive.groups();
  const p = programmeOf(groups);
  const who = ctx.identity && ctx.identity.who;
  const redraw = () => draw(box, ctx);
  const intro = h("p", {}, "Who may make the design official: a design reviewer seals a group and releases a design, a code reviewer merges code. The programme manager adds the first; any reviewer adds more. Nothing on the list is ever changed or taken off.");
  if (!p) { box.replaceChildren(section("Reviewers", intro, banner("warn", "No reviewers list.", `This drive holds no programme file (${PATH}/${FILE}).`))); return; }
  const verdicts = await verifyReviewers(p.reviewers || [], registryOf(p));
  const list = table([
    { label: "Name", render: (v) => h("span", { "data-testid": `reviewer-${v.reviewer.kind}-${v.reviewer.name}` }, v.reviewer.name) },
    { label: "Reviews", render: (v) => v.reviewer.kind },
    { label: "Key", render: (v) => h("code", {}, readable(v.reviewer.fingerprint || "0".repeat(32))) },
    { label: "Added by", render: (v) => v.reviewer.added_by },
    { label: "When", render: (v) => v.reviewer.added_at.replace("T", " ").replace(/\.\d+Z$/, "Z") },
    { label: "Holds", render: (v) => (v.problem ? badge("does not hold", "error") : badge("holds", "ok")) },
    { label: "Why not", render: (v) => text(v.problem) },
  ], verdicts, { testid: "reviewers-list", empty: "Nobody yet: the programme manager adds the first reviewer." });
  const by = await adderOf(groups, who);
  box.replaceChildren(section("Reviewers", intro, list, addForm(ctx, by, redraw)));
}

function addForm(ctx, by, redraw) {
  if (!by.ok) return h("div", { "data-testid": "reviewers-add" }, h("h3", {}, "Add a reviewer"), h("p", { class: "tn-help", "data-testid": "reviewers-add-why" }, by.why));
  const msg = h("div", { "data-testid": "reviewers-msg" }, st.msg ? banner(st.msg[0], st.msg[1], st.msg[2]) : null);
  const pick = fileButton("Their key file…", async (files) => {
    st.msg = null;
    try { st.person = await publicHalf(await files[0].text()); } catch (e) { st.person = null; st.msg = ["error", "Not read.", e.message]; }
    redraw();
  }, { accept: ".tnkey,application/json", testid: "reviewers-key" });
  const kind = choice("Reviews", REVIEWER_KINDS.map((k) => [k, k === "design" ? "design (seals and releases)" : "code (merges code)"]),
    { value: st.kind, testid: "reviewers-kind", help: "A design reviewer seals a group and releases a design; a code reviewer merges code.", onChange: (v) => { st.kind = v; } });
  const add = button("Add to the list", async () => {
    try {
      const row = await addReviewer(ctx.drive, ctx.identity.who, st.person, st.kind, new Date().toISOString());
      st.msg = ["ok", "Added.", `${row.name} is on the list as a ${row.kind} reviewer, signed by ${row.added_by}.`]; st.person = null;
      if (ctx.changed) await ctx.changed();
    } catch (e) { st.msg = ["error", "Not added.", e.message]; }
    redraw();
  }, { kind: "primary", testid: "reviewers-add-button", disabled: !st.person, title: "Add to the list" });
  return h("div", { "data-testid": "reviewers-add" }, h("h3", {}, "Add a reviewer"),
    h("p", { class: "tn-help" }, `You add as ${by.name} (${by.as}). Pick the person's key file: only its public half is read. Read the key's fingerprint back to them before you add them.`),
    toolbar(pick),
    st.person ? h("div", { "data-testid": "reviewers-person" }, kv([["Name", st.person.name], ["Key", h("code", {}, readable(st.person.fingerprint))]])) : null,
    kind.el, toolbar(add), msg);
}
