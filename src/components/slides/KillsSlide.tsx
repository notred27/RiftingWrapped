import TableEntry from './../common/TableEntry.tsx';
import MapOverlay from './../graphs/MapOverlay.tsx';

import StatCard from '../layout/StatCard.tsx';
import StatGrid from '../layout/StatGrid.tsx';
import EmptySlide from '../layout/EmptySlide.tsx';

import { useStatsResources } from '../../resources/UserResourceContext.tsx';

import './KDAsection.css';
import { formatOne } from '../../resources/format.ts';
import { useStatText } from '../../resources/statText.tsx';

export default function KillsSlide() {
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
                {highestKillGamesData.map((game, idx) => <TableEntry key={`Highest_Kill_Entry_${idx}`} match={game} />)}
            </div>
        </StatCard>
    );
}
