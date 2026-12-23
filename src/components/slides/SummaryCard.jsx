import "./SummaryCard.css";

import { useRef } from "react";
import { Link } from "react-router-dom";

import { useStatsResources } from "../../resources/UserResourceContext.tsx";
import { calcTopChamps } from "./ChampSection.jsx"
import { filterByRole } from "../../resources/roles.ts"
import RoleGraph from "../graphs/RoleGraph.jsx"
import MapOverlay from "../graphs/MapOverlay.jsx"
import ObjectiveBubbleChart from "../graphs/ObjectiveBubbleChart.jsx"
import SaveCardImage from "../common/SaveCardImage.jsx"
import EmptySlide from "../layout/EmptySlide.jsx"
import { trackEvent } from "../../resources/analytics.ts"
import { useStatText } from '../../resources/statText.tsx';

export default function SummaryCard({ year, visitor = false }) {
    const { champ, user, role, combatTotals, timeBreakdownStats, objectives, pings } = useStatsResources();
    const userInfo = user.read();
    const cardRef = useRef(null);
    const t = useStatText();

    const [sortedNames, sortedCounts] = calcTopChamps(champ.read())
    const topChampName = sortedNames[0]
    const topChampCount = sortedCounts[0];

    if (!topChampName) {
        return <EmptySlide eyebrow={`Rifting Wrapped ${year}`} title={t.summaryEmptyTitle} message={t.summaryEmptyMessage} />;
    }

    const roleArr = filterByRole(role.read());
    const topRole = roleArr[0];

    const combatStats = combatTotals.read()[0];
    // Despite the names, these are win counts, split by KDA.
    const totalGames = combatStats?.numGames ?? 0;
    const totalWins = (combatStats?.positiveWR ?? 0) + (combatStats?.negativeWR ?? 0);
    const winRate = totalGames ? Math.round((totalWins / totalGames) * 100) : 0;

    const totalPlaytime = Math.floor((timeBreakdownStats.read()[0]?.totalPlaytime ?? 0) / 3600);

    const objectiveArr = objectives.read()[0] || {};

    const { 'Command Ping': _commandPing, ...pingCounts } = pings.read()[0] ?? {};
    const topPing = Object.keys(pingCounts).reduce(
        (best, name) => (best === null || (pingCounts[name] || 0) > (pingCounts[best] || 0) ? name : best),
        null
    );

    return (
        <div className="summary-wrapper">
            <div className="summary-card" ref={cardRef}>
                <div className="top-row">
                    <img
                        className="avatar"
                        src={userInfo.icon}
                        alt="avatar"
                    />
                    <div style={{ textAlign: "left" }}>
                        <p className="username">
                            {userInfo.displayName}<span className="tag">#{userInfo.tag}</span>
                        </p>
                        <div style={{ marginTop: "var(--space-1)" }}>
                            <span className="appName" style={{ background: "rgba(255,255,255,0.03)", fontWeight: 600 }}>
                                Rifting Wrapped {year}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="stats-grid">
                    <div className="summary-splash">
                        <img
                            src={`https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${topChampName}_0.jpg`}
                            alt={t.splashAlt(t.champ(topChampName))}
                        />
                        <div className="overlay-badge">{t.champ(topChampName)} · {t.games(topChampCount)}</div>

                    </div>


                    <div id="game-mode-stats" className="stat-card">
                        <div className="stat-label">{t.topObjectives}</div>

                        <ObjectiveBubbleChart fill objectives={{
                            barons: objectiveArr["barons"],
                            dragons: objectiveArr["dragons"],
                            riftHeralds: objectiveArr["riftHeralds"],
                            voidGrubs: objectiveArr["voidGrubs"],
                            atakhan: objectiveArr["atakhans"],
                            towers: objectiveArr["towers"],
                            inhibitors: objectiveArr["inhibitors"]
                        }} />
                    </div>


                    <div id="role-stats" className="stat-card">
                        <div className="stat-label">{t.favoriteRole}</div>
                        <div className="role-stats__body">
                            {topRole?.games
                                ? <div className="role-stats__donut"><RoleGraph roles={roleArr} /></div>
                                : <div className="stat-number">{t.noLane}</div>}
                            <div className="stat-number">{t.wr(winRate)}</div>
                            <div className="label">{t.games(totalGames)}</div>
                        </div>

                    </div>


                    <div id="kill-stats" className="big-stat">
                        <div className="big-stat__text">
                            <div className="num">{(combatStats?.totalKills ?? 0).toLocaleString()}</div>
                            <div className="label" style={{ paddingBottom: "var(--space-1)" }}>{t.kills}</div>
                        </div>

                        <MapOverlay type="kills" />

                    </div>

                    <div id="death-stats" className="big-stat">
                        <div className="big-stat__text">

                            <div className="num">{(combatStats?.totalDeaths ?? 0).toLocaleString()}</div>
                            <div className="label" style={{ paddingBottom: "var(--space-1)" }}>{t.deaths}</div>
                        </div>
                        <MapOverlay type="deaths" />

                    </div>

                    <div id="ping-stats" className="stat-card">
                        <div className="stat-label">{t.mostUsedPing}</div>
                        <div className="stat-number">{topPing ? (t.pingNames[topPing] || topPing) : t.none}</div>
                    </div>

                    <div id="hour-stats" className="stat-card">
                        <div className="stat-label">{t.hoursPlayed}</div>
                        <div className="stat-number">{t.hrs(totalPlaytime)}</div>
                    </div>

                </div>



                <div className="card-footer">
                    <img src="/favicon-32x32.png" alt="logo" style={{ height: "16px", width: "16px", paddingBottom: "var(--space-1)" }} />
                    {/* Repeated here because the saved image leaves out the deck's note. */}
                    <div>riftingwrapped.com{userInfo.matchCap ? t.recentOnly : ''}</div>
                </div>
            </div>

            <SaveCardImage targetRef={cardRef} username={userInfo.displayName} year={year} />
            {/* stopPropagation: keeps taps from changing slide */}
            <Link className="intro-link" to={`/player/${userInfo.puuid}/week`} onClick={(e) => { e.stopPropagation(); trackEvent('weekly_cta_click', { from: 'summary_slide', owner: !visitor }); }}>
                {visitor ? t.seeTheirWeekLink(userInfo.displayName) : t.seeYourWeekLink}
            </Link>
        </div>
    );
}
