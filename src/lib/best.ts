const written = new Intl.NumberFormat('en-US');
/** A score as every screen writes it, whatever language the browser speaks: 12,345. */
export const points = (score: number) => written.format(score);

/** The best line on the menu. Every game has one, 0 until it is played. It waits only while a signed in player's best is on its way. */
export const bestLine = (best: number, loading: boolean) => (best > 0 || !loading ? `Best ${points(best)}` : '\u00a0');
