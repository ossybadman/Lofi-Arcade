export type Network = 'testnet' | 'mainnet';

export const NETWORK: Network = import.meta.env.VITE_SUI_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';
export const PACKAGE_ID = import.meta.env.VITE_PACKAGE_ID ?? '';
/** The first published package. It stays fixed across upgrades. */
export const ORIGINAL_PACKAGE_ID = import.meta.env.VITE_ORIGINAL_PACKAGE_ID ?? '';
export const ARCADE_ID = import.meta.env.VITE_ARCADE_ID ?? '';
export const ENOKI_API_KEY = import.meta.env.VITE_ENOKI_API_KEY ?? '';
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';
export const WALRUS_AGGREGATOR =
	import.meta.env.VITE_WALRUS_AGGREGATOR ??
	(NETWORK === 'mainnet' ? 'https://aggregator.walrus-mainnet.walrus.space' : 'https://aggregator.walrus-testnet.walrus.space');

export const GRPC_URL = NETWORK === 'mainnet' ? 'https://fullnode.mainnet.sui.io:443' : 'https://fullnode.testnet.sui.io:443';

/** The contract is deployed and configured. */
export const ON_CHAIN = Boolean(PACKAGE_ID && ARCADE_ID);
/** zkLogin (Sign in with Google via Enoki) is configured. */
export const ZKLOGIN = Boolean(ENOKI_API_KEY && GOOGLE_CLIENT_ID);

export const explorerTx = (digest: string) => `https://suiscan.xyz/${NETWORK}/tx/${digest}`;
export const explorerObject = (id: string) => `https://suiscan.xyz/${NETWORK}/object/${id}`;
export const explorerAccount = (address: string) => `https://suiscan.xyz/${NETWORK}/account/${address}`;
export const walrusBlobUrl = (blobId: string) => `${WALRUS_AGGREGATOR}/v1/blobs/${blobId}`;
