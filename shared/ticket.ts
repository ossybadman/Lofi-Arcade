import { bcs } from '@mysten/sui/bcs';

/** Must match TICKET_DOMAIN in move/lofi_arcade/sources/arcade.move */
export const TICKET_DOMAIN = new TextEncoder().encode('LOFI_ARCADE_SCORE_V1');

export const ScoreTicket = bcs.struct('ScoreTicket', {
	arcade: bcs.Address,
	player: bcs.Address,
	game: bcs.u8(),
	score: bcs.u64(),
	nonce: bcs.u64(),
	expires_ms: bcs.u64(),
});

export interface TicketFields {
	arcade: string;
	player: string;
	game: number;
	score: number | bigint;
	nonce: string | bigint;
	expiresMs: number | bigint;
}

/** The exact bytes that `arcade::ticket_message` builds on chain. */
export function ticketMessage(t: TicketFields): Uint8Array {
	const body = ScoreTicket.serialize({
		arcade: t.arcade,
		player: t.player,
		game: t.game,
		score: BigInt(t.score),
		nonce: BigInt(t.nonce),
		expires_ms: BigInt(t.expiresMs),
	}).toBytes();
	const out = new Uint8Array(TICKET_DOMAIN.length + body.length);
	out.set(TICKET_DOMAIN, 0);
	out.set(body, TICKET_DOMAIN.length);
	return out;
}
