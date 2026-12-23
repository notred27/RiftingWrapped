import { Suspense, useEffect, useMemo } from "react";

import { useParams, useSearchParams } from 'react-router-dom';

import { UserResourceProvider, useStatsResources } from "../../resources/UserResourceContext.tsx";
import CoverageNote from '../../components/common/CoverageNote.tsx';
import { isMyPlayer, rememberMyPlayer } from '../../resources/myPlayers.ts';
import { trackEvent } from '../../resources/analytics.ts';
import PlayerSEO from '../../components/common/PlayerSEO.tsx';

import ErrorBoundary from '../../components/error/ErrorBoundary.tsx';

import UserError from '../../components/error/UserError.tsx';

import UserIntro from '../../components/slides/UserIntro.tsx';
import UserIntroFallback from '../../components/slides/UserIntroFallback.tsx';

import ChampSection from '../../components/slides/ChampSection.tsx';
import ChampRosterSection from '../../components/slides/ChampRosterSection.tsx';
import DamageSection from '../../components/slides/DamageSection.tsx';
import DateSection from '../../components/slides/DateSection.tsx';
import FFSection from '../../components/slides/FFSection.tsx';
import KDAsection from '../../components/slides/KDAsection.tsx';
import LaneSection from '../../components/slides/PingSlide.tsx';
import TotalTimeBreakdown from '../../components/slides/TotalTimeBreakdown.tsx';

import './PlayerStats.css'



import SlideDeck from "../../components/layout/SlideDeck.tsx";

import KillsSlide from "../../components/slides/KillsSlide.tsx";
import DeathsSlide from "../../components/slides/DeathsSlide.tsx";
import RoleSlide from "../../components/slides/RoleSlide.tsx";
import CsSlide from "../../components/slides/CsSlide.tsx";
import ObjectiveSlide from "../../components/slides/ObjectiveSlide.tsx";
import TimeSpentSlide from "../../components/slides/TimeSpentSlide.tsx";
import SummaryCard from "../../components/slides/SummaryCard.tsx";
import { WRAP_YEAR } from '../../resources/wrapYear.ts';


function DeckCoverage({ year }: { year: string }) {
	const { user } = useStatsResources();
	return <CoverageNote matchCap={user.read().matchCap} year={year} />;
}

function PlayerStats() {
	const { puuid = '' } = useParams();
	const [searchParams] = useSearchParams();
	const year = searchParams.get('year') || String(WRAP_YEAR);
	const fromShare = searchParams.get('from') === 'share';
	const fromReadyEmail = searchParams.get('utm_source') === 'ready_email';

	// The ready email may open on a device that doesn't know its owner yet.
	const isOwner = useMemo(() => {
		if (fromReadyEmail) rememberMyPlayer(puuid);
		return isMyPlayer(puuid);
	}, [puuid, fromReadyEmail]);

	useEffect(() => {
		if (fromShare) trackEvent('shared_link_visit', { owner: isOwner });
	}, [fromShare, isOwner]);

	return (
		<>
			<PlayerSEO puuid={puuid} year={year} />

			<UserResourceProvider puuid={puuid} year={year} prefetch>
				<ErrorBoundary fallback={(err) => <UserError error={err} />}>
					<Suspense fallback={<UserIntroFallback year={year} />}>

						<SlideDeck renderFallback={() => <UserIntroFallback year={year} />} note={<DeckCoverage year={year} />}>

							<UserIntro year={year} visitor={!isOwner} />

							<ChampSection />
							<ChampRosterSection />
							<DateSection />
							<DamageSection />

							<KillsSlide />
							<KDAsection />
							<DeathsSlide />
							<FFSection />

							<RoleSlide />
							<CsSlide />
							<ObjectiveSlide />

							<LaneSection />
							<TimeSpentSlide />
							<SummaryCard year={year} visitor={!isOwner} />

							<TotalTimeBreakdown puuid={puuid} year={year} isOwner={isOwner} />
						</SlideDeck>

					</Suspense>
				</ErrorBoundary>
			</UserResourceProvider>
		</>
	);
}

export default PlayerStats;