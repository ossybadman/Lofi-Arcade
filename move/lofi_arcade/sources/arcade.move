/// Play Lofi: Snow Arcade: on-chain high scores, play counts and badges for the
/// Lofi the Yeti games (Avalanche Run, Snowball Stack, Iceberg Hop,
/// Slippery Slope and Blizzard Glide).
///
/// Every badge brings something for Lofi to wear, each an NFT in the same collection.
///
/// Scores are submitted with a ticket signed by the game server (ed25519).
/// The server checks that a run is plausible before it signs, and every
/// ticket can be used once. The leaderboard and play counts are also
/// snapshotted to Walrus; `leaderboard_blob_id` points at the latest blob.
module lofi_arcade::arcade;

use std::string::String;
use sui::bcs;
use sui::clock::Clock;
use sui::ed25519;
use sui::event;
use sui::package;
use sui::table::{Self, Table};

// === Errors ===

const EWrongVersion: u64 = 0;
const EUnknownGame: u64 = 1;
const ESignerNotSet: u64 = 2;
const EBadSignature: u64 = 3;
const ETicketExpired: u64 = 4;
const ETicketUsed: u64 = 5;
const ENotOperator: u64 = 6;
const EBadPublicKey: u64 = 7;
const EBadTiers: u64 = 8;
const ENoSite: u64 = 9;

// === Constants ===

const VERSION: u64 = 1;
/// 0 = Avalanche Run, 1 = Snowball Stack, 2 = Iceberg Hop, 3 = Slippery Slope, 4 = Blizzard Glide
const GAME_COUNT: u8 = 5;
const TICKET_DOMAIN: vector<u8> = b"LOFI_ARCADE_SCORE_V1";
/// Bronze, silver and gold.
const TIER_COUNT: u8 = 3;

// === Structs ===

public struct ARCADE has drop {}

/// Lets its holder change the signer key, operator, badge tiers and asset URL.
public struct AdminCap has key, store { id: UID }

public struct GameStats has copy, drop, store {
    plays: u64,
    players: u64,
    top_score: u64,
    top_player: address,
}

public struct Arcade has key {
    id: UID,
    version: u64,
    /// ed25519 public key (32 bytes) of the game server that signs score tickets.
    signer_public_key: vector<u8>,
    /// Address allowed to publish new leaderboard snapshots.
    operator: address,
    /// Indexed by game id.
    games: vector<GameStats>,
    /// Score needed for the bronze, silver and gold badge of each game.
    badge_tiers: vector<vector<u64>>,
    bests: Table<PlayerGame, u64>,
    badges_claimed: Table<BadgeKey, bool>,
    used_tickets: Table<u64, bool>,
    /// Walrus blob id of the latest leaderboard snapshot.
    leaderboard_blob_id: String,
    leaderboard_updated_ms: u64,
    /// Base URL for badge images, e.g. "https://playlofi.xyz".
    asset_base_url: String,
}

public struct PlayerGame has copy, drop, store { player: address, game: u8 }

/// The things to wear that come with a badge have a key too, each `TIER_COUNT` tiers after the one before it.
public struct BadgeKey has copy, drop, store { player: address, game: u8, tier: u8 }

/// The data the game server signs. Encoded as TICKET_DOMAIN || bcs(ScoreTicket).
public struct ScoreTicket has copy, drop {
    arcade: ID,
    player: address,
    game: u8,
    score: u64,
    nonce: u64,
    expires_ms: u64,
}

/// A collectible of the arcade: a badge for reaching a score tier, or what that badge brings for Lofi to wear.
/// They are of one kind so that they make one collection. The picture tells them apart: it is in /badges/ or
/// in /items/.
public struct Badge has key, store {
    id: UID,
    name: String,
    game: u8,
    tier: u8,
    score: u64,
    image_url: String,
}

// === Events ===

public struct ScoreSubmitted has copy, drop {
    player: address,
    game: u8,
    score: u64,
    best: u64,
    new_best: bool,
    plays: u64,
    timestamp_ms: u64,
}

/// The same run with its game in words, so an explorer shows which game a score was saved for.
public struct RunSaved has copy, drop {
    game: String,
    player: address,
    score: u64,
    best: u64,
    new_best: bool,
    plays: u64,
    timestamp_ms: u64,
}

