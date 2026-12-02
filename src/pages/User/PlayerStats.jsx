import { Suspense, useEffect, useMemo } from "react";

import { useParams, useSearchParams } from 'react-router-dom';

import { UserResourceProvider, useStatsResources } from "../../resources/UserResourceContext.jsx";
import CoverageNote from '../../components/common/CoverageNote.jsx';
import { isMyPlayer, rememberMyPlayer } from '../../resources/myPlayers.js';
import { trackEvent } from '../../resources/analytics.js';
import PlayerSEO from '../../components/common/PlayerSEO.jsx';

import ErrorBoundary from '../../components/error/ErrorBoundary.jsx';

import UserError from '../../components/error/UserError.jsx';

import UserIntro from '../../components/slides/UserIntro.jsx';
import UserIntroFallback from '../../components/slides/UserIntroFallback.jsx';

import ChampSection from '../../components/slides/ChampSection.jsx';
import ChampRosterSection from '../../components/slides/ChampRosterSection.jsx';
import DamageSection from '../../components/slides/DamageSection.jsx';
import DateSection from '../../components/slides/DateSection.jsx';
import FFSection from '../../components/slides/FFSection.jsx';
import KDAsection from '../../components/slides/KDAsection.jsx';
import LaneSection from '../../components/slides/PingSlide.jsx';
import TotalTimeBreakdown from '../../components/slides/TotalTimeBreakdown.jsx';

import './PlayerStats.css'



import SlideDeck from "../../components/layout/SlideDeck.jsx";

import KillsSlide from "../../components/slides/KillsSlide.jsx";
import DeathsSlide from "../../components/slides/DeathsSlide.jsx";
import RoleSlide from "../../components/slides/RoleSlide.jsx";
import CsSlide from "../../components/slides/CsSlide.jsx";
import ObjectiveSlide from "../../components/slides/ObjectiveSlide.jsx";
import TimeSpentSlide from "../../components/slides/TimeSpentSlide.jsx";
import SummaryCard from "../../components/slides/SummaryCard.jsx";
import { WRAP_YEAR } from '../../resources/wrapYear.js';


function DeckCoverage({ year }) {
	const { user } = useStatsResources();
	return <CoverageNote matchCap={user.read().matchCap} year={year} />;
}

function PlayerStats() {
	const { puuid } = useParams();
	const [searchParams] = useSearchParams();
	const year = searchParams.get('year') || String(WRAP_YEAR);
	const fromShare = searchParams.get('from') === 'share';
	const fromReadyEmail = searchParams.get('utm_source') === 'ready_email';

	// The player themselves, or a friend following a shared link? Owners are
	// remembered when they search for themselves (and when they open the
	// "your Wrapped is ready" email, possibly on another device).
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

							<KillsSlide puuid={puuid} year={year} />
							<KDAsection puuid={puuid} year={year} />
							<DeathsSlide puuid={puuid} year={year} />
							<FFSection />

							<RoleSlide puuid={puuid} />
							<CsSlide puuid={puuid} />
							<ObjectiveSlide puuid={puuid} />

							<LaneSection puuid={puuid} />
							<TimeSpentSlide puuid = {puuid} />
							{/* Summary first, then the ask to share: people see the payoff
							    before being asked to post it. */}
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