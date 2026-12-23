import { Suspense, lazy } from 'react';
import { useStatsResources } from "./../../resources/UserResourceContext.tsx";

import StatCard from '../layout/StatCard.tsx';
import StatGrid from '../layout/StatGrid.tsx';
import EmptySlide from '../layout/EmptySlide.tsx';

import './styles.css'
import { useStatText } from '../../resources/statText.tsx';


const CalanderGraph = lazy(() => import('./../graphs/CalanderGraph.tsx'));

export default function DateSection() {
    const { date } = useStatsResources();
    const monthlyStats = date.read();
    const t = useStatText();

    const dates = Array<number>(12).fill(0);
    let totalGames = 0;
    let totalUniqueDays = 0;

    for (const entry of monthlyStats) {
        const month = entry._id.month - 1;
        dates[month] = entry.uniqueDays;

        totalGames += entry.totalMatches;
        totalUniqueDays += entry.uniqueDays;
    }

    if (!totalGames || !totalUniqueDays) {
        return <EmptySlide eyebrow={t.dateEyebrow} title={t.games(0)} message={t.dateEmptyMessage} />;
    }

    return (
        <StatCard
            eyebrow={t.dateEyebrow}
            title={t.games(totalGames)}
            subtitle={t.dateSubtitle(totalUniqueDays)}
            media={
                <Suspense fallback={<div style={{ width: "100%", height: "200px" }} />}>
                    <p className="slide-label">{t.daysByMonth}</p>
                    <CalanderGraph dates={dates} />
                </Suspense>
            }
        >
            <StatGrid
                items={[
                    { label: t.gamesPerDay, value: (Math.round(totalGames / totalUniqueDays * 10) / 10).toLocaleString() },
                    { label: t.playedEvery, value: t.everyDays((Math.round(3650 / totalUniqueDays) / 10).toLocaleString(undefined, { minimumFractionDigits: 1 })) },
                ]}
            />
        </StatCard>
    );
}
