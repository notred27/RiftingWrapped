import './Leaderboards.css';

import { useEffect, useState, type FormEvent } from 'react';
import { Helmet } from 'react-helmet-async';
import { Breadcrumbs } from '../../components/common/JsonLd.tsx';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { trackEvent } from '../../resources/analytics.ts';
import { fetchCached } from '../../resources/fetchCached.ts';
import { isMyPlayer } from '../../resources/myPlayers.ts';
import { riotSignInEnabled } from '../../resources/riotSignIn.ts';
import { authFetch, clearSession, type Session } from '../../resources/session.ts';
import { useSession } from '../../resources/useSession.ts';
import RiotSignInButton from '../../components/common/RiotSignInButton.tsx';
import { WRAP_YEAR } from '../../resources/wrapYear.ts';
import type { ApiErrorBody, BoardStat, FriendBoard, LeaderboardRow, Leaderboards as LeaderboardData, Me, Period } from '../../types/api.ts';

const CACHE_MS = 10 * 60 * 1000;
export const BOARD_NAME_MAX = 40;     // as the API's BOARD_NAME_MAX

const PERIODS: { id: Period; label: string }[] = [
    { id: 'week', label: 'This week' },
    { id: 'year', label: `${WRAP_YEAR}` },
];

interface BoardConfig {
    id: BoardStat;
    title: string;
    value: (p: LeaderboardRow) => string;
    /** Ranked by a rate, so it needs a minimum number of games. */
    rate?: boolean;
}

const BOARDS: BoardConfig[] = [
    { id: 'games', title: 'Most games', value: (p) => p.games.toLocaleString() },
    { id: 'hours', title: 'Most hours played', value: (p) => `${p.hours.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} hrs` },
    { id: 'kills', title: 'Most kills', value: (p) => p.kills.toLocaleString() },
    { id: 'winRate', title: 'Best win rate', value: (p) => `${p.winRate}%`, rate: true },
    { id: 'kda', title: 'Best KDA', value: (p) => p.kda.toFixed(2), rate: true },
];

/** The week/year choice, kept in the URL. */
export function usePeriod(): [Period, (p: Period) => void] {
    const [params, setParams] = useSearchParams();
    const period = params.get('period') === 'week' ? 'week' : 'year';
    const setPeriod = (p: Period) => setParams(p === 'year' ? {} : { period: p }, { replace: true });
    return [period, setPeriod];
}

export function periodQuery(period: Period) {
    return period === 'year' ? `period=year&year=${WRAP_YEAR}` : 'period=week';
}

function useLeaderboards(period: Period) {
    const [state, setState] = useState<{ period: Period | null; data: LeaderboardData | null; error: unknown }>({ period: null, data: null, error: null });

    useEffect(() => {
        let cancelled = false;
        fetchCached<LeaderboardData>(
            `${import.meta.env.REACT_APP_API_ENDPOINT}/leaderboards?${periodQuery(period)}`,
            `leaderboards-${period}-${WRAP_YEAR}`,
            CACHE_MS
        ).then(
            (data) => { if (!cancelled) setState({ period, data, error: null }); },
            (error) => { if (!cancelled) setState({ period, data: null, error }); }
        );
        return () => { cancelled = true; };
    }, [period]);

    return state.period === period ? state : { data: null, error: null };
}

export function PeriodToggle({ period, onChange }: { period: Period; onChange: (period: Period) => void }) {
    return (
        <div className="lb-toggle" role="group" aria-label="Time period">
            {PERIODS.map((p) => (
                <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => {
                    if (p.id !== period) trackEvent('period_change', { period: p.id });
                    onChange(p.id);
                }}>
                    {p.label}
                </button>
            ))}
        </div>
    );
}

