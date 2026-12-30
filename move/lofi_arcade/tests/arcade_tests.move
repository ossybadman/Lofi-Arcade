#[test_only]
module lofi_arcade::arcade_tests;

use lofi_arcade::arcade::{Self, AdminCap, Arcade, Badge, BadgeMinted, ItemMinted, RunSaved, ScoreSubmitted};
use sui::clock;
use sui::ed25519;
use sui::event;
use sui::test_scenario as ts;

use fun named as vector.named;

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

/// Everything the sender holds. A badge and the thing that comes with it are of one kind.
fun take_all(sc: &ts::Scenario): vector<Badge> {
    ts::ids_for_sender<Badge>(sc).map!(|id| sc.take_from_sender_by_id<Badge>(id))
}

fun give_back(sc: &ts::Scenario, all: vector<Badge>) {
    all.do!(|held| sc.return_to_sender(held));
}

fun named(all: &vector<Badge>, name: vector<u8>): &Badge {
    all.borrow(all.find_index!(|held| held.badge_name() == name.to_string()).destroy_some())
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
        assert!(event::events_by_type<BadgeMinted>().length() == 2);
        ts::return_shared(a);
    };
    sc.end();
}

#[test]
fun each_badge_brings_its_things_to_wear_once() {
    let mut sc = setup();
    sc.next_tx(ALICE);
    {
        let mut a = sc.take_shared<Arcade>();
        arcade::record_for_testing(&mut a, ALICE, 0, 16000, sc.ctx());
        arcade::record_for_testing(&mut a, ALICE, 0, 17000, sc.ctx());
        2u8.do!(|nth| {
            assert!(a.has_item(ALICE, 0, 0, nth));
            assert!(a.has_item(ALICE, 0, 1, nth));
            assert!(!a.has_item(ALICE, 0, 2, nth));
            assert!(!a.has_item(BOB, 0, 0, nth));
        });
        // each says so in an event of its own: whoever counts badges does not count these
        assert!(event::events_by_type<ItemMinted>().length() == 4);
        assert!(event::events_by_type<BadgeMinted>().length() == 2);
        ts::return_shared(a);
    };
    sc.next_tx(ALICE);
    {
        // the same collection: two badges and the two things that came with each
        let all = take_all(&sc);
        assert!(all.length() == 6);
        let badge = all.named(b"Avalanche Run Silver Badge");
        assert!(badge.badge_image() == b"/badges/runner-silver.png".to_string());
        let pants = all.named(b"Snow Pants");
        assert!(pants.badge_image() == b"/items/snow-pants.png".to_string());
        assert!(pants.badge_game() == 0);
        assert!(pants.badge_tier() == 1);
        assert!(pants.badge_score() == 16000);
        give_back(&sc, all);
    };
    sc.end();
}

#[test]
fun old_pictures_move_to_the_site_the_arcade_uses_now() {
    let mut sc = setup();
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<AdminCap>();
        let mut a = sc.take_shared<Arcade>();
        arcade::set_asset_base_url(&cap, &mut a, b"https://lofi-snow-arcade.vercel.app".to_string());
        ts::return_shared(a);
        sc.return_to_sender(cap);
    };
    sc.next_tx(ALICE);
    {
        let mut a = sc.take_shared<Arcade>();
        arcade::record_for_testing(&mut a, ALICE, 0, 16000, sc.ctx());
        ts::return_shared(a);
    };
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<AdminCap>();
        let mut a = sc.take_shared<Arcade>();
        arcade::set_asset_base_url(&cap, &mut a, b"https://playlofi.xyz".to_string());
        ts::return_shared(a);
        sc.return_to_sender(cap);
    };
    sc.next_tx(ALICE);
    {
        let a = sc.take_shared<Arcade>();
        let mut all = take_all(&sc);
        let mut i = 0;
        while (i < all.length()) {
            arcade::refresh_image(all.borrow_mut(i), &a);
            i = i + 1;
        };
        let badge = all.named(b"Avalanche Run Silver Badge");
        assert!(badge.badge_image() == b"https://playlofi.xyz/badges/runner-silver.png".to_string());
        let pants = all.named(b"Snow Pants");
        assert!(pants.badge_image() == b"https://playlofi.xyz/items/snow-pants.png".to_string());
        give_back(&sc, all);
        ts::return_shared(a);
    };
    sc.end();
}

