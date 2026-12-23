import TableEntry from './../common/TableEntry.jsx';
import MapOverlay from './../graphs/MapOverlay.jsx';

import StatCard from '../layout/StatCard.jsx';
import StatGrid from '../layout/StatGrid.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';

import { useStatsResources } from '../../resources/UserResourceContext.tsx';

import './KDAsection.css'
import { formatHours, formatOne } from '../../resources/format.js';
import { useStatText } from '../../resources/statText.jsx';

function formatTimeDead(seconds, t) {
    const minutes = Math.round(seconds / 60);
    return minutes < 300 ? t.min(minutes) : formatHours(seconds / 3600, t.hrs);
}

export default function DeathsSlide({ puuid }) {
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
                {highestDeathGamesData.map((game, idx) => <TableEntry key={`Highest_Death_Entry_${idx}`} puuid={puuid} match={game} />)}
            </div>
        </StatCard>
    );
}
