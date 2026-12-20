//! People's keys and signatures (docs/OPERATING_2_0.md §14): make a key, lock its private half
//! with a passphrase, sign what a file holds, and check a signature through the chain of who
//! registered whom.
//!
//! - **The key** is Ed25519. Its fingerprint is the SHA-256 of the 32-byte public key, as hex.
//! - **The lock** is PBKDF2-HMAC-SHA256 over the passphrase (salt 16 bytes, [`KDF_ITERATIONS`])
//!   giving an AES-256-GCM key, which seals the 32-byte private seed (nonce 12 bytes). The same
//!   algorithms are in every current browser's Web Crypto, so a key made in the page opens here and
//!   the other way round.
//! - **A signature** covers a statement in a fixed text ([`message`]): the role signed as, the
//!   signer, the revision, the content hash (`content::content_hash`), the time and the statement.
//!   Nothing outside that text is signed, so every program that checks builds the same bytes.
//! - **The chain**: a node's signature checks against the keys its group file registers, a group's
//!   seal against the programme file's, and the programme file's against the programme manager's
//!   fingerprint written in START HERE (the anchor). A registry is a list of (name, role, public key).
//!
//! Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};
use sha2::{Digest, Sha256};

/// PBKDF2 iterations for a key's lock (OWASP 2023 guidance for PBKDF2-HMAC-SHA256).
pub const KDF_ITERATIONS: u32 = 600_000;
/// The fixed first line of every signed message.
pub const SIGNATURE_SCHEME: &str = "trinetra-signature/1";

#[derive(Debug, Clone, PartialEq)]
pub struct KeyError(pub String);
impl std::fmt::Display for KeyError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result { f.write_str(&self.0) }
}
impl std::error::Error for KeyError {}

fn hex(b: &[u8]) -> String { b.iter().map(|x| format!("{x:02x}")).collect() }

/// A public key's fingerprint: the hex SHA-256 of its 32 bytes.
pub fn fingerprint(public: &[u8; 32]) -> String { hex(&Sha256::digest(public)) }

/// A fingerprint as people read it: groups of four, the first 32 hex digits.
pub fn readable(fp: &str) -> String {
    fp.chars().take(32).collect::<Vec<_>>().chunks(4).map(|c| c.iter().collect::<String>()).collect::<Vec<_>>().join(" ")
}

/// A key as kept on a person's computer: the public half, and the private half sealed.
#[derive(Debug, Clone, PartialEq)]
pub struct SealedKey {
    pub name: String,
    pub public_key: String,     // base64 of 32 bytes
    pub fingerprint: String,
    pub kdf_iterations: u32,
    pub salt: String,           // base64
    pub nonce: String,          // base64
    pub sealed_private: String, // base64 of AES-GCM(seed) with its tag
}

/// A key file (`.tnkey`, JSON: the public half and the private half sealed) as the page and the tools write it.
pub fn read_key(text: &str) -> Result<SealedKey, KeyError> {
    let v: serde_json::Value = serde_json::from_str(text).map_err(|_| KeyError("not a TRI-NETRA key file (it cannot be read as one)".into()))?;
    let f = |k: &str| v[k].as_str().filter(|x| !x.is_empty()).map(String::from).ok_or_else(|| KeyError(format!("not a TRI-NETRA key file: it has no {k}")));
    Ok(SealedKey { name: f("name")?, public_key: f("public_key")?, fingerprint: f("fingerprint")?,
        kdf_iterations: v["kdf_iterations"].as_u64().ok_or_else(|| KeyError("not a TRI-NETRA key file: it has no kdf_iterations".into()))? as u32,
        salt: f("salt")?, nonce: f("nonce")?, sealed_private: f("sealed_private")? })
}

fn derive(passphrase: &str, salt: &[u8], iterations: u32) -> [u8; 32] {
    let mut k = [0u8; 32];
    pbkdf2::pbkdf2_hmac::<Sha256>(passphrase.as_bytes(), salt, iterations, &mut k);
    k
}

