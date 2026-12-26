/** The arcade's own SuiNS name. Every player's name sits under it: ossy@lofiarcade is short for ossy.lofiarcade.sui. */
export const ARCADE_NAME = 'lofiarcade';
export const ARCADE_DOMAIN = `${ARCADE_NAME}.sui`;

/** What a player typed, written the way SuiNS keeps names. */
export const tidyName = (typed: string) => typed.trim().toLowerCase();

/** 3 to 15 small letters, numbers or hyphens. SuiNS allows no hyphen at either end. */
export const isName = (name: string) => /^(?=.{3,15}$)[a-z0-9]+(-[a-z0-9]+)*$/.test(name);
export const NAME_RULE = 'Use 3 to 15 letters or numbers.';

export const domainOf = (name: string) => `${name}.${ARCADE_DOMAIN}`;
export const handleOf = (name: string) => `${name}@${ARCADE_NAME}`;

/** The player's part of a name the arcade gave out, or null for any other SuiNS name. */
export function nameIn(domain: string | null | undefined): string | null {
	const name = domain?.endsWith(`.${ARCADE_DOMAIN}`) ? domain.slice(0, -ARCADE_DOMAIN.length - 1) : '';
	return isName(name) ? name : null;
}
