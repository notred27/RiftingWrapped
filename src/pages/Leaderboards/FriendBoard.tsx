import Button from '../../components/ui/Button.tsx';
import './Leaderboards.css';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import RiotSignInButton from '../../components/common/RiotSignInButton.tsx';
import { trackEvent } from '../../resources/analytics.ts';
import { riotSignInEnabled } from '../../resources/riotSignIn.ts';
import { authFetch, type Session } from '../../resources/session.ts';
import { useSession } from '../../resources/useSession.ts';
import { BOARD_NAME_MAX, BoardGrid, PeriodToggle, periodQuery, usePeriod } from './Leaderboards.tsx';
import type { ApiErrorBody, FriendBoard as FriendBoardData, Period } from '../../types/api.ts';

const API = import.meta.env.REACT_APP_API_ENDPOINT;

function useBoard(id: string, period: Period, version: number) {
    const [state, setState] = useState<{ key: string | null; board: FriendBoardData | null; status: number | null }>({ key: null, board: null, status: null });
    const key = `${id}|${period}|${version}`;

    useEffect(() => {
        let cancelled = false;
        // Not cached: a join should show up on the next load.
        fetch(`${API}/boards/${encodeURIComponent(id)}?${periodQuery(period)}`)
            .then(async (res) => {
                const board = res.ok ? await res.json() : null;
                if (!cancelled) setState({ key, board, status: res.status });
            })
            .catch(() => { if (!cancelled) setState({ key, board: null, status: 0 }); });
        return () => { cancelled = true; };
    }, [key, id, period]);

    return state.key === key ? state : { board: null, status: null };
}

function InviteLink({ id }: { id: string }) {
    const url = `${window.location.origin}/b/${id}`;     // link-preview page, then redirects with ?ref=invite
    const [copied, setCopied] = useState(false);

    async function copy() {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            trackEvent('board_invite_copy');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            window.prompt('Copy this invite link:', url);      // clipboard blocked (e.g. insecure context)
        }
    }

    return (
        <div className="bd-invite">
            <span className="bd-invite__url">{url}</span>
            <Button variant="secondary" pill onClick={copy}>
                {copied ? 'Copied!' : 'Copy invite link'}
            </Button>
        </div>
    );
}

/** Join as the signed-in player, or sign in with Riot first (and come back here). */
function JoinBoard({ id, session, fromInvite, onChange }: { id: string; session: Session | null; fromInvite: boolean; onChange: () => void }) {
    const [message, setMessage] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    async function join() {
        setBusy(true);
        setMessage(null);
        try {
            const res = await authFetch(`/boards/${encodeURIComponent(id)}/join`, { method: 'POST' });
            const body: Partial<ApiErrorBody> | null = await res.json().catch(() => null);
            if (!res.ok) throw new Error(body?.message || "Couldn't join this board. Please try again.");
            trackEvent('board_join', { from_invite: fromInvite });
            onChange();
        } catch (err) {
            setMessage((err as Error).message || 'Unexpected error. Please try again later.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="bd-join">
            <h2>Join this board</h2>
            {session ? (
                <div className="bd-join__row">
                    <Button variant="primary" pill onClick={join} disabled={busy}>
                        {busy ? 'Joining…' : `Join as ${session.displayName}#${session.tag}`}
                    </Button>
                </div>
            ) : (
                <>
                    <p className="bd-join__message">Sign in with Riot to join. The board then shows up on your leaderboards page.</p>
                    {riotSignInEnabled && (
                        <div className="bd-join__row">
                            <RiotSignInButton placement="board" options={{ returnTo: `/leaderboards/${id}${fromInvite ? '?ref=invite' : ''}` }} />
                        </div>
                    )}
                </>
            )}
            {message && <p className="bd-join__message" role="status">{message}</p>}
        </div>
    );
}

/** The board's name, with an inline rename form for its owner. Names are checked by the API. */
function BoardName({ board, isOwner, onChange }: { board: FriendBoardData; isOwner: boolean; onChange: () => void }) {
    const [editing, setEditing] = useState(false);
    const [value, setValue] = useState('');
    const [message, setMessage] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    async function save(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setMessage(null);
        try {
            const res = await authFetch(`/boards/${encodeURIComponent(board.id)}/name`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: value }),
            });
            const body: Partial<Pick<FriendBoardData, 'name'> & ApiErrorBody> | null = await res.json().catch(() => null);
            if (!res.ok) throw new Error(body?.message || "Couldn't rename this board. Please try again.");
            trackEvent('board_rename', { named: Boolean(body?.name) });
            setEditing(false);
            onChange();
        } catch (err) {
            setMessage((err as Error).message);
        } finally {
            setBusy(false);
        }
    }

    if (editing) {
        return (
            // Never navigates; the action keeps the typed name out of Analytics' form events.
            <form className="bd-rename" action="/leaderboards" onSubmit={save}>
                <input
                    type="text"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    maxLength={BOARD_NAME_MAX}
                    placeholder="Board name (leave blank for none)"
                    aria-label="Board name"
                    // oxlint-disable-next-line jsx-a11y/no-autofocus -- it opens from the Rename button, so focus belongs here
                    autoFocus
                />
                <Button type="submit" variant="primary" pill disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
                <Button variant="ghost" pill onClick={() => { setEditing(false); setMessage(null); }}>Cancel</Button>
                {message && <p className="bd-join__message" role="alert">{message}</p>}
            </form>
        );
    }

    return (
        <h1>
            {board.name || 'Friends board'}
            {isOwner && (
                <Button variant="bare" className="text-link lb-signout bd-rename__open" onClick={() => { setValue(board.name || ''); setEditing(true); }}>
                    {board.name ? 'Rename' : 'Name this board'}
                </Button>
            )}
        </h1>
    );
}

