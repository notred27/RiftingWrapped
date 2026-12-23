import { useStatsResources } from '../../resources/UserResourceContext.tsx';

import PingGraph from '../graphs/PingGraph.jsx';
import StatCard from '../layout/StatCard.tsx';
import EmptySlide from '../layout/EmptySlide.tsx';
import { useStatText } from '../../resources/statText.tsx';


export default function LaneSection() {
    const { pings } = useStatsResources();
    const t = useStatText();

    const { 'Command Ping': _commandPing, ...pingArr } = pings.read()[0] ?? {};

    const totalPings = Object.values(pingArr).reduce((sum, count) => sum + (parseInt(count, 10) || 0), 0);
    if (totalPings === 0) {
        return <EmptySlide eyebrow={t.pingsEmpty} title={t.pingsEmptyTitle} message={t.pingsEmptyMessage} />;
    }

    const pingNames = Object.keys(pingArr);
    const maxPing = pingNames.reduce((a, b) => pingArr[a] > pingArr[b] ? a : b);
    const maxPingShare = Math.round(pingArr[maxPing] / totalPings * 100);

    return (
        <StatCard
            eyebrow={t.pingsEyebrow}
            title={t.pings(totalPings)}
            subtitle={t.pingsSubtitle(t.pingNames[maxPing] || maxPing, maxPingShare)}
            media={
                <>
                    <p className="slide-label">{t.pingsByType}</p>
                    <PingGraph pings={Object.values(pingArr)} labels={pingNames.map(p => t.pingNames[p] || p)} />
                </>
            }
        />
    );
}
