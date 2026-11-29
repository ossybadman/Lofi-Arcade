/**
 * Creates the server secrets in .env.local (only the ones that are missing):
 *   ARCADE_SIGNER_SECRET  ed25519 key that signs score tickets and publishes leaderboards
 *   RUN_TOKEN_SECRET      HMAC secret for run tokens
 *   CRON_SECRET           protects the daily snapshot cron
 * Prints only the signer's public address, never a secret.
 */
import { randomBytes } from 'node:crypto';
import { getFaucetHost, requestSuiFromFaucetV2 } from '@mysten/sui/faucet';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { readEnvFile, updateEnvFile } from './env-file.js';

const current = readEnvFile();
const add: Record<string, string> = {};
if (!current.ARCADE_SIGNER_SECRET) add.ARCADE_SIGNER_SECRET = new Ed25519Keypair().getSecretKey();
if (!current.RUN_TOKEN_SECRET) add.RUN_TOKEN_SECRET = randomBytes(32).toString('hex');
if (!current.CRON_SECRET) add.CRON_SECRET = randomBytes(24).toString('hex');
if (!current.SUI_NETWORK) add.SUI_NETWORK = 'testnet';
if (!current.VITE_SUI_NETWORK) add.VITE_SUI_NETWORK = current.SUI_NETWORK ?? 'testnet';
if (Object.keys(add).length) updateEnvFile(add);

const secret = add.ARCADE_SIGNER_SECRET ?? current.ARCADE_SIGNER_SECRET;
const address = Ed25519Keypair.fromSecretKey(secret).toSuiAddress();
console.log(Object.keys(add).length ? `Wrote ${Object.keys(add).join(', ')} to .env.local` : '.env.local already has all keys');
console.log(`Arcade signer / operator address: ${address}`);

if (process.argv.includes('--faucet')) {
	try {
		await requestSuiFromFaucetV2({ host: getFaucetHost('testnet'), recipient: address });
		console.log('Requested testnet SUI from the faucet.');
	} catch (e) {
		console.log(`Faucet request failed (${e instanceof Error ? e.message : e}). Use https://faucet.sui.io with the address above.`);
	}
}
