/** The best line on the menu. Every game has one, 0 until it is played. It waits only while a signed in player's best is on its way. */
export const bestLine = (best: number, loading: boolean) => (best > 0 || !loading ? `Best ${best}` : '\u00a0');
