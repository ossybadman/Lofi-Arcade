import { createDAppKit } from '@mysten/dapp-kit-react';
import { enokiWalletsInitializer } from '@mysten/enoki';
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
					providers: { google: { clientId: GOOGLE_CLIENT_ID } },
				}),
			]
		: [],
	// Google zkLogin is the only way to sign in, so the Slush web wallet is turned off
	slushWalletConfig: null,
});

declare module '@mysten/dapp-kit-react' {
	interface Register {
		dAppKit: typeof dAppKit;
	}
}
