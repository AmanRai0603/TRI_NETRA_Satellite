// data_in_view.js -- TRI-NETRA, the screens of bringing data in (docs/OPERATING_2_0.md section 7; docs/S8_INVENTORY.md S8.13) and the live
// view of a node being written (section 8, point 4). The logic is data_in.js and ease.js; every control is tn_ui.js.
//
//   nodeDataIn(ctx)    "Bring data in" under the node being written: a value with its unit, a range or a spread; a formula as written; a table
//                      pasted or a CSV dropped (test vectors and results); a lookup table from a datasheet (a catalogue part's figures, in
//                      SI); a source dropped beside the node; a similar node or a template
//   liveView(ctx)      the node's answer and every node and closure it moves in today's design, as it is typed (nothing is written)
//   caseIn(ctx)        a customer's case CSV in the fixed format, checked by line and key, written to the drive's cases/ folder
// Each change is one change of the node's file (undo takes it back, the browser keeps it until it is saved); a refusal changes nothing.
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, fileButton, field, choice, banner, badge, table, section, toolbar, download } from "./tn_ui.js";
import { readQuantity, readFormula, formulaCode, drawParts, readTable, fixturesFrom, readCaseCsv, caseBytes, similarNodes, copyFields, copyInputs,
  methodTemplate, sourceFile, lookupFrom, lookupsOf, DataRefused } from "./data_in.js";
import { liveImpact, vectorWords, num } from "./ease.js";
import { setField, setInputs, setFixtures, pcodeCheck, tryIt } from "./node_model.js";
import { CATALOG } from "./node_catalog.js";
import { TNDB_SCHEMA } from "./tndb_schema.js";

const SYM = new Map(CATALOG.units.map(([n, s]) => [n, s.replace(/\./g, " ")]));        // N.m is written N m
const unitWords = (u) => (u ? `${u}${SYM.get(u) && SYM.get(u) !== u ? ` (${SYM.get(u)})` : ""}` : "the node's unit, not chosen yet");
const words = (e) => (e instanceof DataRefused ? e.message : `${e.message || e}`);
const refusedBox = (testid, e) => h("div", { "data-testid": testid }, banner("error", "Not taken.", words(e)));
const blank = (s) => s === null || s === undefined || String(s).trim() === "";

/** "Bring data in". ctx: { doc() (the node as its file holds it now), who, readOnly, design (see.js model), nodeId,
 *  change(summary, fn(db)) (one change of the file, then the screen is drawn again) }. */
export function nodeDataIn(ctx) {
  const doc = ctx.doc();
  const parts = [h("p", { class: "tn-help" }, "Whatever you already have, as it is: a number with its unit, a formula as written, a table from a spreadsheet, a CSV from your own tool, a datasheet. Each is checked before it is taken, and taken as one change you can undo.")];
  if (ctx.readOnly) return h("div", { "data-testid": "data-in" }, banner("info", "Read only.", "This node is open for reading: nothing can be brought in."));
  const refreshers = [];
  if (doc.kind === "declared" || doc.kind === "kpi" || doc.kind === "evidence") parts.push(valuePart(ctx, doc, refreshers));
  if (doc.kind === "computed" || !doc.kind) parts.push(formulaPart(ctx, doc, refreshers));
  if (doc.kind === "computed") parts.push(tablePart(ctx, doc));
  parts.push(lookupPart(ctx, doc), sourcePart(ctx, doc), similarPart(ctx, doc));
  const el = h("div", { "data-testid": "data-in" }, parts);
  el.refresh = () => { for (const f of refreshers) f(); };         // a field of the node changed (its unit, say): what is typed here is read again
  return el;
}

