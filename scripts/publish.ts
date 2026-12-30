/**
 * Builds and publishes the Move package with the arcade signer key, then configures it:
 *   - set_signer: the signer's public key verifies score tickets
 *   - set_asset_base_url: badge images are served from SITE_URL/badges/, and the badges link to SITE_URL
 * Writes PACKAGE_ID, ORIGINAL_PACKAGE_ID, UPGRADE_CAP_ID, ARCADE_ID, ADMIN_CAP_ID (and the VITE_ copies)
 * to .env.local. Later versions go out with scripts/upgrade.ts.
 *
 * Needs the Sui CLI on PATH (for `sui move build`) and testnet SUI on the signer address.
 *   npx tsx scripts/publish.ts --site https://playlofi.xyz
 */
import { execFileSync } from 'node:child_process';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import { setBadgeScores } from './badge-scores.js';
import { BADGE_DESCRIPTION } from './badge-text.js';
import { config, updateEnvFile } from './env-file.js';

const cfg = config();
const network = cfg.SUI_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
const siteArg = process.argv.indexOf('--site');
const site = (siteArg > 0 ? process.argv[siteArg + 1] : cfg.SITE_URL ?? '').replace(/\/$/, '');
if (!cfg.ARCADE_SIGNER_SECRET) throw new Error('Run `npx tsx scripts/keys.ts` first.');

const signer = Ed25519Keypair.fromSecretKey(cfg.ARCADE_SIGNER_SECRET);
const sender = signer.toSuiAddress();
const client = new SuiGrpcClient({
	network,
	baseUrl: network === 'mainnet' ? 'https://fullnode.mainnet.sui.io:443' : 'https://fullnode.testnet.sui.io:443',
});

console.log(`Building move/lofi_arcade …`);
const built = JSON.parse(
	execFileSync('sui', ['move', 'build', '--dump-bytecode-as-base64', '--path', 'move/lofi_arcade'], { encoding: 'utf8' }),
) as { modules: string[]; dependencies: string[] };

console.log(`Publishing to ${network} from ${sender} …`);
const tx = new Transaction();
const upgradeCap = tx.publish({ modules: built.modules, dependencies: built.dependencies });
tx.transferObjects([upgradeCap], sender);
const res = await client.signAndExecuteTransaction({
	transaction: tx,
	signer,
	include: { effects: true, objectTypes: true },
});
if (res.FailedTransaction) throw new Error(`Publish failed: ${res.FailedTransaction.status.error?.message}`);
const { effects, objectTypes, digest } = res.Transaction;
await client.waitForTransaction({ digest });

let packageId = '';
let arcadeId = '';
let adminCapId = '';
let publisherId = '';
let upgradeCapId = '';
for (const o of effects.changedObjects) {
	if (o.outputState === 'PackageWrite') packageId = o.objectId;
	if (o.idOperation !== 'Created') continue;
	const type = objectTypes[o.objectId] ?? '';
	if (type.endsWith('::arcade::Arcade')) arcadeId = o.objectId;
	if (type.endsWith('::arcade::AdminCap')) adminCapId = o.objectId;
	if (type.endsWith('::package::Publisher')) publisherId = o.objectId;
	if (type.endsWith('::package::UpgradeCap')) upgradeCapId = o.objectId;
}
if (!packageId || !arcadeId || !adminCapId) throw new Error(`Could not find the new objects in ${digest}`);
console.log(`Package  ${packageId}\nArcade   ${arcadeId}\nAdminCap ${adminCapId}`);
updateEnvFile({
	PACKAGE_ID: packageId,
	ORIGINAL_PACKAGE_ID: packageId,
	UPGRADE_CAP_ID: upgradeCapId,
	ARCADE_ID: arcadeId,
	ADMIN_CAP_ID: adminCapId,
	VITE_ORIGINAL_PACKAGE_ID: packageId,
	VITE_ARCADE_ID: arcadeId,
	...(site ? { SITE_URL: site } : {}),
});

const setup = new Transaction();
setup.moveCall({
	target: `${packageId}::arcade::set_signer`,
	arguments: [setup.object(adminCapId), setup.object(arcadeId), setup.pure.vector('u8', Array.from(signer.getPublicKey().toRawBytes()))],
});
setBadgeScores(setup, { packageId, adminCapId, arcadeId });
if (site) {
	setup.moveCall({
		target: `${packageId}::arcade::set_asset_base_url`,
		arguments: [setup.object(adminCapId), setup.object(arcadeId), setup.pure.string(site)],
	});
}
const res2 = await client.signAndExecuteTransaction({ transaction: setup, signer });
if (res2.FailedTransaction) throw new Error(`Configure failed: ${res2.FailedTransaction.status.error?.message}`);
console.log(`Configured the arcade (${res2.Transaction.digest}). Values saved to .env.local.`);

// Badge NFT display (Display V2). It lives in the shared DisplayRegistry at 0xd, which the contract's
// init cannot reach, so it is created here with the Publisher. A separate transaction, so a display
// problem never blocks the arcade itself.
if (publisherId) {
	const badge = `${packageId}::arcade::Badge`;
	const fields: [string, string][] = [
		['name', '{name}'],
		['description', BADGE_DESCRIPTION],
		['image_url', '{image_url}'],
	];
	if (site) fields.push(['project_url', site]);
	const dtx = new Transaction();
	const [display, cap] = dtx.moveCall({
		target: '0x2::display_registry::new_with_publisher',
		typeArguments: [badge],
		arguments: [dtx.object('0xd'), dtx.object(publisherId)],
	});
	for (const [k, v] of fields) {
		dtx.moveCall({
			target: '0x2::display_registry::set',
			typeArguments: [badge],
			arguments: [display, cap, dtx.pure.string(k), dtx.pure.string(v)],
		});
	}
	dtx.moveCall({ target: '0x2::display_registry::share', typeArguments: [badge], arguments: [display] });
	dtx.transferObjects([cap], sender);
	const res3 = await client.signAndExecuteTransaction({ transaction: dtx, signer });
	if (res3.FailedTransaction) console.log(`Badge display failed: ${res3.FailedTransaction.status.error?.message}`);
	else console.log(`Created the badge display (${res3.Transaction.digest}).`);
} else console.log('No Publisher found, so the badge display was not created.');
