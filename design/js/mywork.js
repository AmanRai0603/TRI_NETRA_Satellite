// mywork.js -- TRI-NETRA, who you are, your roles and My work (docs/S8_INVENTORY.md S8.10; docs/OPERATING_2_0.md section 4:
// "Who you are is your key. You open it once on each computer, with your passphrase. From the programme file and the group
// files, the application knows your roles, and opens on My work").
//
//   createIdentity(onChange)           the key you opened: held in memory for this session only; optionally remembered in this
//                                      browser as the sealed file, never unsealed (the passphrase is asked each time)
//   readGroupFile(SQL, id, bytes)      what a group file says of people: registered keys, members, frame, stages, who writes which node
//   rolesOf(who, groups)               your roles per group, each with where it comes from; registered(who, groups) says if the key is
//   workOf(model, who, groups)         your nodes, those behind (the health classes of health.js) and those unsigned, each with its one next step
//   myWorkView(ctx)                    the workspace
// The same code is used by the page (the drive folder you open) and by the installed app (the drive it built from): both give it the
// group files' bytes. The programme file does not exist on the drive yet (it comes with S8.11 and S8.12): the view says so.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, fileButton, field, checks, banner, table, section, kv } from "./tn_ui.js";
import { unlock, fingerprint, readable, KeyError } from "./tnkeys.js";
import { ORDER } from "./health.js";
import { healthOf, healthBadge } from "./see.js";
import { firstWork } from "./ease.js";
import { myIssuesSection, myPreviewsSection } from "./integrate_work.js";

const STORED = "trinetra.key.sealed";
const BEHIND = ["fails", "refused", "blocked", "open", "unproven"];
const SIGNED = ["sealed", "confirmed", "signed"];
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// ------------------------------------------------------------------ the key
function stored() { try { return localStorage.getItem(STORED); } catch (e) { return null; } }

/** A key file as the page reads it, or a refusal naming the file. */
export function parseKey(fileName, text) {
  let k;
  try { k = JSON.parse(text); } catch (e) { throw new KeyError(`${fileName} is not a TRI-NETRA key file (it cannot be read as one)`); }
  if (!k || typeof k !== "object") throw new KeyError(`${fileName} is not a TRI-NETRA key file`);
  for (const f of ["name", "public_key", "kdf_iterations", "salt", "nonce", "sealed_private"]) {
    if (k[f] === undefined || k[f] === null || k[f] === "") throw new KeyError(`${fileName} is not a TRI-NETRA key file: it has no ${f}`);
  }
  return k;
}

/** Open a sealed key with its passphrase: who you are. A wrong passphrase is refused by name (the key's owner). */
export async function openKey(k, passphrase) {
  const key = await unlock(k, passphrase);
  return { name: k.name, public_key: k.public_key, fingerprint: await fingerprint(unb64(k.public_key)), key };
}

/** The key you opened, and the means to open one. onChange() redraws the screens once a key is opened or closed. */
export function createIdentity(onChange) {
  const id = { who: null, pending: null, remembered: null };
  const remembered = () => {
    const t = stored();
    if (!t) return null;
    try { return { name: parseKey("the remembered key", t).name, text: t }; } catch (e) { return null; }
  };
  id.remembered = remembered();
  id.refresh = () => { id.remembered = remembered(); return id.remembered; };     // read again where it is shown: another window may have changed it
  // a key remembered or forgotten in another window of this browser is seen here at once, without reloading the page
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("storage", (e) => { if (e.key === STORED || e.key === null) { id.refresh(); if (!id.who) onChange(); } });    // with a key open, it is not shown
  }
  id.read = async (file) => {                              // a key file chosen: held until its passphrase comes
    const text = await file.text();
    id.pending = { file: file.name, text, key: parseKey(file.name, text) };
    return id.pending;
  };
  id.unlock = async (passphrase, remember) => {
    if (!id.pending) throw new KeyError("choose your key file first");
    const who = await openKey(id.pending.key, passphrase);
    id.who = who;
    if (remember) { try { localStorage.setItem(STORED, id.pending.text); } catch (e) { /* private window: asked again next time */ } id.remembered = remembered(); }
    id.pending = null;
    onChange();
  };
  id.useRemembered = async (passphrase) => {
    if (!id.remembered) throw new KeyError("no key is remembered on this computer");
    id.who = await openKey(parseKey("the remembered key", id.remembered.text), passphrase);
    onChange();
  };
  id.close = () => { id.who = null; id.pending = null; onChange(); };
  id.forget = () => { try { localStorage.removeItem(STORED); } catch (e) { /* none */ } id.remembered = null; onChange(); };
  return id;
}

