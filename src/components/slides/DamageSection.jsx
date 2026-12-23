import { lazy, Suspense } from 'react';
import { useStatsResources } from "./../../resources/UserResourceContext.tsx";

import StatCard from '../layout/StatCard.jsx';
import StatGrid from '../layout/StatGrid.jsx';
import EmptySlide from '../layout/EmptySlide.tsx';
import { useStatText } from '../../resources/statText.tsx';

const StackedDamageChart = lazy(() => import('./../graphs/StackedDamageChart.jsx'));

export default function DamageSection() {
    const { damage } = useStatsResources();
    const damageStats = damage.read()[0];
    const t = useStatText();

    if (!damageStats) {
        return <EmptySlide eyebrow={t.damageEmpty} />;
    }

    const dealt = damageStats.physicalDamageDealt + damageStats.trueDamageDealt + damageStats.magicDamageDealt;
    const taken = damageStats.physicalDamageTaken + damageStats.trueDamageTaken + damageStats.magicDamageTaken;

    return (
        <StatCard
            eyebrow={t.damageEyebrow}
            title={dealt >= 1e6 ? t.million(dealt) : dealt.toLocaleString()}
            subtitle={t.damageSubtitle(Math.floor(damageStats.avgDealt || 0).toLocaleString())}
            media={
                <Suspense fallback={<div style={{ width: "100%", height: "200px" }} />}>
                    <p className="slide-label">{t.damageByType}</p>
                    <StackedDamageChart
                        damageDealt={[damageStats.physicalDamageDealt, damageStats.trueDamageDealt, damageStats.magicDamageDealt]}
                        damageTaken={[damageStats.physicalDamageTaken, damageStats.trueDamageTaken, damageStats.magicDamageTaken]}
                    />
                </Suspense>
            }
        >
            <StatGrid
                items={[
                    { label: t.damageTaken, value: taken.toLocaleString() },
                    { label: t.timeCC, value: t.min(Math.floor(damageStats.timeCC / 60)) },
                ]}
            />
        </StatCard>
    );
}
