import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

import { trackReturnVisit } from './analytics.ts';
import { recordEmailReturn } from './emailReturn.ts';

// Player IDs and board codes are replaced with a placeholder so GA groups all
// player pages together instead of creating one row per player (and never
// receives the IDs). public/gtag-init.js does the same before the app loads.
const DYNAMIC_ROUTES = [
	{ prefix: '/addPlayer/', group: 'Add Player', path: '/addPlayer/:puuid' },
	{ prefix: '/player/', group: 'Player Profile', path: '/player/:puuid' },
	{ prefix: '/leaderboards/', group: 'Friends Board', path: '/leaderboards/:boardId' },
	{ prefix: '/b/', group: 'Board Invite', path: '/b/:boardId' },
];

const STATIC_GROUPS: Record<string, string> = {
	'/': 'Home',
	'/leaderboards': 'Leaderboards',
	'/stats': 'League Stats',
	'/champions': 'Champion Stats',
	'/faq': 'FAQ',
	'/how-it-works': 'How It Works',
	'/about': 'About',
	'/terms': 'Legal',
	'/privacy': 'Legal',
};

export function classify(pathname: string): { group: string; path: string } {
	const shared = pathname.match(/^\/s\/([^/]+)\/./);
	if (shared) return { group: 'Share Link', path: `/s/${shared[1]}/:puuid` };
	// Must run before the generic /player/ prefix, which would swallow it.
	if (pathname.startsWith('/player/') && pathname.endsWith('/week')) {
		return { group: 'Weekly Recap', path: '/player/:puuid/week' };
	}
	const match = DYNAMIC_ROUTES.find((r) => pathname.startsWith(r.prefix));
	if (match) return { group: match.group, path: match.path };
	return { group: STATIC_GROUPS[pathname] ?? 'Other', path: pathname };
}

function pageParams(pathname: string, search: string) {
	const { group, path } = classify(pathname);
	return {
		page_location: `${window.location.origin}${path}${search}`,
		page_title: group,
		content_group: group,
	};
}

export function usePageTracking() {
	const { pathname, search } = useLocation();

	useEffect(() => { trackReturnVisit(); }, []);
	useEffect(() => { recordEmailReturn(pathname, search); }, [pathname, search]);

	// What every event reports as its page, not just page views. A layout effect,
	// so it's in place before the new page's own effects send anything.
	useLayoutEffect(() => {
		if (typeof window.gtag !== 'function') return;
		window.gtag('set', pageParams(pathname, search));
	}, [pathname, search]);

	useEffect(() => {
		if (typeof window.gtag !== 'function') return;
		window.gtag('event', 'page_view', pageParams(pathname, search));
	}, [pathname, search]);
}
