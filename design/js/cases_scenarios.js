// cases_scenarios.js -- TRI-NETRA 3.0, cases, scenarios and the algorithm library (docs/PLAN_3_0.md, workstream B). Registered once on the shell's rail
// (shell_app.js, the screens of 3.0); workstream B fills this file and only this file. Until then it is a placeholder
// that says, in words, what the screen will hold.
//
// The contract every 3.0 screen keeps with the shell:
//   SCREEN = { id, label, workstream, what }: its place on the rail (id is also its data-screen and its testid, screen-<id>);
//   view(ctx) returns the screen's element. ctx is the shell's: { design (the open design, see.js's model, or null), db (its
//   sql.js database, or null), SQL, mode ("page" | "app"), identity, groups, drive (the drive the editing code writes, or null),
//   go(nodeKey) (open a node's page), screen(name) (name the screen for its tour and guide) }.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, section, banner } from "./tn_ui.js";

export const SCREEN = { id: "cases_scenarios", label: "Cases and scenarios", workstream: "B",
  what: "Any case with any compatible scenario, a scenario editor with an algorithm per slot, and the algorithm library with a compare in each slot." };

export function view(ctx) {
  return h("div", { "data-testid": "screen-cases_scenarios" },
    section(SCREEN.label, h("p", {}, SCREEN.what),
      banner("info", "Not filled yet.", "This screen is part of TRI-NETRA 3.0 and is being written. Everything you can do today is under Workspaces."),
      ctx && ctx.design ? h("p", { class: "tn-help" }, `It will open on the design that is open now.`)
        : h("p", { class: "tn-help" }, "Open a design above first.")));
}
