import { Helmet } from 'react-helmet-async';
import { Breadcrumbs } from '../../components/common/JsonLd.tsx';
import "./Policy.css";

const LAST_UPDATED = "December 30, 2026";
const CONTACT_EMAIL = "support@riftingwrapped.com";

export default function PrivacyPolicy() {
    const contact = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

    return (
        <>
            <Helmet defer={false}>
                <title>Privacy Policy | Rifting Wrapped</title>
                <link rel="canonical" href={`https://www.riftingwrapped.com/privacy`} />
            </Helmet>
            <Breadcrumbs name="Privacy Policy" path="/privacy" />

            <main className="policyContainer">
                <header className="policyHeader">
                    <h1>Privacy policy</h1>
                    <p className="policySubtitle">How Rifting Wrapped handles data.</p>
                    <p className="policyUpdated">Last updated: {LAST_UPDATED}</p>
                </header>

                <section className="policyBody">
                    <article className="policySection">
                        <h2>1. Who we are</h2>
                        <p>
                            Rifting Wrapped ("we", "us") is run from the United States by its creator, who is
                            responsible for the personal data described here (the "controller"). You can reach
                            us at {contact}.
                        </p>
                        {/* If you appoint EU and UK representatives (GDPR Article 27), name them and their contact details here. */}
                        <p>
                            You don't need an account or a login to use the Site, and we never ask for your Riot
                            password. You can sign in with Riot instead of typing your Riot ID. Signing in keeps you
                            signed in on that browser, which you need to create or join a friends board.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>2. Data we collect</h2>
                        <p><strong>Riot ID and public match data.</strong> When someone searches for a Riot ID
                            that we don't track yet, we get that account's name, tag, region, level, profile icon,
                            Riot's player identifier and public match history from Riot's official API. We store
                            the account's own stats from each match, including where on the map its kills and
                            deaths happened, and keep them up to date. We don't store the other players' stats.
                            Anyone can add a public Riot ID, so we may hold data about you even if you have never
                            visited the Site.</p>
                        <p><strong>Sign in with Riot (optional).</strong> If you choose "Sign in with Riot", you
                            log in on Riot's own page, never on ours. Riot then tells us which account signed in:
                            its Riot ID and Riot's player identifier. We use that once to find or add your account,
                            the same as a Riot ID search, and then discard Riot's sign-in token. We don't store
                            Riot's token and get no access to your Riot account's settings, email or password.
                            Instead, we give your browser our own sign-in token, which names your account and
                            keeps you signed in for up to 90 days.</p>
                        <p><strong>Usage analytics.</strong> We use Google Analytics (GA4) to see how the Site is
                            used. It collects information such as the pages you view, what you click or share, the
                            region you pick when searching, your approximate location (derived from your IP
                            address), your browser and device type, and how long since your last visit.</p>
                        {/* Delete this paragraph once analytics events no longer carry player IDs. */}
                        <p>
                            Many of these analytics events include the address of the page you are on. On a
                            player's page or a friends board, that address contains the player's identifier or the
                            board's invite code.
                        </p>
                        <p><strong>Advertising.</strong> The home page shows ads served by Google AdSense. To choose and measure ads, Google
                            may use cookies and similar technologies and receive your IP address and information
                            about your browser and device. In the EEA, the UK and Switzerland, Google asks for
                            your consent in its own message before ads use cookies. We don't pass Google your Riot ID
                            or your searches, and we give it the page's address without the player's identifier.
                            Google's ad code still runs in your browser on that page, so we can't see or control
                            everything it collects.</p>
                        <p><strong>Email address (optional).</strong> If you ask to be told when a Wrapped is
                            ready, we use your address only to send that one notification. We don't add you to a
                            mailing list. When a link in that email is opened, we record when that player's page
                            was first visited from it, to count how many people come back.</p>
                        <p><strong>Friends boards.</strong> We store each board's ID, the account that created it,
                            the name its creator gave it (if any), the tracked accounts that are on it, and when
                            it was created and last opened. Anyone with a board's invite link can see its name.
                            We check names automatically and reject slurs, profanity and links. Only
                            signed-in players can create a board or join one, and they can only join as
                            themselves. Boards made before sign-in existed have no recorded creator.</p>
                        <p><strong>Messages you send us.</strong> If you email us, we receive your address and
                            whatever you write.</p>
                        <p><strong>Technical data.</strong> We use your IP address to limit how often requests can
                            be made and to protect the Site from abuse. It may appear in server logs, for example
                            when a request is refused for being too frequent, and our hosting providers keep
                            standard request logs.</p>
                    </article>

                    <article className="policySection">
                        <h2>3. Why we use it, and our legal basis</h2>
                        <p>
                            If you're in the European Economic Area (EEA), the UK or Switzerland, we rely on these
                            legal bases:
                        </p>
                        <ul>
                            <li>
                                <strong>Showing and updating stats, leaderboards, player cards, search suggestions
                                and friends boards:</strong> our legitimate interest in providing a stats site from
                                match data that Riot makes public. You can object, and we will remove the account.
                            </li>
                            <li><strong>Sending the "your Wrapped is ready" email:</strong> your consent.</li>
                            <li>
                                <strong>Analytics cookies:</strong> your consent. Without it, we rely on our
                                legitimate interest in basic, cookieless usage measurement.
                            </li>
                            <li>
                                <strong>Rate limiting, security and logs:</strong> our legitimate interest in keeping
                                the Site working and preventing abuse.
                            </li>
                            <li>
                                <strong>Answering your messages and requests:</strong> our legitimate interest in
                                replying, and our legal obligations when you use your data protection rights.
                            </li>
                        </ul>
                    </article>

                    <article className="policySection">
                        <h2>4. What is public</h2>
                        <p>Once a Riot ID is tracked:</p>
                        <ul>
                            <li>Its Wrapped and weekly recap pages, and their link previews, can be viewed by anyone</li>
                            <li>Its name and tag can appear in the search box's suggestions</li>
                            <li>
                                Its name, tag, icon and summary stats can appear on the leaderboards, in the player
                                cards on the home page and on friends boards
                            </li>
                            <li>We ask search engines not to list Wrapped and weekly recap pages, but some may still show them</li>
                            <li>
                                Anyone with a friends board's invite link can view that board and add tracked
                                players to it
                            </li>
                        </ul>
                        {/* Delete this paragraph once job titles and logs no longer name players. */}
                        <p>
                            The history of the jobs that process our data is also public, on GitHub. When a Riot ID
                            is added, the title of its job there shows the name, tag and region. These entries are
                            not removed automatically; ask us and we will delete them.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>5. Who else processes data</h2>
                        <ul>
                            <li><strong>Riot Games:</strong> the source of all match data, and runs "Sign in with Riot"</li>
                            <li><strong>Amazon Web Services:</strong> serves the website</li>
                            <li><strong>Render and Cloudflare:</strong> run and protect our server</li>
                            <li><strong>MongoDB Atlas, on Amazon Web Services:</strong> stores our database</li>
                            <li><strong>GitHub:</strong> runs the jobs that fetch and process match data</li>
                            <li><strong>Google Analytics:</strong> usage statistics</li>
                            <li><strong>Google AdSense:</strong> shows the ads on the home page</li>
                            <li><strong>Resend:</strong> sends the "your Wrapped is ready" email</li>
                            <li><strong>ImprovMX and our email provider:</strong> deliver messages you send us</li>
                        </ul>
                        <p>
                            Your browser also loads game images from Riot's servers and the League of Legends Wiki,
                            which therefore receive your IP address. Links and share buttons that lead to other
                            sites, such as a match on Mobalytics, send you to services with their own privacy
                            policies.
                        </p>
                        <p>We don't sell personal information. The only advertising data involved is what Google
                            collects from your browser to show ads on the pages that carry them; see section 6.</p>
                    </article>

                    <article className="policySection">
                        <h2>6. Cookies, local storage and tracking signals</h2>
                        <p>
                            Google Analytics sets cookies (named "_ga" and similar). If you're in the EEA, the UK
                            or Switzerland, they stay off unless you accept them in the cookie banner. Elsewhere
                            they're on by default. You can change this at any time with "Cookie settings" in the
                            footer, or block cookies in your browser.
                        </p>
                        <p>
                            When analytics cookies are off, Google Analytics may still receive basic signals
                            without cookies, such as that a page was viewed.
                        </p>
                        <p>
                            The Site also saves data in your browser's local storage: cached stats, the players
                            you've looked up, your sign-in token and Riot ID if you've signed in with Riot, a snapshot of totals
                            from your last visit, your cookie choice and, if analytics is allowed, when you last
                            visited. It stays on your device, except that the number of days since your last visit
                            is sent to Google Analytics. You can clear it in your browser settings.
                        </p>
                        <p>
                            When you sign in with Riot, the Site keeps a random one-time code in your browser's
                            session storage while you're on Riot's page, to check that the sign-in you return from
                            is the one you started. It's deleted as soon as you come back. Signing in sets no
                            cookies of ours. "Sign out" on the leaderboards page deletes your sign-in token from
                            the browser, and it stops working after 90 days anyway.
                        </p>
                        <p>
                            <strong>Do Not Track.</strong> The Site doesn't currently respond to "Do Not Track" or
                            Global Privacy Control signals from your browser. Use "Cookie settings" to turn
                            analytics cookies off.
                        </p>
                        <p>
                            <strong>Advertising cookies.</strong> Google AdSense, which serves the ads on our home
                            page, may set its own cookies. If you're in the EEA, the UK or Switzerland,
                            Google's consent message appears there and ads don't use cookies unless you
                            agree. You can block cookies in your browser at any time, and manage ad personalization at
                            {" "}<a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google's ad settings</a>.
                        </p>
                        <p>
                            <strong>Tracking across other sites.</strong> We keep Google Analytics' advertising
                            storage and ad personalization turned off. Google handles advertising and analytics
                            data under its own privacy policy, and we don't control what it or other companies
                            collect about you on other websites.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>7. Where data is stored</h2>
                        <p>
                            We are based in the United States and our database is stored there. Our providers may
                            also process data in other countries. If you use the Site from elsewhere, your data is
                            handled in places whose privacy laws may differ from yours.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>8. How long we keep it</h2>
                        <ul>
                            <li><strong>Tracked accounts and their match data:</strong> until removal is requested</li>
                            <li>
                                <strong>Notification email address:</strong> deleted once the email is sent, or after
                                14 days if it never is. The services that deliver email keep their own records for a
                                limited time.
                            </li>
                            <li><strong>Visits from the notification email:</strong> 30 days</li>
                            <li><strong>Friends boards:</strong> deleted after 180 days without anyone opening them</li>
                            <li>
                                <strong>Analytics data about visitors:</strong> Google Analytics keeps visitor-level
                                data for no more than 14 months; totals that don't identify anyone may be kept longer
                            </li>
                            <li><strong>Server logs:</strong> for the limited period our hosting providers keep them</li>
                            <li><strong>Messages to us:</strong> as long as needed to deal with them</li>
                        </ul>
                    </article>

                    <article className="policySection">
                        <h2>9. Your rights and removing your data</h2>
                        <p>
                            Depending on where you live, you can ask us for a copy of your data, to correct or
                            delete it, to limit how we use it, to give it to you in a portable form, or to stop
                            using it because you object. Where we rely on your consent, you can withdraw it at any
                            time.
                        </p>
                        <p>
                            Email {contact} with the Riot ID or email address concerned. It's free, and we answer
                            within one month. We may ask for something showing the account or address is yours.
                        </p>
                        <p>
                            When we remove a Riot ID, we delete its account record, its match data, its kill and
                            death maps and any waiting notification, and it stops appearing on friends boards.
                            Cached lists and previews can take up to a day to catch up, and search engines may keep
                            their own copies for longer. Someone can search for a removed account and add it again;
                            if that happens, tell us and we'll remove it again.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>10. Complaints</h2>
                        <p>
                            If you think we've handled your data wrongly, email {contact} with "Data complaint" in
                            the subject. We'll confirm we have it within 30 days, look into it without unnecessary
                            delay and tell you the outcome.
                        </p>
                        <p>
                            You can also complain to a regulator: in the UK, the{" "}
                            <a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noopener noreferrer">Information Commissioner's Office</a>;
                            in the EEA, your{" "}
                            <a href="https://www.edpb.europa.eu/about-edpb/about-edpb/members_en" target="_blank" rel="noopener noreferrer">national data protection authority</a>;
                            in Switzerland, the Federal Data Protection and Information Commissioner.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>11. Children</h2>
                        <p>
                            Rifting Wrapped is not directed at children under 13, and we don't knowingly collect
                            personal information from them. If you're under 13, please don't use the Site. If
                            you're under 16 in the EEA, the UK or Switzerland, ask a parent or guardian before
                            accepting analytics cookies or giving us your email address. If you believe we hold
                            data about a child under 13, contact us and we'll delete it.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>12. Changes to this policy</h2>
                        <p>
                            When this policy changes, we'll post the new version on this page and update the "Last
                            updated" date above. We'll point out significant changes on the Site.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>13. Contact</h2>
                        <p>Questions about this policy, or want your data removed? Reach out at {contact}.</p>
                    </article>
                </section>

            </main>
        </>
    );
}
