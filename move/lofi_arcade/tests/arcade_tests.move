#[test_only]
module lofi_arcade::arcade_tests;

use lofi_arcade::arcade::{Self, AdminCap, Arcade, Badge};
use sui::clock;
use sui::ed25519;
use sui::test_scenario as ts;

const ADMIN: address = @0xA;
const ALICE: address = @0xA11CE;
const BOB: address = @0xB0B;

// Test vector produced by shared/ticket.ts with the key seed [7; 32].
const VECTOR_PK: vector<u8> = x"ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c";
const VECTOR_MSG: vector<u8> = x"4c4f46495f4152434144455f53434f52455f5631000000000000000000000000000000000000000000000000000000000000123400000000000000000000000000000000000000000000000000000000000a11ce012a0000000000000007000000000000006300000000000000";
const VECTOR_SIG: vector<u8> = x"f47d2a0f8c2ac6b4a3ab3ad20cc75f8d14bb9d7aaf1e9f5c72ac7a02630ec9a8cfdd7e136d24824a6f6cb0df84eb760d5e9c5fe2b2c17ff35fe1c5418b090f0a";

// A ticket for the arcade that `setup` makes, signed with the same key: ALICE, Snowball Stack, 80 points,
// nonce 7, good until 1000. `setup` always gives the arcade the same id; if that changes, sign it again.
const TICKET_SIG: vector<u8> = x"24a717373ac1bef45d45d9927a513e35f59e783f9132b0ea61491192ed32a87cce536ef7209f6ceba20d971e6dd0a83e3043a260b2d8321c459bf8c669cb5306";

fun setup(): ts::Scenario {
    let mut sc = ts::begin(ADMIN);
    arcade::init_for_testing(sc.ctx());
    sc
}

fun setup_with_signer(): ts::Scenario {
    let mut sc = setup();
    sc.next_tx(ADMIN);
    let cap = sc.take_from_sender<AdminCap>();
    let mut a = sc.take_shared<Arcade>();
    arcade::set_signer(&cap, &mut a, VECTOR_PK);
    ts::return_shared(a);
    sc.return_to_sender(cap);
    sc
}

#[test]
fun ticket_encoding_matches_server() {
    let msg = arcade::ticket_message(object::id_from_address(@0x1234), ALICE, 1, 42, 7, 99);
    assert!(msg == VECTOR_MSG);
    assert!(ed25519::ed25519_verify(&VECTOR_SIG, &VECTOR_PK, &msg));
}

#[test]
fun records_bests_plays_and_players() {
    let mut sc = setup();
    sc.next_tx(ALICE);
    {
        let mut a = sc.take_shared<Arcade>();
        arcade::record_for_testing(&mut a, ALICE, 0, 300, sc.ctx());
        arcade::record_for_testing(&mut a, ALICE, 0, 200, sc.ctx());
        assert!(a.best_of(ALICE, 0) == 300);
        assert!(a.plays(0) == 2);
        assert!(a.players(0) == 1);
        assert!(a.top_player(0) == ALICE);
        assert!(a.plays(1) == 0);
        ts::return_shared(a);
    };
    sc.next_tx(BOB);
    {
        let mut a = sc.take_shared<Arcade>();
        arcade::record_for_testing(&mut a, BOB, 0, 900, sc.ctx());
        assert!(a.players(0) == 2);
        assert!(a.top_score(0) == 900);
        assert!(a.top_player(0) == BOB);
        assert!(a.best_of(ALICE, 0) == 300);
        ts::return_shared(a);
    };
    sc.end();
}

#[test]
fun mints_each_badge_once() {
    let mut sc = setup();
    sc.next_tx(ALICE);
    {
        let mut a = sc.take_shared<Arcade>();
        // Stack tiers are 30 / 75 / 150: an 80 earns bronze and silver.
        arcade::record_for_testing(&mut a, ALICE, 1, 80, sc.ctx());
        arcade::record_for_testing(&mut a, ALICE, 1, 100, sc.ctx());
        assert!(a.has_badge(ALICE, 1, 0));
        assert!(a.has_badge(ALICE, 1, 1));
        assert!(!a.has_badge(ALICE, 1, 2));
        ts::return_shared(a);
    };
    sc.next_tx(ALICE);
    {
        let ids = ts::ids_for_address<Badge>(ALICE);
        assert!(ids.length() == 2);
    };
    sc.end();
}

#[test, expected_failure(abort_code = arcade::ESignerNotSet)]
fun rejects_scores_before_signer_is_set() {
    let mut sc = setup();
    sc.next_tx(ALICE);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::submit_score(&mut a, 0, 10, 1, 1000, vector[], &clk, sc.ctx());
    abort 99
}

#[test, expected_failure(abort_code = arcade::EBadSignature)]
fun rejects_bad_signature() {
    let mut sc = setup();
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<AdminCap>();
        let mut a = sc.take_shared<Arcade>();
        arcade::set_signer(&cap, &mut a, VECTOR_PK);
        ts::return_shared(a);
        sc.return_to_sender(cap);
    };
    sc.next_tx(ALICE);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::submit_score(&mut a, 0, 10, 1, 1000, VECTOR_SIG, &clk, sc.ctx());
    abort 99
}

