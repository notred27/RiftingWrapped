// Small badges for the week, worked out from the /weekly payload. Each is
// { id, args }: the page words it in the viewer's language with
// t.awards[id] (resources/statText.tsx), passing `args` to its detail line.
// Kept separate from the page so they're easy to add to and to test.

const MIN_GAMES_FOR_SHARE = 5;

export function weeklyAwards(recap) {
	const w = recap?.thisWeek;
	if (!w || !w.games) return [];
	const awards = [];

	if (recap.bestWeekGames > 0 && w.games > recap.bestWeekGames) {
		awards.push({ id: 'pb-week', args: [w.games, recap.bestWeekGames] });
	}
	if (w.longestWinStreak >= 3) {
		awards.push({ id: 'win-streak', args: [w.longestWinStreak] });
	}
	if (w.deathlessGames > 0) {
		awards.push({ id: 'deathless', args: [w.deathlessGames] });
	}
	if (w.mostKillsGame && w.mostKillsGame.kills >= 15) {
		awards.push({ id: 'kills', args: [w.mostKillsGame.kills] });
	}
	const top = w.topChamps?.[0];
	if (top && w.games >= MIN_GAMES_FOR_SHARE && top.games / w.games >= 0.7) {
		awards.push({ id: 'one-trick', args: [top.games, w.games, top.champion] });
	}
	if (w.uniqueChamps >= 6) {
		awards.push({ id: 'explorer', args: [w.uniqueChamps] });
	}
	if (w.longestGameSeconds >= 45 * 60) {
		awards.push({ id: 'marathon', args: [Math.floor(w.longestGameSeconds / 60)] });
	}
	if (w.games >= MIN_GAMES_FOR_SHARE && w.wins / w.games >= 0.65) {
		awards.push({ id: 'winning', args: [Math.round((w.wins / w.games) * 100)] });
	}
	return awards;
}
