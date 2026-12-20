import { useEffect, useState } from 'react';

import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';

import { fetchCached } from '../../resources/fetchCached';
import { trackEvent } from '../../resources/analytics';
import { isWrapReady } from '../../resources/playerStatus';
import { rememberMyPlayer } from '../../resources/myPlayers.js';
import { findOrRegisterPlayer, parseRiotId } from '../../resources/findOrRegisterPlayer.js';
import { riotSignInEnabled, startRiotSignIn } from '../../resources/riotSignIn.js';

import UserSearchBar from '../../components/common/UserSearchBar';
import PlayerMarquee from '../../components/common/PlayerMarquee';
import GenericSearch from '../../components/common/GenericSearch';
import ErrorBoundary from '../../components/error/ErrorBoundary';
import JsonLd from '../../components/common/JsonLd.jsx';
import AdSlot from '../../components/common/AdSlot.jsx';
import WeeklyTopPlayers from './WeeklyTopPlayers.jsx';
import KofiBadge from './KofiBadge.jsx';
import { KOFI_URL } from '../../resources/kofi.js';
import { HOME_TEXT } from './homeText.js';
import { LOCALES, alternateLinks, localePath } from '../../resources/locales.jsx';


import bg_image from '../../images/Jax_0.webp';
import './Home.css';
import { WRAP_YEAR } from '../../resources/wrapYear.js';

const SITE_URL = 'https://www.riftingwrapped.com/';

// WebSite names the site in search results; WebApplication describes the tool.
const HOME_JSON_LD = {
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'WebSite',
            '@id': `${SITE_URL}#website`,
            url: SITE_URL,
            name: 'Rifting Wrapped',
            alternateName: ['RiftingWrapped', 'LoL Wrapped'],
            inLanguage: 'en',
        },
        {
            '@type': 'WebApplication',
            '@id': `${SITE_URL}#app`,
            url: SITE_URL,
            name: 'Rifting Wrapped',
            description: 'A League of Legends year in review: top champions, hours played, best and worst games and a shareable recap.',
            applicationCategory: 'EntertainmentApplication',
            operatingSystem: 'Any',
            browserRequirements: 'Requires JavaScript',
            isAccessibleForFree: true,
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
            isPartOf: { '@id': `${SITE_URL}#website` },
        },
    ],
};




