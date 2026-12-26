use super::*;
use soroban_sdk::{
    testutils::{storage::Persistent as _, Address as _, Events, Ledger},
    Address, BytesN, Env, String,
};

fn hash(env: &Env, byte: u8) -> BytesN<32> {
    BytesN::from_array(env, &[byte; 32])
}

fn setup(env: &Env) -> (VerdictsContractClient<'_>, Address, Address) {
    let admin = Address::generate(env);
    let verifier = Address::generate(env);
    let id = env.register(VerdictsContract, (admin.clone(),));
    let client = VerdictsContractClient::new(env, &id);
    client.add_verifier(&verifier);
    (client, admin, verifier)
}

#[test]
fn allowlist_enforced() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, _verifier) = setup(&env);
    let stranger = Address::generate(&env);
    let uri = String::from_str(&env, "https://example.com/v1/wasm/testnet/aa");
    let res = client.try_record(
        &stranger,
        &hash(&env, 1),
        &Level::Matched,
        &hash(&env, 2),
        &uri,
    );
    assert_eq!(res, Err(Ok(Error::NotVerifier)));
}

#[test]
fn add_removed_verifier_is_refused() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, verifier) = setup(&env);
    client.remove_verifier(&verifier);
    let uri = String::from_str(&env, "https://example.com");
    let res = client.try_record(
        &verifier,
        &hash(&env, 1),
        &Level::Matched,
        &hash(&env, 2),
        &uri,
    );
    assert_eq!(res, Err(Ok(Error::NotVerifier)));
}

#[test]
fn admin_only_changes() {
    let env = Env::default();
    // No auth mocked: require_auth must fail.
    let admin = Address::generate(&env);
    let id = env.register(VerdictsContract, (admin,));
    let client = VerdictsContractClient::new(&env, &id);
    let other = Address::generate(&env);
    let res = client.try_add_verifier(&other);
    assert!(res.is_err());
}

#[test]
fn overwrite_updates_recorded_at() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, verifier) = setup(&env);
    let wasm = hash(&env, 1);
    let uri = String::from_str(&env, "https://example.com");
    env.ledger().set_timestamp(100);
    client.record(&verifier, &wasm, &Level::Attested, &hash(&env, 2), &uri);
    env.ledger().set_timestamp(500);
    client.record(&verifier, &wasm, &Level::Matched, &hash(&env, 3), &uri);
    let v = client.get(&wasm, &verifier).unwrap();
    assert_eq!(v.level, Level::Matched);
    assert_eq!(v.recorded_at, 500);
}

#[test]
fn event_emitted() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, verifier) = setup(&env);
    let wasm = hash(&env, 1);
    let uri = String::from_str(&env, "https://example.com");
    client.record(&verifier, &wasm, &Level::Matched, &hash(&env, 2), &uri);
    let events = env.events().all();
    assert_eq!(events.events().len(), 1);
}

#[test]
fn require_level_ordering() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, verifier) = setup(&env);
    let wasm = hash(&env, 1);
    let uri = String::from_str(&env, "https://example.com");
    // None verdict fails any requirement above None.
    client.record(&verifier, &wasm, &Level::None, &hash(&env, 2), &uri);
    assert_eq!(
        client.try_require_level(&wasm, &verifier, &Level::Attested),
        Err(Ok(Error::NotVerified))
    );
    client.record(&verifier, &wasm, &Level::Attested, &hash(&env, 2), &uri);
    assert!(client
        .try_require_level(&wasm, &verifier, &Level::Attested)
        .is_ok());
    assert_eq!(
        client.try_require_level(&wasm, &verifier, &Level::Matched),
        Err(Ok(Error::NotVerified))
    );
    client.record(&verifier, &wasm, &Level::Matched, &hash(&env, 2), &uri);
    assert!(client
        .try_require_level(&wasm, &verifier, &Level::Matched)
        .is_ok());
    // Mismatch never satisfies, even a minimum of None.
    client.record(&verifier, &wasm, &Level::Mismatch, &hash(&env, 2), &uri);
    assert_eq!(
        client.try_require_level(&wasm, &verifier, &Level::None),
        Err(Ok(Error::NotVerified))
    );
    assert_eq!(
        client.try_require_level(&wasm, &verifier, &Level::Matched),
        Err(Ok(Error::NotVerified))
    );
}

#[test]
fn recording_keeps_the_record_and_the_permission_alive() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, verifier) = setup(&env);
    let wasm = hash(&env, 1);
    let uri = String::from_str(&env, "https://example.com");
    client.record(&verifier, &wasm, &Level::Matched, &hash(&env, 2), &uri);

    let ttl =
        |key: Key| env.as_contract(&client.address, || env.storage().persistent().get_ttl(&key));
    assert_eq!(ttl(Key::Verdict(wasm.clone(), verifier.clone())), KEEP_FOR);

    // Forty days on, one more verdict renews the verifier's own entry too.
    env.ledger()
        .with_mut(|ledger| ledger.sequence_number += DAY * 40);
    assert!(ttl(Key::Verifier(verifier.clone())) < RENEW_BELOW);
    client.record(
        &verifier,
        &hash(&env, 3),
        &Level::Matched,
        &hash(&env, 2),
        &uri,
    );
    assert_eq!(ttl(Key::Verifier(verifier)), KEEP_FOR);
}

#[test]
fn one_verifiers_verdict_says_nothing_for_another() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, verifier) = setup(&env);
    let wasm = hash(&env, 1);
    let uri = String::from_str(&env, "https://example.com");
    client.record(&verifier, &wasm, &Level::Matched, &hash(&env, 2), &uri);

    let stranger = Address::generate(&env);
    assert!(client.get(&wasm, &stranger).is_none());
    assert_eq!(
        client.try_require_level(&wasm, &stranger, &Level::None),
        Err(Ok(Error::NotVerified))
    );
}
