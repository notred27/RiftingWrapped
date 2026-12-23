import { createContext, useContext, useMemo, type ReactNode } from "react";

import type { Player, PlayerSummary, SummaryPartError, SummaryStats } from '../types/api.ts';
import { fetchCached } from "./fetchCached.ts";
import { HttpError } from './HttpError.ts';
import wrapPromise, { type Resource } from './wrapPromise.ts';

type StatName = keyof SummaryStats;
type Year = string | number;

export type StatsResources = {
	user: Resource<Player>;
	/** Data Dragon versions, newest first. */
	lolVersion: Resource<string[]>;
} & { [K in StatName]: Resource<SummaryStats[K]> };

const StatsResourceContext = createContext<StatsResources | null>(null);

function createUserResource(puuid: string, year: Year, {
	intervalMs = 1500,
	maxAttempts = 15,
	timeoutMs = 70000
} = {}) {
	const promise = new Promise<Player>(async (resolve, reject) => {
		const start = Date.now();
		let attempts = 0;

		async function fetchUser(): Promise<Player> {
			const url = `${import.meta.env.REACT_APP_API_ENDPOINT}/users/${encodeURIComponent(puuid)}?year=${year}&_=${Date.now()}`;
			const resp = await fetch(url);
			if (!resp.ok) {
				const text = await resp.text().catch(() => "");
				throw new HttpError(resp.status, `HTTP ${resp.status}: ${text}`);
			}
			return resp.json();
		}

		try {
			while (true) {
				attempts += 1;

				if (Date.now() - start > timeoutMs || attempts > maxAttempts) {
					return reject(new Error("Timeout waiting for user info to be populated."));
				}

				let user;
				try {
					user = await fetchUser();
				} catch (err) {
					if (err instanceof HttpError && err.status === 404) {
						return reject(err);
					}
					await new Promise(res => setTimeout(res, intervalMs));
					continue;
				}

				// Past "starting", a missing icon must not block the page.
				if (user && (user.icon || user.status !== "starting")) {
					return resolve(user);
				}

				await new Promise(res => setTimeout(res, intervalMs));
			}
		} catch (err) {
			return reject(err);
		}
	});

	return wrapPromise(promise);
}

// API route, extra query and cache key suffix for each stat.
const STAT_RESOURCES: Record<StatName, [endpoint: string, extraQuery?: string, suffix?: string]> = {
	date: ['matchesByDate'],
	forfeit: ['forfeit'],
	damage: ['damage'],
	champ: ['champs'],

	cardPreview: ['get_card_preview'],
	timeBreakdownStats: ['totalStats'],

	role: ['role'],
	cs: ['cs'],
	pings: ['pings'],
	objectives: ['objectives'],

	mapEvents: ['mapEvents'],

	highestKillGames: ['highestStatGames', '&stat=kills', '-kills'],
	highestDeathGames: ['highestStatGames', '&stat=deaths', '-deaths'],
	combatTotals: ['matchTotals'],
	killFreq: ['killFrequency'],
	deathFreq: ['deathFrequency'],
	kda: ['kda'],
};

type SummaryResult = { ok: true; data: Partial<PlayerSummary> } | { ok: false; error: unknown };

/** One /summary request, started on first use, answers every stat. */
function createSummaryLoader(puuid: string, year: Year) {
	let promise: Promise<SummaryResult> | null = null;
	return () => (promise ??= fetchCached<Partial<PlayerSummary>>(
		`${import.meta.env.REACT_APP_API_ENDPOINT}/summary/${puuid}?year=${year}`,
		`summary-${puuid}-${year}`
	).then(
		(data): SummaryResult => ({ ok: true, data }),
		(error: unknown): SummaryResult => ({ ok: false, error })
	));
}

function isPartError(part: unknown): part is SummaryPartError {
	return typeof part === 'object' && part !== null && '__error__' in part;
}

async function readSummaryPart<K extends StatName>(
	loadSummary: () => Promise<SummaryResult>, name: K, puuid: string, year: Year
): Promise<SummaryStats[K]> {
	const result = await loadSummary();

	if (result.ok) {
		const part: SummaryStats[K] | SummaryPartError | undefined = result.data?.[name];
		if (isPartError(part)) {
			// Keep the API's status, so the slide shows its empty state instead of an error.
			throw new HttpError(part.__error__.status, part.__error__.message || 'No data available for this stat');
		}
		if (part !== undefined) return part;
	}

	// The API may predate this key: the frontend and API deploy separately.
	const [endpoint, extraQuery = '', suffix = ''] = STAT_RESOURCES[name];
	return fetchCached<SummaryStats[K]>(
		`${import.meta.env.REACT_APP_API_ENDPOINT}/${endpoint}/${puuid}?year=${year}${extraQuery}`,
		`${endpoint}-${puuid}-${year}${suffix}`
	);
}

/**
 * Resources are fetched on first use: the waiting page shares this provider and
 * must not cache a half-processed player's stats. `prefetch` starts them all at
 * once, for the deck, which only mounts the slides near the current one.
 */
export function UserResourceProvider({ puuid, year, prefetch = false, children }: {
	puuid: string | undefined;
	year: Year;
	prefetch?: boolean;
	children: ReactNode;
}) {
	const resources = useMemo(() => {
		if (!puuid) return null;
		const resources = {} as StatsResources;
		const made: Partial<Record<keyof StatsResources, Resource<unknown>>> = {};
		const lazy = <K extends keyof StatsResources>(name: K, create: () => StatsResources[K]) => Object.defineProperty(resources, name, {
			enumerable: true,
			get: () => (made[name] ??= create()),
		});

		lazy('user', () => createUserResource(puuid, year));
		lazy('lolVersion', () => wrapPromise(fetchCached<string[]>('https://ddragon.leagueoflegends.com/api/versions.json', 'lol-current-version')));
		const loadSummary = createSummaryLoader(puuid, year);
		const lazyStat = <K extends StatName>(name: K) =>
			lazy(name, () => wrapPromise(readSummaryPart(loadSummary, name, puuid, year)) as StatsResources[K]);
		(Object.keys(STAT_RESOURCES) as StatName[]).forEach((name) => lazyStat(name));
		if (prefetch) (Object.keys(resources) as (keyof StatsResources)[]).forEach((name) => resources[name]);
		return resources;
	}, [puuid, year, prefetch]);

	return (
		<StatsResourceContext.Provider value={resources}>
			{children}
		</StatsResourceContext.Provider>
	);
}

export function useStatsResources() {
	const ctx = useContext(StatsResourceContext);
	if (ctx === null) {
		throw new Error("useStatsResources must be used within a StatsResourceProvider");
	}
	return ctx;
}
