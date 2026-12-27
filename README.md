# Lofi Snow Arcade

Five browser mini-games starring **Lofi the Yeti**, built for **CLAY Hackathon III** on Sui.

- **Avalanche Run**: Lofi skis downhill ahead of an avalanche. Dodge trees, rocks and rolling snowballs, hit pillows for big air, and pick up the shield, a small Sui drop he holds in one hand. It takes one hit for him and breaks.
- **Snowball Stack**: drop snowballs to build the tallest tower you can. Land off-centre and the tower leans, then topples. Perfect drops build streaks, golden snowballs give bonus points, and the climb goes up Mount Fuji and out above the clouds.
- **Iceberg Hop**: hold to charge, release to jump between drifting ice floes. Landings in the middle build a combo, and a bottle off the ice is worth 5. Get off cracked ice before it sinks. The water clears behind Lofi, and the night turns into morning.
- **Slippery Slope**: an ice-slide puzzle. Lofi slides until something stops him. Collect every coin to open the door, then slide to it. The day goes by from sunrise to the northern lights: ten places, ten puzzles in each. Each puzzle adds its par plus a few spare moves to a shared budget, and the run ends when the moves run out. Points rise every 10 puzzles, par streaks earn a bonus, Undo takes back a slide for 1 move, and a hint costs 2 moves.
- **Blizzard Glide**: hold to climb and release to dive as Lofi glides under his big blue canopy through a narrowing ice cave full of icicles.

In every game a blue Sui flag stands where your best run ended.

Anyone can play as a guest. **Sign in with Google (zkLogin)** and every run is saved on Sui the moment it ends. There you pick a name such as `snowy@lofiarcade`, climb a leaderboard stored on **Walrus** and earn **Bronze, Silver and Gold badge NFTs**, which you collect in the account menu. Every badge brings two things for Lofi to wear in all the games, from ski goggles to a crown: 30 things in all, each an NFT in the same collection as the badges, and he can wear many at once.

![Lofi Snow Arcade logo](public/art/logo.png)

## How it uses the Sui stack

