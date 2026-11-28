import TableEntry from './../common/TableEntry.jsx';
import MapOverlay from './../graphs/MapOverlay.jsx';

import StatCard from '../layout/StatCard.jsx';
import StatGrid from '../layout/StatGrid.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';

import { useStatsResources } from '../../resources/UserResourceContext.jsx';

import './KDAsection.css';
import { formatOne } from '../../resources/format.js';

export default function KillsSlide({ puuid }) {
    const { highestKillGames, combatTotals } = useStatsResources();

    const combatStats = combatTotals.read()[0];
    if (!combatStats || !combatStats.numGames) {
        return <EmptySlide eyebrow="Champions killed" />;
    }

    const highestKillGamesData = highestKillGames.read().slice(0, 4);

    return (
        <StatCard
            eyebrow="You took down"
            title={combatStats.totalKills.toLocaleString()}
            subtitle="enemy champions this year"
            media={<MapOverlay type="kills" />}
        >
            <StatGrid
                items={[
                    { label: "Kills per game", value: formatOne(combatStats.totalKills / combatStats.numGames) },
                    { label: "Killing sprees", value: combatStats.totalKillingSprees.toLocaleString() },
                    { label: "Tower takedowns", value: combatStats.totalTowerTakedowns.toLocaleString() },
                ]}
            />

            <div>
                <p className="slide-label">Your games with the most kills</p>
                {highestKillGamesData.map((game, idx) => <TableEntry key={`Highest_Kill_Entry_${idx}`} puuid={puuid} match={game} />)}
            </div>
        </StatCard>
    );
}
