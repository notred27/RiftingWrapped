import { Link, useLocation } from 'react-router-dom';

import { openConsentSettings } from '../../resources/consent.ts';
import { KOFI_URL } from '../../resources/kofi.ts';
import { LanguageLinks, isStatPage, localePath, usePageLang } from '../../resources/locales.tsx';
import { CHROME_TEXT } from './chromeText.ts';
import './SiteFooter.css';

export default function SiteFooter() {
    const { pathname } = useLocation();
    const lang = usePageLang();
    const t = CHROME_TEXT[lang];
    // Home and the FAQ exist in every language; stat pages switch language in place;
    // from any other page, offer each language's home.
    const langPage = pathname.endsWith('/faq') ? '/faq' : '';

    return (
        <footer className="site-footer">
            <div className="site-footer__brand">
                <Link className="site-footer__brand-row" to={localePath(lang)}>
                    <img src='/favicon-32x32.png' alt={t.logoAlt} className="site-footer__logo" />
                    <span className="site-footer__wordmark">Rifting Wrapped</span>
                </Link>
                <span className="site-footer__tagline">{t.tagline}</span>
                <span className="site-footer__copyright">{t.copyright(new Date().getFullYear())}</span>
            </div>

            <div className="site-footer__cols">
                <div className="site-footer__col">
                    <span className="site-footer__col-title">{t.forPlayers}</span>
                    <Link to={localePath(lang)}>{t.yearlyReview}</Link>
                    <Link to="/how-it-works">{t.howItWorks}</Link>
                    <Link to={localePath(lang, '/faq')}>{t.faq}</Link>
                </div>
                <div className="site-footer__col">
                    <span className="site-footer__col-title">{t.explore}</span>
                    <Link to="/leaderboards">{t.leaderboards}</Link>
                    {/* Pages coming soon: swap these back to <Link>s when they exist. */}
                    <span className="site-footer__soon" aria-disabled="true" title={t.comingSoon}>{t.champStats}</span>
                    <span className="site-footer__soon" aria-disabled="true" title={t.comingSoon}>{t.playerStats}</span>
                </div>
                <div className="site-footer__col">
                    <span className="site-footer__col-title">{t.legal}</span>
                    <Link to="/privacy">{t.privacy}</Link>
                    <Link to="/terms">{t.terms}</Link>
                    <button type="button" className="site-footer__link-btn" onClick={openConsentSettings}>{t.cookies}</button>
                </div>
                <div className="site-footer__col">
                    <span className="site-footer__col-title">{t.supportUs}</span>
                    <a href={KOFI_URL} target="_blank" rel="noopener noreferrer">{t.kofi}</a>
                    <Link to="/about">{t.about}</Link>
                </div>
            </div>

            <p className="site-footer__desc">{t.disclaimer}</p>

            <div className="site-footer__lang">
                <LanguageLinks current={lang} page={langPage} label={t.language} inPlace={isStatPage(pathname)} />
            </div>
        </footer>
    );
}
