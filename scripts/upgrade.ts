/**
 * Upgrades the published Move package to the code in move/lofi_arcade, using the UpgradeCap.
 *
 *   npx tsx scripts/upgrade.ts            upgrade only (no data changes needed)
 *   npx tsx scripts/upgrade.ts --migrate  also call arcade::migrate, after raising VERSION in arcade.move
 *
 * Upgrades must stay compatible: keep every public function signature and struct layout. New
 * functions, new modules and changed function bodies are fine.
 *
 * Writes the new PACKAGE_ID (and VITE_PACKAGE_ID) to .env.local. ORIGINAL_PACKAGE_ID never changes:
 * event and object types keep it, so the leaderboard snapshot reads events by it.
 * Copy the new PACKAGE_ID / VITE_PACKAGE_ID into the Vercel project and redeploy afterwards.
 */
import { execFileSync } from 'node:child_process';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction, UpgradePolicy } from '@mysten/sui/transactions';
import { config, updateEnvFile } from './env-file.js';

const cfg = config();
const network = cfg.SUI_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
const { PACKAGE_ID, UPGRADE_CAP_ID, ADMIN_CAP_ID, ARCADE_ID, ARCADE_SIGNER_SECRET } = cfg;
if (!PACKAGE_ID || !UPGRADE_CAP_ID || !ARCADE_SIGNER_SECRET) {
	throw new Error('PACKAGE_ID, UPGRADE_CAP_ID and ARCADE_SIGNER_SECRET must be set (run publish.ts first).');
}
const migrate = process.argv.includes('--migrate');

const signer = Ed25519Keypair.fromSecretKey(ARCADE_SIGNER_SECRET);
const client = new SuiGrpcClient({
	network,
	baseUrl: network === 'mainnet' ? 'https://fullnode.mainnet.sui.io:443' : 'https://fullnode.testnet.sui.io:443',
});

console.log('Building move/lofi_arcade …');
const built = JSON.parse(
	execFileSync('sui', ['move', 'build', '--dump-bytecode-as-base64', '--path', 'move/lofi_arcade'], { encoding: 'utf8' }),
) as { modules: string[]; dependencies: string[]; digest: number[] };

console.log(`Upgrading ${PACKAGE_ID} on ${network} …`);
const tx = new Transaction();
const ticket = tx.moveCall({
	target: '0x2::package::authorize_upgrade',
	arguments: [tx.object(UPGRADE_CAP_ID), tx.pure.u8(UpgradePolicy.COMPATIBLE), tx.pure.vector('u8', built.digest)],
});
const receipt = tx.upgrade({ modules: built.modules, dependencies: built.dependencies, package: PACKAGE_ID, ticket });
tx.moveCall({ target: '0x2::package::commit_upgrade', arguments: [tx.object(UPGRADE_CAP_ID), receipt] });

const res = await client.signAndExecuteTransaction({ transaction: tx, signer, include: { effects: true } });
if (res.FailedTransaction) throw new Error(`Upgrade failed: ${res.FailedTransaction.status.error?.message}`);
await client.waitForTransaction({ digest: res.Transaction.digest });
const newPackage = res.Transaction.effects.changedObjects.find((o) => o.outputState === 'PackageWrite')?.objectId;
if (!newPackage) throw new Error(`No new package in ${res.Transaction.digest}`);
console.log(`Upgraded (${res.Transaction.digest}). New package ${newPackage}`);
updateEnvFile({ PACKAGE_ID: newPackage, VITE_PACKAGE_ID: newPackage });

if (migrate) {
	if (!ADMIN_CAP_ID || !ARCADE_ID) throw new Error('ADMIN_CAP_ID and ARCADE_ID are needed to migrate.');
	const m = new Transaction();
	m.moveCall({ target: `${newPackage}::arcade::migrate`, arguments: [m.object(ADMIN_CAP_ID), m.object(ARCADE_ID)] });
	const r = await client.signAndExecuteTransaction({ transaction: m, signer });
	if (r.FailedTransaction) throw new Error(`Migrate failed: ${r.FailedTransaction.status.error?.message}`);
	console.log(`Migrated the arcade to the new version (${r.Transaction.digest}).`);
}
console.log('Saved the new PACKAGE_ID to .env.local. Update it in Vercel and redeploy.');
