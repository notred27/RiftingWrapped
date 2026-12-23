import { useStatsResources } from '../../resources/UserResourceContext.tsx';

import TableEntry from './../common/TableEntry.tsx';
import StatCard from '../layout/StatCard.tsx';
import StatGrid from '../layout/StatGrid.tsx';
import EmptySlide from '../layout/EmptySlide.tsx';
import { useStatText } from '../../resources/statText.tsx';


export default function CsSlide() {
    const { cs } = useStatsResources();
    const csArr = cs.read();
    const t = useStatText();
    const stats = csArr.stats?.[0];

    if (!stats || !stats.numGames) {
        return <EmptySlide eyebrow={t.csEmpty} />;
    }

    const avgCs = Math.floor((stats.totalMinions + stats.totalJungleMinions) / stats.numGames * 10) / 10;

    return (
        <StatCard
            eyebrow={t.csEyebrow}
            title={`${avgCs.toLocaleString()} CS`}
            subtitle={t.csSubtitle}
            media={csArr.bestCs?.length > 0 && (
                <>
                    <p className="slide-label">{t.bestCs}</p>
                    {csArr.bestCs.map((game, idx) => <TableEntry key={`Highest_CS_Entry_${idx}`} match={game} />)}
                </>
            )}
        >
            <StatGrid items={[
                { label: t.minions, value: stats.totalMinions.toLocaleString() },
                { label: t.jungleMonsters, value: stats.totalJungleMinions.toLocaleString() },
                { label: t.lowCs, value: stats.lowCsGames.toLocaleString() },
            ]} />

            <p className="slide-note">{t.csNote}</p>
        </StatCard>
    );
}
