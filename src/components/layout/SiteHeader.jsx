import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { LOCALES, langFromPath, localePath } from '../../resources/locales.jsx';
import HeaderAccount from './HeaderAccount.jsx';
import { CHROME_TEXT } from './chromeText.js';
import './SiteHeader.css';

export default function SiteHeader() {
    const headerRef = useRef(null);
    const { pathname } = useLocation();
    const lang = langFromPath(pathname);
    const isHome = Object.values(LOCALES).some((l) => (l.prefix || '/') === pathname);
    const t = CHROME_TEXT[lang];

    // Publish the header's real height as a custom property. The slide deck sizes
    // itself against the viewport minus this, and previously had to hardcode an
    // approximation that would drift if the header ever changed.
    useEffect(() => {
        const el = headerRef.current;
        if (!el) return;

        const publish = () => {
            document.documentElement.style.setProperty(
                '--site-header-h',
                `${Math.round(el.getBoundingClientRect().height)}px`
            );
        };

        publish();
        const observer = new ResizeObserver(publish);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    return (
        <header className="site-header" ref={headerRef}>
            <Link className="site-header__brand" to={localePath(lang)}>
                <img src='/favicon-32x32.png' alt={t.logoAlt} className="site-header__logo" />
                <span className="site-header__wordmark">Rifting Wrapped</span>
            </Link>

            <div className="site-header__right">
                <nav className="site-header__nav">
                    <Link to="/leaderboards">{t.leaderboards}</Link>
                    <Link to={localePath(lang, '/faq')}>{t.faqShort}</Link>
                </nav>
                <HeaderAccount t={t} lang={lang} isHome={isHome} />
            </div>
        </header>
    );
}
