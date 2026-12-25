import Button, { ButtonLink } from '../../components/ui/Button.tsx';
import './WeeklyRecap.css';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useParams, useSearchParams } from 'react-router-dom';

import CoverageNote from '../../components/common/CoverageNote.tsx';
import ErrorBoundary from '../../components/error/ErrorBoundary.tsx';
import UserError from '../../components/error/UserError.tsx';
import { trackEvent } from '../../resources/analytics.ts';
import { fetchCached } from '../../resources/fetchCached.ts';
import { changesSince, readLastVisit, recordVisit } from '../../resources/lastVisit.ts';
import { isMyPlayer } from '../../resources/myPlayers.ts';
import { UserResourceProvider, useStatsResources } from '../../resources/UserResourceContext.tsx';
import { weeklyAwards } from './weeklyAwards.ts';
import { WRAP_YEAR } from '../../resources/wrapYear.ts';
import { championId, useStatText, weekdayNames, type StatText } from '../../resources/statText.tsx';
import type { WeekDetails, WeekGame, WeeklyRecap as Recap, WeekTotals } from '../../types/api.ts';

type SinceLastVisit = ReturnType<typeof changesSince>;

const MAX_WEEKS_AGO = 60;             // keep in step with WEEKLY_MAX_WEEKS_AGO in backend/flask/app.py
const RECAP_CACHE_MS = 10 * 60 * 1000;

function clampWeek(raw: string | null) {
	const n = parseInt(raw ?? '0', 10);
	return Number.isFinite(n) ? Math.min(Math.max(n, 0), MAX_WEEKS_AGO) : 0;
}

