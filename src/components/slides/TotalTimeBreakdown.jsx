import { useState } from "react";
import { Link } from "react-router-dom";

import { useStatsResources } from "../../resources/UserResourceContext.jsx";
import { trackEvent } from "../../resources/analytics.js";

import SharePreviewCard from "../common/SharePreviewCard.jsx";
import StatCard from "../layout/StatCard.jsx";
import { useStatText } from '../../resources/statText.jsx';


/**
 * Last slide. For the player themselves it's "share your Wrapped"; for a
 * friend who arrived from a shared link (`isOwner` false) it leads with
 * "make your own" instead, which is how shared links turn into new sign-ups.
 */
export default function TotalTimeBreakdown({ puuid, year, isOwner = true }) {
    const { cardPreview, timeBreakdownStats } = useStatsResources();
    const cardInfo = cardPreview.read();
    const timeArr = timeBreakdownStats.read()[0];
    const t = useStatText();

    const totalTime = Math.floor((timeArr?.totalPlaytime ?? 0) / 3600);



    // Served by the API's share page (proxied through the site's domain), which
    // gives Discord/X/etc. a preview image of these stats, then redirects here.
    const shareUrl = `https://www.riftingwrapped.com/s/${year}/${puuid}` + (t.lang === 'en' ? '' : `/${t.lang}`); // preview text in the sharer's language
    const shareText = isOwner
        ? t.shareTextOwner(totalTime)
        : t.shareTextVisitor(cardInfo["username"], totalTime);

    const [copied, setCopied] = useState(false);
    const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

    const nativeShare = async () => {
        trackEvent('share', { method: 'native' });
        try {
            await navigator.share({ title: t.myWrapped, text: shareText, url: shareUrl });
        } catch {
            // User dismissed the share sheet - nothing to do.
        }
    };

    const copyLink = async () => {
        trackEvent('share', { method: 'copy_link' });
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            window.prompt(t.copyPrompt, shareUrl);
        }
    };

    const popup = (url, height = 500, width = 600) => {
        window.open(url, '', `menubar=no,toolbar=no,resizable=yes,scrollbars=yes,height=${height},width=${width}`);
    };

    const networks = [
        { method: 'reddit', label: 'Reddit', url: `https://www.reddit.com/submit?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(shareText)}`, h: 600, w: 800 },
        { method: 'twitter', label: 'X / Twitter', url: `https://twitter.com/share?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}` },
        { method: 'facebook', label: 'Facebook', url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}` },
    ];

    return (
        <StatCard
            eyebrow={isOwner ? t.shareEyebrow : t.shareEyebrowVisitor(cardInfo["username"])}
            title={isOwner ? t.shareTitle : t.shareTitleVisitor}
            subtitle={isOwner ? t.shareSubtitle : t.shareSubtitleVisitor}
            media={
                <SharePreviewCard
                    username={cardInfo["username"]}
                    hoursPlayed={cardInfo["hoursPlayed"]}
                    champName={cardInfo["champName"]}
                    matchCap={cardInfo["matchCap"]}
                    shareUrl={shareUrl}
                    year={year}
                />
            }
        >
            {/* stopPropagation: taps here must not also trigger the deck's edge-tap navigation */}
            <div className="share-actions" onClick={(e) => e.stopPropagation()}>
                <div className="share-actions__primary">
                    {!isOwner &&
                        <Link className="btn btn--primary" to="/" onClick={() => trackEvent('viral_cta_click', { from: 'share_slide_visitor' })}>
                            {t.makeYourOwn}
                        </Link>
                    }
                    {canNativeShare &&
                        <button type="button" className={`btn ${isOwner ? 'btn--primary' : 'btn--secondary'}`} onClick={nativeShare}>
                            {t.share}
                        </button>
                    }
                    <button type="button" className={`btn ${canNativeShare || !isOwner ? 'btn--secondary' : 'btn--primary'}`} onClick={copyLink} aria-live="polite">
                        {copied ? t.linkCopied : t.copyLink}
                    </button>
                </div>

                {/* Buttons, not links: Analytics records where an outside link
                    leads, and these addresses carry the player ID. */}
                {isOwner && <div className="share-actions__networks">
                    {networks.map(n => (
                        <button
                            key={n.method}
                            type="button"
                            className="btn btn--secondary"
                            onClick={() => { trackEvent('share', { method: n.method }); popup(n.url, n.h, n.w); }}
                        >
                            {n.label}
                        </button>
                    ))}
                </div>}

                {/* The recap that keeps changing: a reason to come back after the year's Wrapped. */}
                {isOwner &&
                    <Link
                        className="weekly-cta"
                        to={`/player/${puuid}/week`}
                        onClick={() => trackEvent('weekly_cta_click', { from: 'share_slide', owner: true })}
                    >
                        <span className="weekly-cta__text">
                            <strong>{t.weeklyCtaTitle}</strong>
                            <span>{t.weeklyCtaText}</span>
                        </span>
                        <span className="weekly-cta__arrow" aria-hidden="true">›</span>
                    </Link>
                }

                {isOwner &&
                    <p className="slide-note">
                        {t.friendLookup} <Link className="text-link" to="/" onClick={() => trackEvent('viral_cta_click', { from: 'share_slide' })}>{t.lookThemUp}</Link>
                    </p>
                }
            </div>
        </StatCard>
    )
}
