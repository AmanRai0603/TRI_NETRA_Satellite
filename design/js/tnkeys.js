// tnkeys.js -- people's keys and signatures in the page (docs/OPERATING_2_0.md §14), with Web Crypto
// only: no library, no network. The same scheme as engine/crates/trinetra-design/src/keys.rs, so a key
// made here opens in the installed application and a signature made there checks here:
//   key        Ed25519; fingerprint = hex SHA-256 of the 32-byte public key
//   lock       PBKDF2-HMAC-SHA256 (salt 16 bytes) -> AES-256-GCM (nonce 12 bytes) over the 32-byte seed
//   signature  over the fixed text of message(): role, signer, revision, content hash, time, statement
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

export const KDF_ITERATIONS = 600000;
export const SIGNATURE_SCHEME = "trinetra-signature/1";
const subtle = globalThis.crypto.subtle;
// PKCS#8 wrapping of a 32-byte Ed25519 seed (RFC 8410): the only form Web Crypto imports a private key in
const PKCS8_PREFIX = Uint8Array.from([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]);

export class KeyError extends Error {}

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (bytes) => [...new Uint8Array(bytes)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** The hex SHA-256 of a 32-byte public key. */
export async function fingerprint(publicRaw) { return hex(await subtle.digest("SHA-256", publicRaw)); }

/** A fingerprint as people read it: groups of four, the first 32 hex digits. */
export const readable = (fp) => fp.slice(0, 32).match(/.{1,4}/g).join(" ");

async function aesKey(passphrase, salt, iterations) {
  const base = await subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function signingKey(seed) {
  const p8 = new Uint8Array(PKCS8_PREFIX.length + 32);
  p8.set(PKCS8_PREFIX); p8.set(seed, PKCS8_PREFIX.length);
  return subtle.importKey("pkcs8", p8, { name: "Ed25519" }, true, ["sign"]);
}

async function publicOf(seed) {
  // the public half of a seed: exported from the private key's JWK (x is the public key)
  const jwk = await subtle.exportKey("jwk", await signingKey(seed));
  return Uint8Array.from(atob(jwk.x.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (jwk.x.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

/** Lock a 32-byte seed with a passphrase: { name, public_key, fingerprint, kdf_iterations, salt, nonce, sealed_private }. */
export async function seal(name, seed, passphrase, iterations = KDF_ITERATIONS) {
  if ([...passphrase].length < 8) throw new KeyError("a passphrase of at least 8 characters");
  const salt = crypto.getRandomValues(new Uint8Array(16)), nonce = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await subtle.encrypt({ name: "AES-GCM", iv: nonce }, await aesKey(passphrase, salt, iterations), seed);
  const pub = await publicOf(seed);
  return { name, public_key: b64(pub), fingerprint: await fingerprint(pub), kdf_iterations: iterations, salt: b64(salt), nonce: b64(nonce), sealed_private: b64(sealed) };
}

/** Make a new key for a person, locked with their passphrase. */
export async function make(name, passphrase) { return seal(name, crypto.getRandomValues(new Uint8Array(32)), passphrase); }

/** Open a sealed key: the Web Crypto signing key. A wrong passphrase is refused by name. */
export async function unlock(k, passphrase) {
  let seed;
  try {
    seed = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: unb64(k.nonce) }, await aesKey(passphrase, unb64(k.salt), k.kdf_iterations), unb64(k.sealed_private)));
  } catch { throw new KeyError(`the passphrase does not open ${k.name}'s key`); }
  if (b64(await publicOf(seed)) !== k.public_key) throw new KeyError(`${k.name}'s key: its private half does not match its public half`);
  return signingKey(seed);
}

/** The bytes a signature covers. */
export function message(s) {
  return new TextEncoder().encode(`${SIGNATURE_SCHEME}\nrole ${s.role}\nsigner ${s.signer}\nrevision ${s.revision}\ncontent ${s.content_hash}\nat ${s.at}\nstatement ${String(s.statement).replace(/\n/g, " ")}\n`);
}

/** Sign a statement: the base64 Ed25519 signature. */
export async function sign(key, s) { return b64(await subtle.sign({ name: "Ed25519" }, key, message(s))); }

/** Whether `signature` is this public key's signature of the statement; throws a KeyError naming why not. */
export async function verify(publicKey, s, signature) {
  const pk = await subtle.importKey("raw", unb64(publicKey), { name: "Ed25519" }, false, ["verify"]);
  if (!(await subtle.verify({ name: "Ed25519" }, pk, unb64(signature), message(s)))) {
    throw new KeyError(`${s.signer}'s signature does not match what it says it signed (changed since?)`);
  }
}

/** Check a signature through a registry [{ name, role, public_key, deputy_of }]: the entry that signed. */
export async function checkChain(reg, s, signature, keyFingerprint) {
  const who = reg.find((r) => r.name === s.signer);
  if (!who) throw new KeyError(`${s.signer} is not registered here; only registered people may sign`);
  const fp = await fingerprint(unb64(who.public_key));
  if (fp !== keyFingerprint) throw new KeyError(`${s.signer} signed with key ${readable(keyFingerprint)}, the registered key is ${readable(fp)}`);
  const deputyFor = who.deputy_of && reg.find((r) => r.name === who.deputy_of);
  if (who.role !== s.role && !(deputyFor && deputyFor.role === s.role)) {
    throw new KeyError(`${s.signer} is registered as ${who.role}, not as ${s.role} (nor as a deputy for one)`);
  }
  await verify(who.public_key, s, signature);
  return who;
}

// ------------------------------------------------------------------ the reviewers list (3.0.0, docs/PLAN_3_0.md D2, D5, D6)
// The same as keys.rs: a row { name, kind, public_key, fingerprint, added_at, added_by, signature } of the programme file's
// reviewer table holds when it is signed by who added it, and that is the programme manager the programme file registers or a
// reviewer whose own row holds. Only a design reviewer on the list seals a group or releases a design (R01, R09).
export const REVIEWER_KINDS = ["design", "code"];
export const DESIGN_REVIEWER = "design reviewer";
export const PROGRAMME_MANAGER = "programme manager";
export const LIST_ROLE = "reviewer list";

/** The statement a reviewer row's signature covers. */
export async function reviewerStatement(r) {
  const what = `trinetra-reviewer/1\n${r.name}\n${r.kind}\n${r.fingerprint}\n`;
  return { role: LIST_ROLE, signer: r.added_by, revision: 0, content_hash: hex(await subtle.digest("SHA-256", new TextEncoder().encode(what))),
    at: r.added_at, statement: `adds ${r.name} as a ${r.kind} reviewer` };
}

/** A reviewer row signed with the key (from unlock) of the person who adds it. */
export async function signReviewer(key, r) { return { ...r, signature: await sign(key, await reviewerStatement(r)) }; }

async function holdsBy(publicKey, st, signature) { try { await verify(publicKey, st, signature); return true; } catch { return false; } }

async function rowProblem(r) {
  if (!REVIEWER_KINDS.includes(r.kind)) return `${r.name} is listed as a ${JSON.stringify(r.kind)} reviewer; a reviewer reviews ${REVIEWER_KINDS.join(" or ")}`;
  let raw;
  try { raw = unb64(r.public_key); } catch { raw = null; }
  if (!raw || raw.length !== 32) return `${r.name} as a ${r.kind} reviewer: a public key is not 32 bytes of base64`;
  if ((await fingerprint(raw)) !== r.fingerprint) return `${r.name} as a ${r.kind} reviewer: the fingerprint listed is not their key's`;
  return null;
}

/** Check the list: [{ reviewer, problem }] (problem null when the row holds). managers: the programme file's registry [{ name, role, public_key }]. */
export async function verifyReviewers(rows, managers) {
  const holds = rows.map(() => false);
  const bad = await Promise.all(rows.map(rowProblem));
  for (let moved = true; moved;) {
    moved = false;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (holds[i] || bad[i]) continue;
      const st = await reviewerStatement(r);
      let ok = false;
      for (const m of managers.filter((x) => x.name === r.added_by && x.role === PROGRAMME_MANAGER)) ok = ok || await holdsBy(m.public_key, st, r.signature);
      for (let j = 0; j < rows.length && !ok; j++) if (holds[j] && rows[j].name === r.added_by) ok = await holdsBy(rows[j].public_key, st, r.signature);
      if (ok) { holds[i] = true; moved = true; }
    }
  }
  return rows.map((r, i) => ({ reviewer: r, problem: holds[i] ? null : (bad[i] || `${r.name} as a ${r.kind} reviewer: added by ${r.added_by}, whose signature does not hold: ${r.added_by} is neither the programme manager the programme file registers nor a reviewer on the list, or signed another row`) }));
}

/** Check a seal of a group, or the release of a design, against the checked list: the reviewer who sealed it, or a KeyError naming why not. */
export async function checkReviewerSeal(verdicts, s, signature, keyFingerprint) {
  if (s.role !== DESIGN_REVIEWER) throw new KeyError(`${s.signer} signed as ${s.role}; only a design reviewer seals a group or releases a design`);
  const listed = verdicts.filter((v) => v.reviewer.name === s.signer && v.reviewer.kind === "design");
  const v = listed.find((x) => !x.problem);
  if (!v) throw new KeyError(listed.length ? `${s.signer} is on the reviewers list, but their row does not hold: ${listed[0].problem}`
    : `${s.signer} is not a design reviewer: only a key on the programme file's reviewers list seals a group or releases a design`);
  if (v.reviewer.fingerprint !== keyFingerprint) throw new KeyError(`${s.signer} signed with key ${readable(keyFingerprint)}, the key on the reviewers list is ${readable(v.reviewer.fingerprint)}`);
  await verify(v.reviewer.public_key, s, signature);
  return v.reviewer;
}