#[test, expected_failure(abort_code = arcade::ETicketExpired)]
fun rejects_expired_ticket() {
    let mut sc = setup();
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<AdminCap>();
        let mut a = sc.take_shared<Arcade>();
        arcade::set_signer(&cap, &mut a, VECTOR_PK);
        ts::return_shared(a);
        sc.return_to_sender(cap);
    };
    sc.next_tx(ALICE);
    let mut a = sc.take_shared<Arcade>();
    let mut clk = clock::create_for_testing(sc.ctx());
    clk.set_for_testing(5000);
    arcade::submit_score(&mut a, 0, 10, 1, 1000, VECTOR_SIG, &clk, sc.ctx());
    abort 99
}

#[test]
fun anyone_can_send_a_run_and_it_goes_to_the_player_on_the_ticket() {
    let mut sc = setup_with_signer();
    // BOB stands in for the game server
    sc.next_tx(BOB);
    {
        let mut a = sc.take_shared<Arcade>();
        let clk = clock::create_for_testing(sc.ctx());
        arcade::submit_score_for(&mut a, ALICE, 1, 80, 7, 1000, TICKET_SIG, &clk, sc.ctx());
        assert!(a.best_of(ALICE, 1) == 80);
        assert!(a.best_of(BOB, 1) == 0);
        assert!(a.plays(1) == 1);
        assert!(a.players(1) == 1);
        assert!(a.top_player(1) == ALICE);
        assert!(a.has_badge(ALICE, 1, 1));
        assert!(!a.has_badge(BOB, 1, 0));
        clk.destroy_for_testing();
        ts::return_shared(a);
    };
    sc.next_tx(ALICE);
    {
        // 80 points earn bronze and silver
        assert!(ts::ids_for_address<Badge>(ALICE).length() == 2);
        assert!(ts::ids_for_address<Badge>(BOB).length() == 0);
    };
    sc.end();
}

#[test]
fun players_can_still_send_their_own_run() {
    let mut sc = setup_with_signer();
    sc.next_tx(ALICE);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::submit_score(&mut a, 1, 80, 7, 1000, TICKET_SIG, &clk, sc.ctx());
    assert!(a.best_of(ALICE, 1) == 80);
    clk.destroy_for_testing();
    ts::return_shared(a);
    sc.end();
}

#[test, expected_failure(abort_code = arcade::EBadSignature)]
fun a_ticket_cannot_be_sent_for_another_player() {
    let mut sc = setup_with_signer();
    sc.next_tx(BOB);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::submit_score_for(&mut a, BOB, 1, 80, 7, 1000, TICKET_SIG, &clk, sc.ctx());
    abort 99
}

#[test, expected_failure(abort_code = arcade::ETicketUsed)]
fun a_run_is_saved_only_once() {
    let mut sc = setup_with_signer();
    sc.next_tx(BOB);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::submit_score_for(&mut a, ALICE, 1, 80, 7, 1000, TICKET_SIG, &clk, sc.ctx());
    arcade::submit_score_for(&mut a, ALICE, 1, 80, 7, 1000, TICKET_SIG, &clk, sc.ctx());
    abort 99
}

#[test]
fun new_games_have_counters_and_badges() {
    let mut sc = setup();
    sc.next_tx(ALICE);
    {
        let mut a = sc.take_shared<Arcade>();
        // Iceberg Hop tiers are 100 / 250 / 500
        arcade::record_for_testing(&mut a, ALICE, 2, 300, sc.ctx());
        // Blizzard Glide tiers are 1000 / 2500 / 5000
        arcade::record_for_testing(&mut a, ALICE, 4, 5200, sc.ctx());
        assert!(a.plays(2) == 1);
        assert!(a.plays(3) == 0);
        assert!(a.plays(4) == 1);
        assert!(a.has_badge(ALICE, 2, 1));
        assert!(!a.has_badge(ALICE, 2, 2));
        assert!(a.has_badge(ALICE, 4, 2));
        ts::return_shared(a);
    };
    sc.next_tx(ALICE);
    {
        let ids = ts::ids_for_address<Badge>(ALICE);
        assert!(ids.length() == 5);
    };
    sc.end();
}

#[test, expected_failure(abort_code = arcade::EUnknownGame)]
fun rejects_unknown_game() {
    let mut sc = setup();
    sc.next_tx(ALICE);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::submit_score(&mut a, 7, 10, 1, 1000, vector[], &clk, sc.ctx());
    abort 99
}

#[test]
fun operator_updates_leaderboard() {
    let mut sc = setup();
    sc.next_tx(ADMIN);
    {
        let mut a = sc.take_shared<Arcade>();
        let mut clk = clock::create_for_testing(sc.ctx());
        clk.set_for_testing(1234);
        arcade::set_leaderboard(&mut a, b"blob-1".to_string(), &clk, sc.ctx());
        assert!(a.leaderboard_blob_id() == b"blob-1".to_string());
        assert!(a.leaderboard_updated_ms() == 1234);
        clk.destroy_for_testing();
        ts::return_shared(a);
    };
    sc.end();
}

#[test, expected_failure(abort_code = arcade::ENotOperator)]
fun others_cannot_update_leaderboard() {
    let mut sc = setup();
    sc.next_tx(BOB);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::set_leaderboard(&mut a, b"evil".to_string(), &clk, sc.ctx());
    abort 99
}
