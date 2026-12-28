import { DAppKitProvider } from '@mysten/dapp-kit-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { dAppKit } from './dapp-kit';
import { spreadGrain } from './games/snow';
import './styles.css';

const queryClient = new QueryClient();
spreadGrain();

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<DAppKitProvider dAppKit={dAppKit}>
				<App />
			</DAppKitProvider>
		</QueryClientProvider>
	</StrictMode>,
);
