import { Suspense, useEffect, useState, type FormEvent } from "react";

import { Helmet } from 'react-helmet-async';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import UserIntro from '../../components/slides/UserIntro.tsx';
import UserIntroFallback from '../../components/slides/UserIntroFallback.tsx';
import ErrorBoundary from '../../components/error/ErrorBoundary.tsx';
import AdSlot from '../../components/common/AdSlot.tsx';

import { UserResourceProvider } from "../../resources/UserResourceContext.tsx";
import { trackEvent } from '../../resources/analytics.ts';
import { isWrapReady } from '../../resources/playerStatus.ts';
import { clearCached } from '../../resources/fetchCached.ts';
import './PlayerStats.css';
import { WRAP_YEAR } from '../../resources/wrapYear.ts';
import { KOFI_URL } from '../../resources/kofi.ts';
import { useStatText, type StatText } from '../../resources/statText.tsx';
import type { ApiErrorBody, Player, QueuePosition } from '../../types/api.ts';

const POLL_INTERVAL_MS = 2000;
// Processing can take hours or days, so poll less often after a while.
const SLOW_POLL_INTERVAL_MS = 15000;
const SLOW_POLL_AFTER_MS = 2 * 60 * 1000;

/** "about 25 minutes", "about 1 hr 10 min", "less than a minute" (in the page's language) */
function formatWait(minutes: number | null, t: StatText) {
    if (minutes === null) return null;
    if (minutes <= 1) return t.waitLessThanMinute;
    if (minutes < 60) return t.waitMinutes(minutes);
    return t.waitHours(Math.floor(minutes / 60), minutes % 60);
}

function LoadingDots() {
    return (
        <span className="dots">
            <span>.</span>
            <span>.</span>
            <span>.</span>
        </span>
    );
}

