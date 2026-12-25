import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

import Button from '../ui/Button.tsx';
import RiotSignInButton from '../common/RiotSignInButton.tsx';
import { trackEvent } from '../../resources/analytics.ts';
import { riotSignInEnabled } from '../../resources/riotSignIn.ts';
import { clearSession } from '../../resources/session.ts';
import { useSession } from '../../resources/useSession.ts';
import type { Lang } from '../../resources/locales.tsx';
import { WRAP_YEAR } from '../../resources/wrapYear.ts';
import type { ChromeText } from './chromeText.ts';

/**
 * Top right of the header: the signed-in player with a menu of their pages, or
 * "Sign in" on every page (the home pages also have one by the search box).
 */
export default function HeaderAccount({ t, lang }: { t: ChromeText; lang: Lang }) {
    const session = useSession();
    const { pathname, search } = useLocation();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    // Close on navigation, a click elsewhere, or Escape.
    useEffect(() => setOpen(false), [pathname]);
    useEffect(() => {
        if (!open) return undefined;
        const onClick = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', onClick);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onClick);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    if (!session) {
        if (!riotSignInEnabled || pathname.startsWith('/auth/')) return null;
        return (
            <RiotSignInButton
                className="header-signin"
                label={t.signIn}
                placement="header"
                options={{ lang, returnTo: pathname + search }}
            />
        );
    }

    const puuid = encodeURIComponent(session.puuid);
    return (
        <div className="header-account" ref={ref}>
            <Button
                variant="bare"
                className="header-account__button"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`${t.accountMenu}: ${session.displayName}#${session.tag}`}
                onClick={() => setOpen((o) => !o)}
            >
                {session.icon
                    ? <img className="header-account__icon" src={session.icon} alt="" />
                    : <span className="header-account__icon header-account__icon--letter" aria-hidden="true">{session.displayName?.[0] ?? '?'}</span>}
                <span className="header-account__name">{session.displayName}</span>
            </Button>
            {open && (
                <div className="header-account__menu" role="menu">
                    <p className="header-account__who">{session.displayName}<span>#{session.tag}</span></p>
                    <Link role="menuitem" to={`/player/${puuid}?year=${WRAP_YEAR}`}>{t.myWrapped}</Link>
                    <Link role="menuitem" to={`/player/${puuid}/week`}>{t.thisWeek}</Link>
                    <Link role="menuitem" to="/leaderboards">{t.myBoards}</Link>
                    <Button
                        variant="bare"
                        role="menuitem"
                        onClick={() => {
                            trackEvent('sign_out', { placement: 'header' });
                            clearSession();
                            setOpen(false);
                        }}
                    >
                        {t.signOut}
                    </Button>
                </div>
            )}
        </div>
    );
}
