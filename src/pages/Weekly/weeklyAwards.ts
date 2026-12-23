import type { StatText } from '../../resources/statText.tsx';
import type { WeekDetails, WeeklyRecap, WeekTotals } from '../../types/api.ts';

// Small badges for the week, worked out from the /weekly payload. Each is
// { id, args }: the page words it in the viewer's language with
// t.awards[id] (resources/statText.tsx), passing `args` to its detail line.
// Kept separate from the page so they're easy to add to and to test.

const MIN_GAMES_FOR_SHARE = 5;

type Awards = StatText['awards'];

/** An award's ID with the arguments its own text takes. */
export type WeeklyAward = { [K in keyof Awards]: { id: K; args: Parameters<Awards[K][1]> } }[keyof Awards];

/** The parts of a recap that awards depend on. */
interface AwardRecap extends Pick<WeeklyRecap, 'bestWeekGames'> {
	thisWeek: Pick<WeekTotals, 'games' | 'wins'>
		& Pick<WeekDetails, 'longestWinStreak' | 'deathlessGames' | 'topChamps' | 'uniqueChamps' | 'longestGameSeconds'>
		& { mostKillsGame: { kills: number } | null };
}

export function weeklyAwards(recap: AwardRecap) {
	const w = recap.thisWeek;
	if (!w.games) return [];
	const awards: WeeklyAward[] = [];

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
	const top = w.topChamps[0];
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
