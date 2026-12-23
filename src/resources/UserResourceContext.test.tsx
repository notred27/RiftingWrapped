import { Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import ErrorBoundary from '../components/error/ErrorBoundary.jsx';
import { UserResourceProvider, useStatsResources, type StatsResources } from './UserResourceContext.tsx';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function show(read: (r: StatsResources) => unknown) {
	const Show = () => <p>{JSON.stringify(read(useStatsResources()))}</p>;
	render(
		<UserResourceProvider puuid="p1" year={2026}>
			<ErrorBoundary fallback={(e: { status?: number; message: string }) => <p>{`${e.status} ${e.message}`}</p>}>
				<Suspense fallback="loading"><Show /></Suspense>
			</ErrorBoundary>
		</UserResourceProvider>
	);
}

beforeEach(() => {
	localStorage.clear();
	vi.spyOn(console, 'error').mockImplementation(() => {});     // React logs what the boundary catches
});
afterEach(() => vi.restoreAllMocks());

test('stats are read from one summary request', async () => {
	const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ killFreq: [1, 2], deathFreq: [3] }));
	show((r) => [r.killFreq.read(), r.deathFreq.read()]);
	expect(await screen.findByText('[[1,2],[3]]')).toBeInTheDocument();
	expect(fetch).toHaveBeenCalledTimes(1);
});

test('a stat with no data fails with the API\'s status', async () => {
	vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ highestKillGames: { __error__: { status: 404, message: 'none' } } }));
	show((r) => r.highestKillGames.read());
	expect(await screen.findByText('404 none')).toBeInTheDocument();
});

test('falls back to the stat\'s own route when the summary fails', async () => {
	const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
		String(url).includes('/summary/') ? json({}, 500) : json([]));
	show((r) => r.highestKillGames.read());
	expect(await screen.findByText('[]')).toBeInTheDocument();
	expect(String(fetch.mock.calls[1]?.[0])).toMatch(/\/highestStatGames\/p1\?year=2026&stat=kills$/);
});

test('an unknown player fails with a 404 instead of retrying', async () => {
	const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({}, 404));
	show((r) => r.user.read());
	expect(await screen.findByText(/^404 HTTP 404/)).toBeInTheDocument();
	expect(fetch).toHaveBeenCalledTimes(1);
});