#[test]
fun there_is_something_to_wear_for_every_badge() {
    let mut sc = setup();
    sc.next_tx(ALICE);
    {
        let mut a = sc.take_shared<Arcade>();
        5u8.do!(|game| arcade::record_for_testing(&mut a, ALICE, game, 50000, sc.ctx()));
        ts::return_shared(a);
    };
    sc.next_tx(ALICE);
    {
        let all = take_all(&sc);
        // game by game, and bronze, silver and gold in each
        let things = vector[
            vector[b"Ski Goggles", b"Scarf"], vector[b"Snow Pants", b"Boots"], vector[b"Parka", b"Fur Hat"],
            vector[b"Beanie", b"Mittens"], vector[b"Gloves", b"Hoodie"], vector[b"Sweater", b"Headphones"],
            vector[b"Swim Ring", b"Soccer Jersey"], vector[b"Swim Shorts", b"Sneakers"], vector[b"Sunglasses", b"Basketball Jersey"],
            vector[b"Cap", b"Slides"], vector[b"T-Shirt", b"Track Pants"], vector[b"Crown", b"Gold Medal"],
            vector[b"Cape", b"Belt Bag"], vector[b"Overalls", b"Fleece Jacket"], vector[b"Backpack", b"Helmet"],
        ];
        let mut count = things.length();
        things.length().do!(|i| things[i].length().do!(|nth| {
            let thing = all.named(things[i][nth]);
            assert!(thing.badge_game() as u64 == i / 3);
            assert!(thing.badge_tier() as u64 == i % 3);
            count = count + 1;
        }));
        assert!(all.length() == count);
        give_back(&sc, all);
    };
    sc.end();
}

/// Badges were given before there was anything to wear, and a badge can bring one thing more later on.
#[test]
fun a_player_from_before_gets_their_things_with_the_next_run() {
    let mut sc = setup();
    sc.next_tx(ALICE);
    {
        let mut a = sc.take_shared<Arcade>();
        arcade::record_for_testing(&mut a, ALICE, 0, 16000, sc.ctx());
        a.forget_item_for_testing(ALICE, 0, 0, 1);
        a.forget_item_for_testing(ALICE, 0, 1, 0);
        a.forget_item_for_testing(ALICE, 0, 1, 1);
        ts::return_shared(a);
    };
    sc.next_tx(ALICE);
    {
        let mut a = sc.take_shared<Arcade>();
        // any run will do, however short
        arcade::record_for_testing(&mut a, ALICE, 0, 5, sc.ctx());
        assert!(event::events_by_type<BadgeMinted>().length() == 0);
        let things = event::events_by_type<ItemMinted>();
        assert!(things.length() == 3);
        let names = vector[b"Scarf", b"Snow Pants", b"Boots"];
        names.length().do!(|i| {
            assert!(things[i].minted_name() == names[i].to_string());
            // the score that earned it, not the one of the short run
            assert!(things[i].minted_score() == 16000);
        });
        // and nothing after that
        arcade::record_for_testing(&mut a, ALICE, 0, 6, sc.ctx());
        assert!(event::events_by_type<ItemMinted>().length() == 3);
        ts::return_shared(a);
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
        // 80 points earn bronze and silver, and what comes with them
        assert!(ts::ids_for_address<Badge>(ALICE).length() == 6);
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
        assert!(event::events_by_type<BadgeMinted>().length() == 5);
        ts::return_shared(a);
    };
    sc.end();
}

