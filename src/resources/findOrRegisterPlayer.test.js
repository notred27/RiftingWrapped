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
