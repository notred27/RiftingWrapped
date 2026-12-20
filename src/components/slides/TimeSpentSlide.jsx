import { useStatsResources } from "../../resources/UserResourceContext.jsx";

import TotalTimeGraph from "../graphs/TotalTimeGraph.jsx"
import StatCard from "../layout/StatCard.jsx";
import StatGrid from "../layout/StatGrid.jsx";
import EmptySlide from "../layout/EmptySlide.jsx";
import { useStatText } from '../../resources/statText.jsx';

const hours = (seconds) => Math.floor((seconds || 0) / 3600);
const hoursOneDp = (seconds) => Math.round((seconds || 0) / 360) / 10;

export default function TimeSpentSlide() {
    const { timeBreakdownStats } = useStatsResources();
    const timeArr = timeBreakdownStats.read()[0];
    const t = useStatText();

    if (!timeArr || !timeArr.totalPlaytime) {
        return <EmptySlide eyebrow={t.timeEmpty} />;
    }

    const totalTime = hours(timeArr.totalPlaytime);
    const totalTimeInRanked = hours(timeArr.totalRankedTime);
    const totalTimeInRift = hours(timeArr.totalSummonersRift);
    const otherModes = Math.max(0, totalTime - totalTimeInRanked - totalTimeInRift);

    const timeLabels = t.timeLabels;
    const timeBreakdown = [
        hoursOneDp(timeArr.totalTimeDead),
        hoursOneDp(timeArr.timeCCingOthers),
        hoursOneDp(timeArr.totalRoamTime),
        hoursOneDp(timeArr.barons * 40),
        hoursOneDp(timeArr.barons * 180),
        hoursOneDp(timeArr.dragons * 50),
    ];

    return (
        <StatCard
            eyebrow={t.timeEyebrow}
            title={totalTime >= 1 ? t.hours(totalTime) : t.minutes(Math.round(timeArr.totalPlaytime / 60))}
            subtitle={totalTime >= 24
                ? t.timeSubtitleLong(Math.floor(totalTime / 8), Math.floor(totalTime / 24))
                : t.timeSubtitle}
            media={
                <>
                    <p className="slide-label">{t.timeChart}</p>
                    <TotalTimeGraph times={timeBreakdown} labels={timeLabels} />
                </>
            }
        >
            <StatGrid
                items={[
                    { label: t.ranked, value: t.hrs(totalTimeInRanked) },
                    { label: t.unrankedRift, value: t.hrs(totalTimeInRift) },
                    { label: t.otherModes, value: t.hrs(otherModes) },
                ]}
            />
        </StatCard>
    );
}