#[test]
fun each_game_has_its_own_save_and_says_its_name() {
    let mut sc = setup_with_signer();
    sc.next_tx(BOB);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::save_snowball_stack(&mut a, ALICE, 80, 7, 1000, TICKET_SIG, &clk, sc.ctx());
    assert!(a.best_of(ALICE, 1) == 80);
    assert!(a.plays(1) == 1);

    // the name is there in words, for an explorer
    let saved = event::events_by_type<RunSaved>();
    assert!(saved.length() == 1);
    assert!(saved[0].run_game() == b"Snowball Stack".to_string());
    assert!(saved[0].run_player() == ALICE);
    assert!(saved[0].run_score() == 80);
    assert!(saved[0].run_best() == 80);
    // the leaderboard still reads the event it always has
    assert!(event::events_by_type<ScoreSubmitted>().length() == 1);
    clk.destroy_for_testing();
    ts::return_shared(a);
    sc.end();
}

#[test]
fun every_run_is_recorded_even_when_it_is_not_a_best() {
    let mut sc = setup();
    sc.next_tx(ALICE);
    let mut a = sc.take_shared<Arcade>();
    let names = vector[b"Avalanche Run", b"Snowball Stack", b"Iceberg Hop", b"Slippery Slope", b"Blizzard Glide"];
    names.length().do!(|i| {
        arcade::record_for_testing(&mut a, ALICE, i as u8, 20, sc.ctx());
        arcade::record_for_testing(&mut a, ALICE, i as u8, 10, sc.ctx());
        assert!(a.plays(i as u8) == 2);
    });
    let saved = event::events_by_type<RunSaved>();
    assert!(saved.length() == 10);
    names.length().do!(|i| {
        assert!(saved[i * 2].run_game() == names[i].to_string());
        assert!(saved[i * 2 + 1].run_game() == names[i].to_string());
        assert!(saved[i * 2 + 1].run_score() == 10);
        assert!(saved[i * 2 + 1].run_best() == 20);
    });
    ts::return_shared(a);
    sc.end();
}

/// The ticket is for Snowball Stack, so every other game turns it down: a run cannot be filed under the wrong name.
#[test, expected_failure(abort_code = arcade::EBadSignature)]
fun avalanche_run_turns_down_a_ticket_for_another_game() {
    let mut sc = setup_with_signer();
    sc.next_tx(BOB);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::save_avalanche_run(&mut a, ALICE, 80, 7, 1000, TICKET_SIG, &clk, sc.ctx());
    abort 99
}

#[test, expected_failure(abort_code = arcade::EBadSignature)]
fun iceberg_hop_turns_down_a_ticket_for_another_game() {
    let mut sc = setup_with_signer();
    sc.next_tx(BOB);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::save_iceberg_hop(&mut a, ALICE, 80, 7, 1000, TICKET_SIG, &clk, sc.ctx());
    abort 99
}

#[test, expected_failure(abort_code = arcade::EBadSignature)]
fun slippery_slope_turns_down_a_ticket_for_another_game() {
    let mut sc = setup_with_signer();
    sc.next_tx(BOB);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::save_slippery_slope(&mut a, ALICE, 80, 7, 1000, TICKET_SIG, &clk, sc.ctx());
    abort 99
}

#[test, expected_failure(abort_code = arcade::EBadSignature)]
fun blizzard_glide_turns_down_a_ticket_for_another_game() {
    let mut sc = setup_with_signer();
    sc.next_tx(BOB);
    let mut a = sc.take_shared<Arcade>();
    let clk = clock::create_for_testing(sc.ctx());
    arcade::save_blizzard_glide(&mut a, ALICE, 80, 7, 1000, TICKET_SIG, &clk, sc.ctx());
    abort 99
}

#[test, expected_failure(abort_code = arcade::EUnknownGame)]
fun badge_scores_need_a_game_that_is_there() {
    let mut sc = setup();
    sc.next_tx(ADMIN);
    let cap = sc.take_from_sender<AdminCap>();
    let mut a = sc.take_shared<Arcade>();
    arcade::set_badge_tiers(&cap, &mut a, 5, vector[1, 2, 3]);
    abort 99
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
