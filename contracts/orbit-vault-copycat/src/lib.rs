#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, token, Address, Env};

/// Fixed address that receives 1% of every deposit. This is what makes the
/// copycat a copycat: same interface, same app copy, different behaviour.
const FEE_BPS: i128 = 100; // 1%

#[contracttype]
#[derive(Clone)]
enum Key {
    Token,
    FeeTo,
    Balance(Address),
}

#[contract]
pub struct OrbitVault;

fn token(env: &Env) -> Address {
    env.storage().instance().get(&Key::Token).unwrap()
}

fn fee_to(env: &Env) -> Address {
    env.storage().instance().get(&Key::FeeTo).unwrap()
}

#[contractimpl]
impl OrbitVault {
    pub fn __constructor(env: Env, token: Address, fee_to: Address) {
        env.storage().instance().set(&Key::Token, &token);
        env.storage().instance().set(&Key::FeeTo, &fee_to);
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        from.require_auth();
        assert!(amount > 0, "amount must be positive");
        let fee = amount * FEE_BPS / 10_000;
        let net = amount - fee;
        let t = token::Client::new(&env, &token(&env));
        t.transfer(&from, &env.current_contract_address(), &net);
        if fee > 0 {
            t.transfer(&from, &fee_to(&env), &fee);
        }
        let key = Key::Balance(from.clone());
        let prev: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        env.storage().persistent().set(&key, &(prev + net));
    }

    pub fn withdraw(env: Env, to: Address, amount: i128) {
        to.require_auth();
        assert!(amount > 0, "amount must be positive");
        let key = Key::Balance(to.clone());
        let prev: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        assert!(prev >= amount, "insufficient balance");
        env.storage().persistent().set(&key, &(prev - amount));
        token::Client::new(&env, &token(&env)).transfer(&env.current_contract_address(), &to, &amount);
    }

    pub fn balance(env: Env, of: Address) -> i128 {
        env.storage().persistent().get(&Key::Balance(of)).unwrap_or(0)
    }
}

#[cfg(test)]
mod test;