// ------------------------------------------------------------------ a single number, a range, a spread (section 7, rows 5 and 6)
function valuePart(ctx, doc, refreshers) {
  let unit = doc.content["output.unit"] || "";
  const out = h("div", { "data-testid": "di-value-read" });
  let got = null, go = null;
  const show = (text) => {
    got = null;
    if (blank(text)) { fill(out); if (go) go.disabled = true; return; }
    try {
      got = readQuantity(text, { unit });
      const n = (x) => `${num(x)} ${SYM.get(unit) || ""}`.trim();
      fill(out, banner("ok", "Read as:", got.open
        ? `an open value${got.value !== null ? ` around ${n(got.value)}` : ""}, from ${n(got.lo)} to ${n(got.hi)}${got.source ? `; its source: ${got.source}` : ""}.`
        : `${n(got.value)}${got.written && got.written !== SYM.get(unit) ? `, converted from ${got.written}` : ""}${got.source ? `; its source: ${got.source}` : ""}.`));
    } catch (e) { fill(out, refusedBox("di-value-refused", e)); }
    if (go) go.disabled = !got;
  };
  const f = field("The value, with its unit", { testid: "di-value", mono: true, placeholder: "550 km; Wertz 1978, p. 41",
    help: `Type it as you would write it: 550 km, 30 mN m s, 0.01 deg. Unsure? A range, 2e-13 to 9e-12, or a spread, 0.8 ± 10%. Its source after a ;. It is converted to ${unitWords(unit)}; a unit of another kind is refused.`,
    onInput: show });
  refreshers.push(() => { const now = ctx.doc().content["output.unit"] || ""; if (now !== unit) { unit = now; show(f.value); } });
  go = button("Take this value", () => {
    if (!got) return;
    const q = got;
    ctx.change(q.open ? "a range typed" : "a value typed", (db) => {
      if (q.value !== null) setField(db, "value.number", String(q.value), ctx.who);
      if (q.open) {
        setField(db, "output.lower", String(q.lo), ctx.who); setField(db, "output.upper", String(q.hi), ctx.who);
        setField(db, "output.reason_lower", `the low end of the range typed: ${q.text}`, ctx.who); setField(db, "output.reason_upper", `the high end of the range typed: ${q.text}`, ctx.who);
      }
      if (q.source) setField(db, "value.source", q.source, ctx.who);
    });
  }, { kind: "primary", testid: "di-value-apply", disabled: true, title: "Write the value (and its range and source) into the node, as one change" });
  return section("A number, or a range you are unsure of", f.el, out, toolbar(go),
    unit ? null : banner("info", "", "Choose the node's unit first (Inputs and output, Its unit): a number is converted into it."));
}

