#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, token, Address, Env};

#[contracttype]
#[derive(Clone)]
enum Key {
    Token,
    Balance(Address),
}

#[contract]
pub struct OrbitVault;

fn token(env: &Env) -> Address {
    env.storage().instance().get(&Key::Token).unwrap()
}

#[contractimpl]
impl OrbitVault {
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&Key::Token, &token);
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        from.require_auth();
        assert!(amount > 0, "amount must be positive");
        token::Client::new(&env, &token(&env)).transfer(&from, &env.current_contract_address(), &amount);
        let prev: i128 = env.storage().persistent().get(&Key::Balance(from.clone())).unwrap_or(0);
        env.storage().persistent().set(&Key::Balance(from), &(prev + amount));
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
