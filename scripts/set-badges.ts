/** Give the arcade on Sui the badge scores of scripts/badge-scores.ts: npx tsx scripts/set-badges.ts */
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import { setBadgeScores } from './badge-scores.js';
import { config } from './env-file.js';

const cfg = config();
const network = cfg.SUI_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
const signer = Ed25519Keypair.fromSecretKey(cfg.ARCADE_SIGNER_SECRET!);
const client = new SuiGrpcClient({ network, baseUrl: `https://fullnode.${network}.sui.io:443` });
const tx = new Transaction();
setBadgeScores(tx, { packageId: cfg.PACKAGE_ID!, adminCapId: cfg.ADMIN_CAP_ID!, arcadeId: cfg.ARCADE_ID! });
const res = await client.signAndExecuteTransaction({ transaction: tx, signer });
if (res.FailedTransaction) throw new Error(res.FailedTransaction.status.error?.message);
console.log(`The badge scores are set (${res.Transaction.digest})`);