public struct BadgeMinted has copy, drop {
    badge_id: ID,
    player: address,
    game: u8,
    tier: u8,
    score: u64,
}

/// Something to wear came with a badge.
public struct ItemMinted has copy, drop {
    item_id: ID,
    name: String,
    player: address,
    game: u8,
    tier: u8,
    score: u64,
}

public struct LeaderboardUpdated has copy, drop {
    blob_id: String,
    timestamp_ms: u64,
}

// === Init ===

fun init(otw: ARCADE, ctx: &mut TxContext) {
    // The Publisher proves ownership of the Badge type. The badge Display is created from it right
    // after publishing (scripts/publish.ts), because Display V2 lives in the shared DisplayRegistry,
    // which `init` cannot reach.
    let publisher = package::claim(otw, ctx);
    transfer::public_transfer(publisher, ctx.sender());
    transfer::public_transfer(AdminCap { id: object::new(ctx) }, ctx.sender());

    let empty = GameStats { plays: 0, players: 0, top_score: 0, top_player: @0x0 };
    transfer::share_object(Arcade {
        id: object::new(ctx),
        version: VERSION,
        signer_public_key: vector[],
        operator: ctx.sender(),
        games: vector[empty, empty, empty, empty, empty],
        badge_tiers: vector[
            vector[5000, 15000, 40000], // Avalanche Run
            vector[30, 75, 150], // Snowball Stack
            vector[100, 250, 500], // Iceberg Hop
            vector[100, 250, 500], // Slippery Slope
            vector[1000, 2500, 5000], // Blizzard Glide
        ],
        bests: table::new(ctx),
        badges_claimed: table::new(ctx),
        used_tickets: table::new(ctx),
        leaderboard_blob_id: b"".to_string(),
        leaderboard_updated_ms: 0,
        asset_base_url: b"".to_string(),
    });
}

// === Player functions ===

/// Record the sender's own run using a ticket signed by the game server.
public fun submit_score(
    arcade: &mut Arcade,
    game: u8,
    score: u64,
    nonce: u64,
    expires_ms: u64,
    signature: vector<u8>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let player = ctx.sender();
    submit_score_for(arcade, player, game, score, nonce, expires_ms, signature, clock, ctx);
}

/// Record a run for the player named in the ticket. The game server sends this the moment a run ends,
/// so players sign nothing and may close the page. The signature covers the player, so whoever sends
/// it, the score and any badges can only go to them.
public fun submit_score_for(
    arcade: &mut Arcade,
    player: address,
    game: u8,
    score: u64,
    nonce: u64,
    expires_ms: u64,
    signature: vector<u8>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(arcade.version == VERSION, EWrongVersion);
    assert!(game < GAME_COUNT, EUnknownGame);
    assert!(arcade.signer_public_key.length() == 32, ESignerNotSet);
    let now = clock.timestamp_ms();
    assert!(now <= expires_ms, ETicketExpired);
    assert!(!arcade.used_tickets.contains(nonce), ETicketUsed);

    let msg = ticket_message(object::id(arcade), player, game, score, nonce, expires_ms);
    assert!(ed25519::ed25519_verify(&signature, &arcade.signer_public_key, &msg), EBadSignature);

    arcade.used_tickets.add(nonce, true);
    record(arcade, player, game, score, now, ctx);
}

// One save per game. They do the same as `submit_score_for`; an explorer lists a transaction by the name of
// the function it calls, so this is how each save says which game it is for.

public fun save_avalanche_run(
    arcade: &mut Arcade,
    player: address,
    score: u64,
    nonce: u64,
    expires_ms: u64,
    signature: vector<u8>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    submit_score_for(arcade, player, 0, score, nonce, expires_ms, signature, clock, ctx);
}

public fun save_snowball_stack(
    arcade: &mut Arcade,
    player: address,
    score: u64,
    nonce: u64,
    expires_ms: u64,
    signature: vector<u8>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    submit_score_for(arcade, player, 1, score, nonce, expires_ms, signature, clock, ctx);
}