// ------------------------------------------------------------------ a formula as written (row 1)
const draw = (text) => h("span", { class: "tn-mono", "data-testid": "di-formula-drawn" }, drawParts(text).map((p) => (p.k === "sup" ? h("sup", {}, p.t) : p.k === "name" ? h("i", {}, p.t) : ` ${p.t} `.replace(/^ (\d)/, "$1"))));
const fs = { text: "", units: {}, answer: "" };
function formulaPart(ctx, doc, refreshers) {
  const out = h("div", {}), unitsBox = h("div", { class: "tn-stack" }), check = h("div", { "data-testid": "di-formula-check" });
  let unitNow = doc.content["output.unit"] || "";
  const answerUnit = () => unitNow;
  let go = null, ready = null;
  const verdict = () => {
    ready = null;
    if (go) go.disabled = true;
    let f;
    try { f = readFormula(fs.text); } catch (e) { fill(check); return; }
    try {
      const code = formulaCode(f, { units: fs.units, unit: answerUnit() || fs.answer, name: ctx.nodeId });
      const p = pcodeCheck(code, f.symbol, []);
      if (p.problems.length) { fill(check, refusedBox("di-formula-refused", new DataRefused(`The units do not agree: ${p.problems.join("; ")}. Check each input's unit and the answer's.`))); return; }
      ready = { f, code };
      fill(check, banner("ok", "The method checks.", `Its units agree: ${f.symbol} comes out in ${answerUnit() ? unitWords(answerUnit()) : fs.answer}.`), h("pre", { class: "tn-mono" }, code));
      if (go) go.disabled = false;
    } catch (e) { fill(check, refusedBox("di-formula-refused", e)); }
  };
  const show = (text) => {
    fs.text = text;
    fill(unitsBox); fill(check);
    if (blank(text)) { fill(out); verdict(); return; }
    let f;
    try { f = readFormula(text); } catch (e) { fill(out, refusedBox("di-formula-refused", e)); verdict(); return; }
    fill(out, h("p", {}, "Drawn: ", draw(text)), h("p", { "data-testid": "di-formula-inputs" }, `Its answer is ${f.symbol}; it reads ${f.inputs.join(", ") || "nothing"}.`));
    const have = new Map((doc.inputs || []).map((i) => [i.name, i]));
    for (const n of f.inputs) {
      if (fs.units[n] === undefined && have.get(n) && have.get(n).unit && SYM.get(have.get(n).unit)) fs.units[n] = SYM.get(have.get(n).unit);
      unitsBox.append(field(`The unit of ${n}`, { testid: `di-unit-${n}`, mono: true, value: fs.units[n] || "", placeholder: "kg/m^3",
        help: `What ${n} is measured in, as you write it (1 for a plain number). It is asked once; the method states it.`, onInput: (v) => { fs.units[n] = v; verdict(); } }).el);
    }
    if (!answerUnit()) unitsBox.append(field(`The unit of ${f.symbol}`, { testid: "di-unit-answer", mono: true, value: fs.answer, placeholder: "N m",
      help: "The answer's unit. Choosing it under Inputs and output (Its unit) sets it for the node.", onInput: (v) => { fs.answer = v; verdict(); } }).el);
    verdict();
  };
  const x = field("The formula, as written", { testid: "di-formula", mono: true, value: fs.text, placeholder: "y = a * x^2 + b",
    help: "Type it as it is in the paper, the book or your notes: its answer, =, and how it is worked out. Its inputs are found, each unit is asked, and the method is written and checked from it.",
    onInput: show });
  go = button("Make it the method", () => {
    if (!ready) return;
    const { f, code } = ready;
    const keep = new Map((doc.inputs || []).map((i) => [i.name, i]));
    const inputs = f.inputs.map((n) => keep.get(n) || { name: n, from_node: "", quantity: null, unit: null });
    ctx.change("a formula typed", (db) => {
      setField(db, "relation.expression", `${f.symbol} = ${f.expression}`, ctx.who);
      setField(db, "output.symbol", f.symbol, ctx.who);
      setField(db, "code.pseudocode", code, ctx.who);
      setInputs(db, inputs);
    });
  }, { kind: "primary", testid: "di-formula-apply", disabled: true, title: "Write the relation, the answer's symbol, the inputs and the method into the node, as one change" });
  show(fs.text);
  refreshers.push(() => { const now = ctx.doc().content["output.unit"] || ""; if (now !== unitNow) { unitNow = now; show(fs.text); } });
  return section("A formula from a paper, a book or your notes", x.el, out, unitsBox, check, toolbar(go),
    h("p", { class: "tn-help" }, "Each input it reads is then bound to the node it comes from, under Inputs and output; the checks say which are not yet."));
}

