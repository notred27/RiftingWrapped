// API replies for scripts/smoke.mjs. Every player is made up: never paste real ones here.
// Typed against src/types/api.ts, so `npm run typecheck` fails when a reply's shape changes.
import type {
    FriendBoard, LeaderboardRow, Leaderboards, Match, Me, Period, Player, PlayerSearchResult, PlayerSummary,
    QueuePosition, RegisteredPlayer, SpotlightCard, UserCount, WeekGame, WeeklyRecap,
} from '../src/types/api.ts';

const icon = 'https://ddragon.leagueoflegends.com/cdn/16.24.1/img/profileicon/29.png';
const gameCreated = 'Sat, 30 May 2026 07:07:01 GMT';

export const ready: Player = {
    puuid: 'demo-ready', displayName: 'Demo Player', tag: 'TEST', region: 'NA1', status: 'done',
    level: 321, icon, totalMatches: 240, processedMatches: 240,
};
export const waiting: Player = {
    ...ready, puuid: 'demo-waiting', displayName: 'New Player', status: 'pending', processedMatches: 0, matchCap: 100,
};

const match: Match = {
    _id: 'demo-match', puuid: ready.puuid, matchId: 'NA1_1', queueId: 420,
    matchInfo: { gameCreated, gameDuration: 1905 },
    stats: {
        champion: 'MonkeyKing', kills: 14, deaths: 3, assists: 9, win: true, kda: 7.67, position: 'JUNGLE',
        magicDamageTaken: 9000, physicalDamageTaken: 18000, trueDamageTaken: 1200,
        magicDamageDealt: 4000, physicalDamageDealt: 26000, trueDamageDealt: 900,
        timeCCingOthers: 31, cs: 48, jungleCs: 162, killingSprees: 3, timeSpentDead: 74, turretKills: 2,
        towerTakedowns: 5, inhibitors: 1, gameEndedInSurrender: false,
        pings: {
            allInPings: 1, assistMePings: 4, enemyMissingPings: 9, enemyVisionPings: 2,
            getBackPings: 3, needVisionPings: 1, onMyWayPings: 12, pushPings: 0,
        },
        epicMonsters: { barons: 1, dragons: 3, riftHeralds: 1, voidGrubs: 3, atakhan: 1 },
    },
};
const matches = [1, 2, 3, 4, 5].map((n): Match => ({ ...match, _id: `demo-match-${n}`, matchId: `NA1_${n}` }));

const summary: PlayerSummary = {
    date: [1, 2, 3, 5, 8, 11].map((month) => ({ _id: { year: 2026, month }, totalMatches: month * 8, uniqueDays: month + 6 })),
    forfeit: [{
        _id: ready.puuid, numGames: 240, numSurrenders: 62, numSurrendersWon: 35, gamesEndingBefore16: 11,
        totalSurrenderTime: 86000, totalNonSurrenderTime: 340000,
    }],
    damage: [{
        _id: ready.puuid, magicDamageTaken: 2100000, physicalDamageTaken: 4300000, trueDamageTaken: 290000,
        magicDamageDealt: 1100000, physicalDamageDealt: 5200000, trueDamageDealt: 210000,
        avgTaken: 27875, avgDealt: 27125, timeCC: 6100,
    }],
    champ: ['MonkeyKing', 'LeeSin', 'Vi', 'JarvanIV', 'Ahri', 'Lux'].map((champion, i) => ({ champion, count: 90 - i * 14 })),
    cardPreview: { champName: 'MonkeyKing', username: 'Demo Player#TEST', hoursPlayed: 118, matchCap: null },
    timeBreakdownStats: [{
        totalPlaytime: 426000, totalRankedTime: 300000, totalSummonersRift: 390000, totalRoamTime: 52000,
        totalTimeDead: 31000, timeCCingOthers: 6100, barons: 71, dragons: 240,
    }],
    role: [
        { _id: 'JUNGLE', count: 150, winsInRole: 81 }, { _id: 'MIDDLE', count: 50, winsInRole: 24 },
        { _id: 'TOP', count: 20, winsInRole: 9 }, { _id: 'BOTTOM', count: 12, winsInRole: 6 },
        { _id: 'UTILITY', count: 8, winsInRole: 5 },
    ],
    cs: {
        bestCs: matches, worstCs: matches,
        stats: [{ _id: ready.puuid, numGames: 240, totalMinions: 12000, totalJungleMinions: 31000, lowCsGames: 14 }],
    },
    pings: [{
        'All In': 120, 'Assist Me': 410, 'Enemy Missing': 1900, 'Enemy Vision': 230,
        'Get Back': 340, 'Need Vision': 90, 'On My Way': 1600, Push: 40, 'Command Ping': 0,
    }],
    objectives: [{
        _id: ready.puuid, numGames: 240, barons: 71, dragons: 240, riftHeralds: 88, voidGrubs: 310,
        atakhans: 54, towers: 402, inhibitors: 97,
    }],
    mapEvents: { grid: 64, kills: { 1200: 4, 2080: 9, 2500: 2 }, deaths: { 900: 3, 2081: 7, 3100: 1 } },
    highestKillGames: matches,
    highestDeathGames: matches,
    combatTotals: [{
        _id: ready.puuid, numGames: 240, totalKills: 1720, totalDeaths: 1210, totalTimeDead: 31000,
        totalKillingSprees: 380, totalTowerTakedowns: 402, positiveWR: 118, negativeWR: 7,
        totalPositiveGames: 196, totalNegativeGames: 44,
    }],
    killFreq: [6, 10, 18, 24, 31, 36, 30, 25, 19, 14, 10, 8, 5, 3, 1],
    deathFreq: [8, 15, 28, 38, 41, 37, 29, 20, 13, 7, 4],
    kda: { bestKDA: match, worstKDA: match },
};

