import TableEntry from './../common/TableEntry.jsx';
import MapOverlay from './../graphs/MapOverlay.jsx';

import StatCard from '../layout/StatCard.jsx';
import StatGrid from '../layout/StatGrid.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';

import { useStatsResources } from '../../resources/UserResourceContext.jsx';

import './KDAsection.css';
import { formatOne } from '../../resources/format.js';
import { useStatText } from '../../resources/statText.jsx';

export default function KillsSlide({ puuid }) {
    const { highestKillGames, combatTotals } = useStatsResources();

    const combatStats = combatTotals.read()[0];
    const t = useStatText();
    if (!combatStats || !combatStats.numGames) {
        return <EmptySlide eyebrow={t.killsEmpty} />;
    }

    const highestKillGamesData = highestKillGames.read().slice(0, 4);

    return (
        <StatCard
            eyebrow={t.killsEyebrow}
            title={combatStats.totalKills.toLocaleString()}
            subtitle={t.killsSubtitle}
            media={<MapOverlay type="kills" />}
        >
            <StatGrid
                items={[
                    { label: t.killsPerGame, value: formatOne(combatStats.totalKills / combatStats.numGames) },
                    { label: t.killingSprees, value: combatStats.totalKillingSprees.toLocaleString() },
                    { label: t.towerTakedowns, value: combatStats.totalTowerTakedowns.toLocaleString() },
                ]}
            />

            <div>
                <p className="slide-label">{t.mostKillGames}</p>
                {highestKillGamesData.map((game, idx) => <TableEntry key={`Highest_Kill_Entry_${idx}`} puuid={puuid} match={game} />)}
            </div>
        </StatCard>
    );
}