// ------------------------------------------------------------------ a table pasted, a CSV dropped (rows 2 to 4)
const ts = { text: "", how: "example", source: "", where: "", tolerance: "1e-6", file: "" };
function tablePart(ctx, doc) {
  const out = h("div", { "data-testid": "di-table-preview" });
  let go = null, got = null;
  const show = () => {
    got = null;
    if (go) go.disabled = true;
    if (blank(ts.text)) { fill(out); return; }
    try {
      const t = readTable(ts.text);
      const fx = fixturesFrom(t, doc, { how: ts.how, source: ts.source, where: ts.where, tolerance: ts.tolerance, start: (doc.fixtures || []).length + 1 });
      const tried = tryIt({ ...doc, fixtures: fx });
      const u = SYM.get(doc.content["output.unit"]) || "";
      got = { t, fx };
      fill(out, banner("ok", `${fx.length} test vector(s) read.`, `Each in SI, marked as from ${ts.source} (${ts.where}), ${ts.how === "example" ? "a worked example in the source" : "results of your own tool"}.`),
        h("ul", { "data-testid": "di-table-tried" }, tried.runs.map((r) => h("li", {}, badge(r.pass ? "agrees" : "differs", r.pass ? "ok" : "error"), " ", vectorWords(r, u)))));
      if (go) go.disabled = false;
    } catch (e) { fill(out, refusedBox("di-table-refused", e)); }
  };
  const how = choice("Where the numbers come from", [["example", "a worked example in a source"], ["results", "results from my own MATLAB, Python or spreadsheet"]], { value: ts.how, testid: "di-table-how",
    help: "A worked example becomes test vectors marked as from that source; your own results become test vectors marked as from your tool, and the table is kept as the node's results.", onChange: (v) => { ts.how = v; show(); } });
  const text = field("Paste the cells, or drop a CSV", { testid: "di-table", multiline: true, mono: true, rows: 5, value: ts.text, placeholder: "rho\tv\tCd\tA\td\tT\nkg/m^3\tkm/s\t1\tcm^2\tmm\tuN m\n1e-12\t7.6\t2.2\t300\t50\t0.095304",
    help: "Headings first, named as the method's inputs and its answer; a second row may give units (converted to SI). Copy them in Excel or Sheets and paste, or open a CSV saved from your tool.", onInput: (v) => { ts.text = v; show(); } });
  const src = field("Its source", { testid: "di-table-source", value: ts.source, placeholder: "wertz1978", help: "A source id from the list, or the name of your tool's run.", onInput: (v) => { ts.source = v; show(); } });
  const where = field("Where in it", { testid: "di-table-where", value: ts.where, placeholder: "p. 573, example 17-1", help: "The page, table or figure; or the file and the run.", onInput: (v) => { ts.where = v; show(); } });
  const tol = field("Tolerance", { testid: "di-table-tol", mono: true, value: ts.tolerance, placeholder: "1e-6", help: "How close the method must come, as a fraction of each answer (or a column named tolerance).", onInput: (v) => { ts.tolerance = v; show(); } });
  const pick = fileButton("Open a CSV…", async (files) => { const f = files[0]; ts.file = f.name; ts.text = await f.text(); text.input.value = ts.text; show(); }, { accept: ".csv,.txt,text/csv", testid: "di-table-file" });
  go = button("Take these as test vectors", () => {
    if (!got) return;
    const { t, fx } = got;
    ctx.change(ts.how === "example" ? "a worked example pasted" : "results brought in", (db) => {
      setFixtures(db, [...(doc.fixtures || []), ...fx]);
      if (ts.how === "results") setField(db, "results.table", JSON.stringify({ columns: t.columns, rows: t.rows, numeric: t.columns.map(() => true) }), ctx.who);
    });
    ts.text = "";
  }, { kind: "primary", testid: "di-table-apply", disabled: true, title: "Add these test vectors to the node (and keep your results), as one change" });
  show();
  return section("A table, a worked example, your own results", how.el, h("div", { class: "tn-stack" }, text.el, toolbar(pick), src.el, where.el, tol.el), out, toolbar(go));
}

