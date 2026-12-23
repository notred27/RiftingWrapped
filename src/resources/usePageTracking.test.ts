import { createElement, useEffect } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';

import gtagInit from '../../public/gtag-init.js?raw';
import { classify, usePageTracking } from './usePageTracking.ts';

const ID = 'AbC-123_secretPlayerId';
const PATHS = {
	[`/player/${ID}`]: '/player/:puuid',
	[`/player/${ID}/week`]: '/player/:puuid/week',
	[`/addPlayer/${ID}`]: '/addPlayer/:puuid',
	[`/leaderboards/${ID}`]: '/leaderboards/:boardId',
	[`/s/2026/${ID}`]: '/s/2026/:puuid',
	[`/b/${ID}`]: '/b/:boardId',
	'/leaderboards': '/leaderboards',
	'/faq': '/faq',
};

afterEach(() => { delete window.gtag; });

test('no route reports a player ID or board code', () => {
	for (const [path, safe] of Object.entries(PATHS)) expect(classify(path).path).toBe(safe);
});

test('the script that runs before the app strips addresses the same way', () => {
	const rwSafeUrl = new Function(`${gtagInit}; return rwSafeUrl;`)();
	for (const [path, safe] of Object.entries(PATHS)) {
		expect(rwSafeUrl(`https://www.riftingwrapped.com${path}?year=2026`)).toBe(`https://www.riftingwrapped.com${safe}?year=2026`);
	}
	Reflect.deleteProperty(window, 'dataLayer');
});

test('events a page sends on arrival already carry its safe address', () => {
	const gtag = vi.fn();
	window.gtag = gtag;
	function Page() {
		useEffect(() => { gtag('event', 'arrived'); }, []);
		return null;
	}
	function App() {
		usePageTracking();
		return createElement(Routes, null, createElement(Route, { path: '/player/:puuid', element: createElement(Page) }));
	}
	render(createElement(MemoryRouter, { initialEntries: [`/player/${ID}`] }, createElement(App)));

	const calls = gtag.mock.calls;
	const set = calls.findIndex(([command]) => command === 'set');
	const arrived = calls.findIndex(([, name]) => name === 'arrived');
	expect(set).toBeGreaterThanOrEqual(0);
	expect(set).toBeLessThan(arrived);
	expect(calls[set]?.[1].page_title).toBe('Player Profile');
	expect(JSON.stringify(calls)).not.toContain(ID);
});