function hours(seconds: number, t: StatText) {
	const h = seconds / 3600;
	if (h > 0 && h < 10) return t.hrs(h.toLocaleString(t.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
	return t.hrs(Math.round(h));
}

function winRate({ games, wins }: Pick<WeekTotals, 'games' | 'wins'>) {
	return games ? Math.round((wins / games) * 100) : 0;
}

/** "Nov 16 – 22" or "Nov 30 – Dec 6", in the viewer's time zone and language. */
function weekLabel(startIso: string, endIso: string, t: StatText) {
	const start = new Date(startIso);
	const last = new Date(new Date(endIso).getTime() - 1);
	try {
		return new Intl.DateTimeFormat(t.locale, { month: 'short', day: 'numeric' }).formatRange(start, last);
	} catch {
		const day = (d: Date) => d.toLocaleDateString(t.locale, { month: 'short', day: 'numeric' });
		return `${day(start)} – ${day(last)}`;
	}
}

function timeAgo(ms: number, t: StatText) {
	const rtf = new Intl.RelativeTimeFormat(t.locale, { numeric: 'auto' });
	const minutes = Math.round((Date.now() - ms) / 60000);
	if (minutes < 60) return rtf.format(-minutes, 'minute');
	if (minutes < 60 * 24) return rtf.format(-Math.round(minutes / 60), 'hour');
	return rtf.format(-Math.round(minutes / (60 * 24)), 'day');
}

function useWeeklyRecap(puuid: string, weeksAgo: number) {
	const tz = new Date().getTimezoneOffset();
	const key = `${puuid}|${weeksAgo}|${tz}`;
	const [state, setState] = useState<{ key: string | null; recap: Recap | null; error: unknown }>({ key: null, recap: null, error: null });

	useEffect(() => {
		let cancelled = false;
		fetchCached<Recap>(
			`${import.meta.env.REACT_APP_API_ENDPOINT}/weekly/${encodeURIComponent(puuid)}?week=${weeksAgo}&tz=${tz}`,
			`weekly-${puuid}-${weeksAgo}-${tz}`,
			RECAP_CACHE_MS
		).then(
			(recap) => { if (!cancelled) setState({ key, recap, error: null }); },
			(error) => { if (!cancelled) setState({ key, recap: null, error }); }
		);
		return () => { cancelled = true; };
	}, [key, puuid, weeksAgo, tz]);

	return state.key === key ? state : { recap: null, error: null };
}

// Worked out once per page load: the visit is recorded straight after, so a second
// run would compare the player with this same visit.
const sinceThisLoad = new Map<string, SinceLastVisit>();
function sinceLastVisit(puuid: string, recap: Recap): SinceLastVisit {
	if (!sinceThisLoad.has(puuid)) {
		sinceThisLoad.set(puuid, changesSince(readLastVisit(puuid), recap.year, recap.yearToDate));
		recordVisit(puuid, recap.year, recap.yearToDate);
	}
	return sinceThisLoad.get(puuid) ?? null;
}

export default function WeeklyRecap() {
	const { puuid = '' } = useParams();
	const [searchParams, setSearchParams] = useSearchParams();
	const weeksAgo = clampWeek(searchParams.get('week'));
	const isOwner = useMemo(() => isMyPlayer(puuid), [puuid]);

	const setWeek = (n: number) => setSearchParams(n ? { week: String(n) } : {}, { replace: true });
	const t = useStatText();

	return (
		<UserResourceProvider puuid={puuid} year={WRAP_YEAR}>
			<Helmet defer={false}>
				<html lang={t.locale} />
				<title>{t.weekPageTitle}</title>
				<meta name="robots" content="noindex" />
			</Helmet>
			<div className="wk-page">
				<ErrorBoundary fallback={(err) => <UserError error={err} />}>
					<Suspense fallback={<div className="wk-loading">{t.loadingWeek}</div>}>
						<WeeklyContent puuid={puuid} weeksAgo={weeksAgo} setWeek={setWeek} isOwner={isOwner} />
					</Suspense>
				</ErrorBoundary>
			</div>
		</UserResourceProvider>
	);
}

function WeeklyContent({ puuid, weeksAgo, setWeek, isOwner }: { puuid: string; weeksAgo: number; setWeek: (weeksAgo: number) => void; isOwner: boolean }) {
	const { user, lolVersion } = useStatsResources();
	const userInfo = user.read();
	const version = lolVersion.read()[0];
	const { recap, error } = useWeeklyRecap(puuid, weeksAgo);
	const t = useStatText();
	const [since, setSince] = useState<SinceLastVisit>(null);

	useEffect(() => {
		if (!recap) return;
		trackEvent('weekly_view', { week: weeksAgo, owner: isOwner });
		if (recap.isCurrentWeek) setSince(sinceLastVisit(puuid, recap));
	}, [recap, puuid, weeksAgo, isOwner]);

	return (
		<>
			<header className="wk-header">
				<img className="wk-avatar" src={userInfo.icon ?? undefined} alt="" />
				<div className="wk-header__text">
					<h1 className="wk-name">{userInfo.displayName}<span className="wk-tag">#{userInfo.tag}</span></h1>
					<p className="wk-subtitle">{t.weeklyRecap}</p>
				</div>
			</header>

			<nav className="wk-nav" aria-label={t.chooseWeek}>
				<Button variant="secondary" icon onClick={() => setWeek(weeksAgo + 1)} disabled={weeksAgo >= MAX_WEEKS_AGO} aria-label={t.prevWeek}>‹</Button>
				<div className="wk-nav__label">
					<span className="wk-nav__range">{recap ? weekLabel(recap.weekStart, recap.weekEnd, t) : '…'}</span>
					<span className="wk-nav__sub">{weeksAgo === 0 ? t.thisWeekSoFar : weeksAgo === 1 ? t.lastWeek : t.weeksAgo(weeksAgo)}</span>
				</div>
				<Button variant="secondary" icon onClick={() => setWeek(weeksAgo - 1)} disabled={weeksAgo === 0} aria-label={t.nextWeek}>›</Button>
			</nav>

			{Boolean(error) && <p className="wk-error">{t.weekLoadError}</p>}
			{!recap && !error && <div className="wk-loading">{t.loadingWeek}</div>}
			{recap && <WeekBody recap={recap} since={since} version={version} puuid={puuid} isOwner={isOwner} matchCap={userInfo.matchCap} />}
		</>
	);
}

function WeekBody({ recap, since, version, puuid, isOwner, matchCap }: {
	recap: Recap;
	since: SinceLastVisit;
	version: string | undefined;
	puuid: string;
	isOwner: boolean;
	matchCap: number | undefined;
}) {
	const w = recap.thisWeek;
	const last = recap.lastWeek;
	const awards = weeklyAwards(recap);
	const t = useStatText();

	return (
		<>
			{since && recap.isCurrentWeek && (
				<section className="wk-since" aria-label={t.sinceAria}>
					{/* "Added", not "played": a backfill can add older games. */}
					<span className="wk-since__label">{t.sinceLabel(timeAgo(since.at, t))}</span>
					<span className="wk-since__stats">
						+{t.games(since.games)} · +{hours(since.seconds, t)} · +{t.wins(since.wins)}
					</span>
				</section>
			)}

			{w.games === 0
				? <EmptyWeek recap={recap} />
				: <>
					<section className="wk-hero">
						<h2 className="wk-hero__title">{t.winLoss(w.wins, w.games - w.wins)}</h2>
					</section>

					<section className="wk-tiles">
						<Tile label={t.tileGames} value={w.games} delta={w.games - last.games} />
						<Tile label={t.tileWinRate} value={`${winRate(w)}%`} delta={last.games ? winRate(w) - winRate(last) : null} unit={(v) => `${v} ${t.pts}`} />
						<Tile label={t.tileHours} value={hours(w.seconds, t)} delta={last.games ? Math.round((w.seconds - last.seconds) / 360) / 10 : null} unit={t.hrs} />
						<Tile label={t.tileKda} value={w.kda.toFixed(2)} delta={last.games ? Math.round((w.kda - last.kda) * 100) / 100 : null} />
					</section>

					<DayStrip days={w.days} isCurrentWeek={recap.isCurrentWeek} />

					<div className="wk-grid">
						<TopChamps champs={w.topChamps} games={w.games} version={version} />
						<div className="wk-side">
							{w.bestGame && <GameOfTheWeek game={w.bestGame} version={version} />}
							{awards.length > 0 && (
								<section className="wk-card">
									<h3 className="wk-card__title">{t.awardsTitle}</h3>
									<ul className="wk-awards">
										{awards.map((a) => {
											const [title, detail] = t.awards[a.id];
											const args = a.id === 'one-trick' ? [a.args[0], a.args[1], t.champ(a.args[2])] : a.args;
											return (
												<li key={a.id} className="wk-award">
													<span className="wk-award__title">{title}</span>
													<span className="wk-award__detail">{/* WeeklyAward pairs each ID with its text's arguments. */}{(detail as (...args: (number | string)[]) => string)(...args)}</span>
												</li>
											);
										})}
									</ul>
								</section>
							)}
						</div>
					</div>
				</>}

			<YearProgress recap={recap} matchCap={matchCap} />

			<div className="btn-row wk-cta">
				{isOwner && w.games > 0 && <ShareWeekButton puuid={puuid} recap={recap} />}
				<ButtonLink variant={isOwner && w.games > 0 ? 'secondary' : 'primary'} to={`/player/${puuid}?year=${recap.year}`}>{t.seeFullWrapped(recap.year)}</ButtonLink>
				{!isOwner && <ButtonLink variant="secondary" to="/" onClick={() => trackEvent('viral_cta_click', { from: 'weekly' })}>{t.makeYourOwn}</ButtonLink>}
			</div>
			{recap.isCurrentWeek && <p className="wk-footnote">{t.weekFootnote}</p>}
		</>
	);
}

/** Shares /s/week/<puuid>/<Monday>, which Amplify proxies to the API's share page. */
function ShareWeekButton({ puuid, recap }: { puuid: string; recap: Recap }) {
	const [copied, setCopied] = useState(false);
	const t = useStatText();
	// Already the viewer's local Monday: just keep its date.
	const url = `https://www.riftingwrapped.com/s/week/${puuid}/${recap.weekStart.slice(0, 10)}` + (t.lang === 'en' ? '' : `/${t.lang}`);
	const w = recap.thisWeek;
	const text = t.weekShareText(t.games(w.games), winRate(w));

	const share = async () => {
		if (typeof navigator.share === 'function') {
			try {
				await navigator.share({ title: t.myWeek, text, url });
				trackEvent('share', { method: 'native', from: 'weekly' });
			} catch { /* closed the share sheet */ }
			return;
		}
		try {
			await navigator.clipboard.writeText(url);
			setCopied(true);
			trackEvent('share', { method: 'copy', from: 'weekly' });
		} catch {
			setCopied(false);
		}
	};

	return (
		<Button variant="primary" onClick={share} aria-live="polite">
			{copied ? t.linkCopied : t.shareWeek}
		</Button>
	);
}

/** `unit` writes the change with its unit ("3 pts"). */
function Tile({ label, value, delta, unit }: { label: string; value: number | string; delta: number | null; unit?: (value: string) => string }) {
	const t = useStatText();
	let chip = null;
	if (delta !== null) {
		const dir = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
		const size = Math.abs(delta).toLocaleString();
		const text = delta === 0 ? t.sameAsLastWeek : t.vsLastWeek(`${delta > 0 ? '+' : '−'}${unit ? unit(size) : size}`);
		chip = <span className={`wk-delta wk-delta--${dir}`}>{text}</span>;
	}
	return (
		<div className="wk-tile">
			<span className="wk-tile__label">{label}</span>
			<span className="wk-tile__value">{value}</span>
			{chip ?? <span className="wk-delta wk-delta--flat">{t.noGamesLastWeek}</span>}
		</div>
	);
}

function DayStrip({ days, isCurrentWeek }: { days: number[]; isCurrentWeek: boolean }) {
	const max = Math.max(1, ...days);
	const t = useStatText();
	const DAY_LABELS = weekdayNames(t);
	const today = (new Date().getDay() + 6) % 7;   // Monday = 0
	return (
		<section className="wk-card">
			<h3 className="wk-card__title">{t.gamesByDay}</h3>
			<div className="wk-days">
				{days.map((n, i) => (
					<div key={DAY_LABELS[i]} className={`wk-day${isCurrentWeek && i > today ? ' wk-day--future' : ''}`}>
						<span className="wk-day__count">{n || ''}</span>
						<span className="wk-day__bar" style={{ height: `${(n / max) * 100}%` }} data-max={n === max && n > 0 ? '' : undefined} />
						<span className={`wk-day__label${isCurrentWeek && i === today ? ' wk-day__label--today' : ''}`}>{DAY_LABELS[i]}</span>
					</div>
				))}
			</div>
		</section>
	);
}

function champIcon(version: string | undefined, champion: string) {
	return version ? `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${championId(champion)}.png` : '';
}

function TopChamps({ champs, games, version }: { champs: WeekDetails['topChamps']; games: number; version: string | undefined }) {
	const [top, ...rest] = champs;
	const t = useStatText();
	if (!top) return null;
	return (
		<section className="wk-card wk-champ">
			<img className="wk-champ__splash" src={`https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${championId(top.champion)}_0.jpg`} alt="" />
			<div className="wk-champ__body">
				<h3 className="wk-card__title">{t.champOfWeek}</h3>
				<p className="wk-champ__name">{t.champ(top.champion)}</p>
				<p className="wk-champ__meta">{t.games(top.games)} · {t.winLoss(top.wins, top.games - top.wins)} · {t.pctOfWeek(Math.round((top.games / games) * 100))}</p>
				{rest.length > 0 && (
					<ul className="wk-champ__rest">
						{rest.map((c) => (
							<li key={c.champion}>
								<img src={champIcon(version, c.champion)} alt="" />
								<span>{t.champ(c.champion)}</span>
								<span className="wk-muted">{t.winLoss(c.wins, c.games - c.wins)}</span>
							</li>
						))}
					</ul>
				)}
			</div>
		</section>
	);
}

function GameOfTheWeek({ game, version }: { game: WeekGame; version: string | undefined }) {
	const t = useStatText();
	const day = new Date(game.date).toLocaleDateString(t.locale, { weekday: 'long' });
	return (
		<section className="wk-card wk-game">
			<h3 className="wk-card__title">{t.gameOfWeek}</h3>
			<div className="wk-game__row">
				<img className="wk-game__icon" src={champIcon(version, game.champion)} alt="" />
				<div>
					<p className="wk-game__kda">{game.kills} / {game.deaths} / {game.assists}</p>
					<p className="wk-muted">{t.champ(game.champion)} · {day} · {t.min(Math.floor(game.duration / 60))}</p>
				</div>
				<span className={`wk-result wk-result--${game.win ? 'win' : 'loss'}`}>{game.win ? t.win : t.loss}</span>
			</div>
			<p className="wk-game__ratio">{t.kda(game.kda.toFixed(2))}</p>
		</section>
	);
}

function EmptyWeek({ recap }: { recap: Recap }) {
	const keepStreak = recap.isCurrentWeek && recap.weeklyStreak > 0;
	const t = useStatText();
	return (
		<section className="wk-hero wk-hero--empty">
			<h2 className="wk-hero__title">{recap.isCurrentWeek ? t.noGamesYetThisWeek : t.noGamesThisWeek}</h2>
			<p className="wk-hero__sub">
				{keepStreak
					? t.keepStreak(recap.weeklyStreak)
					: recap.isCurrentWeek ? t.weekFillsIn : t.takingBreak}
			</p>
		</section>
	);
}

function YearProgress({ recap, matchCap }: { recap: Recap; matchCap: number | undefined }) {
	const ytd = recap.yearToDate;
	const t = useStatText();
	if (!ytd.games) return null;
	return (
		<section className="wk-card">
			<h3 className="wk-card__title">{t.yearSoFar(recap.year)}</h3>
			<div className="wk-year">
				<div><span className="wk-year__value">{ytd.games.toLocaleString()}</span><span className="wk-muted">{t.gamesLower(ytd.games)}</span></div>
				<div><span className="wk-year__value">{hours(ytd.seconds, t)}</span><span className="wk-muted">{t.onTheRift}</span></div>
				<div><span className="wk-year__value">{recap.weeklyStreak}</span><span className="wk-muted">{t.weeksInARow(recap.weeklyStreak)}</span></div>
				<div><span className="wk-year__value">{recap.activeWeeks}</span><span className="wk-muted">{t.activeWeeks(recap.activeWeeks)}</span></div>
			</div>
			{/* Too low when only part of the year's games are loaded. */}
			{!matchCap && recap.paceHours !== null && (
				<p className="wk-pace">{t.pace(t.hrs(recap.paceHours), recap.year)}</p>
			)}
			<CoverageNote matchCap={matchCap} year={recap.year} />
		</section>
	);
}