// ------------------------------------------------------------------ what the group files say of people
function rows(db, sql) {
  let st;
  try { st = db.prepare(sql); } catch (e) { return []; }          // a table this file's format does not have
  try { const out = []; while (st.step()) out.push(st.get()); return out; } finally { st.free(); }
}

/** A group file's people: sql.js reads the bytes; nothing is changed. */
export function readGroupFile(SQL, id, bytes) {
  const db = new SQL.Database(bytes);
  try {
    return {
      id,
      keys: rows(db, 'SELECT "name", "role", "public_key", "fingerprint", "deputy_of" FROM member_key ORDER BY "name"').map(([name, role, publicKey, fp, deputyOf]) => ({ name, role, publicKey, fingerprint: fp, deputyOf })),
      members: rows(db, 'SELECT "name", "role" FROM member ORDER BY "name"').map(([name, role]) => ({ name, role })),
      memberNodes: rows(db, 'SELECT "node", "author" FROM member_node ORDER BY "node"').map(([node, author]) => ({ node, author })),
      stages: rows(db, 'SELECT "id", "label", "owner" FROM stage ORDER BY "id"').map(([sid, label, owner]) => ({ id: sid, label, owner })),
      frame: rows(db, 'SELECT "subsystem_engineer", "deputy" FROM group_frame')[0] || [null, null],
    };
  } finally { db.close(); }
}

/** The names a person goes by in a group: their key's name, and the name it is registered under. */
function namesOf(who, groups) {
  const names = new Set([who.name]);
  for (const g of groups) for (const k of g.keys) if (k.publicKey === who.public_key) names.add(k.name);
  return names;
}

/** Whether this key is registered in any group's registry (by its public key, never by the name it says). */
export const registered = (who, groups) => groups.some((g) => g.keys.some((k) => k.publicKey === who.public_key));

/** Your roles, group by group: [{ group, role, from: [where it comes from] }]. */
export function rolesOf(who, groups) {
  const names = namesOf(who, groups);
  const out = [];
  for (const g of groups) {
    const mine = new Map();
    const add = (role, from) => { if (!role) return; if (!mine.has(role)) mine.set(role, []); if (!mine.get(role).includes(from)) mine.get(role).push(from); };
    for (const k of g.keys) if (k.publicKey === who.public_key) add(k.role, "your key is registered");
    if (names.has(g.frame[0])) add("subsystem engineer", "the group's frame");
    if (names.has(g.frame[1])) add("deputy", "the group's frame");
    for (const m of g.members) if (names.has(m.name)) add(m.role, "the group's member list");
    for (const s of g.stages) if (names.has(s.owner)) add("stage owner", `stage ${s.label || s.id}`);
    for (const [role, from] of mine) out.push({ group: g.id, role, from });
  }
  return out;
}

// ------------------------------------------------------------------ your work, from the design the screens already read
function nextStep(id, cls, node) {
  if (cls === "fails") return `Fix ${id}: a closure it decides does not hold`;
  if (cls === "refused") return `Correct ${id}: its value is outside its own range, or its method stopped`;
  if (cls === "blocked") return `Unblock ${id}: ${node && node.cause && node.cause.length ? node.cause.join(", ") : "a node it reads"} has no value yet`;
  if (cls === "open") return `Decide ${id}: it is not decided yet`;
  return `Sign ${id}: its release is not signed by a person`;
}

/** What is yours and behind, computed from the open design (the health map of each case) and the group files; nothing is invented.
 *  mine: your nodes; behind: those whose health is failing, refused, blocked, open or unproven, worst first; unsigned: those whose
 *  release no person has signed. errors: a case whose health could not be worked out, by name. */
export function workOf(model, who, groups) {
  const names = namesOf(who, groups);
  const authored = new Map();
  for (const g of groups) for (const m of g.memberNodes) if (!authored.has(m.node)) authored.set(m.node, m.author);
  const mine = [...model.nodes.values()].filter((n) => names.has(n.owner) || names.has(authored.get(n.id)))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const cases = [...model.cases.keys()].filter((c) => c !== "case_template");
  const health = new Map();
  const errors = [];
  for (const c of cases) {
    const got = healthOf(model, c);
    if (got.error) { errors.push(`${c}: ${got.error}`); continue; }
    for (const n of got.result.nodes) {
      const was = health.get(n.id);
      if (!was) health.set(n.id, { cls: n.health, node: n, case: c });
      else if (ORDER.indexOf(n.health) < ORDER.indexOf(was.cls)) health.set(n.id, { cls: n.health, node: n, case: c });
    }
  }
  const behind = mine.filter((n) => health.has(n.id) && BEHIND.includes(health.get(n.id).cls))
    .map((n) => { const x = health.get(n.id); return { id: n.id, group: n.group, label: n.label, health: x.cls, why: x.node.why[0] || "", case: x.case, next: nextStep(n.id, x.cls, x.node) }; })
    .sort((a, b) => ORDER.indexOf(a.health) - ORDER.indexOf(b.health) || (a.id < b.id ? -1 : 1));
  const unsigned = mine.filter((n) => n.sealed && !SIGNED.includes(n.sealed))
    .map((n) => ({ id: n.id, group: n.group, label: n.label, release: n.release, sealed: n.sealed, next: `Sign ${n.id}: its release${n.release ? ` ${n.release}` : ""} is ${n.sealed}, not signed by a person` }));
  return { mine, behind, unsigned, errors, cases };
}

