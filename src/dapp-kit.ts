import { createDAppKit } from '@mysten/dapp-kit-react';
import { enokiWalletsInitializer, getSession } from '@mysten/enoki';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { ENOKI_API_KEY, GOOGLE_CLIENT_ID, GRPC_URL, NETWORK, ZKLOGIN } from './config';

export const dAppKit = createDAppKit({
	networks: [NETWORK],
	defaultNetwork: NETWORK,
	createClient: (network) => new SuiGrpcClient({ network, baseUrl: GRPC_URL }),
	walletInitializers: ZKLOGIN
		? [
				enokiWalletsInitializer({
					apiKey: ENOKI_API_KEY,
					providers: {
						google: {
							clientId: GOOGLE_CLIENT_ID,
							// Google matches this URI exactly: origin and path of the page that opened sign-in.
							redirectUrl: `${window.location.origin}${window.location.pathname}`,
						},
					},
					// how long a sign in lasts, in Sui epochs of about a day: 30 is the most Enoki allows
					additionalEpochs: 30,
				}),
			]
		: [],
	// Google zkLogin is the only way to sign in, so the Slush web wallet is turned off
	slushWalletConfig: null,
	// and there is no browser wallet to wait for, so a player who was signed out can sign in again right away
	autoConnectTimeout: 0,
});

/** A Google sign in lasts about 30 days. Signs the player out if theirs has run out, so the page offers Sign in again. */
export async function dropOldSignIn(wallet: Parameters<typeof getSession>[0]) {
	const session = await getSession(wallet);
	if (session?.jwt && Date.now() < session.expiresAt) return;
	// Enoki signs out by itself when it finds an old one, and then there is nothing left to disconnect
	await dAppKit.disconnectWallet().catch(() => undefined);
}

declare module '@mysten/dapp-kit-react' {
	interface Register {
		dAppKit: typeof dAppKit;
	}
}