fn random<const N: usize>() -> Result<[u8; N], KeyError> {
    let mut b = [0u8; N];
    getrandom::getrandom(&mut b).map_err(|e| KeyError(format!("no randomness from the system: {e}")))?;
    Ok(b)
}

/// Lock a private seed with a passphrase.
pub fn seal(name: &str, seed: &[u8; 32], passphrase: &str, iterations: u32) -> Result<SealedKey, KeyError> {
    if passphrase.chars().count() < 8 {
        return Err(KeyError("a passphrase of at least 8 characters".into()));
    }
    let (salt, nonce) = (random::<16>()?, random::<12>()?);
    let cipher = Aes256Gcm::new_from_slice(&derive(passphrase, &salt, iterations)).map_err(|e| KeyError(e.to_string()))?;
    let sealed = cipher.encrypt(Nonce::from_slice(&nonce), seed.as_slice()).map_err(|_| KeyError("sealing failed".into()))?;
    let public = SigningKey::from_bytes(seed).verifying_key().to_bytes();
    Ok(SealedKey { name: name.into(), public_key: B64.encode(public), fingerprint: fingerprint(&public), kdf_iterations: iterations,
        salt: B64.encode(salt), nonce: B64.encode(nonce), sealed_private: B64.encode(sealed) })
}

/// Make a new key for a person, locked with their passphrase.
pub fn make(name: &str, passphrase: &str) -> Result<SealedKey, KeyError> {
    seal(name, &random::<32>()?, passphrase, KDF_ITERATIONS)
}

/// Open a sealed key with its passphrase. A wrong passphrase is refused, never guessed past.
pub fn unlock(k: &SealedKey, passphrase: &str) -> Result<SigningKey, KeyError> {
    let b = |s: &str, what: &str| B64.decode(s).map_err(|_| KeyError(format!("the key's {what} is not base64")));
    let (salt, nonce, sealed) = (b(&k.salt, "salt")?, b(&k.nonce, "nonce")?, b(&k.sealed_private, "sealed private half")?);
    if nonce.len() != 12 {
        return Err(KeyError("the key's nonce is not 12 bytes".into()));
    }
    let cipher = Aes256Gcm::new_from_slice(&derive(passphrase, &salt, k.kdf_iterations)).map_err(|e| KeyError(e.to_string()))?;
    let seed = cipher.decrypt(Nonce::from_slice(&nonce), sealed.as_slice())
        .map_err(|_| KeyError(format!("the passphrase does not open {}'s key", k.name)))?;
    let seed: [u8; 32] = seed.try_into().map_err(|_| KeyError("the private half is not 32 bytes".into()))?;
    let sk = SigningKey::from_bytes(&seed);
    if B64.encode(sk.verifying_key().to_bytes()) != k.public_key {
        return Err(KeyError(format!("{}'s key: its private half does not match its public half", k.name)));
    }
    Ok(sk)
}

/// What a signature says, in the fixed text every program builds the same way.
#[derive(Debug, Clone, PartialEq)]
pub struct Statement {
    pub role: String,
    pub signer: String,
    pub revision: i64,
    pub content_hash: String,
    pub at: String,
    pub statement: String,
}

/// The bytes a signature covers.
pub fn message(s: &Statement) -> Vec<u8> {
    format!("{SIGNATURE_SCHEME}\nrole {}\nsigner {}\nrevision {}\ncontent {}\nat {}\nstatement {}\n",
        s.role, s.signer, s.revision, s.content_hash, s.at, s.statement.replace('\n', " ")).into_bytes()
}

/// Sign a statement: the base64 Ed25519 signature.
pub fn sign(key: &SigningKey, s: &Statement) -> String { B64.encode(key.sign(&message(s)).to_bytes()) }

fn public(b64: &str) -> Result<VerifyingKey, KeyError> {
    let raw: [u8; 32] = B64.decode(b64).ok().and_then(|v| v.try_into().ok()).ok_or_else(|| KeyError("a public key is not 32 bytes of base64".into()))?;
    VerifyingKey::from_bytes(&raw).map_err(|_| KeyError("not an Ed25519 public key".into()))
}

