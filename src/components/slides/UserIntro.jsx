import { Link } from "react-router-dom";

import { useStatsResources } from "./../../resources/UserResourceContext.jsx";
import { trackEvent } from "../../resources/analytics.js";
import './styles.css'
import StatCard from "../layout/StatCard.jsx";

/**
 * `waiting` is for the page shown while a new player's matches are still being
 * processed: there's no deck to swipe through yet, so the "let's dive in"
 * headline and swipe cue are left out.
 *
 * `visitor` is for someone viewing another player's Wrapped (usually from a
 * shared link): their intro wording changes and it offers to make their own.
 */
export default function UserIntro({ year, waiting = false, visitor = false }) {
    const { user } = useStatsResources();
    const userInfo = user.read();

    return (
        <StatCard className="intro-card">
            {/* <span className="intro-badge">
                <span className="capsule">Rifting Wrapped {year}</span>
            </span> */}

            <div className="intro-avatar-wrap">
                <img
                    src={userInfo.icon}
                    alt="user icon"
                    className="intro-avatar"
                />
                <span className="intro-level-badge">Lvl {userInfo.level}</span>
            </div>

            <p className="intro-eyebrow">Hey there</p>
            <h1 className="intro-name">{userInfo.displayName}#{userInfo.tag}</h1>

            {!waiting && <>
                <p className="intro-headline">
                    {visitor
                        ? <>Let's dive into their <strong>League of Legends</strong> performance in <strong>{year}</strong>!</>
                        : <>Let's dive into your <strong>League of Legends</strong> performance in <strong>{year}</strong>!</>}
                </p>

                <span className="intro-swipe-cue">
                    Swipe to continue
                    <span className="intro-swipe-cue__chevron" aria-hidden="true">›</span>
                </span>

                {/* stopPropagation: a tap on these must not also trigger the deck's edge-tap navigation */}
                {visitor
                    ? <div className="intro-visitor-cta" onClick={(e) => e.stopPropagation()}>
                        <Link className="btn btn--secondary" to="/" onClick={() => trackEvent('viral_cta_click', { from: 'intro_slide' })}>
                            Make your own Wrapped
                        </Link>
                    </div>
                    : <div className="intro-visitor-cta" onClick={(e) => e.stopPropagation()}>
                        <Link className="btn btn--secondary" to={`/player/${userInfo.puuid}/week`} onClick={() => trackEvent('weekly_cta_click', { from: 'intro_slide' })}>
                            See your week on the Rift ›
                        </Link>
                    </div>
                }
            </>}
        </StatCard>
    );
}