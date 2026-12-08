export type Network = 'testnet' | 'mainnet';

/** Server configuration, read from Vercel environment variables. */
export function env() {
	const network: Network = process.env.SUI_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
	return {
		network,
		grpcUrl: network === 'mainnet' ? 'https://fullnode.mainnet.sui.io:443' : 'https://fullnode.testnet.sui.io:443',
		/** The latest package version: Move calls go here. Changes with every upgrade. */
		packageId: process.env.PACKAGE_ID ?? process.env.VITE_PACKAGE_ID ?? '',
		/** The first published package: event and object types keep this id across upgrades. */
		originalPackageId: process.env.ORIGINAL_PACKAGE_ID || process.env.PACKAGE_ID || process.env.VITE_PACKAGE_ID || '',
		arcadeId: process.env.ARCADE_ID ?? process.env.VITE_ARCADE_ID ?? '',
		/** suiprivkey… ed25519 key. Signs score tickets and publishes leaderboard snapshots. */
		signerSecret: process.env.ARCADE_SIGNER_SECRET ?? '',
		/** Random string used to sign run tokens (HMAC). */
		runSecret: process.env.RUN_TOKEN_SECRET ?? '',
		/** Enoki private API key, for sponsored transactions. Optional. */
		enokiPrivateKey: process.env.ENOKI_PRIVATE_KEY ?? '',
		walrusPublisher:
			process.env.WALRUS_PUBLISHER ??
			(network === 'mainnet' ? '' : 'https://publisher.walrus-testnet.walrus.space'),
		walrusAggregator:
			process.env.WALRUS_AGGREGATOR ??
			process.env.VITE_WALRUS_AGGREGATOR ??
			(network === 'mainnet' ? 'https://aggregator.walrus-mainnet.walrus.space' : 'https://aggregator.walrus-testnet.walrus.space'),
		walrusEpochs: Number(process.env.WALRUS_EPOCHS ?? 5),
		/** Vercel sends this as a Bearer token on cron requests. */
		cronSecret: process.env.CRON_SECRET ?? '',
	};
}