/// Whether `signature` (base64) is this public key's signature of the statement.
pub fn verify(public_key: &str, s: &Statement, signature: &str) -> Result<(), KeyError> {
    let sig: [u8; 64] = B64.decode(signature).ok().and_then(|v| v.try_into().ok()).ok_or_else(|| KeyError("a signature is not 64 bytes of base64".into()))?;
    public(public_key)?.verify(&message(s), &Signature::from_bytes(&sig))
        .map_err(|_| KeyError(format!("{}'s signature does not match what it says it signed (changed since?)", s.signer)))
}

/// One registered key: who, as what role, their public key.
#[derive(Debug, Clone, PartialEq)]
pub struct Registered {
    pub name: String,
    pub role: String,
    pub public_key: String,
    pub deputy_of: Option<String>,
}

/// Check a signature through a registry: the signer is registered, in a role that may sign as the
/// role the statement claims (themselves, or as the deputy of the person who holds it), and the
/// signature is theirs. Returns the registered entry that signed.
pub fn check_chain<'a>(reg: &'a [Registered], s: &Statement, signature: &str, key_fingerprint: &str) -> Result<&'a Registered, KeyError> {
    let who = reg.iter().find(|r| r.name == s.signer)
        .ok_or_else(|| KeyError(format!("{} is not registered here; only registered people may sign", s.signer)))?;
    let pk = public(&who.public_key)?;
    if fingerprint(&pk.to_bytes()) != key_fingerprint {
        return Err(KeyError(format!("{} signed with key {}, the registered key is {}", s.signer, readable(key_fingerprint), readable(&fingerprint(&pk.to_bytes())))));
    }
    let as_deputy = who.deputy_of.as_ref().and_then(|d| reg.iter().find(|r| &r.name == d)).is_some_and(|d| d.role == s.role);
    if who.role != s.role && !as_deputy {
        return Err(KeyError(format!("{} is registered as {}, not as {} (nor as a deputy for one)", s.signer, who.role, s.role)));
    }
    verify(&who.public_key, s, signature)?;
    Ok(who)
}

/// Check that a registry file's own signer is the anchor (the programme manager's fingerprint,
/// from START HERE).
pub fn check_anchor(public_key: &str, anchor_fingerprint: &str) -> Result<(), KeyError> {
    let fp = fingerprint(&public(public_key)?.to_bytes());
    let norm = |x: &str| x.chars().filter(|c| c.is_ascii_hexdigit()).collect::<String>().to_lowercase();
    if !fp.starts_with(&norm(anchor_fingerprint)) || norm(anchor_fingerprint).len() < 32 {
        return Err(KeyError(format!("the programme file is signed by {}, not by the key START HERE names ({})", readable(&fp), anchor_fingerprint)));
    }
    Ok(())
}

// ------------------------------------------------------------------ the reviewers list (3.0.0, docs/PLAN_3_0.md D2, D5, D6)

/// What a reviewer reviews.
pub const REVIEWER_KINDS: [&str; 2] = ["design", "code"];
/// The role a seal of a group, or the release of a design, is signed as.
pub const DESIGN_REVIEWER: &str = "design reviewer";
/// The role the programme manager is registered as in the programme file: the one who adds the first reviewer.
pub const PROGRAMME_MANAGER: &str = "programme manager";
/// The role a reviewer row's signature is made as.
pub const LIST_ROLE: &str = "reviewer list";

/// One row of the reviewers list, as the programme file keeps it.
#[derive(Debug, Clone, PartialEq)]
pub struct Reviewer {
    pub name: String,
    /// design or code
    pub kind: String,
    pub public_key: String,
    pub fingerprint: String,
    pub added_at: String,
    pub added_by: String,
    pub signature: String,
}