// ------------------------------------------------------------------ a lookup table: a catalogue part's figures (row 2)
const ls = { text: "", name: "", source: "", where: "", file: "" };
function lookupPart(ctx, doc) {
  const out = h("div", { "data-testid": "di-lookup-preview" });
  let go = null, got = null;
  const held = lookupsOf(doc);
  const show = () => {
    got = null;
    if (go) go.disabled = true;
    if (blank(ls.text)) { fill(out); return; }
    try {
      const t = lookupFrom(readTable(ls.text), { name: ls.name, source: ls.source, where: ls.where, taken: held.map((x) => x.name) });
      got = t;
      fill(out, banner("ok", `A lookup table of ${t.rows.length} row(s), by ${t.key}.`, `Each figure in SI: ${t.columns.map((c) => `${c.name} in ${c.si}${c.unit !== c.si ? ` (given in ${c.unit})` : ""}`).join("; ")}. From ${t.source} (${t.where}).${t.blanks.length ? ` Left blank, kept as none: ${t.blanks.join("; ")}.` : ""}`),
        table([{ key: "key", label: t.key, mono: true }, ...t.columns.map((c, j) => ({ label: `${c.name} (${c.si})`, render: (r) => (r.values[j] === null ? "none" : num(r.values[j])) }))], t.rows, { testid: "di-lookup-rows" }));
      if (go) go.disabled = false;
    } catch (e) { fill(out, refusedBox("di-lookup-refused", e)); }
  };
  const text = field("Paste the table, or drop a CSV", { testid: "di-lookup", multiline: true, mono: true, rows: 5, value: ls.text, placeholder: "part\th\ttorque\tmass\n\tmN m s\tmN m\tg\nRW-1\t1.77\t0.23\t60",
    help: "As the datasheet or the spreadsheet has it: the first column names each row (a part, a size, a mode), each other column is a figure; a second row gives each figure's unit (1 for a plain number). Every figure is kept in SI.", onInput: (v) => { ls.text = v; show(); } });
  const name = field("Its name", { testid: "di-lookup-name", mono: true, value: ls.name, placeholder: "wheel_figures", help: "How the node calls the table: lower case, letters, digits and _.", onInput: (v) => { ls.name = v; show(); } });
  const src = field("Its source", { testid: "di-lookup-source", value: ls.source, placeholder: "CubeSpace Gen2 actuators datasheet (2023)", help: "The datasheet, catalogue or standard the figures come from.", onInput: (v) => { ls.source = v; show(); } });
  const where = field("Where in it", { testid: "di-lookup-where", value: ls.where, placeholder: "p. 2, table 1", help: "The page, table or figure.", onInput: (v) => { ls.where = v; show(); } });
  const pick = fileButton("Open a CSV…", async (files) => { const f = files[0]; ls.file = f.name; ls.text = await f.text(); text.input.value = ls.text; show(); }, { accept: ".csv,.txt,text/csv", testid: "di-lookup-file" });
  go = button("Keep it as the node's lookup table", () => {
    if (!got) return;
    const t = got;
    const { blanks, ...kept } = t;
    ctx.change(`a lookup table brought in: ${t.name}`, (db) => {
      db.run("DELETE FROM content WHERE section = 'table' AND field = ?", [t.name]);
      db.run("INSERT INTO content (section, field, value, origin) VALUES ('table', ?, ?, ?)", [t.name, JSON.stringify(kept), `brought in by ${ctx.who}: ${t.source}, ${t.where}`]);
    });
    ls.text = ""; ls.name = "";
  }, { kind: "primary", testid: "di-lookup-apply", disabled: true, title: "Keep the table in the node, every figure in SI with its source, as one change" });
  show();
  return section("A lookup table from a datasheet or a spreadsheet",
    h("p", { class: "tn-help" }, "A catalogue part's figures, or any table the node reads a row of: kept in the node with its source, each figure in SI."),
    table([{ key: "name", label: "Lookup table", mono: true }, { key: "key", label: "By" }, { label: "Rows", render: (r) => r.rows.map((x) => x.key).join(", ") },
      { label: "Figures", render: (r) => r.columns.map((c) => `${c.name} (${c.si})`).join(", ") }, { label: "From", render: (r) => `${r.source}, ${r.where}` }],
    held, { testid: "di-lookups", empty: "The node holds no lookup table yet." }),
    h("div", { class: "tn-stack" }, text.el, toolbar(pick), name.el, src.el, where.el), out, toolbar(go));
}

