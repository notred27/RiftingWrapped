import { lazy, useEffect } from 'react';

import { Helmet } from 'react-helmet-async';
import { Navigate, Route, Routes, useLocation, useNavigationType, useParams } from 'react-router-dom';

import ConsentBanner from './components/common/ConsentBanner.tsx';
import SiteFooter from './components/layout/SiteFooter.tsx';
import SiteHeader from './components/layout/SiteHeader.tsx';
import { usePageTracking } from './resources/usePageTracking.ts';
import { LOCALES, TRANSLATED } from './resources/locales.tsx';

const Home = lazy(() => import('./pages/Home/Home.tsx'));
const FAQ = lazy(() => import('./pages/Policy/FAQ.tsx'));
const TOS = lazy(() => import('./pages/Policy/TOS.tsx'));
const Privacy = lazy(() => import('./pages/Policy/Privacy.tsx'));
const HowItWorks = lazy(() => import('./pages/Policy/HowItWorks.tsx'));
const About = lazy(() => import('./pages/Policy/About.tsx'));
const AddingPlayer = lazy(() => import('./pages/User/AddingPlayer.tsx'));
const RiotCallback = lazy(() => import('./pages/User/RiotCallback.tsx'));
const PlayerStats = lazy(() => import('./pages/User/PlayerStats.tsx'));
const WeeklyRecap = lazy(() => import('./pages/Weekly/WeeklyRecap.tsx'));
const Leaderboards = lazy(() => import('./pages/Leaderboards/Leaderboards.tsx'));
const FriendBoard = lazy(() => import('./pages/Leaderboards/FriendBoard.tsx'));
const LeagueStats = lazy(() => import('./pages/Stats/LeagueStats.tsx'));
const ChampionStats = lazy(() => import('./pages/Stats/ChampionStats.tsx'));
const NotFound = lazy(() => import('./pages/NotFound.tsx'));



/**
 * Share links (/s/<year>/<puuid>) are normally proxied by AWS Amplify to the
 * API's share page, which serves link-preview tags and then redirects to the
 * Wrapped. If a request reaches the app instead (e.g. before that rewrite is
 * set up), still take the visitor to the Wrapped.
 */
function ShareRedirect() {
    const { year, puuid } = useParams();
    return <Navigate to={`/player/${puuid}?year=${year}&from=share`} replace />;
}

/** A weekly recap's share link (/s/week/<puuid>/<Monday>), when it reaches the app: open that week. */
function WeekShareRedirect() {
    const { puuid, start } = useParams();
    const monday = new Date(`${start}T00:00:00`);
    const now = new Date();
    const thisMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const weeksAgo = Math.max(0, Math.round((thisMonday.getTime() - monday.getTime()) / (7 * 24 * 3600 * 1000))) || 0;
    return <Navigate to={`/player/${puuid}/week?${weeksAgo ? `week=${weeksAgo}&` : ''}from=share`} replace />;
}

/** Board invites (/b/<id>) work the same way, proxied to the API's invite page. */
function InviteRedirect() {
    const { boardId } = useParams();
    return <Navigate to={`/leaderboards/${boardId}?ref=invite`} replace />;
}

export default function App() {
    usePageTracking();
    const { pathname } = useLocation();
    const navType = useNavigationType();
    // New pages open at the top; back/forward (POP) keeps the browser's own scroll restore.
    useEffect(() => {
        if (navType !== 'POP') window.scrollTo(0, 0);
    }, [pathname, navType]);
    return (
        <>
            {/* Link-preview card for every page; pages with their own (player cards) override it. */}
            <Helmet>
                {/* Pages in another language set their own. */}
                <html lang="en" />
                <meta property="og:image" content="https://www.riftingwrapped.com/og-home.jpg" />
                <meta property="og:image:width" content="1200" />
                <meta property="og:image:height" content="630" />
                <meta property="og:image:alt" content="Rifting Wrapped: your League of Legends year in review" />
                <meta name="twitter:card" content="summary_large_image" />
                <meta name="twitter:image" content="https://www.riftingwrapped.com/og-home.jpg" />
            </Helmet>
            {/* <div> */}
                <SiteHeader />

                <main>
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/player/:puuid" element={<PlayerStats />} />
                        <Route path="/player/:puuid/week" element={<WeeklyRecap />} />
                        <Route path="/addPlayer/:puuid" element={<AddingPlayer />} />
                        <Route path="/auth/riot/callback" element={<RiotCallback />} />
                        <Route path="/s/week/:puuid/:start" element={<WeekShareRedirect />} />
                        <Route path="/s/:year/:puuid" element={<ShareRedirect />} />
                        <Route path="/b/:boardId" element={<InviteRedirect />} />
                        <Route path="/leaderboards" element={<Leaderboards />} />
                        <Route path="/leaderboards/:boardId" element={<FriendBoard />} />
                        <Route path="/stats" element={<LeagueStats />} />
                        <Route path="/champions" element={<ChampionStats />} />
                        <Route path="/faq" element={<FAQ />} />
                        {/* Translated landing pages; `key` remounts the page when switching language. */}
                        {TRANSLATED.flatMap((lang) => [
                            <Route key={lang} path={LOCALES[lang].prefix} element={<Home key={lang} lang={lang} />} />,
                            <Route key={`${lang}-faq`} path={`${LOCALES[lang].prefix}/faq`} element={<FAQ key={lang} lang={lang} />} />,
                        ])}
                        <Route path="/how-it-works" element={<HowItWorks />} />
                        <Route path="/about" element={<About />} />
                        <Route path="/terms" element={<TOS />} />
                        <Route path="/privacy" element={<Privacy />} />
                        <Route path="*" element={<NotFound />} />
                    </Routes>
                </main>

                <SiteFooter />
                <ConsentBanner />
            {/* </div> */}
        </>
    );
}

