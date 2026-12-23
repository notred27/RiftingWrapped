import { useStatsResources } from '../../resources/UserResourceContext.tsx';
import { ROLE_COLORS, ROLE_COLOR_UNPLAYED, filterByRole } from '../../resources/roles.js';

import RoleGraph from './../graphs/RoleGraph.jsx';
import StatCard from '../layout/StatCard.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';

import './LaneSection.css';
import { useStatText } from '../../resources/statText.jsx';


export default function RoleSlide({ puuid }) {
    const { role } = useStatsResources();
    const roleArr = filterByRole(role.read());
    const t = useStatText();
    const playedRoles = roleArr.filter(r => r.games > 0).sort((a, b) => b.games - a.games);
    const unplayedRoles = roleArr.filter(r => r.games === 0);

    if (playedRoles.length === 0) {
        return <EmptySlide eyebrow={t.roleEyebrow} title={t.roleEmptyTitle} message={t.roleEmptyMessage} />;
    }

    return (
        <StatCard
            eyebrow={t.roleEyebrow}
            /* Title takes the lane's donut color so the slide's one fact reads in one color. */
            title={<span style={{ color: ROLE_COLORS[playedRoles[0].label] }}>{t.roles[playedRoles[0].label]}</span>}
            subtitle={t.roleSubtitle}
        >

            <div className="position-breakdown-body">
                <RoleGraph roles={roleArr} maxSize={200} />

                <div className="position-breakdown-legend">
                    {playedRoles.map(role => (
                        <div className="position-breakdown-row" key={role.label}>
                            <span className="position-breakdown-role">
                                <span
                                    className="position-breakdown-swatch"
                                    style={{ background: ROLE_COLORS[role.label] || ROLE_COLOR_UNPLAYED }}
                                />
                                {t.roles[role.label]}
                            </span>
                            <span className="position-breakdown-stats">
                                {t.games(role.games)} · <span className="position-breakdown-wr">{t.wr(role.winRate)}</span>
                            </span>
                        </div>
                    ))}

                    {unplayedRoles.length > 0 && (
                        <div className="position-breakdown-row position-breakdown-row-muted">
                            <span className="position-breakdown-role">
                                <span className="position-breakdown-swatch position-breakdown-swatch-muted" />
                                {unplayedRoles.map(r => t.roles[r.label]).join(' / ')}
                            </span>
                            <span className="position-breakdown-stats">{t.games(0)}</span>
                        </div>
                    )}
                </div>
            </div>
        </StatCard>
    );
}
