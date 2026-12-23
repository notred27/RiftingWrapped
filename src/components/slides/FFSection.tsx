import { useStatsResources } from "./../../resources/UserResourceContext.tsx";

import StatCard from "../layout/StatCard.tsx";
import StatGrid from "../layout/StatGrid.tsx";
import EmptySlide from "../layout/EmptySlide.tsx";

import FFGraph from "../graphs/FFGraph.tsx";

import './styles.css'
import { formatHours } from '../../resources/format.ts';
import { useStatText } from '../../resources/statText.tsx';

export default function FFSection() {
    const { forfeit } = useStatsResources();
    const ffData = forfeit.read()[0];
    const t = useStatText();

    if (!ffData || !ffData.numSurrenders) {
        return <EmptySlide eyebrow={t.ffEmptyEyebrow} title={t.ffEmptyTitle} message={t.ffEmptyMessage} />;
    }

    const youFFd = ffData.numSurrenders - ffData.numSurrendersWon;
    const enemiesFFd = ffData.numSurrendersWon;

    // Surrendered games vs. an average full-length one. Can be negative; the tile is then left out.
    const fullGames = ffData.numGames - ffData.numSurrenders;
    const avgFullGame = fullGames > 0 ? ffData.totalNonSurrenderTime / fullGames : 0;
    const hoursSaved = (avgFullGame * ffData.numSurrenders - ffData.totalSurrenderTime) / 3600;

    const ratio = (a: number, b: number) => t.ratio((a / b).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

    let eyebrow = t.ffThisYear;
    let title = t.surrenders(ffData.numSurrenders);
    let subtitle = t.ffDecided;
    if (youFFd > 0 && enemiesFFd > 0) {
        if (enemiesFFd >= youFFd) {
            eyebrow = t.enemiesFF;
            title = t.times(enemiesFFd);
            subtitle = t.ffMoreThanUs(ratio(enemiesFFd, youFFd), youFFd);
        } else {
            eyebrow = t.teamFF;
            title = t.times(youFFd);
            subtitle = t.ffMoreThanThem(ratio(youFFd, enemiesFFd), enemiesFFd);
        }
    }

    const tiles = [{ label: t.ended15, value: t.games(ffData.gamesEndingBefore16) }];
    if (hoursSaved > 0) tiles.push({ label: t.savedTime, value: formatHours(hoursSaved, t.hrs) });

    return (
        <StatCard
            eyebrow={eyebrow}
            title={title}
            subtitle={subtitle}
            media={<FFGraph youFFd={youFFd} enemiesFFd={enemiesFFd} />}
        >
            <StatGrid items={tiles} />
        </StatCard>
    );
}