public fun save_iceberg_hop(
    arcade: &mut Arcade,
    player: address,
    score: u64,
    nonce: u64,
    expires_ms: u64,
    signature: vector<u8>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    submit_score_for(arcade, player, 2, score, nonce, expires_ms, signature, clock, ctx);
}

public fun save_slippery_slope(
    arcade: &mut Arcade,
    player: address,
    score: u64,
    nonce: u64,
    expires_ms: u64,
    signature: vector<u8>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    submit_score_for(arcade, player, 3, score, nonce, expires_ms, signature, clock, ctx);
}

public fun save_blizzard_glide(
    arcade: &mut Arcade,
    player: address,
    score: u64,
    nonce: u64,
    expires_ms: u64,
    signature: vector<u8>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    submit_score_for(arcade, player, 4, score, nonce, expires_ms, signature, clock, ctx);
}

/// The exact bytes the server signs for a ticket.
public fun ticket_message(
    arcade: ID,
    player: address,
    game: u8,
    score: u64,
    nonce: u64,
    expires_ms: u64,
): vector<u8> {
    let mut msg = TICKET_DOMAIN;
    msg.append(bcs::to_bytes(&ScoreTicket { arcade, player, game, score, nonce, expires_ms }));
    msg
}

// === Operator functions ===

/// Point the arcade at a new Walrus leaderboard snapshot.
public fun set_leaderboard(
    arcade: &mut Arcade,
    blob_id: String,
    clock: &Clock,
    ctx: &TxContext,
) {
    assert!(arcade.version == VERSION, EWrongVersion);
    assert!(ctx.sender() == arcade.operator, ENotOperator);
    let now = clock.timestamp_ms();
    arcade.leaderboard_blob_id = blob_id;
    arcade.leaderboard_updated_ms = now;
    event::emit(LeaderboardUpdated { blob_id, timestamp_ms: now });
}

// === Admin functions ===

public fun set_signer(_: &AdminCap, arcade: &mut Arcade, public_key: vector<u8>) {
    assert!(public_key.length() == 32, EBadPublicKey);
    arcade.signer_public_key = public_key;
}

public fun set_operator(_: &AdminCap, arcade: &mut Arcade, operator: address) {
    arcade.operator = operator;
}

public fun set_badge_tiers(_: &AdminCap, arcade: &mut Arcade, game: u8, tiers: vector<u64>) {
    assert!(game < GAME_COUNT, EUnknownGame);
    assert!(tiers.length() <= 3, EBadTiers);
    *arcade.badge_tiers.borrow_mut(game as u64) = tiers;
}

public fun set_asset_base_url(_: &AdminCap, arcade: &mut Arcade, url: String) {
    arcade.asset_base_url = url;
}

/// Point a badge or a thing to wear at the site the arcade uses now. The holder signs, because the NFT is theirs.
public fun refresh_image(badge: &mut Badge, arcade: &Arcade) {
    assert!(!arcade.asset_base_url.is_empty(), ENoSite);
    let badges = b"/badges/".to_string();
    let items = b"/items/".to_string();
    let mut at = badge.image_url.index_of(&badges);
    if (at == badge.image_url.length()) at = badge.image_url.index_of(&items);
    if (at == badge.image_url.length()) return;
    let mut url = arcade.asset_base_url;
    url.append(badge.image_url.substring(at, badge.image_url.length()));
    badge.image_url = url;
}

public fun migrate(_: &AdminCap, arcade: &mut Arcade) {
    assert!(arcade.version < VERSION, EWrongVersion);
    arcade.version = VERSION;
}

// === Getters ===

public fun version(arcade: &Arcade): u64 { arcade.version }

public fun signer_public_key(arcade: &Arcade): vector<u8> { arcade.signer_public_key }

public fun operator(arcade: &Arcade): address { arcade.operator }

public fun plays(arcade: &Arcade, game: u8): u64 { arcade.games.borrow(game as u64).plays }

public fun players(arcade: &Arcade, game: u8): u64 { arcade.games.borrow(game as u64).players }

public fun top_score(arcade: &Arcade, game: u8): u64 { arcade.games.borrow(game as u64).top_score }

