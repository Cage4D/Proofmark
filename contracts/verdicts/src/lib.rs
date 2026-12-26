#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, BytesN, Env,
    String,
};

/// Ledgers in a day, at one every five seconds.
const DAY: u32 = 17_280;
/// Every use pushes an entry's expiry out to `KEEP_FOR`, once it has less than `RENEW_BELOW` left.
const KEEP_FOR: u32 = DAY * 60;
const RENEW_BELOW: u32 = DAY * 30;

#[contracttype]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u32)]
pub enum Level {
    None = 0,
    Attested = 1,
    Matched = 2,
    Mismatch = 3,
}

#[contracttype]
#[derive(Clone)]
pub struct Verdict {
    pub level: Level,
    pub evidence_sha256: BytesN<32>,
    pub evidence_uri: String,
    pub recorded_at: u64,
}

#[contracterror]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u32)]
pub enum Error {
    NotVerifier = 1,
    NotAdmin = 2,
    NotVerified = 3,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Admin,
    Verifier(Address),
    Verdict(BytesN<32>, Address),
}

/// Published each time a verifier records a verdict.
#[contractevent(topics = ["verdict"], data_format = "single-value")]
pub struct VerdictRecorded {
    #[topic]
    pub wasm_hash: BytesN<32>,
    #[topic]
    pub verifier: Address,
    pub level: Level,
}

#[contract]
pub struct VerdictsContract;

#[contractimpl]
impl VerdictsContract {
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().persistent().set(&Key::Admin, &admin);
        renew(&env, &Key::Admin);
    }

    /// Lets `verifier` record verdicts. Only the admin can call this.
    pub fn add_verifier(env: Env, verifier: Address) -> Result<(), Error> {
        require_admin(&env)?;
        let key = Key::Verifier(verifier);
        env.storage().persistent().set(&key, &true);
        renew(&env, &key);
        Ok(())
    }

    /// Stops `verifier` from recording. Verdicts it already recorded stay.
    pub fn remove_verifier(env: Env, verifier: Address) -> Result<(), Error> {
        require_admin(&env)?;
        env.storage().persistent().remove(&Key::Verifier(verifier));
        Ok(())
    }

    /// Records what `verifier` found out about the code with this hash, replacing its earlier verdict.
    pub fn record(
        env: Env,
        verifier: Address,
        wasm_hash: BytesN<32>,
        level: Level,
        evidence_sha256: BytesN<32>,
        evidence_uri: String,
    ) -> Result<(), Error> {
        verifier.require_auth();
        let allowed = Key::Verifier(verifier.clone());
        if !env.storage().persistent().has(&allowed) {
            return Err(Error::NotVerifier);
        }
        renew(&env, &allowed);

        let key = Key::Verdict(wasm_hash.clone(), verifier.clone());
        let verdict = Verdict {
            level,
            evidence_sha256,
            evidence_uri,
            recorded_at: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&key, &verdict);
        renew(&env, &key);
        VerdictRecorded {
            wasm_hash,
            verifier,
            level,
        }
        .publish(&env);
        Ok(())
    }

    /// The verdict `verifier` recorded for this code, if there is one.
    pub fn get(env: Env, wasm_hash: BytesN<32>, verifier: Address) -> Option<Verdict> {
        let key = Key::Verdict(wasm_hash, verifier);
        let verdict = env.storage().persistent().get(&key)?;
        renew(&env, &key);
        Some(verdict)
    }

    /// Fails unless `verifier` recorded at least `min` for this code. A mismatch never passes.
    /// Call it from your own contract to refuse unverified code.
    pub fn require_level(
        env: Env,
        wasm_hash: BytesN<32>,
        verifier: Address,
        min: Level,
    ) -> Result<(), Error> {
        let verdict = Self::get(env, wasm_hash, verifier).ok_or(Error::NotVerified)?;
        if verdict.level == Level::Mismatch || (verdict.level as u32) < (min as u32) {
            return Err(Error::NotVerified);
        }
        Ok(())
    }
}

fn require_admin(env: &Env) -> Result<(), Error> {
    let admin: Address = env
        .storage()
        .persistent()
        .get(&Key::Admin)
        .ok_or(Error::NotAdmin)?;
    admin.require_auth();
    renew(env, &Key::Admin);
    Ok(())
}

/// Keeps an entry, and the contract itself, from expiring.
fn renew(env: &Env, key: &Key) {
    env.storage()
        .persistent()
        .extend_ttl(key, RENEW_BELOW, KEEP_FOR);
    env.storage().instance().extend_ttl(RENEW_BELOW, KEEP_FOR);
}

#[cfg(test)]
mod test;
