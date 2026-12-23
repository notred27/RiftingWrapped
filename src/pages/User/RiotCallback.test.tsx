import { render, screen } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import RiotCallback from './RiotCallback.tsx';
import { HOME_TEXT } from '../Home/homeText.ts';

beforeEach(() => sessionStorage.setItem('rw-riot-sign-in', JSON.stringify({ state: 's', lang: 'es' })));
afterEach(() => vi.restoreAllMocks());

const show = () => render(
	<HelmetProvider>
		<MemoryRouter initialEntries={['/auth/riot/callback?state=s&code=c']}><RiotCallback /></MemoryRouter>
	</HelmetProvider>
);

test('a dropped connection or unreadable answer shows the translated message', async () => {
	const fetch = vi.spyOn(globalThis, 'fetch');
	fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
	const { unmount } = show();
	expect(await screen.findByRole('alert')).toHaveTextContent(HOME_TEXT.es.riotSignInFailed);
	unmount();

	sessionStorage.setItem('rw-riot-sign-in', JSON.stringify({ state: 's', lang: 'es' }));
	fetch.mockResolvedValueOnce(new Response('<html>', { status: 502 }));
	show();
	expect(await screen.findByRole('alert')).toHaveTextContent(HOME_TEXT.es.riotSignInFailed);
});

test('the API\'s own explanation is shown', async () => {
	vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Not Found', message: 'No Riot ID yet.' }), { status: 404 }));
	show();
	expect(await screen.findByRole('alert')).toHaveTextContent('No Riot ID yet.');
});
