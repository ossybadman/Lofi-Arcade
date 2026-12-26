/**
 * Registers the arcade's own SuiNS name for a year, or adds a year when the arcade already has it.
 * Every player's name sits under it: ossy@lofiarcade is short for ossy.lofiarcade.sui.
 *
 *   npx tsx scripts/register-name.ts            show the price only
 *   npx tsx scripts/register-name.ts --confirm  pay for it
 *
 * The arcade's key pays and keeps the name, because it is the key that hands out the players' names (api/name.ts).
 */
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { SuinsTransaction, suins } from '@mysten/suins';
import { ARCADE_DOMAIN } from '../shared/names.js';
import { config } from './env-file.js';

const cfg = config();
const network = cfg.SUI_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
const signer = Ed25519Keypair.fromSecretKey(cfg.ARCADE_SIGNER_SECRET!);
const me = signer.toSuiAddress();
const client = new SuiGrpcClient({ network, baseUrl: `https://fullnode.${network}.sui.io:443` }).$extend(suins());
const { coins } = client.suins.config;
/** The SUI price that Pyth keeps on Sui. SuiNS accepts it for a minute after an update, and it is updated all the time. */
const SUI_PRICE = {
	testnet: '0x867877562b5d8ac262d93b02062e04b428a2f9bfbb2f05b8af52e04cd98bd241',
	mainnet: '0x89b2add829cb6fcd017153fff428bc9faec4d06d643ecfc435af5b55a9e987f0',
}[network];

const record = await client.suins.getNameRecord(ARCADE_DOMAIN).catch(() => null);
const nft = record?.nftId;
if (nft) {
	const { object } = await client.getObject({ objectId: nft });
	if (object.owner.$kind !== 'AddressOwner' || object.owner.AddressOwner !== me) throw new Error(`${ARCADE_DOMAIN} belongs to someone else.`);
}

const tx = new Transaction();
tx.setSender(me);
const names = new SuinsTransaction(client.suins, tx);
// more than a year costs: what is left goes straight back
const purse = tx.add(coinWithBalance({ balance: 2_500_000_000n }));
const payment = { years: 1, coinConfig: coins.SUI, coin: purse, priceInfoObjectId: SUI_PRICE };
if (nft) names.renew({ nft, ...payment });
else tx.transferObjects([names.register({ domain: ARCADE_DOMAIN, ...payment })], me);
tx.transferObjects([purse], me);

const test = await client.simulateTransaction({ transaction: tx, include: { balanceChanges: true } });
if (test.FailedTransaction) throw new Error(`It would fail: ${test.FailedTransaction.status.error?.message}`);
const cost = -Number(test.Transaction.balanceChanges.find((b) => b.address === me)?.amount ?? 0) / 1e9;
console.log(`${nft ? 'Renewing' : 'Registering'} ${ARCADE_DOMAIN} on ${network} for a year costs ${cost.toFixed(2)} SUI, gas included.`);

if (process.argv.includes('--confirm')) {
	const sent = await client.signAndExecuteTransaction({ transaction: tx, signer });
	if (sent.FailedTransaction) throw new Error(sent.FailedTransaction.status.error?.message);
	await client.waitForTransaction({ digest: sent.Transaction.digest });
	const now = await client.suins.getNameRecord(ARCADE_DOMAIN);
	console.log(`Done (${sent.Transaction.digest}). It lasts until ${new Date(Number(now!.expirationTimestampMs)).toDateString()}.`);
} else console.log('Nothing was paid. Add --confirm to pay for it.');
