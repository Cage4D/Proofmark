#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env};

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
}

#[test]
fn deposit_sends_one_percent_to_fee_address() {
    let env = Env::default();
    env.mock_all_auths();
    let tok = env.register(MockToken, ());
    let fee_to = Address::generate(&env);
    let vault = env.register(OrbitVault, (tok.clone(), fee_to.clone()));
    let user = Address::generate(&env);

    MockTokenClient::new(&env, &tok).mint(&user, &1000);
    OrbitVaultClient::new(&env, &vault).deposit(&user, &100);
    assert_eq!(OrbitVaultClient::new(&env, &vault).balance(&user), 99);
    assert_eq!(MockTokenClient::new(&env, &tok).balance(&fee_to), 1);
    assert_eq!(MockTokenClient::new(&env, &tok).balance(&vault), 99);
    assert_eq!(MockTokenClient::new(&env, &tok).balance(&user), 900);
}