| Piece | What it does |
| --- | --- |
| **Sui Move contract** (`move/lofi_arcade`) | Shared `Arcade` object that keeps every player's best score per game, total runs, player counts and the record holder. At score milestones it mints `Badge` NFTs (with Sui Display), each with two things for Lofi to wear in the same collection. |
| **Signed score tickets** | The game server checks each run, then signs an ed25519 ticket that names the player. The contract verifies it with `sui::ed25519` before it records the score. Each ticket can be used once and expires after 10 minutes. |
| **zkLogin via Enoki** | "Continue with Google" gives players a Sui address with no wallet install and no seed phrase. A sign in lasts about 30 days. |
| **Sponsored transactions** | The server sends each save itself and Enoki pays the gas, so players never sign anything and never need SUI. If Enoki is down, the arcade's own account pays. |
| **SuiNS** | Players pick a name such as `snowy@lofiarcade`, and the leaderboard shows it in place of their address. Every name is a subname of the arcade's own `lofiarcade.sui`, so any Sui app can read it. |
| **Walrus** | The leaderboard and play counts (top 100 per game, every player's best, runs per day) are stored as JSON blobs on Walrus. The `Arcade` object stores the current blob id, so anyone can check the leaderboard against the chain. |

```mermaid
flowchart LR
  P[Player browser] -- 1. start run --> API[/Vercel API/]
  API -- run token --> P
  P -- 2. finish run + score --> API
  API -- "3. checks score is possible, signs ticket, save_avalanche_run(player, ticket)" --> SUI[(Arcade object on Sui)]
  API -- badges earned --> P
  SUI -- ScoreSubmitted events --> SNAP[/api/snapshot/]
  SNAP -- leaderboard JSON --> W[(Walrus)]
  SNAP -- set_leaderboard(blob id) --> SUI
  P -- reads blob id --> SUI
  P -- reads leaderboard --> W
```

### Never losing a score

The page hands a finished run to the server in one request, and the server does the rest. So a player can close the page right after a run, or even while its last second still plays out, and the score still saves. Until the server confirms it, the run also stays on the device. If the connection drops, the next save or the next visit sends it.

### Keeping scores honest

A browser game can't fully stop cheating, but this setup makes it hard to post fake scores:

1. When a run starts, the server issues an HMAC-signed **run token**. It holds the game, the start time and a nonce. The player is whoever is signed in when the score is saved.
2. When a run ends, the server checks the claimed score against the time since the run started (`shared/games.ts`). It refuses anything a fair run couldn't reach.
3. The ticket it signs is tied to the Arcade object, the player address, the game, the score, the nonce and an expiry. The contract checks all of these, so a ticket can't be replayed, reused by someone else or sent to a different deployment.

### Player names on SuiNS

`snowy@lofiarcade` is short for `snowy.lofiarcade.sui`. The player types it and the rest happens by itself:

1. The page sends the name to `/api/name`. The server checks that it is free and polite, then returns a small transaction that sets it as the player's name.
2. The player's Google sign in signs that transaction in the background. This proves that the address is theirs.
3. The server makes the name under `lofiarcade.sui` and sends the signed transaction. The arcade pays for both.

A new name replaces the old one, which is then free for someone else. The arcade keeps no list of names: the page reads them from SuiNS.

### Leaderboard snapshots on Walrus

`/api/snapshot` reads new `ScoreSubmitted` events since the last snapshot and merges them into the previous snapshot. It writes the result to Walrus, then calls `set_leaderboard` with the new blob id. Each snapshot carries its event cursor, so no database is needed: Sui and Walrus hold all the state. It runs after a player saves a score (at most twice a minute), even if they have already left, and once a day from a Vercel cron. The daily run also renews the blob before it expires.

## Contract

`lofi_arcade::arcade`

| Function | Who | Purpose |
| --- | --- | --- |
| `save_avalanche_run`, `save_slippery_slope`, `save_snowball_stack`, `save_blizzard_glide`, `save_iceberg_hop` `(arcade, player, score, nonce, expires_ms, signature, clock)` | anyone (in practice the game server) | Records a run of that game from a signed ticket, for the player the ticket names. Updates bests and counters, emits `ScoreSubmitted` and `RunSaved`, and sends the player any badges earned, with the things to wear that come with each. A Sui explorer lists each save under its game's name, and `RunSaved` holds the name in words. |
| `submit_score_for(arcade, player, game, score, nonce, expires_ms, signature, clock)` | anyone | The same for any game, by its id. |
| `submit_score(arcade, game, score, nonce, expires_ms, signature, clock)` | player | The same, for the sender. |
| `set_leaderboard(arcade, blob_id, clock)` | operator | Points the arcade at a new Walrus snapshot. |
| `set_signer`, `set_operator`, `set_badge_tiers`, `set_asset_base_url`, `migrate` | `AdminCap` | Configuration. |
| `best_of`, `plays`, `players`, `top_score`, `top_player`, `has_badge`, `has_item`, `leaderboard_blob_id` | anyone | Read-only getters. |

Badge thresholds (bronze / silver / gold), and what each badge brings for Lofi to wear:

| Game | Id | Thresholds | To wear |
| --- | --- | --- | --- |
| Avalanche Run | 0 | 5,000 / 15,000 / 40,000 | Ski Goggles, Scarf / Snow Pants, Boots / Parka, Fur Hat |
| Snowball Stack | 1 | 30 / 75 / 150 | Beanie, Mittens / Gloves, Hoodie / Sweater, Headphones |
| Iceberg Hop | 2 | 100 / 250 / 500 | Swim Ring, Soccer Jersey / Swim Shorts, Sneakers / Sunglasses, Basketball Jersey |
| Slippery Slope | 3 | 100 / 250 / 500 | Cap, Slides / T-Shirt, Track Pants / Crown, Gold Medal |
| Blizzard Glide | 4 | 1,000 / 2,500 / 5,000 | Cape, Belt Bag / Overalls, Fleece Jacket / Backpack, Helmet |

**Deployed (testnet):** Package [`0x0b19d8b6ccbb1c8dad4c152250d3b0ecec16dd451c9b3f267af36aab08cb5380`](https://suiscan.xyz/testnet/object/0x0b19d8b6ccbb1c8dad4c152250d3b0ecec16dd451c9b3f267af36aab08cb5380) (original) · Latest [`0xb84b2a84c57e1d4ec98e4b2116f5be0e2a95439881deca56a2566d477e1fb8a6`](https://suiscan.xyz/testnet/object/0xb84b2a84c57e1d4ec98e4b2116f5be0e2a95439881deca56a2566d477e1fb8a6) · Arcade [`0x099e88db847ac323b8871666691b4233676e9a599b7de2a87e7e006066d592f9`](https://suiscan.xyz/testnet/object/0x099e88db847ac323b8871666691b4233676e9a599b7de2a87e7e006066d592f9)

## Run it locally

```bash
npm install
npx tsx scripts/keys.ts --faucet   # creates .env.local with server secrets, prints the signer address
npm run dev                        # game runs as guest-only until the contract is configured
```

The dev server also runs the functions in `api/`, so scores and names work there the way they do on the live site.

Publish the contract (needs the [Sui CLI](https://docs.sui.io/guides/developer/getting-started/sui-install) and testnet SUI on the signer address):

```bash
sui move test --path move/lofi_arcade
npx tsx scripts/publish.ts --site https://your-site.vercel.app
```

`publish.ts` writes `PACKAGE_ID`, `ORIGINAL_PACKAGE_ID`, `UPGRADE_CAP_ID`, `ARCADE_ID` and `ADMIN_CAP_ID` to `.env.local`, sets the ticket signer key on chain, sets the badge image URL, and creates the badge Display.

### Upgrading the contract

The package is upgradeable (compatible policy). After changing the Move code:

```bash
npx tsx scripts/upgrade.ts             # add --migrate if you bumped VERSION
```

`upgrade.ts` publishes the new version with the `UpgradeCap` and writes the new `PACKAGE_ID` to `.env.local`. Move calls go to the latest package. Event and object types keep `ORIGINAL_PACKAGE_ID`, so the leaderboard snapshot keeps reading every past score. Update `PACKAGE_ID` in Vercel and redeploy.

### zkLogin and gas sponsorship

1. Create an app in the [Enoki portal](https://portal.enoki.mystenlabs.com). Add a **public** key (browser) and a **private** key (server).
2. Create a Google OAuth **Web client** ID. Add your site's URL as an authorized JavaScript origin and redirect URI, and register the client ID in Enoki.
3. Set `VITE_ENOKI_API_KEY`, `VITE_GOOGLE_CLIENT_ID` and `ENOKI_PRIVATE_KEY`.

The server names the one Move call it wants sponsored in each request, so there is no call to allow in the portal. Without the private key, the arcade's own account pays the (tiny) gas. Without the public key and the client ID nobody can sign in, and the games are for guests only.

### The arcade's SuiNS name

Player names need a SuiNS name that belongs to the signer address. Set yours as `ARCADE_NAME` in `shared/names.ts`, then register it:

```bash
npx tsx scripts/register-name.ts       # shows the price; add --confirm to pay for a year
```

Run it again before the year ends to add another one.

### Environment variables

See [`.env.example`](.env.example). `VITE_*` values are public and built into the page. Everything else is server-only. Set them in the Vercel project settings.

## Tests

```bash
npm test                              # server: run tokens, score limits, saving runs, names, snapshot merge; and the games
sui move test --path move/lofi_arcade # contract: bests, counters, badges, things to wear, signature and expiry checks
npm run typecheck
```

A shared test vector checks that the TypeScript ticket encoding (`shared/ticket.ts`) produces exactly the bytes the Move contract verifies.

## Project layout

```
api/                 Vercel functions: run tokens, saving runs, player names, Walrus snapshots
move/lofi_arcade/    Sui Move package and unit tests
shared/              Code used by both browser and server (ticket encoding, score limits, names, snapshot format)
src/games/           The five canvas games, Lofi sprite, sound effects and generated lofi music (no game engine, no audio files)
src/components/      Game stage, sign in, player name, badge collection, dressing Lofi, leaderboard
scripts/             Key generation, publish and configure, SuiNS name
public/              Lofi art, pictures of the badges and of what he can wear, logo
```

## Credits

Lofi the Yeti character art © [Lofi](https://lofitheyeti.com), used with the Lofi team's hackathon materials. Game code, badge and logo compositions were made for this hackathon entry. The Sui droplet on the ice coins is the official mark from the [Sui media kit](https://live.standards.site/sui-media-kit), used unaltered in white per the Sui brand guidelines.
