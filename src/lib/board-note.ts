interface Asked {
	isLoading: boolean;
	isError: boolean;
}

/** What the leaderboard says beside its rows, or while it has none. It asks Sui where the scores are, and gets them from Walrus. */
export function boardNote(sui: Asked, walrus: Asked, rows: number) {
	if (sui.isError) return 'Could not reach Sui. Retrying…';
	if (walrus.isError) return 'Could not load the leaderboard from Walrus.';
	if (sui.isLoading || walrus.isLoading) return 'Loading…';
	return rows ? '' : 'No scores yet.';
}
