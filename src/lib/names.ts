import { useQuery } from '@tanstack/react-query';
import { nameIn, onOldHome } from '../../shared/names';
import { dAppKit } from '../dapp-kit';
import { offerName, takeName } from './api';

export const nameKey = (player: string | undefined) => ['name', player];

/** The name a player picked, such as ossy for ossy@playlofi, or null while they have none. */
export function useName(player: string | undefined) {
	return useQuery({
		queryKey: nameKey(player),
		queryFn: async () => nameIn((await dAppKit.getClient().defaultNameServiceName({ address: player! })).data.name),
		enabled: !!player,
		staleTime: 5 * 60_000,
	});
}

/** Give a player the name they picked. Their Google sign in signs for it by itself, and the arcade pays. */
export async function pickName(player: string, name: string) {
	const { bytes, token } = await offerName(player, name);
	const { signature } = await dAppKit.signTransaction({ transaction: bytes });
	return (await takeName(token, signature)).name;
}

/** A name picked before Play Lofi still ends in @lofiarcade on Sui. Saving it again moves the default to @playlofi. */
export async function keepPlaylofiName(player: string) {
	const domain = (await dAppKit.getClient().defaultNameServiceName({ address: player })).data.name;
	const name = nameIn(domain);
	if (!name || !onOldHome(domain)) return name;
	return pickName(player, name);
}
