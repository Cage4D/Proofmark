//! A contract that only pays into vaults whose code Proofmark has verified.
//!
//! It never trusts a name or an ID. It asks Stellar which code the vault runs right now, then asks the
//! verdict contract about that code. If the vault is upgraded to other code, the next deposit is refused.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, vec, Address, BytesN, Env, Executable, IntoVal, Symbol,
};

/// The verdict contract, from the exact code deployed on testnet.
pub mod verdicts {
    soroban_sdk::contractimport!(file = "wasm/verdicts.wasm");
}

#[contracterror]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u32)]
pub enum Error {
    NotVerified = 1,
}

#[contract]
pub struct SafeDeposits;

#[contractimpl]
impl SafeDeposits {
    /// `verdicts` is Proofmark's contract and `verifier` is whose verdicts you accept.
    pub fn __constructor(env: Env, verdicts: Address, verifier: Address) {
        env.storage()
            .instance()
            .set(&Symbol::new(&env, "verdicts"), &verdicts);
        env.storage()
            .instance()
            .set(&Symbol::new(&env, "verifier"), &verifier);
    }

    pub fn deposit(env: Env, from: Address, vault: Address, amount: i128) -> Result<(), Error> {
        from.require_auth();
        let Some(Executable::Wasm(code)) = vault.executable() else {
            return Err(Error::NotVerified);
        };
        if !is_verified(&env, &code) {
            return Err(Error::NotVerified);
        }
        env.invoke_contract::<()>(
            &vault,
            &Symbol::new(&env, "deposit"),
            vec![&env, from.into_val(&env), amount.into_val(&env)],
        );
        Ok(())
    }
}

fn is_verified(env: &Env, code: &BytesN<32>) -> bool {
    let read = |name: &str| -> Address {
        env.storage()
            .instance()
            .get(&Symbol::new(env, name))
            .unwrap()
    };
    verdicts::Client::new(env, &read("verdicts"))
        .try_require_level(code, &read("verifier"), &verdicts::Level::Attested)
        .is_ok()
}

mod test;
