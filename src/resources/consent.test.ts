import { beforeEach, expect, test, vi } from 'vitest';

import { analyticsAllowed, likelyEU, setConsent, storedConsent } from './consent.ts';
import { trackReturnVisit } from './analytics.ts';

const DAY = 86400000;

beforeEach(() => {
	localStorage.clear();
	window.gtag = vi.fn();
});

test('EU time zones are recognised, others are not', () => {
	expect(likelyEU('Europe/Berlin')).toBe(true);
	expect(likelyEU('Atlantic/Canary')).toBe(true);
	expect(likelyEU('America/New_York')).toBe(false);
	expect(likelyEU('UTC')).toBe(false);
});

test('a choice is stored, sent to gtag, and decides whether analytics runs', () => {
	expect(storedConsent()).toBe(null);
	setConsent('denied');
	expect(storedConsent()).toBe('denied');
	expect(window.gtag).toHaveBeenCalledWith('consent', 'update', { analytics_storage: 'denied' });
	expect(analyticsAllowed()).toBe(false);
	setConsent('granted');
	expect(analyticsAllowed()).toBe(true);
});

test('declining stops return-visit tracking and clears its history', () => {
	trackReturnVisit(0);    // only runs when allowed; the test zone may be in the EU
	setConsent('denied');
	expect(localStorage.getItem('rw-last-seen')).toBe(null);
	trackReturnVisit(3 * DAY);
	expect(localStorage.getItem('rw-last-seen')).toBe(null);
	expect(window.gtag).not.toHaveBeenCalledWith('event', 'return_visit', expect.anything());
});
