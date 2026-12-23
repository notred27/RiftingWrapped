import { useStatsResources } from "../../resources/UserResourceContext.tsx";

import HorizontalBarChart from '../graphs/ChampGraph.jsx';
import StatCard from '../layout/StatCard.jsx';
import EmptySlide from '../layout/EmptySlide.tsx';
import { championId, useStatText } from '../../resources/statText.tsx';



export function calcTopChamps(champData) {
	const champDict = {}
	let totalGames = 0

	champData.forEach(({ champion, count }) => {
		const id = championId(champion)
		champDict[id] = (champDict[id] || 0) + count
		totalGames += count
	})

	const champNames = Object.keys(champDict)
	const champVals = champNames.map(name => champDict[name])
	const sorted = champNames
		.map((name, i) => ({ name, count: champVals[i] }))
		.sort((a, b) => b.count - a.count)
		.slice(0, 10)

	const sortedNames = sorted.map(item => item.name)
	const sortedCounts = sorted.map(item => item.count)

	return [sortedNames, sortedCounts, champNames, totalGames]
}


export default function ChampSection() {
	const { champ } = useStatsResources();
	const champData = champ.read();
	const t = useStatText();

	const [sortedNames, sortedCounts, , totalGames] = calcTopChamps(champData)
	const topChamp = sortedNames[0]
	const topCount = sortedCounts[0]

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
