// flight.js -- TRI-NETRA, Explore -> Flight build (docs/S8_INVENTORY.md S8.9; docs/PLAN_2_0.md S8 "The flight build in the installed
// application: build the design to try, and seal the images"): build the open design's flight software to try (the installed app
// writes it into a scratch folder of its store and compiles the target there), seal the images, see each image's identity (build id,
// algorithms hash, files) and its checks, and sign a sealed image with your open key (S8.10: My work). The signature is made here, in
// the browser, with tnkeys.js; the app checks it against the drive's registry before it records it, and refuses a key it does not
// know by name. It uses the app's routes (GET /v1/flight, /v1/flight/images, /v1/flight/statement, POST /v1/flight/build, /seal,
// /sign). From file:// there is no flight build: the view says so by name.
//   flightTab(model, ctx)   ctx: { mode: "app" | "page", identity (the key you opened), groups (the drive's group files), rolesOf(who, files), screen(name) }
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { h, fill, button, field, choice, banner, badge, table, section, toolbar, kv } from "./tn_ui.js";
import { sign } from "./tnkeys.js";

const enc = encodeURIComponent;
const DASH = "—";

/** A request to the installed app; a request that changes something carries the app's own header. */
async function call(path, body) {
  const r = body === undefined ? await fetch(path)
    : await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "X-Trinetra": "1" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ ok: false, error: `${r.status} ${r.statusText}` }));
  if (!r.ok || j.ok === false) throw new Error(j.error || `${r.status} ${r.statusText}`);
  return j;
}

const short = (x, n = 16) => (x ? String(x).slice(0, n) : DASH);

function checksTable(checks, testid) {
  return table([{ key: "name", label: "Check" },
    { label: "Result", render: (c) => (c.passed ? badge("passed", "ok") : String(c.note).startsWith("NOT RUN") ? badge("not run", "warn") : badge("NOT PASSED", "error")) },
    { key: "note", label: "What it says" }], checks || [], { empty: "No check was made.", testid });
}

function buildResult(r) {
  const files = Object.entries(r.generated || {});
  return h("div", { "data-testid": "flight-build-result" },
    banner(r.ok ? "ok" : "error", r.sealed ? `Sealed ${r.target}.` : `Built ${r.target}.`,
      r.ok ? "Every check passed (a check that could not run is named below)." : "A check did not pass: the image is not to be trusted until it does."),
    kv([["Target", r.target], ["Algorithms", h("span", { class: "tn-mono", "data-testid": "flight-algorithms" }, r.algorithms)],
      ["Build id", h("span", { class: "tn-mono", "data-testid": "flight-build-id" }, r.build_id || DASH)],
      ["Image hash", h("span", { class: "tn-mono" }, short(r.image_sha256))], ["Generated files", h("span", { "data-testid": "flight-generated" }, String(files.length))],
      ["Built in", h("span", { class: "tn-mono" }, r.work)]]),
    checksTable(r.checks, "flight-checks"));
}

function signatures(img) {
  return table([{ key: "signer", label: "Signed by" }, { key: "role", label: "As" }, { key: "at", label: "When (UTC)" },
    { label: "Fingerprint", render: (s) => h("span", { class: "tn-mono" }, short(s.key_fingerprint, 12)) },
    { label: "Holds", render: (s) => (s.holds ? badge("holds", "ok") : badge(s.problem || "does not hold", "error")) }],
  img.signatures || [], { empty: "Not signed: the developer's build.", testid: "flight-signatures" });
}

