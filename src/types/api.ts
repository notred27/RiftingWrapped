/**
 * What the Flask API (backend/flask/app.py) sends back. Nothing checks these
 * against the API, so change them in the same PR as the route they describe.
 *
 * Stats grouped over all of a player's matches come as a list of one row, or an
 * empty list when they have no matches: read them as `rows[0]` and handle undefined.
 */

/** Flask writes stored dates like "Sat, 30 May 2026 07:07:01 GMT". */
export type HttpDate = string;
/** "2026-12-14T00:00:00+00:00" */
export type IsoDate = string;

/** The body of any failed request. `code` and `retryAfter` only come with some sign-up errors. */
export interface ApiErrorBody {
    error: string;
    message: string;
    code?: 'no_riot_id' | 'wrong_region' | 'riot_busy';
    /** Seconds. */
    retryAfter?: number | null;
}

// ---- Players ----

export type PlayerStatus = 'starting' | 'counting' | 'pending' | 'done' | 'done_with_errors' | 'failed';

/** GET /users/{puuid} and /users/by-riot-id/... */
export interface Player {
    puuid: string;
    displayName: string;
    tag: string;
    region: string;
    status: PlayerStatus;
    level?: number | null;
    /** Image URL. Missing or null if Data Dragon was down at sign-up. */
    icon?: string | null;
    totalMatches?: number;
    processedMatches?: number;
    /** Set when only this many of their newest games were loaded. */
    matchCap?: number;
    savedForLater?: boolean;
    error?: string;
    created_at?: HttpDate;
    updated_at?: HttpDate;
    finished_at?: HttpDate;
    name_seen_at?: HttpDate;
}

/** A player as listed on boards. */
export type PlayerRef = Pick<Player, 'puuid' | 'displayName' | 'tag' | 'region' | 'icon'>;

/** GET /users/search */
export type PlayerSearchResult = Omit<PlayerRef, 'puuid'>;

/** GET /users/count */
export interface UserCount {
    count: number;
}

/** GET /users/spotlight, one card. */
export interface SpotlightCard {
    username: string;
    icon: string | null;
    hoursPlayed: string;
    champName: string;
    shareUrl: string;
}

/** GET /users/{puuid}/queue */
export type QueuePosition =
    | { inQueue: false }
    | {
        inQueue: true;
        /** 1 = being processed now, or next. */
        position: number;
        playersAhead: number;
        matchesAhead: number;
        remaining: number;
        queueLength: number;
        /** Null without enough recent processing to estimate from. */
        estimatedMinutes: number | null;
    };

/** POST /users/{puuid}/notify */
export type NotifyResponse = { ready: true } | { subscribed: true };

/** POST /users, 200 or 201. */
export interface RegisteredPlayer {
    puuid: string;
    region: string;
    /** The region that was picked, when the account turned out to be on another. */
    corrected_from: string | null;
    status: 'starting';
    matched_count: number;
    modified_count: number;
    upserted_id: string | null;
    message: string;
}

/** POST /users, 409: already tracked. */
export interface ExistingPlayerBody extends ApiErrorBody {
    user: Player;
}

/** POST /auth/riot: the sign-up response (200, 201 or 409) plus who signed in. */
export type RiotSignInResponse = (RegisteredPlayer | ExistingPlayerBody) & {
    puuid: string;
    displayName: string;
    tag: string;
    icon: string | null;
    /** Null if the API has no session secret set. */
    session: string | null;
};

// ---- Wrapped stats ----

/** Riot's position. "" for modes without one, such as ARAM. */
export type Position = 'TOP' | 'JUNGLE' | 'MIDDLE' | 'BOTTOM' | 'UTILITY' | '';

