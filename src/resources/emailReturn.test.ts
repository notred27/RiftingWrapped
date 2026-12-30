import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { recordEmailReturn } from './emailReturn.ts';

const fetchMock = vi.fn(() => Promise.reject(new Error('offline')));

beforeEach(() => { vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.unstubAllGlobals(); fetchMock.mockClear(); });

test('both links in the ready email are counted', () => {
	recordEmailReturn('/player/P1', '?year=2026&utm_source=ready_email');
	recordEmailReturn('/player/P1/week', '?utm_source=ready_email&utm_content=week');
	expect(fetchMock).toHaveBeenCalledTimes(2);
	for (const [url, init] of fetchMock.mock.calls as unknown as [string, RequestInit][]) {
		expect(url).toMatch(/\/users\/P1\/email-return$/);
		expect(init.method).toBe('POST');
	}
});

test('other visits are not', () => {
	recordEmailReturn('/player/P1', '?from=share');
	recordEmailReturn('/faq', '?utm_source=ready_email');
	expect(fetchMock).not.toHaveBeenCalled();
});
