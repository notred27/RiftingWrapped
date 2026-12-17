import { findOrRegisterPlayer } from './findOrRegisterPlayer.js';
import { trackEvent } from './analytics';

vi.mock('./analytics', () => ({ trackEvent: vi.fn() }));

const reply = (status, body) => ({
	ok: status >= 200 && status < 300,
	status,
	json: async () => body,
	clone() { return this; },
});

beforeEach(() => {
	trackEvent.mockClear();
});

// First lookup 404s (not tracked yet), then the sign-up POST answers with `signup`.
function stubFetch(signup) {
	global.fetch = vi.fn()
		.mockResolvedValueOnce(reply(404, {}))
		.mockResolvedValueOnce(signup);
}

test('a failed sign-up reports why: not found, Riot busy and the rest are told apart', async () => {
	for (const [status, error] of [[404, 'Not Found'], [503, 'Service Unavailable'], [429, 'Too Many Requests']]) {
		trackEvent.mockClear();
		stubFetch(reply(status, { error, message: 'nope' }));
		await expect(findOrRegisterPlayer('Faker', 'KR1', 'KR')).rejects.toThrow('nope');
		expect(trackEvent).toHaveBeenCalledWith('register_start', { region: 'KR' });
		expect(trackEvent).toHaveBeenCalledWith('register_fail', { region: 'KR', status, reason: error });
	}
});

test('a failure with no readable body still reports a reason', async () => {
	stubFetch({ ok: false, status: 500, json: async () => { throw new Error('not json'); } });
	await expect(findOrRegisterPlayer('Faker', 'KR1', 'KR')).rejects.toThrow();
	expect(trackEvent).toHaveBeenCalledWith('register_fail', { region: 'KR', status: 500, reason: 'unknown' });
});

test('a sign-up moved to the right server is fetched by puuid and reported', async () => {
	const player = { puuid: 'P1', region: 'LA2', status: 'starting' };
	global.fetch = vi.fn()
		.mockResolvedValueOnce(reply(404, {}))
		.mockResolvedValueOnce(reply(201, { puuid: 'P1', region: 'LA2', corrected_from: 'LA1' }))
		.mockResolvedValueOnce(reply(200, player));
	await expect(findOrRegisterPlayer('Faker', 'KR1', 'LA1')).resolves.toEqual(player);
	expect(global.fetch.mock.calls[2][0]).toMatch(/\/users\/P1$/);
	expect(trackEvent).toHaveBeenCalledWith('region_corrected', { region: 'LA1', to: 'LA2' });
});

test('an existing player on another server (409) is fetched by puuid too', async () => {
	const player = { puuid: 'P1', region: 'LA2', status: 'done' };
	global.fetch = vi.fn()
		.mockResolvedValueOnce(reply(404, {}))
		.mockResolvedValueOnce(reply(409, { user: player }))
		.mockResolvedValueOnce(reply(200, player));
	await expect(findOrRegisterPlayer('Faker', 'KR1', 'LA1')).resolves.toEqual(player);
	expect(global.fetch.mock.calls[2][0]).toMatch(/\/users\/P1$/);
});