export interface MatchStats {
    /** Riot's champion ID ("MonkeyKing"), not the name people see. */
    champion: string;
    kills: number;
    deaths: number;
    assists: number;
    win: boolean;
    kda: number;
    position: Position;
    magicDamageTaken: number;
    physicalDamageTaken: number;
    trueDamageTaken: number;
    magicDamageDealt: number;
    physicalDamageDealt: number;
    trueDamageDealt: number;
    timeCCingOthers: number;
    cs: number;
    jungleCs: number;
    killingSprees: number;
    timeSpentDead: number;
    turretKills: number;
    towerTakedowns: number;
    inhibitors: number;
    gameEndedInSurrender: boolean;
    pings: Record<
        | 'allInPings' | 'assistMePings' | 'enemyMissingPings' | 'enemyVisionPings'
        | 'getBackPings' | 'needVisionPings' | 'onMyWayPings' | 'pushPings',
        number
    > & {
        /** No longer stored; only on games that kept it. */
        commandPings?: number;
    };
    epicMonsters: Record<'barons' | 'dragons' | 'riftHeralds' | 'voidGrubs' | 'atakhan', number>;
}

/** One game (backend/actions/match_doc.py). */
export interface Match {
    _id: string;
    puuid: string;
    matchId: string;
    queueId: number;
    matchInfo: {
        gameCreated: HttpDate;
        /** Seconds. */
        gameDuration: number;
    };
    stats: MatchStats;
}

export interface MonthlyGames {
    _id: { year: number; month: number };
    totalMatches: number;
    uniqueDays: number;
}

export interface ForfeitStats {
    _id: string;
    numGames: number;
    numSurrenders: number;
    numSurrendersWon: number;
    gamesEndingBefore16: number;
    /** Seconds. */
    totalSurrenderTime: number;
    /** Seconds. */
    totalNonSurrenderTime: number;
}

export interface DamageStats {
    _id: string;
    magicDamageTaken: number;
    physicalDamageTaken: number;
    trueDamageTaken: number;
    magicDamageDealt: number;
    physicalDamageDealt: number;
    trueDamageDealt: number;
    avgTaken: number;
    avgDealt: number;
    timeCC: number;
}

export interface ChampionCount {
    champion: string;
    count: number;
}

export interface CardPreview {
    /** Null when the player has no games. */
    champName: string | null;
    username: string;
    hoursPlayed: number;
    matchCap: number | null;
}

/** Times are in seconds. */
export interface TimeStats {
    totalPlaytime: number;
    totalRankedTime: number;
    totalSummonersRift: number;
    totalRoamTime: number;
    totalTimeDead: number;
    timeCCingOthers: number;
    barons: number;
    dragons: number;
}

export interface RoleStats {
    _id: Position;
    count: number;
    winsInRole: number;
}

export interface CsStats {
    bestCs: Match[];
    worstCs: Match[];
    stats: {
        _id: string;
        numGames: number;
        totalMinions: number;
        totalJungleMinions: number;
        lowCsGames: number;
    }[];
}

export type PingStats = Record<
    | 'All In' | 'Assist Me' | 'Command Ping' | 'Enemy Missing' | 'Enemy Vision'
    | 'Get Back' | 'Need Vision' | 'On My Way' | 'Push',
    number
>;

export interface ObjectiveStats {
    _id: string;
    numGames: number;
    barons: number;
    dragons: number;
    riftHeralds: number;
    voidGrubs: number;
    atakhans: number;
    towers: number;
    inhibitors: number;
}

/** Counts per cell of a `grid` x `grid` map. Key = row * grid + col; empty cells are left out. */
export interface MapEvents {
    grid: number;
    kills: Record<string, number>;
    deaths: Record<string, number>;
}

export interface CombatTotals {
    _id: string;
    numGames: number;
    totalKills: number;
    totalDeaths: number;
    /** Seconds. */
    totalTimeDead: number;
    totalKillingSprees: number;
    totalTowerTakedowns: number;
    /** Wins (a count, not a rate) in games with a KDA of at least 1. */
    positiveWR: number;
    /** Wins (a count, not a rate) in games with a KDA below 1. */
    negativeWR: number;
    totalPositiveGames: number;
    totalNegativeGames: number;
}

