#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, String};

#[contract]
pub struct MockToken;

#[contractimpl]
impl MockToken {
    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
        from.require_auth();
        let a: i128 = env.storage().instance().get(&from).unwrap_or(0);
        let b: i128 = env.storage().instance().get(&to).unwrap_or(0);
        env.storage().instance().set(&from, &(a - amount));
        env.storage().instance().set(&to, &(b + amount));
    }
    pub fn mint(env: Env, to: Address, amount: i128) {
        let a: i128 = env.storage().instance().get(&to).unwrap_or(0);
        env.storage().instance().set(&to, &(a + amount));
    }
    pub fn balance(env: Env, of: Address) -> i128 {
        env.storage().instance().get(&of).unwrap_or(0)
    }
    pub fn name(_env: Env) -> String {
        String::from_str(&_env, "Mock")
    }
}

#[test]
fn deposit_and_withdraw() {
    let env = Env::default();
    env.mock_all_auths();
    let tok = env.register(MockToken, ());
    let vault = env.register(OrbitVault, (tok.clone(),));
    let user = Address::generate(&env);

    MockTokenClient::new(&env, &tok).mint(&user, &1000);
    OrbitVaultClient::new(&env, &vault).deposit(&user, &100);
    assert_eq!(OrbitVaultClient::new(&env, &vault).balance(&user), 100);
    assert_eq!(MockTokenClient::new(&env, &tok).balance(&vault), 100);
    assert_eq!(MockTokenClient::new(&env, &tok).balance(&user), 900);

    OrbitVaultClient::new(&env, &vault).withdraw(&user, &40);
    assert_eq!(OrbitVaultClient::new(&env, &vault).balance(&user), 60);
    assert_eq!(MockTokenClient::new(&env, &tok).balance(&user), 940);
}

#[test]
#[should_panic(expected = "insufficient balance")]
fn withdraw_more_than_balance_panics() {
    let env = Env::default();
    env.mock_all_auths();
    let tok = env.register(MockToken, ());
    let vault = env.register(OrbitVault, (tok,));
    let user = Address::generate(&env);
    OrbitVaultClient::new(&env, &vault).withdraw(&user, &10);
}
