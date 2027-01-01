import { fireEvent, render, screen, within } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { expect, test } from 'vitest';

import ChampionStats from './ChampionStats.tsx';
import stats from './championStats.json';

test('headings sort the table, a second press reverses it, and roles narrow it', () => {
    render(<HelmetProvider><MemoryRouter><ChampionStats /></MemoryRouter></HelmetProvider>);
    const table = screen.getByRole('table', { name: /Press a heading/ });
    const names = () => within(table).getAllByRole('rowheader').map((th) => th.textContent);
    const press = (name: string) => fireEvent.click(within(table).getByRole('button', { name }));

    expect(names()[0]).toBe(stats.champions.All[0]!.name);

    press('Win rate');
    expect(names()[0]).toBe('Briar');
    expect(within(table).getByRole('columnheader', { name: 'Win rate' })).toHaveAttribute('aria-sort', 'descending');
    press('Win rate');
    expect(names()[0]).toBe('Nidalee');

    press('Champion');
    expect(names()[0]).toBe('Aatrox');

    fireEvent.click(screen.getByRole('button', { name: 'Support' }));
    expect(names()).toHaveLength(stats.champions.Support.length);
});