/** Sent as {} when there's no game: check `matchId` to tell. */
type NoMatch = { [K in keyof Match]?: undefined };

export interface KdaExtremes {
    bestKDA: Match | NoMatch;
    worstKDA: Match | NoMatch;
}

/** The stats behind a Wrapped, by their key in /summary. Each also has its own route. */
export interface SummaryStats {
    date: MonthlyGames[];
    forfeit: ForfeitStats[];
    damage: DamageStats[];
    /** Most played first. */
    champ: ChampionCount[];
    cardPreview: CardPreview;
    timeBreakdownStats: TimeStats[];
    role: RoleStats[];
    cs: CsStats;
    pings: PingStats[];
    objectives: ObjectiveStats[];
    mapEvents: MapEvents;
    highestKillGames: Match[];
    highestDeathGames: Match[];
    combatTotals: CombatTotals[];
    /** Index = kills in a game, value = how many games. */
    killFreq: number[];
    /** Index = deaths in a game, value = how many games. */
    deathFreq: number[];
    kda: KdaExtremes;
}

/** Sent in place of a stat that failed, or that the player has no data for. */
export interface SummaryPartError {
    __error__: { status: number; message: string };
}

/** GET /summary/{puuid} */
export type PlayerSummary = { [K in keyof SummaryStats]: SummaryStats[K] | SummaryPartError };

// ---- Weekly recap ----

export interface WeekTotals {
    games: number;
    wins: number;
    seconds: number;
    kills: number;
    deaths: number;
    assists: number;
    kda: number;
}

export interface WeekGame {
    champion: string;
    win: boolean;
    kills: number;
    deaths: number;
    assists: number;
    kda: number;
    /** Seconds. */
    duration: number;
    date: IsoDate;
}

export interface WeekDetails {
    topChamps: { champion: string; games: number; wins: number }[];
    uniqueChamps: number;
    /** Games per day, Monday first. */
    days: number[];
    deathlessGames: number;
    longestWinStreak: number;
    longestGameSeconds: number;
    bestGame: WeekGame | null;
    mostKillsGame: WeekGame | null;
}

/** GET /weekly/{puuid} */
export interface WeeklyRecap {
    weekStart: IsoDate;
    weekEnd: IsoDate;
    weeksAgo: number;
    isCurrentWeek: boolean;
    year: number;
    thisWeek: WeekTotals & WeekDetails;
    lastWeek: WeekTotals;
    yearToDate: { games: number; wins: number; seconds: number };
    weeklyStreak: number;
    activeWeeks: number;
    bestWeekGames: number;
    /** Hours the year is on course for. Null for past weeks. */
    paceHours: number | null;
}

// ---- Leaderboards and friends boards ----

export type Period = 'week' | 'year';
export type BoardStat = 'games' | 'hours' | 'kills' | 'winRate' | 'kda';

export interface LeaderboardRow extends PlayerRef {
    games: number;
    wins: number;
    hours: number;
    kills: number;
    /** Percent, 0 to 100. */
    winRate: number;
    kda: number;
}

/** GET /leaderboards */
export interface Leaderboards {
    period: Period;
    start: IsoDate;
    end: IsoDate;
    /** Games needed to be ranked by win rate or KDA. */
    minGames: number;
    updatedAt: IsoDate;
    boards: Record<BoardStat, LeaderboardRow[]>;
}

/** GET /boards/{id} */
export interface FriendBoard extends Leaderboards {
    id: string;
    name: string | null;
    /** The owner's puuid. Null for boards made before sign-in existed. */
    owner: string | null;
    maxMembers: number;
    members: PlayerRef[];
}

/** GET /me */
export interface Me {
    player: PlayerRef & Pick<Player, 'status'>;
    boards: {
        id: string;
        name: string | null;
        /** Whether the signed-in player owns it. */
        owner: boolean;
        count: number;
        /** The first few members. */
        names: string[];
    }[];
}