// ------------------------------------------------------------------ a PDF, a picture, a datasheet (row 7)
function sourcePart(ctx, doc) {
  const msg = h("div", {});
  const cap = TNDB_SCHEMA.formats.node.max_attachment_bytes;
  const add = async (files) => {
    fill(msg);
    const file = files[0];
    try {
      const a = sourceFile({ name: file.name, type: file.type, size: file.size }, { cap });
      const bytes = new Uint8Array(await file.arrayBuffer());
      await ctx.change(`${a.code ? "the code kept as the record" : "a source"}: ${a.name}`, (db) => {
        db.run("INSERT OR REPLACE INTO attachment (name, mime, size, bytes) VALUES (?, ?, ?, ?)", [a.name, a.mime, bytes.length, bytes]);
        setField(db, `pictures.${a.name}`, JSON.stringify({ caption: a.code ? "the code that made the results, kept as the record" : "a source of this node", alt: a.name, source: true }), ctx.who);
      });
    } catch (e) { fill(msg, refusedBox("di-source-refused", e)); }
  };
  return section("A PDF, a picture, a datasheet, a script",
    h("p", { class: "tn-help" }, `Dropped beside the node, it is kept in the node's file as its source (up to ${Math.round(cap / 1024)} KB each) and listed on its page. A script that made your results is kept as the record.`),
    table([{ key: "name", label: "File", mono: true }, { key: "mime", label: "Kind" }, { label: "Size", render: (r) => `${Math.max(1, Math.round(r.size / 1024))} KB` }], doc.attachments || [], { testid: "di-sources", empty: "No source kept beside it yet." }),
    toolbar(fileButton("Add a source file…", add, { accept: ".pdf,.png,.jpg,.jpeg,.gif,.webp,.svg,.csv,.txt,.m,.py,.jl,.r,.c,.h,.rs,.ipynb", testid: "di-source-file" })), msg);
}

// ------------------------------------------------------------------ something close to what they need (row 9)
function similarPart(ctx, doc) {
  const msg = h("div", {});
  let ids = [];
  try { ids = similarNodes(ctx.design, ctx.nodeId); } catch (e) { ids = []; }
  const pick = choice("A similar node", ids.length ? ids.map((id) => [id, `${id}: ${ctx.design.nodes.get(id) ? ctx.design.nodes.get(id).label : ""}`]) : [["", "none in today's design"]], { testid: "di-similar", value: ids[0] || "",
    help: "A node of today's design that works the same way. Starting from it copies its method, ports, explanation, assumptions and sources into the fields that are still empty; never its value, its belief record or its signatures." });
  const copy = button("Start from it", async () => {
    fill(msg);
    const from = pick.value;
    try {
      const fields = copyFields(ctx.design, from).filter(([k]) => blank(doc.content[k]));
      const ins = doc.inputs && doc.inputs.length ? null : copyInputs(ctx.design, from);
      if (!fields.length && !ins) { fill(msg, banner("info", "Nothing to copy.", `Every field ${from} would fill is already written here.`)); return; }
      await ctx.change(`started from ${from}`, (db) => { for (const [k, v] of fields) setField(db, k, v, ctx.who); if (ins) setInputs(db, ins); });
    } catch (e) { fill(msg, refusedBox("di-similar-refused", e)); }
  }, { testid: "di-similar-apply", disabled: !ids.length, title: "Copy what is still empty here from the similar node, as one change" });
  const parts = [pick.el, toolbar(copy)];
  if (doc.kind === "computed") {
    parts.push(toolbar(button("Start the method from its ports", async () => {
      fill(msg);
      if (!blank(doc.content["code.pseudocode"])) { fill(msg, banner("info", "The method is written.", "The template only starts an empty method; nothing was changed.")); return; }
      await ctx.change("the method's template", (db) => setField(db, "code.pseudocode", methodTemplate(doc, ctx.nodeId), ctx.who));
    }, { testid: "di-template-apply", title: "Write the method's frame from the node's ports: each input in its unit, its answer in its unit" })));
  }
  return section("Something close to what you need", ...parts, msg);
}

// ------------------------------------------------------------------ 8.4 live: what the node does to today's design as it is typed

