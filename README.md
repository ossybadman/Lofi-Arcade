# Lofi Snow Arcade

Five browser mini-games starring **Lofi the Yeti**, built for **CLAY Hackathon III** on Sui.

- **Avalanche Run**: Lofi snowboards downhill ahead of an avalanche. Dodge trees, rocks and rolling snowballs. Collect Sui ice coins, hit ramps for big air, and grab ice shields and coin magnets.
- **Snowball Stack**: drop snowballs to build the tallest tower you can. Land off-centre and the tower leans, then topples. Perfect drops build streaks, golden snowballs give bonus points, and the climb goes up Mount Fuji and out above the clouds.
- **Iceberg Hop**: hold to charge, release to jump between drifting ice floes. Centre landings build a combo. Grab fish, and get off cracked ice before it sinks.
- **Slippery Slope**: an ice-slide puzzle. Lofi slides until he hits a rock or the edge. Collect every coin to open the cave, then slide in. Each puzzle adds its par plus a few spare moves to a shared budget, and the run ends when the moves run out. Points rise every 10 puzzles, par streaks earn a bonus, Undo takes back a slide for 1 move, and a hint costs 2 moves.
- **Blizzard Glide**: hold to climb and release to dive as Lofi kites through a narrowing ice cave full of icicles.

Anyone can play as a guest. Connect a Sui wallet, or **sign in with Google (zkLogin)**, and your runs are saved on Sui. There you climb a leaderboard stored on **Walrus** and earn **Bronze, Silver and Gold badge NFTs**.

![Lofi Snow Arcade logo](public/art/logo.png)

## How it uses the Sui stack

