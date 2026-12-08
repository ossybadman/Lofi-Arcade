/// <reference types="vite/client" />

interface ImportMetaEnv {
	readonly VITE_SUI_NETWORK?: 'testnet' | 'mainnet';
	readonly VITE_PACKAGE_ID?: string;
	readonly VITE_ORIGINAL_PACKAGE_ID?: string;
	readonly VITE_ARCADE_ID?: string;
	readonly VITE_ENOKI_API_KEY?: string;
	readonly VITE_GOOGLE_CLIENT_ID?: string;
	readonly VITE_WALRUS_AGGREGATOR?: string;
}
