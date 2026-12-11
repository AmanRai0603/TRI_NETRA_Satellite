// app_drive.mjs -- the same browser test, installed (S8.15 in docs/S8_INVENTORY.md). The workflow tests hold a drive as files (a map of
// path -> base64) and open it in the page from file:// as a picked folder (putDrive in each test). Installed, the same files are written
// to a folder on disk, the page is the one the installed app serves, the drive is opened by its path (today's design built by the app),
// and every write goes through the app's routes to that folder. The app reads one drive at a time: opening another switches it, so a test
// that opens a second page writes only through the page it opened last (each workflow test is written that way).
//
//   import { appDrive } from "./app_drive.mjs";
//   const A = appDrive(E);                 E.app = { url, root }: the app's address and a folder for the drives it is given
//   const dir = A.put(files);              a new folder holding these files; A.open(page, dir) opens it in the app's page
//   A.dump(dir) -> files                   what the folder holds now, as the page's __dump gives it
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export function walk(dir, base = dir, out = {}) {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, base, out); else out[path.relative(base, p).split(path.sep).join("/")] = readFileSync(p).toString("base64");
  }
  return out;
}

export function appDrive(E) {
  let n = 0;
  const pages = new WeakMap();
  return {
    put(files) {
      const dir = path.join(E.app.root, `drive-${String(++n).padStart(2, "0")}`);
      for (const [rel, b64] of Object.entries(files)) {
        const p = path.join(dir, rel);
        mkdirSync(path.dirname(p), { recursive: true });
        writeFileSync(p, Buffer.from(b64, "base64"));
      }
      mkdirSync(dir, { recursive: true });
      return dir;
    },
    async open(page, dir) {
      pages.set(page, dir);
      await page.goto(E.app.url);
      await page.evaluate(() => window.tnShell.ready);
      await page.fill('[data-testid="drive-path"]', dir);
      await page.click('[data-testid="build-design"]');
      // done when the app says so, not when a header shows (a design built earlier is shown from the start)
      await page.waitForFunction(() => window.tnShell.mode === "app" && !window.tnShell.app.building && document.querySelector('[data-testid="design-header"]'));
    },
    dir: (page) => pages.get(page),
    dump: (dir) => walk(dir),
    has: (dir, rel) => existsSync(path.join(dir, ...rel.split("/"))),
    sha: (dir, rel) => {
      const p = path.join(dir, ...rel.split("/"));
      return existsSync(p) ? createHash("sha256").update(readFileSync(p)).digest("hex") : null;
    },
  };
}
