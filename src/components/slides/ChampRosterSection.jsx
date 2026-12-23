import { useMemo } from 'react';

import { useStatsResources } from "../../resources/UserResourceContext.tsx";

import ChampGrid from '../graphs/ChampGrid.jsx';
import StatCard from '../layout/StatCard.jsx';
import { calcTopChamps } from './ChampSection.jsx';
import EmptySlide from '../layout/EmptySlide.jsx';
import { CHAMPION_IDS, useStatText } from '../../resources/statText.jsx';


export default function ChampRosterSection() {
	const { lolVersion, champ } = useStatsResources();
	const version = lolVersion.read()[0];
	const champData = champ.read();
	const t = useStatText();

	// Memoized: the grid resets its scroll whenever these lists change identity.
	const playedChamps = useMemo(() => calcTopChamps(champData)[2], [champData]);
	// Every champion, named in the page's language and in that order. A champion
	// newer than championNames.json still counts once someone has played it.
	const allChampions = useMemo(() => (
		[...new Set([...CHAMPION_IDS, ...playedChamps])]
			.map(id => ({ id, name: t.champ(id) }))
			.sort((a, b) => a.name.localeCompare(b.name, t.locale))
	), [playedChamps, t]);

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
