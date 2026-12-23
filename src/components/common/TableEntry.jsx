import React, { useMemo } from "react";

import { useStatsResources } from "../../resources/UserResourceContext.tsx";
import "./TableEntry.css";
import { formatOne } from '../../resources/format.ts';
import { championId, useStatText } from '../../resources/statText.jsx';


// Fallback when the current Data Dragon version can't be loaded.
const FALLBACK_DDRAGON_VERSION = "16.19.1";

function championImgUrl(champion, version) {
	return `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${championId(champion)}.png`;
}

function useDdragonVersion() {
	const { lolVersion } = useStatsResources();
	try {
		return lolVersion.read()[0] || FALLBACK_DDRAGON_VERSION;
	} catch (thrown) {
		// Still loading: let Suspense handle it.
		if (thrown instanceof Promise) throw thrown;
		return FALLBACK_DDRAGON_VERSION;
	}
}



/* Match ids start with the platform: "EUN1_1234567890". */
const PLATFORM_TO_REGION = {
	NA1: "na",
	EUW1: "euw",
	EUN1: "eune",
	KR: "kr",
	BR1: "br",
	JP1: "jp",
	LA1: "lan",
	LA2: "las",
	OC1: "oce",
	OC2: "oce",
	TR1: "tr",
	RU: "ru",
	PH2: "ph",
	SG2: "sg",
	TH2: "th",
	TW2: "tw",
	VN2: "vn",
	ME1: "me",
};

function TableEntryInner({ match }) {
	const stats = match.stats;
	// Riot ID from the player record: most match documents don't store it.
	const { user } = useStatsResources();
	const player = user.read();
	const ddragonVersion = useDdragonVersion();
	const t = useStatText();

	const { dateStr, durationMinutes, champUrl, kdaDisplay } = useMemo(() => {
		const date = new Date(match.matchInfo.gameCreated);
		const dateStr = date.toLocaleDateString(t.locale, { month: 'short', day: 'numeric' });
		const durationMinutes = Math.floor(match.matchInfo.gameDuration / 60);
		const champUrl = championImgUrl(stats.champion, ddragonVersion);
		const kdaDisplay = formatOne(stats.kda);

		return { dateStr, durationMinutes, champUrl, kdaDisplay };
	}, [match, stats, ddragonVersion, t]);

	const openMatch = () => {
		const [platform, matchNumber] = String(match.matchId).split("_");
		const region = PLATFORM_TO_REGION[String(platform).toUpperCase()] || "na";
		window.open(
			`https://mobalytics.gg/lol/match/${region}/${encodeURIComponent(player.displayName)}-${encodeURIComponent(player.tag)}/${matchNumber}`,
			"_blank",
			"noopener,noreferrer"
		);
	};

	return (
		<div
			className="compact-entry"
			onClick={openMatch}
			role="button"
			tabIndex={0}
		>


			<img loading="lazy" src={champUrl} alt={t.champ(stats.champion)} className="champion-icon-table" />

			<div className="compact-entry-meta">
				<span className="compact-entry-date">{dateStr} · {t.min(durationMinutes)}</span>
				<span className="compact-entry-kda">{stats.kills} / {stats.deaths} / {stats.assists}</span>
			</div>


			<div className="compact-entry-meta" style={{textAlign:"right"}}>
				<span className="compact-entry-date">{t.queues[match.queueId]}</span>
				<span className="compact-entry-kda">{t.kda(kdaDisplay)}</span>
			</div>
		
		</div>
	);
}

const TableEntry = React.memo(TableEntryInner, (prevProps, nextProps) => {
	if (prevProps.match === nextProps.match && prevProps.puuid === nextProps.puuid && prevProps.variant === nextProps.variant) return true;

	const a = prevProps.match.stats;
	const b = nextProps.match.stats;
	return (
		prevProps.puuid === nextProps.puuid &&
		prevProps.variant === nextProps.variant &&
		a.kills === b.kills &&
		a.deaths === b.deaths &&
		a.assists === b.assists &&
		a.champion === b.champion
	);
});

export default TableEntry;