public fun top_player(arcade: &Arcade, game: u8): address {
    arcade.games.borrow(game as u64).top_player
}

public fun best_of(arcade: &Arcade, player: address, game: u8): u64 {
    let key = PlayerGame { player, game };
    if (arcade.bests.contains(key)) *arcade.bests.borrow(key) else 0
}

public fun has_badge(arcade: &Arcade, player: address, game: u8, tier: u8): bool {
    arcade.badges_claimed.contains(BadgeKey { player, game, tier })
}

/// Whether a player was given a thing that comes with this badge: 0 is the first one, 1 the second.
public fun has_item(arcade: &Arcade, player: address, game: u8, tier: u8, nth: u8): bool {
    arcade.badges_claimed.contains(item_key(player, game, tier, nth))
}

public fun leaderboard_blob_id(arcade: &Arcade): String { arcade.leaderboard_blob_id }

public fun leaderboard_updated_ms(arcade: &Arcade): u64 { arcade.leaderboard_updated_ms }

public fun badge_game(badge: &Badge): u8 { badge.game }

public fun badge_tier(badge: &Badge): u8 { badge.tier }

public fun badge_score(badge: &Badge): u64 { badge.score }

// === Internal ===

fun record(
    arcade: &mut Arcade,
    player: address,
    game: u8,
    score: u64,
    now: u64,
    ctx: &mut TxContext,
) {
    let idx = game as u64;
    let key = PlayerGame { player, game };
    let first = !arcade.bests.contains(key);
    let (best, new_best) = if (first) {
        arcade.bests.add(key, score);
        (score, true)
    } else {
        let current = arcade.bests.borrow_mut(key);
        if (score > *current) {
            *current = score;
            (score, true)
        } else {
            (*current, false)
        }
    };

    let stats = arcade.games.borrow_mut(idx);
    stats.plays = stats.plays + 1;
    if (first) stats.players = stats.players + 1;
    if (score > stats.top_score) {
        stats.top_score = score;
        stats.top_player = player;
    };
    let plays = stats.plays;

    event::emit(ScoreSubmitted { player, game, score, best, new_best, plays, timestamp_ms: now });
    event::emit(RunSaved {
        game: game_name(game),
        player,
        score,
        best,
        new_best,
        plays,
        timestamp_ms: now,
    });

    let tiers = *arcade.badge_tiers.borrow(idx);
    let mut t = 0;
    while (t < tiers.length()) {
        let tier = t as u8;
        if (score >= tiers[t] && !arcade.has_badge(player, game, tier)) {
            arcade.badges_claimed.add(BadgeKey { player, game, tier }, true);
            mint_badge(arcade, player, game, tier, score, ctx);
        };
        // looked at apart from the score: who had the badge before all of its things were there gets them with their next run
        if (arcade.has_badge(player, game, tier)) mint_items(arcade, player, game, tier, best, ctx);
        t = t + 1;
    };
}

fun item_key(player: address, game: u8, tier: u8, nth: u8): BadgeKey {
    BadgeKey { player, game, tier: tier + TIER_COUNT * (nth + 1) }
}

fun game_name(game: u8): String {
    let name = if (game == 0) {
        b"Avalanche Run"
    } else if (game == 1) {
        b"Snowball Stack"
    } else if (game == 2) {
        b"Iceberg Hop"
    } else if (game == 3) {
        b"Slippery Slope"
    } else {
        b"Blizzard Glide"
    };
    name.to_string()
}

/// What Lofi gets to wear with each badge of a game. A badge can bring one thing more in a later version: it goes to
/// the end of its list, and players who have the badge get it with their next run.
fun things_to_wear(game: u8, tier: u8): vector<vector<u8>> {
    let things = vector[
        // Avalanche Run: bronze, silver, gold
        vector[b"Ski Goggles", b"Scarf"],
        vector[b"Snow Pants", b"Boots"],
        vector[b"Parka", b"Fur Hat"],
        // Snowball Stack
        vector[b"Beanie", b"Mittens"],
        vector[b"Gloves", b"Hoodie"],
        vector[b"Sweater", b"Headphones"],
        // Iceberg Hop
        vector[b"Swim Ring", b"Soccer Jersey"],
        vector[b"Swim Shorts", b"Sneakers"],
        vector[b"Sunglasses", b"Basketball Jersey"],
        // Slippery Slope
        vector[b"Cap", b"Slides"],
        vector[b"T-Shirt", b"Track Pants"],
        vector[b"Crown", b"Gold Medal"],
        // Blizzard Glide
        vector[b"Cape", b"Belt Bag"],
        vector[b"Overalls", b"Fleece Jacket"],
        vector[b"Backpack", b"Helmet"],
    ];
    things[(game * TIER_COUNT + tier) as u64]
}

