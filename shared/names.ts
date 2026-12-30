/** The arcade's own SuiNS name. Every player's name sits under it: ossy@playlofi is short for ossy.playlofi.sui. */
export const ARCADE_NAME = 'playlofi';
export const ARCADE_DOMAIN = `${ARCADE_NAME}.sui`;
/** Where the names were before the arcade was called Play Lofi. Players who picked one then still go by it. */
export const FIRST_DOMAIN = 'lofiarcade.sui';

/** What a player typed, written the way SuiNS keeps names. */
export const tidyName = (typed: string) => typed.trim().toLowerCase();

/** 3 to 15 small letters, numbers or hyphens. SuiNS allows no hyphen at either end. */
export const isName = (name: string) => /^(?=.{3,15}$)[a-z0-9]+(-[a-z0-9]+)*$/.test(name);
export const NAME_RULE = 'Use 3 to 15 letters or numbers.';

export const domainOf = (name: string) => `${name}.${ARCADE_DOMAIN}`;

/** The player's part of a name the arcade gave out, or null for any other SuiNS name. */
export function nameIn(domain: string | null | undefined): string | null {
	const home = [ARCADE_DOMAIN, FIRST_DOMAIN].find((it) => domain?.endsWith(`.${it}`));
	const name = home ? domain!.slice(0, -home.length - 1) : '';
	return isName(name) ? name : null;
}

/** A name from before Play Lofi, which other Sui apps still read as the player's default. */
export const onOldHome = (domain: string | null | undefined) => !!nameIn(domain) && !!domain?.endsWith(`.${FIRST_DOMAIN}`);