/// The statement a reviewer row's signature covers: who adds whom, as what, with which key.
pub fn reviewer_statement(r: &Reviewer) -> Statement {
    let what = format!("trinetra-reviewer/1\n{}\n{}\n{}\n", r.name, r.kind, r.fingerprint);
    Statement { role: LIST_ROLE.into(), signer: r.added_by.clone(), revision: 0, content_hash: hex(&Sha256::digest(what.as_bytes())),
        at: r.added_at.clone(), statement: format!("adds {} as a {} reviewer", r.name, r.kind) }
}

/// Sign a reviewer row with the key of the person who adds it: the row with its signature.
pub fn sign_reviewer(key: &SigningKey, mut r: Reviewer) -> Reviewer {
    r.signature = sign(key, &reviewer_statement(&r));
    r
}

/// One row's verdict: None, it holds; Some(why), it does not.
#[derive(Debug, Clone, PartialEq)]
pub struct ReviewerVerdict {
    pub reviewer: Reviewer,
    pub problem: Option<String>,
}

/// Check the reviewers list: a row holds when its kind is design or code, its fingerprint is its key's, and it is signed by
/// the person who added it, who is the programme manager the programme file registers (`managers`) or a reviewer whose
/// own row holds. The first reviewer is added by the programme manager; any reviewer, design or code, adds the next.
pub fn verify_reviewers(rows: &[Reviewer], managers: &[Registered]) -> Vec<ReviewerVerdict> {
    let mut holds = vec![false; rows.len()];
    loop {
        let mut moved = false;
        for (i, r) in rows.iter().enumerate() {
            if holds[i] || row_problem(r).is_some() {
                continue;
            }
            let st = reviewer_statement(r);
            let by_manager = managers.iter().filter(|m| m.name == r.added_by && m.role == PROGRAMME_MANAGER).any(|m| verify(&m.public_key, &st, &r.signature).is_ok());
            let by_reviewer = rows.iter().enumerate().filter(|(j, x)| holds[*j] && x.name == r.added_by).any(|(_, x)| verify(&x.public_key, &st, &r.signature).is_ok());
            if by_manager || by_reviewer {
                holds[i] = true;
                moved = true;
            }
        }
        if !moved {
            break;
        }
    }
    rows.iter().zip(holds).map(|(r, ok)| ReviewerVerdict { reviewer: r.clone(), problem: if ok { None } else {
        Some(row_problem(r).unwrap_or_else(|| format!("{} as a {} reviewer: added by {}, whose signature does not hold: {} is neither the programme manager the programme file registers nor a reviewer on the list, or signed another row", r.name, r.kind, r.added_by, r.added_by)))
    } }).collect()
}

fn row_problem(r: &Reviewer) -> Option<String> {
    if !REVIEWER_KINDS.contains(&r.kind.as_str()) {
        return Some(format!("{} is listed as a {:?} reviewer; a reviewer reviews {}", r.name, r.kind, REVIEWER_KINDS.join(" or ")));
    }
    match public(&r.public_key) {
        Err(e) => Some(format!("{} as a {} reviewer: {}", r.name, r.kind, e.0)),
        Ok(pk) if fingerprint(&pk.to_bytes()) != r.fingerprint => Some(format!("{} as a {} reviewer: the fingerprint listed is not their key's", r.name, r.kind)),
        Ok(_) => None,
    }
}

