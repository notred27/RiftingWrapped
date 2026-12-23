import type { Position, RoleStats } from '../types/api.ts';

export type RoleLabel = 'Top' | 'Jungle' | 'Mid' | 'ADC' | 'Support';
type Lane = Exclude<Position, ''>;

export interface RoleSummary {
	label: RoleLabel;
	games: number;
	wins: number;
	/** Percent, 0 to 100. */
	winRate: number;
}

// Validated as a set (colour-blind separation + contrast on the dark
// background) for the donut's fixed lane order below, including the
// Support -> Top wrap-around. Change them together, not one at a time.
export const ROLE_COLORS: Record<RoleLabel, string> = {
	Top: '#c98500',
	Jungle: '#3987e5',
	Mid: '#d95926',
	ADC: '#199e70',
	Support: '#9085e9',
};

/** Fixed order for anything that draws roles next to each other (the donut). */
export const ROLE_ORDER: RoleLabel[] = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'];

/** Colour used for a role the player never queued for. */
export const ROLE_COLOR_UNPLAYED = '#4a515c';

const ROLE_LABELS: Record<Lane, RoleLabel> = {
	TOP: 'Top',
	MIDDLE: 'Mid',
	JUNGLE: 'Jungle',
	BOTTOM: 'ADC',
	UTILITY: 'Support',
};

/**
 * Turn the API's per-role rows into a fixed set of five roles, ordered by games
 * played. Roles the player never touched come back with games: 0 rather than
 * being missing, so callers can render them as an explicit "0 games" row.
 */
export function filterByRole(arr: RoleStats[] = []): RoleSummary[] {
	const roleDicts: Record<Lane, { wins: number; games: number }> = {
		"TOP": { wins: 0, games: 0 },
		"MIDDLE": { wins: 0, games: 0 },
		"JUNGLE": { wins: 0, games: 0 },
		"BOTTOM": { wins: 0, games: 0 },
		"UTILITY": { wins: 0, games: 0 },
	};

	arr.forEach(role => {
		if (role._id in roleDicts) {     // not "", games without positions
			roleDicts[role._id as Lane] = { wins: role.winsInRole, games: role.count };
		}
	});

	return (Object.keys(roleDicts) as Lane[]).map((key) => {
		const { wins, games } = roleDicts[key];
		const winRate = games > 0 ? Math.round(wins / games * 100) : 0;

		return { label: ROLE_LABELS[key], wins, games, winRate };
	}).sort((a, b) => b.games - a.games);
}
