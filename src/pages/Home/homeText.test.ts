import { expect, test } from 'vitest';

import { STAT_TEXT } from '../../resources/statText.tsx';
import type { Lang } from '../../resources/locales.tsx';
import stats from '../Stats/leagueStats.json';
import { champName } from './homeText.ts';
import { SHOWN } from './TopChampions.tsx';

test('the home chart names every champion as the rest of the site does', () => {
    for (const lang of Object.keys(STAT_TEXT) as Lang[]) {
        for (const c of stats.champions.All.slice(0, SHOWN)) expect(champName(lang, c)).toBe(STAT_TEXT[lang].champ(c.id));
    }
});