/// Check a seal of a group, or the release of a design, against the list: it is signed as a design reviewer, by a design
/// reviewer whose row holds, with the key listed, and the signature is theirs. Anyone else is refused by name (R01, R09).
pub fn check_reviewer_seal<'a>(verdicts: &'a [ReviewerVerdict], s: &Statement, signature: &str, key_fingerprint: &str) -> Result<&'a Reviewer, KeyError> {
    if s.role != DESIGN_REVIEWER {
        return Err(KeyError(format!("{} signed as {}; only a design reviewer seals a group or releases a design", s.signer, s.role)));
    }
    let listed: Vec<&ReviewerVerdict> = verdicts.iter().filter(|v| v.reviewer.name == s.signer && v.reviewer.kind == "design").collect();
    let Some(v) = listed.iter().find(|v| v.problem.is_none()) else {
        return Err(KeyError(match listed.first() {
            Some(v) => format!("{} is on the reviewers list, but their row does not hold: {}", s.signer, v.problem.as_deref().unwrap_or("")),
            None => format!("{} is not a design reviewer: only a key on the programme file's reviewers list seals a group or releases a design", s.signer),
        }));
    };
    if v.reviewer.fingerprint != key_fingerprint {
        return Err(KeyError(format!("{} signed with key {}, the key on the reviewers list is {}", s.signer, readable(key_fingerprint), readable(&v.reviewer.fingerprint))));
    }
    verify(&v.reviewer.public_key, s, signature)?;
    Ok(&v.reviewer)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn st(signer: &str, role: &str) -> Statement {
        Statement { role: role.into(), signer: signer.into(), revision: 4, content_hash: "ab".repeat(32), at: "2026-10-06T09:00:00Z".into(), statement: "ready".into() }
    }

    #[test]
    fn a_key_locks_with_its_passphrase_and_signs() {
        let k = seal("Asha", &[7u8; 32], "correct horse battery", 1000).unwrap();
        assert!(unlock(&k, "wrong passphrase").unwrap_err().0.contains("does not open Asha's key"));
        let sk = unlock(&k, "correct horse battery").unwrap();
        let s = st("Asha", "node engineer");
        let sig = sign(&sk, &s);
        verify(&k.public_key, &s, &sig).unwrap();
        let mut changed = s.clone();
        changed.content_hash = "cd".repeat(32);
        assert!(verify(&k.public_key, &changed, &sig).unwrap_err().0.contains("does not match"));
        assert!(seal("x", &[1; 32], "short", 1000).is_err());
        assert_eq!(readable(&k.fingerprint).len(), 39);
    }

    #[test]
    fn the_chain_names_who_may_sign_as_what() {
        let (a, b, c) = ([1u8; 32], [2u8; 32], [3u8; 32]);
        let pk = |s: &[u8; 32]| B64.encode(SigningKey::from_bytes(s).verifying_key().to_bytes());
        let fp = |s: &[u8; 32]| fingerprint(&SigningKey::from_bytes(s).verifying_key().to_bytes());
        let reg = vec![
            Registered { name: "Asha".into(), role: "node engineer".into(), public_key: pk(&a), deputy_of: None },
            Registered { name: "Ravi".into(), role: "subsystem engineer".into(), public_key: pk(&b), deputy_of: None },
            Registered { name: "Meera".into(), role: "node engineer".into(), public_key: pk(&c), deputy_of: Some("Ravi".into()) },
        ];
        let s = st("Asha", "node engineer");
        let sig = sign(&SigningKey::from_bytes(&a), &s);
        assert_eq!(check_chain(&reg, &s, &sig, &fp(&a)).unwrap().name, "Asha");
        // a role they do not hold
        let seal_as = st("Asha", "subsystem engineer");
        assert!(check_chain(&reg, &seal_as, &sign(&SigningKey::from_bytes(&a), &seal_as), &fp(&a)).unwrap_err().0.contains("registered as node engineer"));
        // a deputy signs for the one they stand in for
        let dep = st("Meera", "subsystem engineer");
        assert_eq!(check_chain(&reg, &dep, &sign(&SigningKey::from_bytes(&c), &dep), &fp(&c)).unwrap().name, "Meera");
        // someone not registered, or with another key
        let x = st("Kiran", "node engineer");
        assert!(check_chain(&reg, &x, &sign(&SigningKey::from_bytes(&a), &x), &fp(&a)).unwrap_err().0.contains("not registered"));
        assert!(check_chain(&reg, &s, &sign(&SigningKey::from_bytes(&b), &s), &fp(&b)).unwrap_err().0.contains("the registered key is"));
        // the anchor
        check_anchor(&pk(&b), &readable(&fp(&b))).unwrap();
        assert!(check_anchor(&pk(&a), &readable(&fp(&b))).is_err());
    }

    #[test]
    fn only_a_design_reviewer_on_the_list_seals() {
        let (pm, ana, kiran, x) = (SigningKey::from_bytes(&[1; 32]), SigningKey::from_bytes(&[2; 32]), SigningKey::from_bytes(&[3; 32]), SigningKey::from_bytes(&[4; 32]));
        let pk = |k: &SigningKey| B64.encode(k.verifying_key().to_bytes());
        let fp = |k: &SigningKey| fingerprint(&k.verifying_key().to_bytes());
        let row = |name: &str, kind: &str, k: &SigningKey, by: &str| Reviewer { name: name.into(), kind: kind.into(), public_key: pk(k), fingerprint: fp(k),
            added_at: "2026-12-19T12:00:00Z".into(), added_by: by.into(), signature: String::new() };
        let managers = vec![Registered { name: "Aman".into(), role: PROGRAMME_MANAGER.into(), public_key: pk(&pm), deputy_of: None }];
        // the programme manager adds himself first, then Ana (code); Ana adds Kiran (design): any reviewer extends the list
        let rows = vec![
            sign_reviewer(&kiran, row("Kiran", "design", &kiran, "Ana")).clone(),
            sign_reviewer(&pm, row("Aman", "design", &pm, "Aman")),
            sign_reviewer(&pm, row("Ana", "code", &ana, "Aman")),
        ];
        // Kiran signed his own row: it does not hold
        let v = verify_reviewers(&rows, &managers);
        assert!(v[0].problem.as_ref().unwrap().contains("added by Ana"), "{:?}", v[0]);
        assert!(v[1].problem.is_none() && v[2].problem.is_none());
        let rows = vec![sign_reviewer(&ana, row("Kiran", "design", &kiran, "Ana")), rows[1].clone(), rows[2].clone()];
        let v = verify_reviewers(&rows, &managers);
        assert!(v.iter().all(|x| x.problem.is_none()), "{v:?}");
        // a row someone changed after it was signed (another key put in) does not hold
        let mut bad = rows.clone();
        bad[0].public_key = pk(&x);
        bad[0].fingerprint = fp(&x);
        assert!(verify_reviewers(&bad, &managers)[0].problem.is_some());
        // nobody but the programme manager starts the list
        let alone = vec![sign_reviewer(&x, row("X", "design", &x, "X"))];
        assert!(verify_reviewers(&alone, &managers)[0].problem.is_some());
        // the seal: Kiran (design) holds, Ana (code) and a stranger are refused, and a wrong role
        let seal = |who: &str, k: &SigningKey| { let s = Statement { role: DESIGN_REVIEWER.into(), signer: who.into(), revision: 0, content_hash: "ab".repeat(32), at: "t".into(), statement: "sealed 1.0".into() }; let g = sign(k, &s); (s, g) };
        let (s, g) = seal("Kiran", &kiran);
        assert_eq!(check_reviewer_seal(&v, &s, &g, &fp(&kiran)).unwrap().name, "Kiran");
        let (s, g) = seal("Ana", &ana);
        assert!(check_reviewer_seal(&v, &s, &g, &fp(&ana)).unwrap_err().0.contains("not a design reviewer"));
        let (s, g) = seal("X", &x);
        assert!(check_reviewer_seal(&v, &s, &g, &fp(&x)).unwrap_err().0.contains("not a design reviewer"));
        let (s, g) = seal("Kiran", &x);
        assert!(check_reviewer_seal(&v, &s, &g, &fp(&x)).unwrap_err().0.contains("the key on the reviewers list"));
        let mut s2 = s.clone();
        s2.role = "subsystem engineer".into();
        assert!(check_reviewer_seal(&v, &s2, &sign(&kiran, &s2), &fp(&kiran)).unwrap_err().0.contains("only a design reviewer"));
    }
}
