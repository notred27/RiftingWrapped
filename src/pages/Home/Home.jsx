import { useEffect, useState } from 'react';

import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';

import { fetchCached } from '../../resources/fetchCached';
import { trackEvent } from '../../resources/analytics';
import { isWrapReady } from '../../resources/playerStatus';
import { rememberMyPlayer } from '../../resources/myPlayers.js';
import { findOrRegisterPlayer, parseRiotId } from '../../resources/findOrRegisterPlayer.js';

import UserSearchBar from '../../components/common/UserSearchBar';
import PlayerMarquee from '../../components/common/PlayerMarquee';
import GenericSearch from '../../components/common/GenericSearch';
import ErrorBoundary from '../../components/error/ErrorBoundary';
import JsonLd from '../../components/common/JsonLd.jsx';
import AdSlot from '../../components/common/AdSlot.jsx';
import WeeklyTopPlayers from './WeeklyTopPlayers.jsx';
import KofiBadge from './KofiBadge.jsx';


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


export default function Home() {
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
                setSelectedPlayer("Enter your Riot ID as Game Name#Tag (e.g. Faker#KR1).");
                setIsLoading(false);
                return;
            }

            const [displayName, tag] = riotId;
            setSelectedPlayer(displayName);
            trackEvent('search_submit', { region });

            const { puuid, status } = await findOrRegisterPlayer(displayName, tag, region,
                () => setSelectedPlayer(`Registering ${displayName}... this can take a minute.`));

            trackEvent('search_success', { region, ready: isWrapReady(status), mode });
            rememberMyPlayer(puuid);
            if (!isWrapReady(status)) navigate(`/addPlayer/${puuid}?year=${WRAP_YEAR}`);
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
                <link rel="canonical" href={`https://www.riftingwrapped.com/`} />
                <title>{`Rifting Wrapped ${WRAP_YEAR} | League of Legends Wrapped & LoL Stats`}</title>
                <meta name="description" content={`Your League of Legends Wrapped and ${WRAP_YEAR} recap: top champions, best and worst games, hours played and a shareable year in review. Free LoL stats, updated daily.`} />

                <meta property="og:title" content={`Rifting Wrapped ${WRAP_YEAR} | League of Legends Wrapped & LoL Stats`} />
                <meta property="og:description" content={`Your LoL year in review: top champions, best (and worst) games, and exactly how many hours you've spent on the Rift in ${WRAP_YEAR}.`} />
                <meta property="og:url" content="https://www.riftingwrapped.com/" />

                <link
                    rel="preload"
                    as="image"
                    href={bg_image}
                    type="image/webp"
                    fetchpriority="high"
                />
            </Helmet>
            <JsonLd data={HOME_JSON_LD} />

            {/* Temporary: remove once new players get their whole year again. */}
            <p className="home-notice">
                <strong>High traffic:</strong> new Wrappeds currently start from your newest 50 games. On European servers they may take two to three days to be ready; other regions are usually much quicker. We hope to add older games once traffic settles.
            </p>

            <div className="heroContainer">
                <img className="heroOverlay" src={bg_image} alt="" aria-hidden="true" />
                <div className="hero-main">
                <div className="heroText">
                    <div className="hero-copy">
                        <h1>Your Stats on the Rift, <span className="hero-title-accent">Unwrapped</span></h1>
                        <p style={{textWrap:"pretty"}}>
                            How many hours have you really spent on League? Enter your Riot ID for a LoL recap of your champs, best and worst games, and time on the Rift: your {WRAP_YEAR} year in review, or just this week. Updated daily.
                        </p>
                    </div>


                    <div className="hero-form-wrap">

                        <form onSubmit={fetchPlayer} className="searchForm">
                            <div className="hero-mode" role="group" aria-label="Recap length">
                                <button type="button" aria-pressed={mode === 'year'} onClick={() => setMode('year')}>{WRAP_YEAR} Wrapped</button>
                                <button type="button" aria-pressed={mode === 'week'} onClick={() => setMode('week')}>This week</button>
                            </div>
                            <div className="hero-search-row">
                                <span className="hero-search-box">
                                    {/* <span className="hero-search-corner hero-search-corner--tl" />
                                    <span className="hero-search-corner hero-search-corner--tr" />
                                    <span className="hero-search-corner hero-search-corner--bl" />
                                    <span className="hero-search-corner hero-search-corner--br" /> */}
                                    <ErrorBoundary fallback={(err) => <GenericSearch error={err} />}>
                                        <UserSearchBar />
                                    </ErrorBoundary>
                                </span>

                                <button type="submit" id="submitBtn" className="btn btn--primary btn--pill">
                                    {/* Both labels are laid out so the button keeps the wider one's size; only the current one shows. */}
                                    <span className="submit-labels">
                                        <span className={mode === 'year' ? '' : 'is-hidden'}>Unwrap my stats</span>
                                        <span className={mode === 'week' ? '' : 'is-hidden'}>Unwrap my week</span>
                                    </span>
                                </button>
                            </div>

                            {/* <p className="hero-search-note">No login required. We only use your public match history.</p> */}
                        </form>

                        {selectedPlayer && !isLoading && <p className="search-error">{selectedPlayer}</p>}
                        {isLoading &&

                            <p className="loading-text">
                                Loading {selectedPlayer}'s stats…
                            </p>

                        }
                    </div>

                </div>
                </div>

                <div className="marquee-section">
                    <div className="marquee-frame">
                        <h2 className="hero-join-line">
                            Join over {numUsers >= 1000 ? `${(Math.floor(numUsers / 100) / 10).toFixed(1)}k` : numUsers} players already tracking their stats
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

