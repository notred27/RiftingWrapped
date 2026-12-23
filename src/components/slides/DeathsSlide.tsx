import TableEntry from './../common/TableEntry.tsx';
import MapOverlay from './../graphs/MapOverlay.tsx';

import StatCard from '../layout/StatCard.tsx';
import StatGrid from '../layout/StatGrid.tsx';
import EmptySlide from '../layout/EmptySlide.tsx';

import { useStatsResources } from '../../resources/UserResourceContext.tsx';

import './KDAsection.css'
import { formatHours, formatOne } from '../../resources/format.ts';
import { useStatText, type StatText } from '../../resources/statText.tsx';

function formatTimeDead(seconds: number, t: StatText) {
    const minutes = Math.round(seconds / 60);
    return minutes < 300 ? t.min(minutes) : formatHours(seconds / 3600, t.hrs);
}

export default function DeathsSlide() {
    const { highestDeathGames, combatTotals } = useStatsResources();

    const combatStats = combatTotals.read()[0];
    const t = useStatText();
    if (!combatStats || !combatStats.numGames) {
        return <EmptySlide eyebrow={t.deathsEmpty} />;
    }

    const highestDeathGamesData = highestDeathGames.read().slice(0, 4);

    return (
        <StatCard
            eyebrow={t.deathsEyebrow}
            title={combatStats.totalDeaths.toLocaleString()}
            subtitle={t.deathsSubtitle}
            media={<MapOverlay type="deaths" />}
        >
            <StatGrid
                items={[
                    { label: t.deathsPerGame, value: formatOne(combatStats.totalDeaths / combatStats.numGames) },
                    { label: t.timeDead, value: formatTimeDead(combatStats.totalTimeDead, t) },
                ]}
            />

            <div>
                <p className="slide-label">{t.mostDeathGames}</p>
                {highestDeathGamesData.map((game, idx) => <TableEntry key={`Highest_Death_Entry_${idx}`} match={game} />)}
            </div>
        </StatCard>
    );
}
