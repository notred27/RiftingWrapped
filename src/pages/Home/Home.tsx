import { useEffect, useState, type FormEvent } from 'react';

import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';

import Button from '../../components/ui/Button.tsx';
import Toggle from '../../components/ui/Toggle.tsx';
import { fetchCached } from '../../resources/fetchCached.ts';
import { trackEvent } from '../../resources/analytics.ts';
import { isWrapReady } from '../../resources/playerStatus.ts';
import { rememberMyPlayer } from '../../resources/myPlayers.ts';
import { SignUpError, findOrRegisterPlayer, parseRiotId } from '../../resources/findOrRegisterPlayer.ts';
import { riotSignInEnabled } from '../../resources/riotSignIn.ts';
import RiotSignInButton from '../../components/common/RiotSignInButton.tsx';

import UserSearchBar from '../../components/common/UserSearchBar.tsx';
import PlayerMarquee from '../../components/common/PlayerMarquee.tsx';
import GenericSearch from '../../components/common/GenericSearch.tsx';
import ErrorBoundary from '../../components/error/ErrorBoundary.tsx';
import JsonLd, { ORGANIZATION } from '../../components/common/JsonLd.tsx';
import AdSlot from '../../components/common/AdSlot.tsx';
import WeeklyTopPlayers from './WeeklyTopPlayers.tsx';
import KofiBadge from './KofiBadge.tsx';
import { KOFI_URL } from '../../resources/kofi.ts';
import { HOME_TEXT, type HomeText } from './homeText.ts';
import { LOCALES, alternateLinks, localePath, rememberLang, type Lang } from '../../resources/locales.tsx';
import type { Period, UserCount } from '../../types/api.ts';


import bg_image from '../../images/Jax_0.webp';
import './Home.css';
import { WRAP_YEAR } from '../../resources/wrapYear.ts';

const SITE_URL = 'https://www.riftingwrapped.com/';

// WebSite names the site in search results; WebApplication describes the tool;
// Organization gives Google the logo and the site's other profiles.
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
            publisher: { '@id': ORGANIZATION['@id'] },
        },
        ORGANIZATION,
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




/** The current value of a search box field (GenericSearch, UserSearchBar). */
function fieldValue(id: 'nameInput' | 'regionSelect') {
    return (document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)?.value;
}

/** The message for a failed sign-up (a SignUpError's code) in the page's language. */
function signUpErrorText(err: unknown, t: HomeText, riotId: string) {
    switch (err instanceof SignUpError ? err.code : undefined) {
        case 'no_riot_id': return t.errNoRiotId(riotId);
        case 'wrong_region': return t.errWrongRegion(riotId);
        case 'riot_busy': return t.errBusy;
        case 'too_many': return t.errTooMany;
        case 'bad_id': return t.idHelp;
        default: return t.errGeneric;
    }
}

/** The home page, in English or one of the translated landing pages (`lang`, see resources/locales.tsx). */
export default function Home({ lang = 'en' }: { lang?: Lang }) {
    const t = HOME_TEXT[lang];

    // Opening a landing page is a language choice: the stat pages it leads to follow it.
    useEffect(() => { rememberLang(lang); }, [lang]);
    const [numUsers, setNumUsers] = useState(Number(import.meta.env.REACT_APP_USER_COUNT) || 920);
    const [selectedPlayer, setSelectedPlayer] = useState('');
    // While searching: what's happening ("Registering…", a countdown while Riot is busy).
    const [progress, setProgress] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    // Which recap the search opens: the year's Wrapped or this week's recap.
    const [mode, setMode] = useState<Period>('year');
    const navigate = useNavigate();



    useEffect(() => {
        fetchCached<UserCount>(`${import.meta.env.REACT_APP_API_ENDPOINT}/users/count`, `user-count`)
            .then((res) => setNumUsers(res.count))
            .catch((err) => console.warn('Failed to fetch user count:', err));
    }, [])




    const fetchPlayer = async (e: FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setSelectedPlayer("");

        try {
            const region = fieldValue('regionSelect') ?? '';
            const riotId = parseRiotId(fieldValue('nameInput'));

            if (!riotId) {
                setSelectedPlayer(t.idHelp);
                setIsLoading(false);
                return;
            }

            const [displayName, tag] = riotId;
            setProgress(t.loading(displayName));
            trackEvent('search_submit', { region, lang, mode });

            const { puuid, status } = await findOrRegisterPlayer(displayName, tag, region,
                () => setProgress(t.registering(displayName)),
                (seconds) => setProgress(t.busyWait(seconds)));

            trackEvent('search_success', { region, ready: isWrapReady(status), mode });
            rememberMyPlayer(puuid);
            // A new player waits first; `recap=week` sends them on to the weekly recap once ready.
            if (!isWrapReady(status)) navigate(`/addPlayer/${puuid}?year=${WRAP_YEAR}${mode === 'week' ? '&recap=week' : ''}`);
            else navigate(mode === 'week' ? `/player/${puuid}/week` : `/player/${puuid}?year=${WRAP_YEAR}`);
        } catch (err) {
            console.error(err);
            setSelectedPlayer(signUpErrorText(err, t, (fieldValue('nameInput') ?? '').trim()));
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
                    fetchPriority="high"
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
                            <Toggle
                                quiet
                                className="hero-mode"
                                label={t.modeLabel}
                                options={[{ id: 'year', label: t.modeYear(WRAP_YEAR) }, { id: 'week', label: t.modeWeek }]}
                                value={mode}
                                onChange={setMode}
                            />
                            <div className="hero-search-row">
                                <span className="hero-search-box">
                                    {/* <span className="hero-search-corner hero-search-corner--tl" />
                                    <span className="hero-search-corner hero-search-corner--tr" />
                                    <span className="hero-search-corner hero-search-corner--bl" />
                                    <span className="hero-search-corner hero-search-corner--br" /> */}
                                    <ErrorBoundary fallback={() => <GenericSearch />}>
                                        <UserSearchBar placeholder={t.placeholder} defaultRegion={LOCALES[lang].region()} />
                                    </ErrorBoundary>
                                </span>
                            </div>

                            {/* Search and Riot sign-in side by side, under the Riot ID box. */}
                            <div className="hero-actions">
                                <Button type="submit" id="submitBtn" variant="primary" pill>
                                    {/* Both labels are laid out so the button keeps the wider one's size; only the current one shows. */}
                                    <span className="submit-labels">
                                        <span className={mode === 'year' ? '' : 'is-hidden'}>{t.submitYear}</span>
                                        <span className={mode === 'week' ? '' : 'is-hidden'}>{t.submitWeek}</span>
                                    </span>
                                </Button>
                                {riotSignInEnabled && (
                                    <>
                                        <span className="riot-signin-or">{t.riotOr}</span>
                                        <RiotSignInButton
                                            label={t.riotSignIn}
                                            placement="home"
                                            options={() => ({ mode, lang, region: fieldValue('regionSelect') })}
                                        />
                                    </>
                                )}
                            </div>

                            {/* <p className="hero-search-note">No login required. We only use your public match history.</p> */}
                        </form>

                        {selectedPlayer && !isLoading && <p className="search-error">{selectedPlayer}</p>}
                        {isLoading &&

                            <p className="loading-text" aria-live="polite">
                                {progress}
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

