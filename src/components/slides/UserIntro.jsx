import { useContext } from "react";
import { Link } from "react-router-dom";

import { useStatsResources } from "./../../resources/UserResourceContext.jsx";
import { trackEvent } from "../../resources/analytics.js";
import './styles.css'
import StatCard from "../layout/StatCard.jsx";
import { NextSlide } from "../layout/SlideDeck.jsx";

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
    const next = useContext(NextSlide);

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

            <p className="intro-eyebrow">Rifting Wrapped {year}</p>
            <h1 className="intro-name">{userInfo.displayName}#{userInfo.tag}</h1>

            {!waiting && <>
                <p className="intro-headline">
                    {visitor
                        ? <>A look back at their <strong>League of Legends</strong> year, one stat at a time</>
                        : <>A look back at your <strong>League of Legends</strong> year, one stat at a time</>}
                </p>

                {/* A real button: a mouse can't swipe. Touch screens keep the swipe wording. */}
                <button type="button" className="intro-swipe-cue" onClick={(e) => { e.stopPropagation(); next?.(); }}>
                    <span className="intro-swipe-cue__touch">Swipe to continue</span>
                    <span className="intro-swipe-cue__mouse">Click or press → to continue</span>
                    <span className="intro-swipe-cue__chevron" aria-hidden="true">›</span>
                </button>

                {/* stopPropagation: a tap on these must not also trigger the deck's edge-tap navigation */}
                {visitor
                    ? <div className="intro-visitor-cta" onClick={(e) => e.stopPropagation()}>
                        <Link className="intro-link" to="/" onClick={() => trackEvent('viral_cta_click', { from: 'intro_slide' })}>
                            Make your own Wrapped ›
                        </Link>
                    </div>
                    : <div className="intro-visitor-cta" onClick={(e) => e.stopPropagation()}>
                        <Link className="intro-link" to={`/player/${userInfo.puuid}/week`} onClick={() => trackEvent('weekly_cta_click', { from: 'intro_slide' })}>
                            See your week on the Rift ›
                        </Link>
                    </div>
                }
            </>}
        </StatCard>
    );
}