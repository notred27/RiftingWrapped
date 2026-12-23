import { useStatsResources } from '../../resources/UserResourceContext.tsx';

import PingGraph from '../graphs/PingGraph.tsx';
import StatCard from '../layout/StatCard.tsx';
import EmptySlide from '../layout/EmptySlide.tsx';
import { useStatText } from '../../resources/statText.tsx';
import type { PingName, PingStats } from '../../types/api.ts';

/** Most used first; ties keep the API's order. `topPing` is undefined when there are no pings. */
export function calcPings(stats: PingStats | undefined) {
    const { 'Command Ping': _commandPing, ...counts }: Partial<PingStats> = stats ?? {};
    const sorted = (Object.entries(counts) as [PingName, number][]).sort((a, b) => b[1] - a[1]);
    const total = sorted.reduce((sum, [, count]) => sum + (count || 0), 0);
    return { sorted, total, topPing: total > 0 ? sorted[0] : undefined };
}

export default function LaneSection() {
    const { pings } = useStatsResources();
    const t = useStatText();

    const { sorted, total, topPing } = calcPings(pings.read()[0]);
    if (!topPing) {
        return <EmptySlide eyebrow={t.pingsEmpty} title={t.pingsEmptyTitle} message={t.pingsEmptyMessage} />;
    }

    const [topName, topCount] = topPing;

    return (
        <StatCard
            eyebrow={t.pingsEyebrow}
            title={t.pings(total)}
            subtitle={t.pingsSubtitle(t.pingNames[topName] || topName, Math.round(topCount / total * 100))}
            media={
                <>
                    <p className="slide-label">{t.pingsByType}</p>
                    <PingGraph pings={sorted.map(([, count]) => count)} labels={sorted.map(([name]) => t.pingNames[name] || name)} />
                </>
            }
        />
    );
}