// ------------------------------------------------------------------ the screens
const LATER = [
  { testid: "mywork-later-requests", title: "Requests", text: "Contract changes waiting for you show on each node's page (Node) until you acknowledge them. They are not read here, in My work, yet; none is invented." },
  { testid: "mywork-later-releases", title: "Releases waiting at your valve", text: "Design releases waiting for you to review and pass are not read here yet." },
  { testid: "mywork-later-decisions", title: "Decisions due", text: "Programme decisions due from you are not read here yet." },
];

function keyPanel(ctx) {
  const id = ctx.identity;
  const msg = h("div", { "data-testid": "key-message" });
  const chosen = h("p", { class: "tn-help", "data-testid": "key-chosen" }, id.pending ? `Key file: ${id.pending.key.name} (${id.pending.file})` : "No key file chosen yet.");
  const pass = field("Your passphrase", { testid: "key-passphrase", secret: true,
    help: "The passphrase you chose when your key was made. It opens the key here, on this computer; it is never stored or sent anywhere. A wrong one is refused." });
  const keep = checks("On this computer", [["remember", "Remember this key file in this browser"]], { testid: "key-remember",
    help: "Keeps only the sealed key file (still locked) in this browser's storage, so you can skip choosing the file next time. The passphrase is asked every time, and the opened key is held in memory only." });
  const refuse = (e) => fill(msg, h("div", { "data-testid": "key-refused" }, banner("error", "The key was not opened.", e && e.message ? e.message : String(e))));
  const pick = async (files) => {
    fill(msg);
    try { const p = await id.read(files[0]); fill(chosen, `Key file: ${p.key.name} (${p.file})`); } catch (e) { id.pending = null; fill(chosen, "No key file chosen yet."); refuse(e); }
  };
  const open = async () => { try { await id.unlock(pass.value, keep.values.includes("remember")); } catch (e) { refuse(e); } };
  const useRemembered = async () => { try { await id.useRemembered(pass.value); } catch (e) { refuse(e); } };
  if (id.refresh) id.refresh();
  const mem = id.remembered ? h("div", { "data-testid": "key-remembered" },
    banner("info", `${id.remembered.name}'s key is remembered on this computer.`, "Only its sealed file is kept; type your passphrase to open it.",
      button("Use the remembered key", useRemembered, { kind: "primary", testid: "key-use-remembered", title: "Open the remembered key with the passphrase typed below" }),
      button("Forget it", id.forget, { kind: "quiet", testid: "key-forget", title: "Remove the remembered key file from this browser" }))) : null;
  return section("Who you are",
    banner("info", "Open your key.", "Your key is who you are here: choose your key file and type your passphrase. From the group files of the drive the application then knows your roles, and My work shows what needs you."),
    mem,
    h("div", { class: "tn-stack" }, fileButton("Open your key file…", pick, { accept: ".tnkey,application/json", testid: "open-key" }), chosen, pass.el, keep.el,
      button("Unlock", open, { kind: "primary", testid: "key-unlock", title: "Open the chosen key file with this passphrase" })),
    msg);
}

