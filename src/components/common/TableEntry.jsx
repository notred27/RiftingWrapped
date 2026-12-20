import React, { useMemo } from "react";

import { useStatsResources } from "../../resources/UserResourceContext.jsx";
import "./TableEntry.css";
import { formatOne } from '../../resources/format.js';
import { championId, useStatText } from '../../resources/statText.jsx';


// Only used if the current Data Dragon version can't be loaded. Icons for
// champions released after this patch won't exist at this version.
const FALLBACK_DDRAGON_VERSION = "16.19.1";

function championImgUrl(champion, version) {
	return `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${championId(champion)}.png`;
}

function useDdragonVersion() {
	const { lolVersion } = useStatsResources();
	try {
		return lolVersion.read()[0] || FALLBACK_DDRAGON_VERSION;
	} catch (thrown) {
		// Still loading: let Suspense wait for it, as it does for the other data.
		if (thrown instanceof Promise) throw thrown;
		// Data Dragon unreachable: show what icons we can rather than failing the slide.
		return FALLBACK_DDRAGON_VERSION;
	}
}



/* Match ids are "<PLATFORM>_<number>" (e.g. "EUN1_1234567890"), so the platform
   the game was played on comes from the id itself. Without this every match link
   pointed at /na/ regardless of where the player actually plays. */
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
	// The match link needs the player's Riot ID. Read it from the player record
	// rather than the match: only some older match documents stored a copy,
	// so links for every other match came out as ".../undefined-undefined/...".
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
			{/* {roleIconUrl && <span className="roleIcon"><img loading="lazy" src={roleIconUrl} alt={`${stats.position} icon`} /></span>} */}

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