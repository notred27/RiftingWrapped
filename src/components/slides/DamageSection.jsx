import { lazy, Suspense } from 'react';
import { useStatsResources } from "./../../resources/UserResourceContext.jsx";

import StatCard from '../layout/StatCard.jsx';
import StatGrid from '../layout/StatGrid.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';

const StackedDamageChart = lazy(() => import('./../graphs/StackedDamageChart.jsx'));

export default function DamageSection() {
    const { damage } = useStatsResources();
    const damageStats = damage.read()[0];

    if (!damageStats) {
        return <EmptySlide eyebrow="Damage dealt to champions" />;
    }

    const dealt = damageStats.physicalDamageDealt + damageStats.trueDamageDealt + damageStats.magicDamageDealt;
    const taken = damageStats.physicalDamageTaken + damageStats.trueDamageTaken + damageStats.magicDamageTaken;

    return (
        <StatCard
            eyebrow="You dealt a total of"
            title={dealt >= 1e6 ? `${(dealt / 1e6).toFixed(1)} million` : dealt.toLocaleString()}
            subtitle={<>damage to champions · <strong>{Math.floor(damageStats.avgDealt || 0).toLocaleString()}</strong> per game</>}
            media={
                <Suspense fallback={<div style={{ width: "100%", height: "200px" }} />}>
                    <p className="slide-label">Damage by type</p>
                    <StackedDamageChart
                        damageDealt={[damageStats.physicalDamageDealt, damageStats.trueDamageDealt, damageStats.magicDamageDealt]}
                        damageTaken={[damageStats.physicalDamageTaken, damageStats.trueDamageTaken, damageStats.magicDamageTaken]}
                    />
                </Suspense>
            }
        >
            <StatGrid
                items={[
                    { label: "Damage taken", value: taken.toLocaleString() },
                    { label: "Time spent CC'ing enemies", value: `${Math.floor(damageStats.timeCC / 60).toLocaleString()} min` },
                ]}
            />
        </StatCard>
    );
}