export default function AddingPlayer() {
    const { puuid = '' } = useParams();
    const [searchParams] = useSearchParams();
    const year = searchParams.get('year') || String(WRAP_YEAR);
    // Picked "This week" on the home page.
    const wantsWeek = searchParams.get('recap') === 'week';

    const nav = useNavigate();
    const t = useStatText();

    const [userData, setUserData] = useState<Partial<Player>>({});
    const [queue, setQueue] = useState<QueuePosition | null>(null);
    const [copied, setCopied] = useState(false);
    const [email, setEmail] = useState("");
    const [notify, setNotify] = useState<{ state: "idle" | "sending" | "subscribed" | "error"; message: string }>({ state: "idle", message: "" });

    const { status, processedMatches, totalMatches, matchCap } = userData;
    const isFinished = isWrapReady(status) || status === "failed";

    useEffect(() => {
        if (isFinished) return;

        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        let cancelled = false;
        const startedAt = Date.now();

        const fetchStatus = async () => {
            try {
                const apiUrl = import.meta.env.REACT_APP_API_ENDPOINT;
                const response = await fetch(`${apiUrl}/users/${puuid}`);
                if (cancelled) return;
                if (response.status === 404) {
                    // Deleted player or a bad link: stop polling.
                    setUserData({ status: "failed" });
                    return;
                }
                const data: Player = await response.json();
                if (cancelled) return;

                if (isWrapReady(data.status)) {
                    trackEvent('wrap_ready', { from: 'adding_player', mode: wantsWeek ? 'week' : 'year' });
                    // Anything cached before processing finished is stale now.
                    clearCached(puuid);
                    nav(wantsWeek ? `/player/${puuid}/week` : `/player/${puuid}?year=${year}`, { replace: true });
                    return;
                }
                if (data.status === "failed") {
                    trackEvent('register_fail', { status: 'processing_failed' });
                }

                setUserData(data);
                if (data.status === "failed") return;

                if (data.status === "pending") {
                    const q = await fetch(`${apiUrl}/users/${puuid}/queue?year=${year}`).then(r => r.ok ? r.json() : null).catch(() => null);
                    if (!cancelled) setQueue(q);
                }
            } catch (err) {
                console.error("Error fetching user:", err);
            }

            if (cancelled) return;
            const elapsed = Date.now() - startedAt;
            timeoutId = setTimeout(fetchStatus, elapsed > SLOW_POLL_AFTER_MS ? SLOW_POLL_INTERVAL_MS : POLL_INTERVAL_MS);
        };

        fetchStatus();

        return () => {
            cancelled = true;
            clearTimeout(timeoutId);
        };
    }, [isFinished, puuid, year, nav, wantsWeek]);

    const requestEmail = async (e: FormEvent) => {
        e.preventDefault();
        setNotify({ state: "sending", message: "" });
        try {
            const res = await fetch(`${import.meta.env.REACT_APP_API_ENDPOINT}/users/${puuid}/notify?year=${year}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, lang: t.lang }),
            });
            const body: Partial<ApiErrorBody> = await res.json().catch(() => ({}));
            if (!res.ok) {
                setNotify({ state: "error", message: body.message || t.saveFailed });
                return;
            }
            trackEvent('ready_email_signup');
            setNotify({ state: "subscribed", message: "" });
        } catch {
            setNotify({ state: "error", message: t.saveFailed });
        }
    };

    const copyReturnLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setCopied(true);
            trackEvent('copy_return_link');
        } catch {
            setCopied(false);
        }
    };

    const hasProgress = status === "pending" && processedMatches !== undefined && totalMatches;
    const inLine = status === "pending" && queue?.inQueue && queue.playersAhead > 0;
    const wait = queue?.inQueue ? formatWait(queue.estimatedMinutes, t) : null;

    return (
        <div className="adding-player">
            <Helmet defer={false}>
                <html lang={t.locale} />
                <meta name="robots" content="noindex" />
            </Helmet>
            <UserResourceProvider puuid={puuid} year={year}>
                {/* An unknown player 404s here; the status below must still show. */}
                <ErrorBoundary fallback={() => <UserIntroFallback year={year} />}>
                    <Suspense fallback={<UserIntroFallback year={year} />}>
                        <div className="fade-in">
                            <UserIntro year={year} waiting />
                        </div>
                    </Suspense>
                </ErrorBoundary>
            </UserResourceProvider>

            <div className="adding-player__status">
                {(!status || status === "starting") &&
                    <p className="adding-player__title loading-text">{t.searching}<LoadingDots /></p>
                }

                {status === "counting" &&
                    <p className="adding-player__title loading-text">{t.gathering}<LoadingDots /></p>
                }

                {inLine &&
                    <div className="queue-status">
                        <p className="queue-status__eyebrow">{t.placeInLine}</p>
                        <p className="queue-status__position">#{queue.position}</p>
                        <p className="queue-status__detail">
                            {t.ahead(queue.playersAhead, queue.matchesAhead)}
                            {wait && t.untilReady(wait)}
                        </p>
                    </div>
                }

                {hasProgress && !inLine && <>
                    <p className="adding-player__title loading-text">{t.processing}<LoadingDots /></p>
                    <p className="adding-player__count">
                        {t.processed(processedMatches, totalMatches)}
                    </p>
                    <progress
                        className="adding-player__progress"
                        value={processedMatches}
                        max={totalMatches}
                    />
                    {wait && <p className="adding-player__note">{t.timeLeft(wait)}</p>}
                </>}

                {status === "pending" && !hasProgress && !inLine &&
                    <p className="adding-player__note">
                        {t.queueNote}
                    </p>
                }

                {status === "pending" && matchCap &&
                    <p className="adding-player__note">
                        {t.capNote(matchCap, year)}
                    </p>
                }

                {status === "failed" && <>
                    <p className="adding-player__title">{t.failedTitle}</p>
                    <p className="adding-player__note">{t.failedNote}</p>
                    <Link className="btn btn--secondary" to="/">{t.backToSearch}</Link>
                </>}
            </div>

            {status && !isFinished &&
                <div className="adding-player__return">
                    <p className="adding-player__note">
                        {t.noNeedToWait}
                    </p>

                    {notify.state === "subscribed"
                        ? <p className="notify-form__done" role="status">
                            {t.emailDone(email)}
                        </p>
                        // Never navigates; keeps the player ID out of Analytics' form events.
                        : <form className="notify-form" action="/addPlayer" onSubmit={requestEmail}>
                            <input
                                type="email"
                                required
                                maxLength={254}
                                autoComplete="email"
                                placeholder="you@example.com"
                                aria-label={t.emailLabel}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                            <button type="submit" className="btn btn--primary" disabled={notify.state === "sending"}>
                                {notify.state === "sending" ? t.saving : t.emailMe}
                            </button>
                        </form>
                    }
                    {notify.state === "error" && <p className="notify-form__error" role="alert">{notify.message}</p>}
                    {notify.state !== "subscribed" &&
                        <p className="notify-form__fine-print">
                            {t.emailFinePrint} <Link to="/privacy">{t.privacyPolicy}</Link>
                        </p>
                    }

                    <button type="button" className="btn btn--secondary" onClick={copyReturnLink}>
                        {copied ? t.linkCopied : t.copyPageLink}
                    </button>
                </div>
            }

            {status && !isFinished &&
                <div className="adding-player__support">
                    <p className="adding-player__note">
                        {t.kofiNote}
                    </p>
                    <a
                        className="btn btn--secondary"
                        href={KOFI_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackEvent('kofi_click', { placement: 'waiting' })}
                    >
                        {t.kofiButton}
                    </a>
                </div>
            }

            {status && !isFinished && <AdSlot slot={import.meta.env.REACT_APP_ADSENSE_SLOT_WAITING} />}
        </div>
    );
}
