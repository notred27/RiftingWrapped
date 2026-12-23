import { expect, test } from 'vitest';

import type { PingStats } from '../../types/api.ts';
import { calcPings } from './PingSlide.tsx';

const NONE: PingStats = {
    'All In': 0, 'Assist Me': 0, 'Command Ping': 0, 'Enemy Missing': 0, 'Enemy Vision': 0,
    'Get Back': 0, 'Need Vision': 0, 'On My Way': 0, Push: 0,
};

test('the favourite ping is the most used, and the first one on a tie', () => {
    expect(calcPings({ ...NONE, 'All In': 1, Push: 3 }).topPing).toEqual(['Push', 3]);
    expect(calcPings({ ...NONE, 'All In': 4, 'Assist Me': 4 }).topPing).toEqual(['All In', 4]);
});

test('command pings are left out', () => {
    expect(calcPings({ ...NONE, 'Command Ping': 9, Push: 2 })).toMatchObject({ total: 2, topPing: ['Push', 2] });
});

test('no pings means no favourite', () => {
    expect(calcPings(NONE).topPing).toBeUndefined();
    expect(calcPings(undefined).topPing).toBeUndefined();
});