export function flightTab(m, ctx) {
  if (ctx && ctx.screen) ctx.screen("flight");
  if (!ctx || ctx.mode !== "app") {
    return h("div", { "data-testid": "flight" },
      banner("info", "The flight build needs the installed app.", "This page cannot compile the flight software. Open TRI-NETRA, the installed application, to build the open design's flight software to try, seal the images and sign them with your key."),
      h("p", { class: "tn-help", "data-testid": "flight-needs-app" }, "The flight build needs the installed app (TRI-NETRA): it writes the flight software from the design, compiles it for a target and seals the image. "
        + "From a page, Explore still shows the design and its health map."));
  }
  const out = h("div", { "data-testid": "flight-out" });
  const refused = h("div", { "data-testid": "flight-refused" });
  const progress = h("div", { "data-testid": "flight-progress" });
  const imagesBox = h("div", {}, h("p", { class: "tn-dim" }, "Reading the sealed images…"));
  const detail = h("div", { "data-testid": "flight-image-detail" });
  let chosen = null;

  const target = choice("Target", [["posix", "posix: the C flight software, host library"], ["posix-rs", "posix-rs: the Rust flight software, host library"],
    ["qemu", "qemu: the C flight software, Cortex-M4F firmware"], ["qemu-rs", "qemu-rs: the Rust flight software, Cortex-M4F firmware"]],
  { value: "posix", testid: "flight-target", help: "Which flight software to build. A target whose compiler is not on this computer is refused by name." });

  async function run(kind) {
    fill(refused);
    fill(out);
    fill(progress, banner("info", kind === "seal" ? "Sealing…" : "Building…", `The flight software of the open design for ${target.value}: written, compiled and checked in the app's store. This can take a minute.`));
    try {
      const j = await call(`/v1/flight/${kind}`, { target: target.value });
      fill(out, buildResult({ ...j.result, ok: j.passed }));
      if (j.image) { chosen = j.image.file; }
      await listImages();
    } catch (e) { fill(refused, banner("error", `The ${kind === "seal" ? "seal" : "build"} was refused.`, e.message)); } finally { fill(progress); }
  }

  function imageDetail(img) {
    const signBox = signPanel(img);
    fill(detail, section(`Image ${img.file}`,
      kv([["Target", img.target], ["Design", `${img.design_version} (${short(img.design_fingerprint, 12)})`],
        ["Build id", h("span", { class: "tn-mono", "data-testid": "flight-image-build-id" }, img.build_id)],
        ["Algorithms hash", h("span", { class: "tn-mono", "data-testid": "flight-image-algorithms" }, img.algorithms)],
        ["Image hash", h("span", { class: "tn-mono" }, short(img.image_sha256, 32))], ["Toolchain", img.toolchain],
        ["Built", `${img.built_at} by ${img.built_by}`]]),
      h("h3", {}, `Files (${img.files.length})`),
      table([{ key: "path", label: "File", mono: true }, { label: "sha256", render: (f) => h("span", { class: "tn-mono" }, short(f.sha256, 16)) }, { key: "bytes", label: "Bytes" }],
        img.files, { testid: "flight-image-files" }),
      h("h3", {}, "Checks"), checksTable(img.checks, "flight-image-checks"),
      h("h3", {}, "Signatures"), signatures(img), signBox));
  }

  function signPanel(img) {
    const id = ctx.identity;
    const files = ctx.groups ? ctx.groups.files : [];
    if (!id || !id.who) {
      return h("div", { "data-testid": "flight-need-key" }, banner("info", "Open your key to sign.", "Your key is opened in My work (choose your key file, type its passphrase). It is held in memory for this session and never leaves this computer."));
    }
    const who = id.who;
    const roles = files.length && ctx.rolesOf ? [...new Set(ctx.rolesOf(who, files).map((r) => r.role))] : [];
    const regName = (() => { for (const g of files) for (const k of g.keys) if (k.publicKey === who.public_key) return k.name; return who.name; })();
    const role = field("Sign as role", { value: roles[0] || "", testid: "flight-sign-role",
      help: roles.length ? `Your registered roles: ${roles.join(", ")}. The app checks that you hold the role you sign as.` : "Your key is registered in no group file of the drive that is open here; say the role, and the app will refuse a key it does not know by name." });
    const statement = field("What you sign", { value: "the flight image", testid: "flight-sign-statement", help: "The words signed with the image's content hash, so what you sign is this image as it is now." });
    const result = h("div", { "data-testid": "flight-sign-result" });
    const go = async () => {
      fill(result);
      try {
        if (!role.value.trim()) throw new Error("Which role do you sign as?");
        const st = await call(`/v1/flight/statement?file=${enc(img.file)}`);
        const at = new Date().toISOString().replace(/\.\d+Z$/, "Z");
        const s = { role: role.value.trim(), signer: regName, revision: st.revision, content_hash: st.content_hash, at, statement: statement.value };
        const signature = await sign(who.key, s);
        const j = await call("/v1/flight/sign", { file: img.file, role: s.role, signer: s.signer, revision: s.revision, at, statement: s.statement,
          content_hash: s.content_hash, key_fingerprint: who.fingerprint, signature });
        fill(result, banner("ok", "Signed.", `${s.signer} signed ${img.file} as ${s.role}; the app checked it against the drive's registry before recording it.`));
        await listImages(j.image.file);
      } catch (e) { fill(result, h("div", { "data-testid": "flight-sign-refused" }, banner("error", "Not signed.", e.message))); }
    };
    return h("div", { "data-testid": "flight-sign-panel" }, h("h3", {}, "Sign this image"), role.el, statement.el,
      toolbar(button("Sign with my key", go, { kind: "primary", testid: "flight-sign", title: "Sign this image with the key you opened in My work" })), result);
  }

  async function listImages(pick) {
    if (pick) chosen = pick;
    try {
      const j = await call("/v1/flight/images");
      fill(imagesBox, table([{ key: "target", label: "Target" }, { key: "file", label: "Image", mono: true },
        { label: "Algorithms", render: (i) => h("span", { class: "tn-mono" }, i.algorithms) }, { label: "Image hash", render: (i) => h("span", { class: "tn-mono" }, short(i.image_sha256)) },
        { label: "Files", render: (i) => String(i.files.length) },
        { label: "Checks", render: (i) => (i.checks.every((c) => c.passed || String(c.note).startsWith("NOT RUN")) ? badge("passed", "ok") : badge("NOT PASSED", "error")) },
        { label: "Signed", render: (i) => (i.signed ? badge(`signed by ${i.signatures.map((s) => s.signer).join(", ")}`, "ok") : badge("not signed", "")) }],
      j.images, { empty: "No image is sealed yet: build, then seal.", testid: "flight-images", onRow: (i) => { chosen = i.file; imageDetail(i); } }));
      const img = j.images.find((i) => i.file === chosen);
      if (img) imageDetail(img); else fill(detail);
    } catch (e) { fill(imagesBox, banner("error", "The sealed images could not be read.", e.message)); }
  }

  (async () => {
    try {
      const o = await call("/v1/flight");
      const note = o.python ? null : banner("warn", "The flight build cannot run here.", "It needs Python 3 and tools/flight_build.py, and none was found on this computer (a Rust flight build comes later).");
      fill(out, note);
      await listImages();
    } catch (e) { fill(out, banner("error", "The flight build could not be asked.", e.message)); }
  })();

  return h("div", { "data-testid": "flight" },
    section("Build the flight software of the open design",
      h("p", {}, "Writes the flight software from the design into a scratch folder of the app's store (never the repository's), compiles the target there and makes its checks. Seal keeps the image, its sources and its configuration blobs, then sign it with your key."),
      target.el,
      toolbar(button("Build to try", () => run("build"), { kind: "primary", testid: "flight-build", title: "Write, compile and check; nothing is sealed" }),
        button("Seal the image", () => run("seal"), { testid: "flight-seal", title: "Build, check and keep the image in the app's store" })),
      progress, refused, out),
    section("Sealed images", imagesBox, detail));
}