| Piece | What it does |
| --- | --- |
| **Sui Move contract** (`move/lofi_arcade`) | Shared `Arcade` object that keeps every player's best score per game, total runs, player counts and the record holder. It mints `Badge` NFTs (with Sui Display) at score milestones. |
| **Signed score tickets** | The game server checks each run, then signs an ed25519 ticket. The contract verifies it with `sui::ed25519` before it records the score. Each ticket can be used once and expires after 10 minutes. |
| **zkLogin via Enoki** | "Continue with Google" gives players a Sui address with no wallet install and no seed phrase. |
| **Sponsored transactions** | Enoki pays the gas for `submit_score`, so zkLogin players never need SUI. Only that one Move call is sponsored. |
| **Walrus** | The leaderboard and play counts (top 100 per game, every player's best, runs per day) are stored as JSON blobs on Walrus. The `Arcade` object stores the current blob id, so anyone can check the leaderboard against the chain. |

```mermaid
flowchart LR
  P[Player browser] -- 1. start run --> API[/Vercel API/]
  API -- run token --> P
  P -- 2. finish run + score --> API
  API -- checks score is possible, signs ticket --> P
  P -- 3. submit_score(ticket) --> SUI[(Arcade object on Sui)]
  SUI -- ScoreSubmitted events --> SNAP[/api/snapshot/]
  SNAP -- leaderboard JSON --> W[(Walrus)]
  SNAP -- set_leaderboard(blob id) --> SUI
  P -- reads blob id --> SUI
  P -- reads leaderboard --> W
```

### Keeping scores honest

A browser game can't fully stop cheating, but this setup makes it hard to post fake scores:

1. When a connected player starts a run, the server issues an HMAC-signed **run token**. It holds the game, the player, the start time and a nonce.
2. At game over, the server checks the claimed score against the time since the run started (`shared/games.ts`). It refuses anything a fair run couldn't reach.
3. The ticket it signs is tied to the Arcade object, the player address, the game, the score, the nonce and an expiry. The contract checks all of these, so a ticket can't be replayed, reused by someone else or sent to a different deployment.

### Leaderboard snapshots on Walrus

`/api/snapshot` reads new `ScoreSubmitted` events since the last snapshot and merges them into the previous snapshot. It writes the result to Walrus, then calls `set_leaderboard` with the new blob id. Each snapshot carries its event cursor, so no database is needed: Sui and Walrus hold all the state. It runs after a player saves a score (at most twice a minute) and once a day from a Vercel cron. The daily run also renews the blob before it expires.

## Contract

`lofi_arcade::arcade`

| Function | Who | Purpose |
| --- | --- | --- |
| `submit_score(arcade, game, score, nonce, expires_ms, signature, clock)` | player | Records a run from a signed ticket. Updates bests and counters, emits `ScoreSubmitted`, and mints any badges earned. |
| `set_leaderboard(arcade, blob_id, clock)` | operator | Points the arcade at a new Walrus snapshot. |
| `set_signer`, `set_operator`, `set_badge_tiers`, `set_asset_base_url`, `migrate` | `AdminCap` | Configuration. |
| `best_of`, `plays`, `players`, `top_score`, `top_player`, `has_badge`, `leaderboard_blob_id` | anyone | Read-only getters. |

Badge thresholds (bronze / silver / gold):

| Game | Id | Thresholds |
| --- | --- | --- |
| Avalanche Run | 0 | 5,000 / 15,000 / 40,000 |
| Snowball Stack | 1 | 30 / 75 / 150 |
| Iceberg Hop | 2 | 100 / 250 / 500 |
| Slippery Slope | 3 | 100 / 250 / 500 |
| Blizzard Glide | 4 | 1,000 / 2,500 / 5,000 |

**Deployed (testnet):** Package [`0x0b19d8b6ccbb1c8dad4c152250d3b0ecec16dd451c9b3f267af36aab08cb5380`](https://suiscan.xyz/testnet/object/0x0b19d8b6ccbb1c8dad4c152250d3b0ecec16dd451c9b3f267af36aab08cb5380) (original) · Latest [`0x81e8d97cd4543c52b0d1ea7353ea8e19656f7dcf20047f86574bd41c7b60102b`](https://suiscan.xyz/testnet/object/0x81e8d97cd4543c52b0d1ea7353ea8e19656f7dcf20047f86574bd41c7b60102b) · Arcade [`0x099e88db847ac323b8871666691b4233676e9a599b7de2a87e7e006066d592f9`](https://suiscan.xyz/testnet/object/0x099e88db847ac323b8871666691b4233676e9a599b7de2a87e7e006066d592f9)

## Run it locally

```bash
npm install
npx tsx scripts/keys.ts --faucet   # creates .env.local with server secrets, prints the signer address
npm run dev                        # game runs as guest-only until the contract is configured
```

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

`upgrade.ts` publishes the new version with the `UpgradeCap` and writes the new `PACKAGE_ID` to `.env.local`. Move calls go to the latest package. Event and object types keep `ORIGINAL_PACKAGE_ID`, so the leaderboard snapshot keeps reading every past score. Update `PACKAGE_ID` and `VITE_PACKAGE_ID` in Vercel and redeploy.

### zkLogin and gas sponsorship

1. Create an app in the [Enoki portal](https://portal.enoki.mystenlabs.com). Add a **public** key (browser) and a **private** key (server).
2. Create a Google OAuth **Web client** ID. Add your site's URL as an authorized JavaScript origin and redirect URI, and register the client ID in Enoki.
3. In Enoki, allow sponsorship for `<PACKAGE_ID>::arcade::submit_score`.
4. Set `VITE_ENOKI_API_KEY`, `VITE_GOOGLE_CLIENT_ID` and `ENOKI_PRIVATE_KEY`.

Without Enoki the site still works: wallet users pay their own (tiny) gas, and the Google button is hidden.

### Environment variables

See [`.env.example`](.env.example). `VITE_*` values are public and built into the page. Everything else is server-only. Set them in the Vercel project settings.

## Tests

```bash
npm test                              # server: tickets, run tokens, score limits, snapshot merge, API routes
sui move test --path move/lofi_arcade # contract: bests, counters, badges, signature and expiry checks
npm run typecheck
```

A shared test vector checks that the TypeScript ticket encoding (`shared/ticket.ts`) produces exactly the bytes the Move contract verifies.

## Project layout

```
api/                 Vercel functions: run tokens, ticket signing, sponsorship, Walrus snapshots
move/lofi_arcade/    Sui Move package and unit tests
shared/              Code used by both browser and server (ticket encoding, score limits, snapshot format)
src/games/           The five canvas games, Lofi sprite, sound effects and generated lofi music (no game engine, no audio files)
src/components/      Game stage, wallet / zkLogin dialog, leaderboard
scripts/             Key generation, publish and configure
public/              Lofi art, badge images, logo
```

## Credits

Lofi the Yeti character art © [Lofi](https://lofitheyeti.com), used with the Lofi team's hackathon materials. Game code, badge and logo compositions were made for this hackathon entry. The Sui droplet on the ice coins is the official mark from the [Sui media kit](https://live.standards.site/sui-media-kit), used unaltered in white per the Sui brand guidelines.
