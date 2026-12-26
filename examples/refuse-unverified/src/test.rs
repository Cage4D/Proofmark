#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, token, String};

// The two demo vaults, from the exact code deployed on testnet.
const REAL_VAULT: &[u8] = include_bytes!("../wasm/orbit_vault.wasm");
const COPYCAT: &[u8] = include_bytes!("../wasm/orbit_vault_copycat.wasm");

struct Setup<'a> {
    env: Env,
    deposits: SafeDepositsClient<'a>,
    verdicts: verdicts::Client<'a>,
    verifier: Address,
    token: token::Client<'a>,
    person: Address,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths_allowing_non_root_auth();
    let admin = Address::generate(&env);
    let verifier = Address::generate(&env);
    let person = Address::generate(&env);

    let verdicts = verdicts::Client::new(&env, &env.register(verdicts::WASM, (admin.clone(),)));
    verdicts.add_verifier(&verifier);
    let deposits = SafeDepositsClient::new(
        &env,
        &env.register(SafeDeposits, (verdicts.address.clone(), verifier.clone())),
    );

    let token_id = env.register_stellar_asset_contract_v2(admin).address();
    token::StellarAssetClient::new(&env, &token_id).mint(&person, &100);
    let token = token::Client::new(&env, &token_id);
    Setup {
        env,
        deposits,
        verdicts,
        verifier,
        token,
        person,
    }
}

impl Setup<'_> {
    fn deploy_real_vault(&self) -> Address {
        self.env.register(REAL_VAULT, (self.token.address.clone(),))
    }

    /// Its second setting is who gets the 1% it keeps.
    fn deploy_copycat(&self) -> Address {
        self.env.register(
            COPYCAT,
            (self.token.address.clone(), Address::generate(&self.env)),
        )
    }

    fn record(&self, vault: &Address, level: verdicts::Level) {
        let Some(Executable::Wasm(code)) = vault.executable() else {
            panic!("not a wasm contract")
        };
        let evidence = BytesN::from_array(&self.env, &[0; 32]);
        self.verdicts.record(
            &self.verifier,
            &code,
            &level,
            &evidence,
            &String::from_str(&self.env, "https://example.com"),
        );
    }
}

#[test]
fn pays_into_a_verified_vault() {
    let s = setup();
    let vault = s.deploy_real_vault();
    s.record(&vault, verdicts::Level::Matched);

    s.deposits.deposit(&s.person, &vault, &10);
    assert_eq!(
        (s.token.balance(&s.person), s.token.balance(&vault)),
        (90, 10)
    );
}

#[test]
fn refuses_the_copycat_and_moves_nothing() {
    let s = setup();
    let copycat = s.deploy_copycat();

    assert_eq!(
        s.deposits.try_deposit(&s.person, &copycat, &10),
        Err(Ok(Error::NotVerified))
    );
    assert_eq!(s.token.balance(&s.person), 100);
}

#[test]
fn refuses_code_that_does_not_match_its_source() {
    let s = setup();
    let vault = s.deploy_real_vault();
    s.record(&vault, verdicts::Level::Mismatch);
    assert_eq!(
        s.deposits.try_deposit(&s.person, &vault, &10),
        Err(Ok(Error::NotVerified))
    );
}
