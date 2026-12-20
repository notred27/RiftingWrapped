import TableEntry from '../common/TableEntry.jsx';
import KDAgraph from '../graphs/KDAgraph.jsx'
import StatCard from '../layout/StatCard.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';

import { useStatsResources } from '../../resources/UserResourceContext.jsx';

import './KDAsection.css'
import { useStatText } from '../../resources/statText.jsx';

const pct = (part, whole) => (whole > 0 ? Math.round(part / whole * 1000) / 10 : 0);

export default function KDAsection({ puuid }) {
    const { combatTotals, killFreq, deathFreq, kda } = useStatsResources();

    const combatStats = combatTotals.read()[0];
    const t = useStatText();
    if (!combatStats || !combatStats.numGames) {
        return <EmptySlide eyebrow={t.kdaEmpty} />;
    }

    const killFreqArr = killFreq.read();
    const deathFreqArr = deathFreq.read();
    const kdaGames = kda.read();

    const positiveWinRate = pct(combatStats.positiveWR, combatStats.totalPositiveGames);
    const negativeWinRate = pct(combatStats.negativeWR, combatStats.totalNegativeGames);

    return (
        <StatCard
            eyebrow={t.kdaEyebrow}
            title={`${positiveWinRate}%`}
            subtitle={combatStats.totalNegativeGames > 0
                ? t.kdaSubtitle(t.games(combatStats.totalPositiveGames), negativeWinRate, t.games(combatStats.totalNegativeGames))
                : t.kdaSubtitleNeverNegative(t.games(combatStats.totalPositiveGames))}
            media={
                <>
                    <p className="slide-label">{t.kdaChart}</p>
                    <KDAgraph kills={killFreqArr} deaths={deathFreqArr} />
                </>
            }
        >
            <div className="kda-split">
                {kdaGames.bestKDA?.stats && (
                    <div className="kda-split__col">
                        <p className="slide-label">{t.bestKda}</p>
                        <TableEntry puuid={puuid} match={kdaGames.bestKDA} />
                    </div>
                )}
                {kdaGames.worstKDA?.stats && (
                    <div className="kda-split__col">
                        <p className="slide-label">{t.worstKda}</p>
                        <TableEntry puuid={puuid} match={kdaGames.worstKDA} />
                    </div>
                )}
            </div>
        </StatCard>
    );
}
