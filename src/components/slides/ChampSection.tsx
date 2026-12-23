import { useStatsResources } from "../../resources/UserResourceContext.tsx";

import HorizontalBarChart from '../graphs/ChampGraph.tsx';
import StatCard from '../layout/StatCard.tsx';
import EmptySlide from '../layout/EmptySlide.tsx';
import { championId, useStatText } from '../../resources/statText.tsx';
import type { ChampionCount } from '../../types/api.ts';



export function calcTopChamps(champData: ChampionCount[]): [topNames: string[], topCounts: number[], allNames: string[], totalGames: number] {
	const champDict: Record<string, number> = {}
	let totalGames = 0

	champData.forEach(({ champion, count }) => {
		const id = championId(champion)
		champDict[id] = (champDict[id] || 0) + count
		totalGames += count
	})

	const top = Object.entries(champDict)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 10)

	return [top.map(([name]) => name), top.map(([, count]) => count), Object.keys(champDict), totalGames]
}


export default function ChampSection() {
	const { champ } = useStatsResources();
	const champData = champ.read();
	const t = useStatText();

	const [sortedNames, sortedCounts, , totalGames] = calcTopChamps(champData)
	const topChamp = sortedNames[0]
	const topCount = sortedCounts[0] ?? 0

	if (!topChamp) {
		return <EmptySlide eyebrow={t.champEmpty} title={t.noGamesYet} />;
	}

	return (
		<StatCard
			lead={
				<img
					className="champ-hero__splash"
					alt={t.splashAlt(t.champ(topChamp))}
					src={`https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${topChamp}_0.jpg`}
				/>
			}
			eyebrow={t.champEyebrow}
			title={t.champ(topChamp)}
			subtitle={t.champSubtitle(t.games(topCount), Math.round((topCount / totalGames) * 100))}
			media={
				<>
					<p className="slide-label">{t.mostPlayed}</p>
					<HorizontalBarChart champs={sortedNames.map(t.champ)} values={sortedCounts} />
				</>
			}
		/>
	);
}
