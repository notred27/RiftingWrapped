import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, test, vi } from 'vitest';

import TableEntry from './TableEntry.tsx';
import type { Match } from '../../types/api.ts';

vi.mock('../../resources/UserResourceContext.tsx', () => ({
	useStatsResources: () => ({
		user: { read: () => ({ displayName: 'Faker', tag: 'KR1' }) },
		lolVersion: { read: () => ['16.1.1'] },
	}),
}));

const match = (queueId: number, matchId: string) => ({
	matchId,
	queueId,
	matchInfo: { gameCreated: 'Sat, 30 May 2026 07:07:01 GMT', gameDuration: 1800 },
	stats: { champion: 'Ahri', kills: 1, deaths: 2, assists: 3, kda: 2 },
}) as Match;
const row = (m: Match) => <MemoryRouter><TableEntry match={m} /></MemoryRouter>;

test('a different game with the same champion and score is redrawn', () => {
	const { rerender } = render(row(match(420, 'KR_1')));
	expect(screen.getByText('Ranked Solo')).toBeInTheDocument();
	rerender(row(match(490, 'KR_2')));
	expect(screen.getByText('Quickplay')).toBeInTheDocument();
});

test('Enter and Space open the match, once per press', () => {
	const open = vi.spyOn(window, 'open').mockReturnValue(null);
	render(row(match(420, 'KR_1')));
	const button = screen.getByRole('button');
	fireEvent.keyDown(button, { key: 'Enter' });
	fireEvent.keyDown(button, { key: ' ' });
	fireEvent.keyDown(button, { key: 'Enter', repeat: true });
	fireEvent.keyDown(button, { key: 'Tab' });
	expect(open).toHaveBeenCalledTimes(2);
	expect(open.mock.calls[0]?.[0]).toBe('https://mobalytics.gg/lol/match/kr/Faker-KR1/1');
	open.mockRestore();
});