/** The live view. ctx: { design (see.js model), nodeId }. update(content, inputs) works it out again for what the node holds now: its
 *  content and its inputs (each binding and the node it reads, so a binding pointed at another node moves what it moves). */
export function liveView(ctx) {
  const box = h("div", { "data-testid": "node-live" });
  const cases = [...ctx.design.cases.keys()].filter((c) => c !== "case_template");
  let cur = cases[0] || "", last = null;
  const body = h("div", {});
  const pick = choice("In the case", cases.map((c) => [c, c]), { value: cur, testid: "node-live-case", help: "The case today's design is worked out in, here, with what you have typed (nothing is written to the design).",
    onChange: (v) => { cur = v; if (last) update(...last); } });
  const update = (content, inputs = null) => {
    last = [content, inputs];
    if (!cur) { fill(body, banner("info", "", "Today's design has no case to work the node out in.")); return; }
    const L = liveImpact(ctx.design, ctx.nodeId, content, cur, inputs);
    if (!L.node) { fill(body, banner("info", "", L.why)); return; }
    const moved = L.node.before !== L.node.after;
    fill(body,
      L.inputs && L.inputs.length ? h("p", { "data-testid": "node-live-inputs" }, `Its inputs, as typed: ${L.inputs.join("; ")}.`) : null,
      h("p", { "data-testid": "node-live-answer" }, `Its answer in today's design: ${L.node.after === null || L.node.after === undefined || L.node.after === "" ? "none yet" : L.node.after}`,
        moved ? ` (it was ${L.node.before === null || L.node.before === "" ? "none" : L.node.before})` : "", `; its health: ${L.node.health}${L.node.why ? `, ${L.node.why}` : ""}.`),
      table([{ key: "id", label: "Node it moves", mono: true }, { label: "Was", render: (r) => r.before || "none" }, { label: "Now", render: (r) => r.after || "none" }, { label: "Health", render: (r) => (r.was === r.health ? r.health : `${r.was} → ${r.health}`) }],
        L.nodes, { testid: "node-live-nodes", empty: "No other node moves." }),
      table([{ key: "id", label: "Closure it moves", mono: true }, { label: "Was", render: (r) => `${r.was || "none"}${r.before ? ` (${r.before})` : ""}` }, { label: "Now", render: (r) => `${r.answer}${r.after ? ` (${r.after})` : ""}` }, { key: "why", label: "Why" }],
        L.closures, { testid: "node-live-closures", empty: "No closure moves." }));
  };
  fill(box, h("p", { class: "tn-help" }, "As you edit, the node is worked out inside today's design, with the health map's own code: its answer, and every node and closure it moves, from what you type into its content and its inputs (a binding pointed at another node too). Nothing is written to the design."), pick.el, body);
  return { el: box, update };
}

// ------------------------------------------------------------------ a customer's requirements (row 10)

