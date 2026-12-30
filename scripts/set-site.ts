/** Point the badges at the live site, both the pictures of new ones and the Website link of all, and set the line under them: npx tsx scripts/set-site.ts https://playlofi.xyz */
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import { deriveObjectID } from '@mysten/sui/utils';
import { BADGE_DESCRIPTION } from './badge-text.js';
import { config, updateEnvFile } from './env-file.js';

const cfg = config();
const site = (process.argv[2] ?? '').replace(/\/$/, '');
if (!site.startsWith('https://')) throw new Error('Pass the site URL, e.g. https://playlofi.xyz');
const network = cfg.SUI_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
const signer = Ed25519Keypair.fromSecretKey(cfg.ARCADE_SIGNER_SECRET!);
const client = new SuiGrpcClient({ network, baseUrl: `https://fullnode.${network}.sui.io:443` });
const tx = new Transaction();
tx.moveCall({
	target: `${cfg.PACKAGE_ID}::arcade::set_asset_base_url`,
	arguments: [tx.object(cfg.ADMIN_CAP_ID!), tx.object(cfg.ARCADE_ID!), tx.pure.string(site)],
});
// The link and the line are fields of the badge Display, which has a fixed address under the DisplayRegistry (0xd).
const badge = `${cfg.ORIGINAL_PACKAGE_ID}::arcade::Badge`;
const { objects: caps } = await client.listOwnedObjects({ owner: signer.toSuiAddress(), type: `0x2::display_registry::DisplayCap<${badge}>` });
if (!caps[0]) throw new Error('The arcade signer does not hold the DisplayCap of the badges.');
const display = tx.object(deriveObjectID('0xd', `0x2::display_registry::DisplayKey<${badge}>`, new Uint8Array([0])));
const cap = tx.object(caps[0].objectId);
for (const [key, value] of [['project_url', site], ['description', BADGE_DESCRIPTION]])
	tx.moveCall({ target: '0x2::display_registry::set', typeArguments: [badge], arguments: [display, cap, tx.pure.string(key), tx.pure.string(value)] });
const res = await client.signAndExecuteTransaction({ transaction: tx, signer });
if (res.FailedTransaction) throw new Error(res.FailedTransaction.status.error?.message);
updateEnvFile({ SITE_URL: site });
console.log(`Pictures of new badges now load from ${site}/badges/, and their Website link opens ${site} (${res.Transaction.digest})`);
