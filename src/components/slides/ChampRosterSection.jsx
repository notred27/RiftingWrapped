import { useEffect, useState } from 'react';

import { useStatsResources } from "../../resources/UserResourceContext.jsx";

import ChampGrid from '../graphs/ChampGrid.jsx';
import StatCard from '../layout/StatCard.jsx';
import { calcTopChamps } from './ChampSection.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';
import { useStatText } from '../../resources/statText.jsx';


export default function ChampRosterSection() {
	const { lolVersion, champ } = useStatsResources();
	const version = lolVersion.read()[0];
	const champData = champ.read();
	const t = useStatText();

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
		return <EmptySlide eyebrow={t.rosterEmpty} />;
	}

	return (
		<StatCard
			eyebrow={playedChamps.length === 1 ? t.rosterOne : t.rosterMany}
			title={t.champions(playedChamps.length)}
			subtitle={t.rosterSubtitle(rosterPercent, allChampions.length)}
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
