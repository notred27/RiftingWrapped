import TableEntry from './../common/TableEntry.jsx';
import MapOverlay from './../graphs/MapOverlay.jsx';

import StatCard from '../layout/StatCard.jsx';
import StatGrid from '../layout/StatGrid.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';

import { useStatsResources } from '../../resources/UserResourceContext.jsx';

import './KDAsection.css'
import { formatHours, formatOne } from '../../resources/format.js';

function formatTimeDead(seconds) {
    const minutes = Math.round(seconds / 60);
    return minutes < 300 ? `${minutes} min` : formatHours(seconds / 3600);
}

export default function DeathsSlide({ puuid }) {
    const { highestDeathGames, combatTotals } = useStatsResources();

    const combatStats = combatTotals.read()[0];
    if (!combatStats || !combatStats.numGames) {
        return <EmptySlide eyebrow="Deaths" />;
    }

    const highestDeathGamesData = highestDeathGames.read().slice(0, 4);

    return (
        <StatCard
            eyebrow="But you also died"
            title={combatStats.totalDeaths.toLocaleString()}
            subtitle="times, and here's where it kept happening"
            media={<MapOverlay type="deaths" />}
        >
            <StatGrid
                items={[
                    { label: "Deaths per game", value: formatOne(combatStats.totalDeaths / combatStats.numGames) },
                    { label: "Time spent dead", value: formatTimeDead(combatStats.totalTimeDead) },
                ]}
            />

            <div>
                <p className="slide-label">Your games with the most deaths</p>
                {highestDeathGamesData.map((game, idx) => <TableEntry key={`Highest_Death_Entry_${idx}`} puuid={puuid} match={game} />)}
            </div>
        </StatCard>
    );
}
