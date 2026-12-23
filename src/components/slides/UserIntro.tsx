import { useContext } from "react";
import { Link } from "react-router-dom";

import { useStatsResources } from "./../../resources/UserResourceContext.tsx";
import { trackEvent } from "../../resources/analytics.ts";
import './styles.css'
import StatCard from "../layout/StatCard.tsx";
import { NextSlide } from "../layout/SlideDeck.tsx";
import { useStatText } from '../../resources/statText.tsx';

/**
 * `waiting`: the player is still being processed, so there's no deck to swipe yet.
 * `visitor`: someone viewing another player's Wrapped.
 */
export default function UserIntro({ year, waiting = false, visitor = false }: { year: string; waiting?: boolean; visitor?: boolean }) {
    const { user } = useStatsResources();
    const userInfo = user.read();
    const next = useContext(NextSlide);
    const t = useStatText();

    return (
        <StatCard className="intro-card">

            <div className="intro-avatar-wrap">
                <img
                    src={userInfo.icon ?? undefined}
                    alt={t.userIcon}
                    className="intro-avatar"
                />
                {userInfo.level != null && <span className="intro-level-badge">{t.level(userInfo.level)}</span>}
            </div>

            <p className="intro-eyebrow">Rifting Wrapped {year}</p>
            <h1 className="intro-name">{userInfo.displayName}#{userInfo.tag}</h1>

            {!waiting && <>
                <p className="intro-headline">
                    {visitor ? t.introHeadlineVisitor : t.introHeadline}
                </p>

                {/* A mouse can't swipe, so it gets a button. */}
                <button type="button" className="intro-swipe-cue" onClick={(e) => { e.stopPropagation(); next?.(); }}>
                    <span className="intro-swipe-cue__touch">{t.swipe}</span>
                    <span className="intro-swipe-cue__mouse">{t.clickNext}</span>
                    <span className="intro-swipe-cue__chevron" aria-hidden="true">›</span>
                </button>

                {/* stopPropagation: keeps taps from changing slide */}
                {visitor
                    ? <div className="intro-visitor-cta" onClick={(e) => e.stopPropagation()}>
                        <Link className="intro-link" to="/" onClick={() => trackEvent('viral_cta_click', { from: 'intro_slide' })}>
                            {t.makeYourOwnLink}
                        </Link>
                    </div>
                    : <div className="intro-visitor-cta" onClick={(e) => e.stopPropagation()}>
                        <Link className="intro-link" to={`/player/${userInfo.puuid}/week`} onClick={() => trackEvent('weekly_cta_click', { from: 'intro_slide' })}>
                            {t.seeYourWeekLink}
                        </Link>
                    </div>
                }
            </>}
        </StatCard>
    );
}