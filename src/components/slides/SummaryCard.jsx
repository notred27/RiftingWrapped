import "./SummaryCard.css";

import { useRef } from "react";
import { Link } from "react-router-dom";

import { useStatsResources } from "../../resources/UserResourceContext.jsx";
import { calcTopChamps } from "./ChampSection.jsx"
import { filterByRole } from "../../resources/roles.js"
import RoleGraph from "../graphs/RoleGraph.jsx"
import MapOverlay from "../graphs/MapOverlay.jsx"
import ObjectiveBubbleChart from "../graphs/ObjectiveBubbleChart.jsx"
import SaveCardImage from "../common/SaveCardImage.jsx"
import EmptySlide from "../layout/EmptySlide.jsx"
import { plural } from "../../resources/theme.js"
import { trackEvent } from "../../resources/analytics.js"

export default function SummaryCard({ year, visitor = false }) {
    const { champ, user, role, combatTotals, timeBreakdownStats, objectives, pings } = useStatsResources();
    const userInfo = user.read();
    const cardRef = useRef(null);

    const [sortedNames, sortedCounts] = calcTopChamps(champ.read())
    const topChampName = sortedNames[0]
    const topChampCount = sortedCounts[0];

    if (!topChampName) {
        return <EmptySlide eyebrow={`Rifting Wrapped ${year}`} title="Your summary card is waiting" message="Once you have some games this year, your shareable summary card shows up here." />;
    }

    const roleArr = filterByRole(role.read());
    const topRole = roleArr[0];

    const combatStats = combatTotals.read()[0];
    // Overall record across every game this year (wins are split by KDA in
    // matchTotals: positive-KDA wins + negative-KDA wins).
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
                            alt={`most played champ :${topChampName}`}
                        />
                        <div className="overlay-badge">{topChampName} · {plural(topChampCount, 'game')}</div>

                    </div>


                    <div id="game-mode-stats" className="stat-card">
                        <div className="stat-label">Top Objectives</div>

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
                        <div className="stat-label">Favorite Role</div>
                        <div className="role-stats__body">
                            {/* The donut's centre already names the top role, so
                                underneath is the overall record rather than the role again. */}
                            {topRole?.games
                                ? <div className="role-stats__donut"><RoleGraph roles={roleArr} /></div>
                                : <div className="stat-number">No lane</div>}
                            <div className="stat-number">{winRate}% WR</div>
                            <div className="label">{plural(totalGames, 'game')}</div>
                        </div>

                    </div>


                    <div id="kill-stats" className="big-stat">
                        <div className="big-stat__text">
                            <div className="num">{(combatStats?.totalKills ?? 0).toLocaleString()}</div>
                            <div className="label" style={{ paddingBottom: "var(--space-1)" }}>Kills</div>
                        </div>

                        <MapOverlay type="kills" />

                    </div>

                    <div id="death-stats" className="big-stat">
                        <div className="big-stat__text">

                            <div className="num">{(combatStats?.totalDeaths ?? 0).toLocaleString()}</div>
                            <div className="label" style={{ paddingBottom: "var(--space-1)" }}>Deaths</div>
                        </div>
                        <MapOverlay type="deaths" />

                    </div>

                    <div id="ping-stats" className="stat-card">
                        <div className="stat-label">Most Used Ping</div>
                        <div className="stat-number">{topPing ?? "None"}</div>
                    </div>

                    <div id="hour-stats" className="stat-card">
                        <div className="stat-label">Hours Played</div>
                        <div className="stat-number">{totalPlaytime === 1 ? "1 hr" : `${totalPlaytime.toLocaleString()} hrs`}</div>
                    </div>

                </div>



                <div className="card-footer">
                    <img src="/favicon-32x32.png" alt="logo" style={{ height: "16px", width: "16px", paddingBottom: "var(--space-1)" }} />
                    {/* The saved image travels without the deck's note. */}
                    <div>riftingwrapped.com{userInfo.matchCap ? ' · recent games only' : ''}</div>
                </div>
            </div>

            <SaveCardImage targetRef={cardRef} username={userInfo.displayName} year={year} />
            {/* stopPropagation: a tap here must not also trigger the deck's edge-tap navigation */}
            <Link className="intro-link" to={`/player/${userInfo.puuid}/week`} onClick={(e) => { e.stopPropagation(); trackEvent('weekly_cta_click', { from: 'summary_slide', owner: !visitor }); }}>
                {visitor ? `See ${userInfo.displayName}'s week on the Rift ›` : "See your week on the Rift ›"}
            </Link>
        </div>
    );
}
