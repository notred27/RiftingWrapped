import { useEffect, useRef, useState } from 'react';

import { Helmet } from 'react-helmet-async';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { trackEvent } from '../../resources/analytics.ts';
import { isWrapReady } from '../../resources/playerStatus.ts';
import { rememberMyPlayer } from '../../resources/myPlayers.ts';
import { finishRiotSignIn, RiotSignInError, takePendingSignIn } from '../../resources/riotSignIn.ts';
import { HOME_TEXT } from '../Home/homeText.ts';
import { LOCALES, isLang, localePath, type Lang } from '../../resources/locales.tsx';
import { WRAP_YEAR } from '../../resources/wrapYear.ts';

/** Where Riot sends the visitor back after "Sign in with Riot": trade the code, then open their recap. */
export default function RiotCallback() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const [error, setError] = useState<string | null>(null);
    const [lang, setLang] = useState<Lang>('en');
    const started = useRef(false);   // StrictMode runs effects twice; a code works only once

    useEffect(() => {
        if (started.current) return;
        started.current = true;

        const code = params.get('code');
        const pending = takePendingSignIn(params.get('state'));
        const pendingLang = isLang(pending?.lang) ? pending.lang : 'en';
        setLang(pendingLang);
        const t = HOME_TEXT[pendingLang];

        if (params.get('error')) {
            // Cancelled on Riot's page, or Riot refused the client.
            trackEvent('riot_signin_fail', { reason: params.get('error') });
            setError(t.riotSignInFailed);
            return;
        }
        if (!pending || !code) {
            trackEvent('riot_signin_fail', { reason: 'state' });
            setError(t.riotSignInFailed);
            return;
        }

        finishRiotSignIn(code, pending.region)
            .then(({ puuid, status }) => {
                trackEvent('riot_signin_success', { ready: isWrapReady(status), mode: pending.mode });
                rememberMyPlayer(puuid);
                // Signed in from another page (a friends board): go back there.
                if (typeof pending.returnTo === 'string' && pending.returnTo.startsWith('/') && !pending.returnTo.startsWith('//')) {
                    navigate(pending.returnTo, { replace: true });
                    return;
                }
                const week = pending.mode === 'week';
                if (!isWrapReady(status)) navigate(`/addPlayer/${puuid}?year=${WRAP_YEAR}${week ? '&recap=week' : ''}`, { replace: true });
                else navigate(week ? `/player/${puuid}/week` : `/player/${puuid}?year=${WRAP_YEAR}`, { replace: true });
            })
            .catch((err: unknown) => {
                trackEvent('riot_signin_fail', { reason: (err instanceof RiotSignInError && err.reason) || 'network' });
                setError((err instanceof RiotSignInError && err.message) || t.riotSignInFailed);
            });
    }, [params, navigate]);

    const t = HOME_TEXT[lang];
    return (
        <div className="policyContainer" style={{ textAlign: 'center', padding: 'var(--space-8) var(--space-4)' }}>
            <Helmet>
                <html lang={LOCALES[lang].hreflang} />
                <title>{t.riotSignIn} | Rifting Wrapped</title>
                <meta name="robots" content="noindex" />
            </Helmet>
            {error ? (
                <>
                    <p role="alert">{error}</p>
                    <p><Link to={localePath(lang)}>{t.riotSignInBack}</Link></p>
                </>
            ) : (
                <p className="loading-text" role="status">{t.riotSigningIn}</p>
            )}
        </div>
    );
}