const cs = { text: "", file: "", done: null };
/** A customer's case CSV into the drive's cases/ folder. ctx: { design (see.js model), drive (or null), identity, SQL, changed() }. */
export function caseIn(ctx) {
  const out = h("div", {}), msg = h("div", {});
  let got = null, go = null, keep = null;
  const show = async () => {
    got = null;
    if (go) go.disabled = true;
    if (keep) keep.disabled = true;
    if (blank(cs.text)) { fill(out); return; }
    let taken = [];
    if (ctx.drive) { try { for await (const [n] of (await ctx.drive.dir("cases")).entries()) if (n.endsWith(".tncase")) taken.push(n.slice(0, -".tncase".length)); } catch (e) { taken = []; } }
    const c = readCaseCsv(cs.text, ctx.design, { name: cs.file || "the CSV", taken });
    if (c.problems.length) { fill(out, h("div", { "data-testid": "case-in-problems" }, banner("error", `Not the fixed format: ${c.problems.length} problem(s).`, "Each is named by its line and key; the file is not taken until every one is put right."), h("ul", { class: "tn-problems" }, c.problems.map((p) => h("li", {}, p))))); return; }
    got = c;
    const req = c.lines.filter((l) => l.key.startsWith("req.") && !blank(l.value)).length;
    const unstated = c.lines.filter((l) => !l.key.startsWith("meta.") && !l.key.startsWith("req.") && blank(l.value)).length;
    const unconfirmed = c.lines.filter((l) => /^UNCONFIRMED/.test(l.note)).length;
    fill(out, h("div", { "data-testid": "case-in-ok" }, banner("ok", `${c.id}: the fixed format, every line.`, `${c.title}. ${c.lines.length} lines in the format of the design's ${c.format}; ${req} requirement(s) written; ${unstated} input(s) left blank (a blank is never guessed: what needs it is blocked, by name); ${unconfirmed} value(s) marked UNCONFIRMED.`)));
    if (go) go.disabled = !ctx.drive || !ctx.identity.who;
    if (keep) keep.disabled = false;
  };
  const text = field("The case CSV", { testid: "case-in-text", multiline: true, mono: true, rows: 5, value: cs.text, placeholder: "section,key,label,unit,value,lo,hi,level,note\nmeta,meta.schema,Case format,,adcs-case/1,,,,",
    help: "The customer's requirements in the fixed format (adcs-case/1: section, key, label, unit, value, lo, hi, level, note), every key once, in the format's order. Open the file, or paste it.", onInput: (v) => { cs.text = v; cs.file = ""; show(); } });
  const pick = fileButton("Open a case CSV…", async (files) => { const f = files[0]; cs.file = f.name; cs.text = await f.text(); text.input.value = cs.text; await show(); }, { accept: ".csv,text/csv", testid: "case-in-file" });
  go = button("Put it in the drive's cases", async () => {
    if (!got) return;
    fill(msg);
    try {
      const bytes = caseBytes(ctx.SQL, got, { by: ctx.identity.who.name, file: cs.file || "a pasted CSV" });
      const dir = await ctx.drive.dir("cases", true);
      try { await dir.getFileHandle(`${got.id}.tncase`); throw new DataRefused(`cases/${got.id}.tncase exists: a case once written is never rewritten; nothing was changed`); }
      catch (e) { if (e instanceof DataRefused) throw e; }
      const w = await (await dir.getFileHandle(`${got.id}.tncase`, { create: true })).createWritable({ keepExistingData: false });
      try { await w.write(bytes); } catch (e) { await w.abort().catch(() => {}); throw e; }
      await w.close();
      cs.done = got.id; cs.text = ""; text.input.value = "";
      fill(out);
      fill(msg, h("div", { "data-testid": "case-in-done" }, banner("ok", "Written.", `cases/${got.id}.tncase is on the drive. It joins today's design the next time it is built (the installed application builds it; a page opens the built one).`)));
      got = null;
      if (ctx.changed) await ctx.changed();
    } catch (e) { fill(msg, refusedBox("case-in-refused", e)); }
  }, { kind: "primary", testid: "case-in-apply", disabled: true, title: "Write the case file into the drive's cases folder; a case that exists is never replaced" });
  keep = button("Download the case file", () => { if (got) download(`${got.id}.tncase`, caseBytes(ctx.SQL, got, { by: ctx.identity.who ? ctx.identity.who.name : "", file: cs.file || "a pasted CSV" })); },
    { testid: "case-in-download", disabled: true, title: "Keep the case file on this computer, to put on the drive later" });
  const gate = !ctx.drive ? banner("info", "", "Writing it into the drive needs the drive's folder open (or the installed application); you can still check it and download the case file.")
    : !ctx.identity.who ? banner("info", "", "Open your key under My work: the case file names who brought it in.") : null;
  show();
  return h("div", { "data-testid": "case-in" }, h("p", { class: "tn-help" }, "A customer's requirements as the fixed case CSV. It is read against the case format the open design holds: a missing or unknown key, a label or a unit that differs (a value in another unit is refused, never converted), a range with one end, is named by its line."),
    text.el, toolbar(pick), out, gate, toolbar(go, keep), msg);
}