/// The address of a picture: the site, a folder and a name.
fun picture(arcade: &Arcade, folder: vector<u8>, name: String): String {
    let mut url = arcade.asset_base_url;
    url.append(folder.to_string());
    url.append(name);
    url.append(b".png".to_string());
    url
}

fun mint_badge(
    arcade: &Arcade,
    player: address,
    game: u8,
    tier: u8,
    score: u64,
    ctx: &mut TxContext,
) {
    let tier_name = if (tier == 0) b"Bronze" else if (tier == 1) b"Silver" else b"Gold";
    let mut name = game_name(game);
    name.append(b" ".to_string());
    name.append(tier_name.to_string());
    name.append(b" Badge".to_string());

    let game_slug = if (game == 0) {
        b"runner"
    } else if (game == 1) {
        b"stack"
    } else if (game == 2) {
        b"hop"
    } else if (game == 3) {
        b"slide"
    } else {
        b"glide"
    };
    let tier_slug = if (tier == 0) b"-bronze" else if (tier == 1) b"-silver" else b"-gold";
    let mut slug = game_slug.to_string();
    slug.append(tier_slug.to_string());
    let image_url = picture(arcade, b"/badges/", slug);
    let badge = Badge { id: object::new(ctx), name, game, tier, score, image_url };
    event::emit(BadgeMinted { badge_id: object::id(&badge), player, game, tier, score });
    transfer::public_transfer(badge, player);
}

/// Give a player each of the things that come with one of their badges, once.
fun mint_items(
    arcade: &mut Arcade,
    player: address,
    game: u8,
    tier: u8,
    score: u64,
    ctx: &mut TxContext,
) {
    let mut nth = 0;
    things_to_wear(game, tier).do!(|thing| {
        if (!arcade.has_item(player, game, tier, nth)) {
            arcade.badges_claimed.add(item_key(player, game, tier, nth), true);
            let name = thing.to_string();
            // its picture has the same name, in small letters and with dashes
            let slug = thing.map!(|c| if (c == 32) 45 else if (c >= 65 && c <= 90) c + 32 else c);
            let image_url = picture(arcade, b"/items/", slug.to_string());
            let item = Badge { id: object::new(ctx), name, game, tier, score, image_url };
            event::emit(ItemMinted { item_id: object::id(&item), name, player, game, tier, score });
            transfer::public_transfer(item, player);
        };
        nth = nth + 1;
    });
}

// === Test helpers ===

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ARCADE {}, ctx);
}

#[test_only]
public fun record_for_testing(
    arcade: &mut Arcade,
    player: address,
    game: u8,
    score: u64,
    ctx: &mut TxContext,
) {
    record(arcade, player, game, score, 0, ctx);
}

/// A player as they were before this thing came with the badge.
#[test_only]
public fun forget_item_for_testing(arcade: &mut Arcade, player: address, game: u8, tier: u8, nth: u8) {
    arcade.badges_claimed.remove(item_key(player, game, tier, nth));
}

#[test_only]
public fun minted_name(minted: &ItemMinted): String { minted.name }

#[test_only]
public fun minted_score(minted: &ItemMinted): u64 { minted.score }

#[test_only]
public fun badge_name(badge: &Badge): String { badge.name }

#[test_only]
public fun badge_image(badge: &Badge): String { badge.image_url }

#[test_only]
public fun run_game(run: &RunSaved): String { run.game }

#[test_only]
public fun run_player(run: &RunSaved): address { run.player }

#[test_only]
public fun run_score(run: &RunSaved): u64 { run.score }

#[test_only]
public fun run_best(run: &RunSaved): u64 { run.best }
