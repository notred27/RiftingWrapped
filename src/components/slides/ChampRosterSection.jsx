import { useEffect, useState } from 'react';

import { useStatsResources } from "../../resources/UserResourceContext.jsx";

import ChampGrid from '../graphs/ChampGrid.jsx';
import StatCard from '../layout/StatCard.jsx';
import { calcTopChamps } from './ChampSection.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';


export default function ChampRosterSection() {
	const { lolVersion, champ } = useStatsResources();
	const version = lolVersion.read()[0];
	const champData = champ.read();

	const [allChampions, setAllChampions] = useState([]);

	useEffect(() => {
		async function fetchChampionData() {
			try {
				const champRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`);
				const champJson = await champRes.json();

				const champList = Object.values(champJson.data).map(champ => ({
					id: champ.id,
					name: champ.name
				}));

				setAllChampions(champList);
			} catch (error) {
				console.error('Failed to fetch champion data:', error);
			}
		}

		fetchChampionData();
	}, [version]);


	const [, , playedChamps] = calcTopChamps(champData)
	const rosterPercent = allChampions.length
		? Math.round((playedChamps.length / allChampions.length) * 100)
		: 0;

	if (playedChamps.length === 0) {
		return <EmptySlide eyebrow="Your champion pool" />;
	}

	return (
		<StatCard
			eyebrow={playedChamps.length === 1 ? "You stuck with just" : "You played"}
			title={playedChamps.length === 1 ? '1 champion' : `${playedChamps.length} champions`}
			subtitle={`${rosterPercent}% of the ${allChampions.length}-champion roster`}
		>

			<div>
				<ChampGrid
					allChampions={allChampions}
					playedChampions={playedChamps}
					champData={champData}
					version={version}
				/>
			</div>

		</StatCard>
		);
}
