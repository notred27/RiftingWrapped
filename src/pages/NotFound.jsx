import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';

import "./Policy/Policy.css";

/**
 * Catch-all for unknown URLs. Amplify serves the app shell with a 200 for any
 * path (see amplify-redirects.json), so noindex is what tells search engines
 * this isn't a real page.
 */
export default function NotFound() {
    return (
        <>
            <Helmet defer={false}>
                <title>Page not found | Rifting Wrapped</title>
                <meta name="robots" content="noindex" />
            </Helmet>

            <div className="policyContainer">
                <header className="policyHeader">
                    <h1>Page not found</h1>
                    <p className="policySubtitle">That page doesn't exist or has moved.</p>
                </header>
                <section className="policyBody">
                    <p><Link to="/">Back to Rifting Wrapped</Link> or see the <Link to="/leaderboards">leaderboards</Link>.</p>
                </section>
            </div>
        </>
    );
}