function LeaveBoard({ id, onChange }: { id: string; onChange: () => void }) {
    const [busy, setBusy] = useState(false);
    async function leave() {
        if (!window.confirm('Leave this board? You can rejoin with the invite link.')) return;
        setBusy(true);
        const res = await authFetch(`/boards/${encodeURIComponent(id)}/leave`, { method: 'POST' }).catch(() => null);
        setBusy(false);
        if (res?.ok) {
            trackEvent('board_leave');
            onChange();
        }
    }
    return <Button variant="bare" className="text-link lb-signout" onClick={leave} disabled={busy}>Leave board</Button>;
}

export default function FriendBoard() {
    const { boardId = '' } = useParams();
    const [period, setPeriod] = usePeriod();
    const [version, setVersion] = useState(0);
    const { board, status } = useBoard(boardId, period, version);
    // Read once: the period toggle rewrites the query string and drops ?ref.
    const [searchParams] = useSearchParams();
    const [fromInvite] = useState(() => searchParams.get('ref') === 'invite');

    const session = useSession();
    const me = session && board?.members.find((m) => m.puuid === session.puuid);

    // Non-member board_view vs board_join = how many visitors join. Once per
    // board: period toggles and joins reload it and would double count.
    const viewed = useRef<string | null>(null);
    useEffect(() => {
        if (!board || viewed.current === board.id) return;
        viewed.current = board.id;
        trackEvent('board_view', { member: Boolean(me), from_invite: fromInvite });
    }, [board, me, fromInvite]);

    return (
        <>
            <Helmet defer={false}>
                <title>Friends Leaderboard | Rifting Wrapped</title>
                <meta name="description" content="See how you stack up against your friends in League of Legends this week and this year." />
                <meta name="robots" content="noindex" />
            </Helmet>

            <div className="lb-page">
                <header className="lb-header">
                    {board
                        ? <BoardName board={board} isOwner={Boolean(session && board.owner === session.puuid)} onChange={() => setVersion((v) => v + 1)} />
                        : <h1>Friends board</h1>}
                    <p>
                        {board ? `${board.members.length} of ${board.maxMembers} players` : ' '}
                        {' · '}<Link className="text-link" to="/leaderboards">All leaderboards</Link>
                    </p>
                </header>

                {status === 404 && <p className="lb-status">This board doesn't exist. Boards nobody opens for six months are deleted.</p>}
                {status !== null && status !== 404 && !board && <p className="lb-status">Couldn't load this board. Please try again in a moment.</p>}
                {status === null && <p className="lb-status">Loading board…</p>}

                {board && (
                    <>
                        <InviteLink id={board.id} />

                        {me
                            ? <p className="bd-you">You're on this board as <strong>{me.displayName}#{me.tag}</strong>. <LeaveBoard id={board.id} onChange={() => setVersion((v) => v + 1)} /></p>
                            : board.members.length < board.maxMembers
                                ? <JoinBoard id={board.id} session={session} fromInvite={fromInvite} onChange={() => setVersion((v) => v + 1)} />
                                : <p className="bd-you">This board is full.</p>}

                        {board.members.length === 0
                            ? <p className="lb-status">No one has joined yet. Share the invite link with your friends.</p>
                            : (
                                <>
                                    <PeriodToggle period={period} onChange={setPeriod} />
                                    <BoardGrid data={board} period={period} />
                                    <p className="bd-note">New players' stats show up once their matches are loaded, usually within an hour.</p>
                                </>
                            )}
                    </>
                )}
            </div>
        </>
    );
}
