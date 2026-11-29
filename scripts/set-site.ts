/** Point badge images at the live site: npx tsx scripts/set-site.ts https://your-site.vercel.app */
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import { config, updateEnvFile } from './env-file.js';

const cfg = config();
const site = (process.argv[2] ?? '').replace(/\/$/, '');
if (!site.startsWith('https://')) throw new Error('Pass the site URL, e.g. https://lofi-arcade.vercel.app');
const network = cfg.SUI_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
const signer = Ed25519Keypair.fromSecretKey(cfg.ARCADE_SIGNER_SECRET!);
const client = new SuiGrpcClient({ network, baseUrl: `https://fullnode.${network}.sui.io:443` });
const tx = new Transaction();
tx.moveCall({
	target: `${cfg.PACKAGE_ID}::arcade::set_asset_base_url`,
	arguments: [tx.object(cfg.ADMIN_CAP_ID!), tx.object(cfg.ARCADE_ID!), tx.pure.string(site)],
});
const res = await client.signAndExecuteTransaction({ transaction: tx, signer });
if (res.FailedTransaction) throw new Error(res.FailedTransaction.status.error?.message);
updateEnvFile({ SITE_URL: site });
console.log(`Badge images now load from ${site}/badges/ (${res.Transaction.digest})`);
