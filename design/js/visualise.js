// visualise.js -- TRI-NETRA 3.0, Visualise (docs/PLAN_3_0.md, workstream B). Registered once on the shell's rail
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

export const SCREEN = { id: "visualise", label: "Visualise", workstream: "B",
  what: "A run in 2D and 3D: the orbit, the satellite and its attitude, the ground track and the time series, on one time slider." };

export function view(ctx) {
  return h("div", { "data-testid": "screen-visualise" },
    section(SCREEN.label, h("p", {}, SCREEN.what),
      banner("info", "Not filled yet.", "This screen is part of TRI-NETRA 3.0 and is being written. Everything you can do today is under Workspaces."),
      ctx && ctx.design ? h("p", { class: "tn-help" }, `It will open on the design that is open now.`)
        : h("p", { class: "tn-help" }, "Open a design above first.")));
}
