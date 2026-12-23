import { useStatsResources } from '../../resources/UserResourceContext.tsx';

import ObjectiveBubbleChart from './../graphs/ObjectiveBubbleChart.tsx';
import StatCard from '../layout/StatCard.tsx';
import EmptySlide from '../layout/EmptySlide.tsx';
import { useStatText } from '../../resources/statText.tsx';
import type { ObjectiveStats } from '../../types/api.ts';


export default function ObjectiveSlide() {
    const { role, objectives } = useStatsResources();

    const roleArr = role.read()
    const t = useStatText();
    const { _id, numGames: _numGames, ...objectiveCounts }: Partial<ObjectiveStats> = objectives.read()[0] ?? {};
    const riftGames = roleArr.filter(r => r._id !== "").reduce((sum, r) => sum + r.count, 0);

    const totalObjectives = Object.values(objectiveCounts).reduce((sum, count) => sum + (count || 0), 0);

    if (!riftGames || !totalObjectives) {
        return <EmptySlide eyebrow={t.objEmpty} message={t.objEmptyMessage} />;
    }

    return (
        <StatCard
            eyebrow={t.objEyebrow}
            title={t.objectives((Math.floor(totalObjectives / riftGames * 10) / 10).toLocaleString())}
            subtitle={t.objSubtitle(t.objectives(totalObjectives.toLocaleString()), riftGames)}
            media={
                <ObjectiveBubbleChart objectives={{
                    barons: objectiveCounts.barons,
                    dragons: objectiveCounts.dragons,
                    riftHeralds: objectiveCounts.riftHeralds,
                    voidGrubs: objectiveCounts.voidGrubs,
                    atakhan: objectiveCounts.atakhans,
                    towers: objectiveCounts.towers,
                    inhibitors: objectiveCounts.inhibitors
                }} />
            }
        />
    );
}