function whoPanel(ctx) {
  const who = ctx.identity.who;
  const g = ctx.groups;                                   // null when no drive's group files were read
  const parts = [kv([["Name", h("span", { "data-testid": "who-name" }, who.name)],
    ["Fingerprint", h("span", { class: "tn-mono", "data-testid": "who-fingerprint", title: who.fingerprint }, readable(who.fingerprint))]]),
  h("p", { class: "tn-help" }, "Your key is open for this session, in memory only. Closing it, or closing this page, forgets it.")];
  if (!g) {
    parts.push(banner("info", "Your roles need the drive.", "Roles come from the drive's group files, and only a design is open. Open the drive folder (or, in the installed application, build today's design from it) and your roles are shown here."));
  } else {
    const roles = rolesOf(who, g.files);
    if (!g.files.length) parts.push(banner("warn", "The drive has no group files.", "No group file could be read in the drive's groups folder, so no role is known."));
    else if (!registered(who, g.files)) {
      parts.push(h("div", { "data-testid": "who-unregistered" }, banner("warn", `${who.name}: this key is registered nowhere.`,
        `Its fingerprint ${readable(who.fingerprint)} is in no group's registered keys on this drive (${g.files.map((x) => x.id).join(", ")}). Ask the owner of your group to register it; until then you have no role and no work here.`)));
    }
    parts.push(table([{ label: "Group", key: "group" }, { label: "Role", key: "role" }, { label: "Where it comes from", render: (r) => r.from.join("; ") }], g.files.length && registered(who, g.files) ? roles : [],
      { testid: "who-roles", empty: g.files.length ? "No role is registered for this key." : "No group file was read." }));
    if (g.unread.length) parts.push(banner("warn", "Some group files could not be read.", g.unread.join("; ")));
    parts.push(h("p", { class: "tn-help" }, "The programme file, which names the programme manager, the system engineer and their deputies, is not on the drive yet. Roles here are the groups' own."));
  }
  parts.push(button("Close my key", ctx.identity.close, { kind: "quiet", testid: "key-close", title: "Forget the opened key from memory" }));
  return h("div", { "data-testid": "who" }, section("Who you are", parts));
}

function behindTable(ctx, w) {
  return section("Your nodes that are behind",
    h("p", { class: "tn-help" }, "The nodes you own whose health, in any case of the open design, is failing, refused, blocked, open or unproven, worst first. Each names its one next step."),
    w.errors.length ? banner("warn", "A health map could not be worked out.", w.errors.join("; ")) : null,
    table([{ label: "Node", render: (r) => button(r.id, () => ctx.go(r.id), { kind: "quiet", title: `Open ${r.id}: ${r.label}` }) }, { label: "Group", key: "group" },
      { label: "Health", render: (r) => healthBadge(r.health) }, { label: "Why", render: (r) => r.why }, { label: "Next step", render: (r) => r.next }],
    w.behind, { testid: "mywork-behind", empty: "Nothing of yours is behind." }));
}

function unsignedTable(ctx, w) {
  return section("Your nodes that are unsigned",
    h("p", { class: "tn-help" }, "The nodes you own whose release no person has signed (a converted baseline stays unsigned until one does)."),
    table([{ label: "Node", render: (r) => button(r.id, () => ctx.go(r.id), { kind: "quiet", title: `Open ${r.id}: ${r.label}` }) }, { label: "Group", key: "group" }, { label: "Next step", render: (r) => r.next }],
      w.unsigned, { testid: "mywork-unsigned", empty: "Nothing of yours is unsigned." }));
}

/** The My work workspace. ctx: { model, identity, groups: { files, unread } | null, go(nodeId), screen(name), drive (the drive to read issues
 *  and answers from, or null), design (the open design: which release of each group it holds) }. */
export function myWorkView(ctx) {
  if (!ctx.identity.who) {
    ctx.screen("mywork-key");
    return h("div", { "data-testid": "mywork" }, keyPanel(ctx));
  }
  ctx.screen("mywork");
  const files = ctx.groups ? ctx.groups.files : [];
  const w = workOf(ctx.model, ctx.identity.who, files);
  const unknownOwners = !ctx.groups ? banner("info", "Only the design's own owners are used.", "Which nodes you write comes from the drive's group files too; open the drive folder to include them.") : null;
  const first = firstWork(w);                         // 8.1 and 8.2: it opens on what needs you now, one step, named
  const next = h("div", { "data-testid": "mywork-next" }, first
    ? banner("warn", "Your next step:", first.text, button(`Open ${first.id}`, () => ctx.go(first.id), { kind: "primary", testid: "mywork-next-open", title: `Open ${first.id}'s page` }))
    : banner("ok", "Nothing needs you now.", "None of your nodes is behind or unsigned."));
  return h("div", { "data-testid": "mywork" }, next, whoPanel(ctx), unknownOwners,
    h("p", { "data-testid": "mywork-count" }, `${w.mine.length} node(s) are yours: ${w.behind.length} behind, ${w.unsigned.length} unsigned.`),
    behindTable(ctx, w), unsignedTable(ctx, w),
    myIssuesSection(ctx), myPreviewsSection(ctx),       // W11 and W7 (integrate_work.js): read from the drive's issues/ and integration/
    LATER.map((x) => h("div", { "data-testid": x.testid }, section(x.title, banner("info", `${x.title}: not read here yet.`, x.text)))));
}