// The API answers 200 for unknown players too, with an error in place of each stat.
const noSummary = Object.fromEntries(Object.keys(summary).map((stat) => [stat, { __error__: { status: 404, message: 'Not found' } }]));

const weekGame: WeekGame = {
    champion: 'MonkeyKing', win: true, kills: 14, deaths: 3, assists: 9, kda: 7.67, duration: 1905,
    date: '2026-12-22T20:00:00+00:00',
};
const weekly: WeeklyRecap = {
    weekStart: '2026-12-21T00:00:00+00:00', weekEnd: '2026-12-28T00:00:00+00:00', weeksAgo: 0, isCurrentWeek: true, year: 2026,
    thisWeek: {
        games: 12, wins: 7, seconds: 21600, kills: 88, deaths: 61, assists: 97, kda: 3.03,
        topChamps: [{ champion: 'MonkeyKing', games: 6, wins: 4 }, { champion: 'Vi', games: 4, wins: 2 }, { champion: 'Ahri', games: 2, wins: 1 }],
        uniqueChamps: 3, days: [3, 0, 4, 2, 0, 3, 0], deathlessGames: 1, longestWinStreak: 4, longestGameSeconds: 2710,
        bestGame: weekGame, mostKillsGame: weekGame,
    },
    lastWeek: { games: 9, wins: 4, seconds: 16100, kills: 60, deaths: 52, assists: 71, kda: 2.52 },
    yearToDate: { games: 240, wins: 125, seconds: 426000 },
    weeklyStreak: 5, activeWeeks: 39, bestWeekGames: 21, paceHours: 121,
};

const row = (n: number): LeaderboardRow => ({
    // The longest name Riot allows, to catch rows that overflow.
    puuid: `demo-row-${n}`, displayName: n === 1 ? 'WWWWWWWWWWWWWWWW' : `Demo Player ${n}`, tag: `TEST${n}`, region: 'EUW1', icon,
    games: 60 - n, wins: 34 - n, hours: 31.5 - n, kills: 480 - n * 9, winRate: 58.4 - n, kda: 4.21 - n / 10,
});
const rows = Array.from({ length: 10 }, (_, i) => row(i + 1));
const leaderboards = (period: Period): Leaderboards => ({
    period, start: '2026-12-21T00:00:00+00:00', end: '2026-12-28T00:00:00+00:00', minGames: 5,
    updatedAt: '2026-12-24T12:00:00+00:00',
    boards: { games: rows, hours: rows, kills: rows, winRate: rows, kda: rows },
});
const board = (period: Period): FriendBoard => ({
    ...leaderboards(period), id: 'demo-board', name: 'Demo board', owner: ready.puuid, maxMembers: 20,
    members: [ready, ...rows.slice(0, 3)],
});

const spotlight = ['Ahri', 'Lux', 'Vi', 'LeeSin'].map((champName, i): SpotlightCard => ({
    username: `Demo Player ${i}#TEST`, icon, hoursPlayed: '118', champName, shareUrl: `/player/${ready.puuid}`,
}));
const search: PlayerSearchResult[] = [{ displayName: ready.displayName, tag: ready.tag, region: ready.region, icon }];
const queue: QueuePosition = {
    inQueue: true, position: 3, playersAhead: 2, matchesAhead: 180, remaining: 240, queueLength: 9, estimatedMinutes: 25,
};
const registered: RegisteredPlayer = {
    puuid: waiting.puuid, region: 'NA1', corrected_from: null, status: 'starting',
    matched_count: 0, modified_count: 0, upserted_id: 'demo', message: 'ok',
};
const me: Me = { player: ready, boards: [{ id: 'demo-board', name: 'Demo board', owner: true, count: 4, names: ['Demo Player'] }] };

const REPLIES: [route: RegExp, reply: (url: URL) => unknown][] = [
    [/^GET \/users\/count$/, (): UserCount => ({ count: 46000 })],
    [/^GET \/users\/spotlight$/, () => spotlight],
    [/^GET \/users\/search$/, () => search],
    [/^GET \/users\/by-riot-id\/Demo%20Player\//, () => ready],
    [/^POST \/users$/, () => registered],
    [/^GET \/users\/demo-ready$/, () => ready],
    [/^GET \/users\/demo-waiting$/, () => waiting],
    [/^GET \/users\/demo-waiting\/queue$/, () => queue],
    [/^GET \/get_card_preview\/demo-ready$/, () => summary.cardPreview],
    [/^GET \/summary\/demo-ready$/, () => summary],
    [/^GET \/summary\/demo-(missing|waiting)$/, () => noSummary],
    [/^GET \/weekly\/demo-ready$/, () => weekly],
    [/^GET \/leaderboards$/, (url) => leaderboards(url.searchParams.get('period') as Period)],
    [/^GET \/boards\/demo-board$/, (url) => board(url.searchParams.get('period') as Period)],
    [/^GET \/me$/, () => me],
];
/** What the API answers with a 404. Anything in neither list fails the test. */
const MISSING = /^GET \/(users\/by-riot-id\/New%20Player\/|users\/demo-missing$|get_card_preview\/demo-|boards\/demo-missing$)/;

export function apiReply(method: string, url: URL): { status: number; body: unknown } | null {
    const route = `${method} ${url.pathname}`;
    const found = REPLIES.find(([pattern]) => pattern.test(route));
    if (found) return { status: 200, body: found[1](url) };
    return MISSING.test(route) ? { status: 404, body: { error: 'Not Found', message: 'Not found' } } : null;
}
