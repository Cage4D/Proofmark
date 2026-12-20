#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, symbol_short, Address, BytesN, Env, String};

const ADMIN: &str = "admin";
const VERIFIER: &str = "verifier";
const DAY: u32 = 17_280;
const WEEK: u32 = DAY * 7;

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

#[contract]
pub struct VerdictsContract;

#[contractimpl]
impl VerdictsContract {
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().persistent().set(&Key::Admin, &admin);
        env.storage().persistent().extend_ttl(&Key::Admin, WEEK, WEEK);
    }

    pub fn add_verifier(env: Env, verifier: Address) -> Result<(), Error> {
        let admin: Address = env.storage().persistent().get(&Key::Admin).unwrap();
        admin.require_auth();
        env.storage().persistent().set(&Key::Verifier(verifier.clone()), &true);
        env.storage().persistent().extend_ttl(&Key::Verifier(verifier), WEEK, WEEK);
        Ok(())
    }

    pub fn remove_verifier(env: Env, verifier: Address) -> Result<(), Error> {
        let admin: Address = env.storage().persistent().get(&Key::Admin).unwrap();
        admin.require_auth();
        env.storage().persistent().remove(&Key::Verifier(verifier));
        Ok(())
    }

    pub fn record(
        env: Env,
        verifier: Address,
        wasm_hash: BytesN<32>,
        level: Level,
        evidence_sha256: BytesN<32>,
        evidence_uri: String,
    ) -> Result<(), Error> {
        verifier.require_auth();
        let allowed: bool = env
            .storage()
            .persistent()
            .get(&Key::Verifier(verifier.clone()))
            .unwrap_or(false);
        if !allowed {
            return Err(Error::NotVerifier);
        }
        let key = Key::Verdict(wasm_hash.clone(), verifier.clone());
        let verdict = Verdict {
            level,
            evidence_sha256,
            evidence_uri,
            recorded_at: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&key, &verdict);
        env.storage().persistent().extend_ttl(&key, WEEK, WEEK);
        env.events()
            .publish((symbol_short!("verdict"), wasm_hash, verifier), level);
        Ok(())
    }

    pub fn get(env: Env, wasm_hash: BytesN<32>, verifier: Address) -> Option<Verdict> {
        let key = Key::Verdict(wasm_hash, verifier);
        if env.storage().persistent().has(&key) {
            env.storage().persistent().extend_ttl(&key, WEEK, WEEK);
            env.storage().persistent().get(&key)
        } else {
            None
        }
    }

    pub fn require_level(env: Env, wasm_hash: BytesN<32>, verifier: Address, min: Level) -> Result<(), Error> {
        let verdict = Self::get(env, wasm_hash, verifier).ok_or(Error::NotVerified)?;
        if verdict.level == Level::Mismatch || (verdict.level as u32) < (min as u32) {
            return Err(Error::NotVerified);
        }
        Ok(())
    }
}

#[cfg(test)]
mod test;
