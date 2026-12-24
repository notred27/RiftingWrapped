import { fireEvent, render, screen } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { expect, test } from 'vitest';

import LeagueStats from './LeagueStats.tsx';

test('the role buttons switch the champion chart', () => {
    render(<HelmetProvider><MemoryRouter><LeagueStats /></MemoryRouter></HelmetProvider>);
    const chart = (role: string) => screen.getByText(`Share of games played on each champion, ${role}`);

    expect(chart('all roles')).toBeVisible();
    expect(chart('Jungle')).not.toBeVisible();
    fireEvent.click(screen.getAllByRole('button', { name: 'Jungle' })[0]!);
    expect(chart('Jungle')).toBeVisible();
    expect(chart('all roles')).not.toBeVisible();
});
