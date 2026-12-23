import { useStatsResources } from '../../resources/UserResourceContext.tsx';

import ObjectiveBubbleChart from './../graphs/ObjectiveBubbleChart.jsx';
import StatCard from '../layout/StatCard.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';
import { useStatText } from '../../resources/statText.jsx';


export default function ObjectiveSlide() {
    const { role, objectives } = useStatsResources();

    const roleArr = role.read()
    const t = useStatText();
    // Copy rather than mutate: these objects come from the shared resource cache,
    // so writing to them leaks into every other slide that reads the same data.
    const { _id, numGames: _numGames, ...objectiveCounts } = objectives.read()[0] ?? {};
    const riftGames = roleArr.filter(r => r._id !== "").reduce((sum, r) => sum + r.count, 0);

    const totalObjectives = Object.values(objectiveCounts).reduce((sum, count) => sum + (parseInt(count, 10) || 0), 0);

    if (!riftGames || !totalObjectives) {
        return <EmptySlide eyebrow={t.objEmpty} message={t.objEmptyMessage} />;
    }

    return (
        <StatCard
            eyebrow={t.objEyebrow}
            title={t.objectives((Math.floor(totalObjectives / riftGames * 10) / 10).toLocaleString())}
            subtitle={t.objSubtitle(t.objectives(totalObjectives.toLocaleString()), riftGames.toLocaleString())}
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