/** The home page, in English or one of the translated landing pages (`lang`, see resources/locales.jsx). */
export default function Home({ lang = 'en' }) {
    const t = HOME_TEXT[lang];
    const [numUsers, setNumUsers] = useState(Number(import.meta.env.REACT_APP_USER_COUNT) || 920);
    const [selectedPlayer, setSelectedPlayer] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    // Which recap the search opens: the year's Wrapped or this week's recap.
    const [mode, setMode] = useState('year');
    const navigate = useNavigate();



    useEffect(() => {
        fetchCached(`${import.meta.env.REACT_APP_API_ENDPOINT}/users/count`, `user-count`)
            .then((res) => setNumUsers(res.count))
            .catch((err) => console.warn('Failed to fetch user count:', err));
    }, [])




    const fetchPlayer = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setSelectedPlayer("");

        try {
            const region = document.getElementById("regionSelect").value;
            const riotId = parseRiotId(document.getElementById("nameInput").value);

            if (!riotId) {
                setSelectedPlayer(t.idHelp);
                setIsLoading(false);
                return;
            }

            const [displayName, tag] = riotId;
            setSelectedPlayer(displayName);
            trackEvent('search_submit', { region, lang, mode });

            const { puuid, status } = await findOrRegisterPlayer(displayName, tag, region,
                () => setSelectedPlayer(t.registering(displayName)));

            trackEvent('search_success', { region, ready: isWrapReady(status), mode });
            rememberMyPlayer(puuid);
            // A new player waits first; `recap=week` sends them on to the weekly recap once ready.
            if (!isWrapReady(status)) navigate(`/addPlayer/${puuid}?year=${WRAP_YEAR}${mode === 'week' ? '&recap=week' : ''}`);
            else navigate(mode === 'week' ? `/player/${puuid}/week` : `/player/${puuid}?year=${WRAP_YEAR}`);
        } catch (err) {
            console.error(err);
            setSelectedPlayer(err.message || "Unexpected error. Please try again later.");
        } finally {
            setIsLoading(false);
        }
    };



    return (
        <>
            <Helmet defer={false}>
                <html lang={LOCALES[lang].hreflang} />
                {alternateLinks(lang)}
                <title>{t.title(WRAP_YEAR)}</title>
                <meta name="description" content={t.description(WRAP_YEAR)} />

                <meta property="og:title" content={t.title(WRAP_YEAR)} />
                <meta property="og:description" content={t.ogDescription(WRAP_YEAR)} />
                <meta property="og:url" content={`https://www.riftingwrapped.com${localePath(lang)}`} />

                <link
                    rel="preload"
                    as="image"
                    href={bg_image}
                    type="image/webp"
                    fetchpriority="high"
                />
            </Helmet>
            {lang === 'en' && <JsonLd data={HOME_JSON_LD} />}

            {/* Temporary: remove once new players get their whole year again. */}
            <p className="home-notice">
                <strong>{t.noticeLabel}</strong> {t.notice}{' '}
                <a
                    href={KOFI_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent('kofi_click', { placement: 'notice' })}
                >
                    {t.noticeKofi}
                </a>
            </p>

            <div className="heroContainer">
                <img className="heroOverlay" src={bg_image} alt="" aria-hidden="true" />
                <div className="hero-main">
                <div className="heroText">
                    <div className="hero-copy">
                        <h1>{t.heading}<span className="hero-title-accent">{t.headingAccent}</span></h1>
                        <p style={{textWrap:"pretty"}}>
                            {t.intro(WRAP_YEAR)}
                        </p>
                    </div>


                    <div className="hero-form-wrap">

                        <form onSubmit={fetchPlayer} className="searchForm">
                            <div className="hero-mode" role="group" aria-label={t.modeLabel}>
                                <button type="button" aria-pressed={mode === 'year'} onClick={() => setMode('year')}>{t.modeYear(WRAP_YEAR)}</button>
                                <button type="button" aria-pressed={mode === 'week'} onClick={() => setMode('week')}>{t.modeWeek}</button>
                            </div>
                            <div className="hero-search-row">
                                <span className="hero-search-box">
                                    {/* <span className="hero-search-corner hero-search-corner--tl" />
                                    <span className="hero-search-corner hero-search-corner--tr" />
                                    <span className="hero-search-corner hero-search-corner--bl" />
                                    <span className="hero-search-corner hero-search-corner--br" /> */}
                                    <ErrorBoundary fallback={(err) => <GenericSearch error={err} />}>
                                        <UserSearchBar placeholder={t.placeholder} defaultRegion={LOCALES[lang].region()} />
                                    </ErrorBoundary>
                                </span>
                            </div>

                            {/* Search and Riot sign-in side by side, under the Riot ID box. */}
                            <div className="hero-actions">
                                <button type="submit" id="submitBtn" className="btn btn--primary btn--pill">
                                    {/* Both labels are laid out so the button keeps the wider one's size; only the current one shows. */}
                                    <span className="submit-labels">
                                        <span className={mode === 'year' ? '' : 'is-hidden'}>{t.submitYear}</span>
                                        <span className={mode === 'week' ? '' : 'is-hidden'}>{t.submitWeek}</span>
                                    </span>
                                </button>
                                {riotSignInEnabled && (
                                    <>
                                        <span className="riot-signin-or">{t.riotOr}</span>
                                        <button
                                            type="button"
                                            className="btn btn--pill riot-signin-btn"
                                            onClick={() => {
                                                trackEvent('riot_signin_start', { lang, mode });
                                                startRiotSignIn({ mode, lang, region: document.getElementById('regionSelect')?.value });
                                            }}
                                        >
                                            {/* Riot's fist mark, as served on riotgames.com. */}
                                            <svg className="riot-signin-icon" viewBox="0 0 176.14 165" aria-hidden="true" focusable="false">
                                                <path fill="currentColor" d="M98.77.33 0 46.07l24.61 93.66 18.73-2.3-5.15-58.89 6.15-2.74L54.96 136l32.01-3.93-5.69-65 6.09-2.71 11.68 66.23 32.38-3.98-6.23-71.25 6.16-2.74 12.77 72.43 32.01-3.93V19.71L98.77.33zm2.32 142.05 1.63 9.22 73.42 12.24v-30.68l-75.01 9.22h-.04z" />
                                            </svg>
                                            {t.riotSignIn}
                                        </button>
                                    </>
                                )}
                            </div>

                            {/* <p className="hero-search-note">No login required. We only use your public match history.</p> */}
                        </form>

                        {selectedPlayer && !isLoading && <p className="search-error">{selectedPlayer}</p>}
                        {isLoading &&

                            <p className="loading-text">
                                {t.loading(selectedPlayer)}
                            </p>

                        }
                    </div>

                </div>
                </div>

                <div className="marquee-section">
                    <div className="marquee-frame">
                        <h2 className="hero-join-line">
                            {t.join(numUsers >= 1000 ? `${(Math.floor(numUsers / 100) / 10).toFixed(1)}k` : numUsers)}
                        </h2>
                        <div className="marquee-clip">
                            <PlayerMarquee />
                        </div>
                    </div>
                </div>

            </div>

            <section className="home-lb-section">
                <WeeklyTopPlayers />
            </section>

            {/* Below the search and the leaderboard, so it never competes with signing up. */}
            <AdSlot slot={import.meta.env.REACT_APP_ADSENSE_SLOT_HOME} />

            <KofiBadge />
        </>
    );
}

