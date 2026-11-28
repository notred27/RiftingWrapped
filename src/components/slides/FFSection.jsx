import { useStatsResources } from "./../../resources/UserResourceContext.jsx";

import StatCard from "../layout/StatCard.jsx";
import StatGrid from "../layout/StatGrid.jsx";
import EmptySlide from "../layout/EmptySlide.jsx";

import FFGraph from "../graphs/FFGraph.jsx";

import './styles.css'
import { formatHours } from '../../resources/format.js';

export default function FFSection() {
    const { forfeit } = useStatsResources();
    const ffData = forfeit.read()[0];

    if (!ffData || !ffData.numSurrenders) {
        return <EmptySlide eyebrow="Surrenders" title="No surrenders" message="Every game you played went the distance. Respect." />;
    }

    const youFFd = ffData.numSurrenders - ffData.numSurrendersWon;
    const enemiesFFd = ffData.numSurrendersWon;

    // Estimate time saved: surrendered games vs. your average full-length game.
    // This can come out negative (surrendered games that still ran long), in
    // which case the tile is left out rather than showing "-2.49 hrs".
    const fullGames = ffData.numGames - ffData.numSurrenders;
    const avgFullGame = fullGames > 0 ? ffData.totalNonSurrenderTime / fullGames : 0;
    const hoursSaved = (avgFullGame * ffData.numSurrenders - ffData.totalSurrenderTime) / 3600;

    const times = (n) => (n === 1 ? "1 time" : `${n.toLocaleString()} times`);
    const ratio = (a, b) => `${(a / b).toFixed(1)}×`;

    let eyebrow = "This year,";
    let title = `${ffData.numSurrenders} surrenders`;
    let subtitle = "decided your games early";
    if (youFFd > 0 && enemiesFFd > 0) {
        if (enemiesFFd >= youFFd) {
            eyebrow = "Enemies surrendered to you";
            title = times(enemiesFFd);
            subtitle = `${ratio(enemiesFFd, youFFd)} as often as your team gave up (${youFFd})`;
        } else {
            eyebrow = "Your team surrendered";
            title = times(youFFd);
            subtitle = `${ratio(youFFd, enemiesFFd)} as often as enemies gave up on you (${enemiesFFd})`;
        }
    }

    const tiles = [{ label: "Ended at the 15-min vote", value: `${ffData.gamesEndingBefore16} games` }];
    if (hoursSaved > 0) tiles.push({ label: "Saved vs. playing them out", value: formatHours(hoursSaved) });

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
