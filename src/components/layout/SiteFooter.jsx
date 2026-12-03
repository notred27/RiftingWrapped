import { Link } from 'react-router-dom';

import { openConsentSettings } from '../../resources/consent.js';
import './SiteFooter.css';

export default function SiteFooter() {
    return (
        <footer className="site-footer">
            <div className="site-footer__brand">
                <Link className="site-footer__brand-row" to={"/"}>
                    <img src='/favicon-32x32.png' alt='Rifting Wrapped logo' className="site-footer__logo" />
                    <span className="site-footer__wordmark">Rifting Wrapped</span>
                </Link>
                <span className="site-footer__tagline">LoL stats in review</span>
                <span className="site-footer__copyright">
                    &copy; {new Date().getFullYear()} Rifting Wrapped. All rights reserved.
                </span>
            </div>

            <div className="site-footer__cols">
                <div className="site-footer__col">
                    <span className="site-footer__col-title">For players</span>
                    <Link to="/">Yearly review</Link>
                    <Link to="/how-it-works">How it works</Link>
                    <Link to="/faq">FAQ</Link>
                </div>
                <div className="site-footer__col">
                    <span className="site-footer__col-title">Explore</span>
                    <Link to="/leaderboards">Leaderboards</Link>
                    {/* Pages coming soon: swap these back to <Link>s when they exist. */}
                    <span className="site-footer__soon" aria-disabled="true" title="Coming soon">Champ stats</span>
                    <span className="site-footer__soon" aria-disabled="true" title="Coming soon">Player stats</span>
                </div>
                <div className="site-footer__col">
                    <span className="site-footer__col-title">Legal</span>
                    <Link to="/privacy">Privacy policy</Link>
                    <Link to="/terms">Terms of service</Link>
                    <button type="button" className="site-footer__link-btn" onClick={openConsentSettings}>Cookie settings</button>
                </div>
                <div className="site-footer__col">
                    <span className="site-footer__col-title">Support us</span>
                    <a href="https://ko-fi.com/notred27" target="_blank" rel="noopener noreferrer">Buy us a Ko-fi</a>
                    <Link to="/about">About me and this project</Link>
                </div>
            </div>

            <p className="site-footer__desc">
                All data used in Rifting Wrapped comes from public League of Legends match data.
                Rifting Wrapped isn't endorsed by Riot Games and doesn't reflect the views or
                opinions of Riot Games or anyone officially involved in producing or managing
                Riot Games properties. Riot Games, and all associated properties are trademarks
                or registered trademarks of Riot Games, Inc.
            </p>
        </footer>
    );
}