function Board({ board, players, period, minGames }: { board: BoardConfig; players: LeaderboardRow[]; period: Period; minGames: number }) {
    return (
        <section className="lb-board">
            <h2>{board.title}</h2>
            {board.rate && <p className="lb-board__note">At least {minGames} games</p>}
            {players.length === 0 ? (
                <p className="lb-board__empty">No one qualifies yet.</p>
            ) : (
                <ol className="lb-list">
                    {players.map((p, i) => (
                        <li key={p.puuid}>
                            <Link
                                className={`lb-row${isMyPlayer(p.puuid) ? ' lb-row--me' : ''}`}
                                to={period === 'week' ? `/player/${p.puuid}/week` : `/player/${p.puuid}?year=${WRAP_YEAR}`}
                                onClick={() => trackEvent('board_player_click', { board: board.id, period, rank: i + 1 })}
                            >
                                <span className="lb-rank">{i + 1}</span>
                                {p.icon
                                    ? <img className="lb-icon" src={p.icon} alt="" loading="lazy" />
                                    : <span className="lb-icon" aria-hidden="true" />}
                                <span className="lb-name">
                                    {p.displayName}<span className="lb-tag">#{p.tag}</span>
                                </span>
                                <span className="lb-value">{board.value(p)}</span>
                            </Link>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}

export function BoardGrid({ data, period }: { data: LeaderboardData; period: Period }) {
    return (
        <div className="lb-grid">
            {BOARDS.map((b) => (
                <Board key={b.id} board={b} players={data.boards[b.id] ?? []} period={period} minGames={data.minGames} />
            ))}
        </div>
    );
}

/** The signed-in player's friends boards. null while loading. */
function useMyBoards(session: Session | null) {
    const [state, setState] = useState<{ token: string | null; boards: Me['boards'] | null; error: string | null }>({ token: null, boards: null, error: null });
    const token = session?.token ?? null;

    useEffect(() => {
        if (!token) return undefined;
        let cancelled = false;
        authFetch('/me')
            .then(async (res) => {
                const body: Partial<Me & ApiErrorBody> | null = await res.json().catch(() => null);
                if (cancelled) return;
                if (res.ok && body?.boards) setState({ token, boards: body.boards, error: null });
                else setState({ token, boards: null, error: body?.message || "Couldn't load your boards." });
            })
            .catch(() => { if (!cancelled) setState({ token, boards: null, error: "Couldn't load your boards." }); });
        return () => { cancelled = true; };
    }, [token]);

    return state.token === token ? state : { boards: null, error: null };
}

function FriendsBoards() {
    const navigate = useNavigate();
    const session = useSession();
    const { boards, error: loadError } = useMyBoards(session);
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [name, setName] = useState('');

    async function createBoard(e: FormEvent) {
        e.preventDefault();
        setCreating(true);
        setError(null);
        try {
            const res = await authFetch('/boards', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(name.trim() ? { name: name.trim() } : {}),
            });
            const body: Partial<Pick<FriendBoard, 'id'> & ApiErrorBody> | null = await res.json().catch(() => null);
            if (!res.ok || !body?.id) throw new Error(body?.message || "Couldn't create a board. Please try again.");
            trackEvent('board_create', { with_player: true, named: Boolean(name.trim()) });
            navigate(`/leaderboards/${body.id}`);
        } catch (err) {
            setError((err as Error).message);
            setCreating(false);
        }
    }

    return (
        <section className="lb-friends">
            <div className="lb-friends__head">
                <div>
                    <h2>Friends boards</h2>
                    {session
                        ? <p>Signed in as <strong>{session.displayName}#{session.tag}</strong>. Boards you're on show up here. <button type="button" className="text-link lb-signout" onClick={clearSession}>Sign out</button></p>
                        : <p>Rank yourself against your friends. Sign in with Riot to create a board, and the boards you join show up here.</p>}
                </div>
                {!session && riotSignInEnabled && <RiotSignInButton placement="leaderboards" options={{ returnTo: '/leaderboards' }} />}
            </div>
            {session && (
                // Never navigates; keeps the typed name out of Analytics' form events.
                <form className="lb-create" action="/leaderboards" onSubmit={createBoard}>
                    <input
                        className="lb-create__name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        maxLength={BOARD_NAME_MAX}
                        placeholder="Board name (optional)"
                        aria-label="Board name (optional)"
                    />
                    <button type="submit" className="btn btn--primary btn--pill" disabled={creating}>
                        {creating ? 'Creating…' : 'Create a board'}
                    </button>
                </form>
            )}
            {(error || loadError) && <p className="lb-friends__error" role="alert">{error || loadError}</p>}
            {session && boards === null && !loadError && <p className="lb-friends__note">Loading your boards…</p>}
            {session && boards?.length === 0 && <p className="lb-friends__note">You're not on any boards yet. Create one, or open a friend's invite link.</p>}
            {boards && boards.length > 0 && (
                <ul className="lb-friends__list">
                    {boards.map((b) => (
                        <li key={b.id}>
                            <Link className="lb-friends__board" to={`/leaderboards/${b.id}`}>
                                <span className="lb-name">{b.name || (b.names.length ? b.names.join(', ') : 'No members yet')}</span>
                                <span className="lb-friends__count">{b.count} {b.count === 1 ? 'player' : 'players'}{b.owner ? ' · yours' : ''}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

export default function Leaderboards() {
    const [period, setPeriod] = usePeriod();
    const { data, error } = useLeaderboards(period);

    return (
        <>
            <Helmet defer={false}>
                <title>League of Legends Leaderboards | Rifting Wrapped</title>
                <meta name="description" content="The most active Rifting Wrapped players this week and this year: most games, hours played and kills, plus the best win rates and KDAs." />
                <link rel="canonical" href="https://www.riftingwrapped.com/leaderboards" />
            </Helmet>
            <Breadcrumbs name="Leaderboards" path="/leaderboards" />

            <div className="lb-page">
                <header className="lb-header">
                    <h1>Leaderboards</h1>
                    <p>The top Rifting Wrapped players, updated every 10 minutes.</p>
                </header>

                <FriendsBoards />

                <PeriodToggle period={period} onChange={setPeriod} />

                {Boolean(error) && <p className="lb-status">Couldn't load the leaderboards. Please try again in a moment.</p>}
                {!data && !error && <p className="lb-status">Loading leaderboards…</p>}
                {data && <BoardGrid data={data} period={period} />}
            </div>
        </>
    );
}
