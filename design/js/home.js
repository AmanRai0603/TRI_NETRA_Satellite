// home.js -- TRI-NETRA 3.0, Home (docs/PLAN_3_0.md §5 C2, workstream C): Home by role, with what is waiting. The person picks the
// view they want, learner, editor or reviewer (the owner's choice for C2: picked by the person, never worked out from a key), and
// this computer remembers it. Each view lists what is waiting for that role, from the open design and the drive, and leads to the
// screen that does it.
//
// The contract every 3.0 screen keeps with the shell:
//   SCREEN = { id, label, workstream, what }: its place on the rail (id is also its data-screen and its testid, screen-<id>);
//   view(ctx) returns the screen's element. ctx is the shell's: { design (the open design, see.js's model, or null), db (its
//   sql.js database, or null), SQL, mode ("page" | "app"), identity, groups, drive (the drive the editing code writes, or null),
//   go(nodeKey) (open a node's page), show(screenId) (open another screen of the rail), screen(name) (name the screen for its
//   tour and guide), rolesOf (mywork.js's, for the roles a key holds in the drive's groups) }.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, section, banner, button, toolbar, table, kv } from "./tn_ui.js";

export const SCREEN = { id: "home", label: "Home", workstream: "C",
  what: "What is waiting for you, by the role you choose: a learner's chapters, an editor's work, a reviewer's queue." };

export const ROLES = [
  ["learner", "Learner", "Read the design chapter by chapter: what each part is, how it works and where it is used."],
  ["editor", "Editor", "Change the design: your nodes, and the proposals you write and share for review."],
  ["reviewer", "Reviewer", "Make changes official: the proposals waiting for you, and the releases the design is built from."],
];
const STORED = "trinetra.home.role";
function remembered() { try { return localStorage.getItem(STORED); } catch (e) { return null; } }
function remember(v) { try { localStorage.setItem(STORED, v); } catch (e) { /* a private window: asked again next time */ } }

/** The role Home shows: the one this computer remembers, else learner (the view that needs nothing of you). */
export function currentRole() { const r = remembered(); return ROLES.some(([id]) => id === r) ? r : "learner"; }

/** How many of a node's content rows of a section it holds: Learn counts the explanation written so far. */
function hasSection(n, section) { return (n.body.content || []).some((r) => r[0] === section && String(r[2] || "").trim()); }

function learner(ctx) {
  const see = ctx.design;
  const rows = see.groups.map((g) => {
    const ids = (see.perGroup.get(g.id) || { ids: [] }).ids;
    return { id: g.id, nodes: ids.length, explained: ids.filter((id) => hasSection(see.nodes.get(id), "explain")).length };
  });
  const total = rows.reduce((a, r) => a + r.nodes, 0), explained = rows.reduce((a, r) => a + r.explained, 0);
  return [
    h("p", {}, `${see.groups.length} chapters, one for each group of the design. ${explained} of ${total} nodes have their explanation written; the rest show as a gap to propose.`),
    toolbar(button("Open Learn", () => ctx.show("learn"), { kind: "primary", testid: "home-open-learn" }), button("Open Connections", () => ctx.show("connections"), { testid: "home-open-connections" })),
    table([{ key: "id", label: "Chapter", mono: true }, { key: "nodes", label: "Sections (nodes)" }, { key: "explained", label: "Explained" }], rows,
      { testid: "home-chapters", onRow: () => ctx.show("learn") }),
  ];
}

function editor(ctx) {
  const see = ctx.design, who = ctx.identity && ctx.identity.who;
  const out = [];
  if (!who) {
    out.push(banner("info", "Your key is not open.", "Your nodes, and the proposals you write, are found by your key. Open it in My work.",
      button("Open My work", () => ctx.show("mywork"), { kind: "primary", testid: "home-open-mywork" })));
  } else {
    const mine = [...see.nodes.values()].filter((n) => n.owner === who.name);
    const roles = ctx.groups && ctx.rolesOf ? ctx.rolesOf(who, ctx.groups.files || []) : [];
    out.push(kv([["You", who.name], ["Your roles in the drive", roles.length ? roles.map((r) => `${r.role} of ${r.group}`).join(", ") : "none found in the open drive"],
      ["Nodes you own in this design", String(mine.length)]]));
    out.push(toolbar(button("Open My work", () => ctx.show("mywork"), { kind: "primary", testid: "home-open-mywork" })));
    if (mine.length) out.push(table([{ key: "id", label: "Node", mono: true }, { key: "label", label: "Name" }, { key: "group", label: "Group", mono: true }], mine.slice(0, 50),
      { testid: "home-mine", onRow: (n) => ctx.go(n.id) }));
  }
  out.push(h("p", { class: "tn-help" }, "Proposals: writing a change as your own named, versioned proposal is the Edit screen's, which is being written."),
    toolbar(button("Open Edit", () => ctx.show("edit"), { testid: "home-open-edit" })));
  return out;
}

function reviewer(ctx) {
  const see = ctx.design;
  return [
    banner("info", "No queue to show yet.", "The proposals waiting for a reviewer are listed by the Review screen, which is being written; until it is, nothing is waiting here.",
      button("Open Review", () => ctx.show("review"), { testid: "home-open-review" })),
    kv([["Groups in this design", String(see.groups.length)], ["Releases left out of it", String(see.refused.length)]]),
    see.refused.length ? banner("warn", "Releases left out.", `${see.refused.length} release(s) failed their checks and are not in this design: open Programme to see them.`,
      button("Open Programme", () => ctx.show("programme"), { testid: "home-open-programme" })) : null,
  ];
}

export function view(ctx) {
  const role = currentRole();
  const body = h("div", { "data-testid": `home-${role}` });
  const pick = toolbar(...ROLES.map(([id, label, what]) => {
    const b = button(label, () => { remember(id); ctx.rerender(); }, { kind: id === role ? "primary" : "quiet", testid: `home-role-${id}`, title: what });
    b.setAttribute("aria-pressed", id === role ? "true" : "false");
    return b;
  }));
  const [, label, what] = ROLES.find(([id]) => id === role);
  if (!ctx.design) fill(body, banner("info", "Open a design above first.", "Home lists what is waiting for you in the design that is open."));
  else fill(body, ...(role === "learner" ? learner(ctx) : role === "editor" ? editor(ctx) : reviewer(ctx)));
  return h("div", { "data-testid": "screen-home" },
    section(SCREEN.label, h("p", {}, "Choose how you want to see the design. This computer remembers your choice; change it at any time."), pick,
      h("p", { class: "tn-help", "data-testid": "home-role" }, `${label}: ${what}`), body));
}
