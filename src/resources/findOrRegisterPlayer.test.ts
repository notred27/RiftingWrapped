import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { BUSY_WAITS, ERROR_WAITS, findOrRegisterPlayer } from './findOrRegisterPlayer.ts';
import { trackEvent } from './analytics.ts';

vi.mock('./analytics.ts', () => ({ trackEvent: vi.fn() }));

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
	vi.mocked(trackEvent).mockClear();
});

// First lookup 404s (not tracked yet), then the sign-up POST answers with `signup`.
function stubFetch(signup: Response) {
	globalThis.fetch = vi.fn()
		.mockResolvedValueOnce(reply(404, {}))
		.mockResolvedValueOnce(signup);
}

test('a failed sign-up reports why, with a code the page can translate', async () => {
	const failures: [status: number, body: { error: string; code?: string }, code: string][] = [
		[404, { error: 'Not Found', code: 'no_riot_id' }, 'no_riot_id'],
		[404, { error: 'Not Found', code: 'wrong_region' }, 'wrong_region'],
		[429, { error: 'Too Many Requests' }, 'too_many'],
		[400, { error: 'Bad Request' }, 'bad_id'],
	];
	for (const [status, body, code] of failures) {
		vi.mocked(trackEvent).mockClear();
		stubFetch(reply(status, { ...body, message: 'nope' }));
		await expect(findOrRegisterPlayer('Faker', 'KR1', 'KR')).rejects.toMatchObject({ code, message: 'nope' });
		expect(trackEvent).toHaveBeenCalledWith('register_start', { region: 'KR' });
		expect(trackEvent).toHaveBeenCalledWith('register_fail', { region: 'KR', status, reason: body.error, tries: 0 });
	}
});

describe('waiting and trying again', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	test('while Riot is busy it counts down, then signs up', async () => {
		const player = { puuid: 'P1', status: 'starting' };
		globalThis.fetch = vi.fn()
			.mockResolvedValueOnce(reply(404, {}))
			.mockResolvedValueOnce(reply(503, { error: 'Service Unavailable', code: 'riot_busy', retryAfter: 3 }))
			.mockResolvedValueOnce(reply(503, { error: 'Service Unavailable', code: 'riot_busy' }))
			.mockResolvedValueOnce(reply(201, { puuid: 'P1' }))
			.mockResolvedValueOnce(reply(200, player));
		const waiting = vi.fn();
		const done = findOrRegisterPlayer('Faker', 'KR1', 'KR', undefined, waiting);
		await vi.runAllTimersAsync();
		await expect(done).resolves.toEqual(player);
		expect(waiting.mock.calls.map((c) => c[0])).toEqual([
			...Array.from({ length: BUSY_WAITS[0] }, (_, i) => BUSY_WAITS[0] - i),
			...Array.from({ length: BUSY_WAITS[1] }, (_, i) => BUSY_WAITS[1] - i),
		]);
		expect(trackEvent).toHaveBeenCalledWith('register_retry_ok', { region: 'KR', tries: 2 });
		expect(trackEvent).not.toHaveBeenCalledWith('register_fail', expect.anything());
	});

	test('Riot busy for longer than every wait fails as riot_busy', async () => {
		globalThis.fetch = vi.fn().mockResolvedValueOnce(reply(404, {}))
			.mockImplementation(async () => reply(503, { error: 'Service Unavailable', code: 'riot_busy', message: 'busy' }));
		const done = findOrRegisterPlayer('Faker', 'KR1', 'KR');
		const result = expect(done).rejects.toMatchObject({ code: 'riot_busy' });
		await vi.runAllTimersAsync();
		await result;
		expect(globalThis.fetch).toHaveBeenCalledTimes(2 + BUSY_WAITS.length);
		expect(trackEvent).toHaveBeenCalledWith('register_fail', { region: 'KR', status: 503, reason: 'Service Unavailable', tries: BUSY_WAITS.length });
	});

	test('a Riot error or dropped connection gets quick retries', async () => {
		globalThis.fetch = vi.fn().mockResolvedValueOnce(reply(404, {}))
			.mockRejectedValueOnce(new TypeError('Failed to fetch'))
			.mockImplementation(async () => new Response('not json', { status: 502 }));
		const done = findOrRegisterPlayer('Faker', 'KR1', 'KR');
		const result = expect(done).rejects.toMatchObject({ code: 'error' });
		await vi.runAllTimersAsync();
		await result;
		expect(globalThis.fetch).toHaveBeenCalledTimes(2 + ERROR_WAITS.length);
		expect(trackEvent).toHaveBeenCalledWith('register_fail', { region: 'KR', status: 502, reason: 'unknown', tries: ERROR_WAITS.length });
	});
});

test('a sign-up moved to the right server is fetched by puuid and reported', async () => {
	const player = { puuid: 'P1', region: 'LA2', status: 'starting' };
	globalThis.fetch = vi.fn()
		.mockResolvedValueOnce(reply(404, {}))
		.mockResolvedValueOnce(reply(201, { puuid: 'P1', region: 'LA2', corrected_from: 'LA1' }))
		.mockResolvedValueOnce(reply(200, player));
	await expect(findOrRegisterPlayer('Faker', 'KR1', 'LA1')).resolves.toEqual(player);
	expect(vi.mocked(fetch).mock.calls[2]?.[0]).toMatch(/\/users\/P1$/);
	expect(trackEvent).toHaveBeenCalledWith('region_corrected', { region: 'LA1', to: 'LA2' });
});

test('an existing player on another server (409) is fetched by puuid too', async () => {
	const player = { puuid: 'P1', region: 'LA2', status: 'done' };
	globalThis.fetch = vi.fn()
		.mockResolvedValueOnce(reply(404, {}))
		.mockResolvedValueOnce(reply(409, { user: player }))
		.mockResolvedValueOnce(reply(200, player));
	await expect(findOrRegisterPlayer('Faker', 'KR1', 'LA1')).resolves.toEqual(player);
	expect(vi.mocked(fetch).mock.calls[2]?.[0]).toMatch(/\/users\/P1$/);
});
