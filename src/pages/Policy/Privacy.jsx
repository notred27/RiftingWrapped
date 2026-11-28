import { Helmet } from 'react-helmet-async';
import "./Policy.css";

const LAST_UPDATED = "November 28, 2026";
const CONTACT_EMAIL = "support@riftingwrapped.com";

export default function PrivacyPolicy() {
    return (
        <>
            <Helmet defer={false}>
                <title>Privacy Policy | Rifting Wrapped</title>
                <link rel="canonical" href={`https://www.riftingwrapped.com/privacy`} />
            </Helmet>

            <main className="policyContainer">
                <header className="policyHeader">
                    <h1>Privacy policy</h1>
                    <p className="policySubtitle">How Rifting Wrapped handles data.</p>
                    <p className="policyUpdated">Last updated: {LAST_UPDATED}</p>
                </header>

                <section className="policyBody">
                    <article className="policySection">
                        <h2>1. Overview</h2>
                        <p>
                            Rifting Wrapped ("we", "us") respects your privacy. This policy explains what data we
                            collect, how we use it, and the choices you have. We only process public gameplay data
                            available from Riot Games' API. We don't require an account, a login, or any private
                            personal information to use the Site.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>2. Data we collect</h2>
                        <p><strong>Riot ID and public match data.</strong> When you search for a Riot ID, we
                            request that account's publicly available match history, champion stats, and related
                            gameplay data from Riot's official API, and store it so your Wrapped can continue
                            updating. We do not collect private account details, payment information, or Riot
                            account credentials. Rifting Wrapped never asks for your password and never requires
                            you to log in with your Riot account.</p>
                        <p><strong>Usage analytics.</strong> We use Google Analytics (GA4) to understand how
                            visitors use the Site: for example, which pages are viewed and how people navigate
                            between them. Google Analytics may use cookies or similar technologies and may collect
                            standard technical information such as your approximate location (derived from IP
                            address), browser type, device type, and pages visited. We do not use this data to
                            identify you personally.</p>
                        <p><strong>Email address (optional).</strong> If you choose to provide your email to be
                            notified when your Wrapped is ready, we use it only to send that one notification. We
                            don't add you to a mailing list or send marketing email from this address.</p>
                        <p><strong>Friends boards.</strong> If you create or join a friends board, we store the
                            board's ID and the list of tracked Riot accounts that are members of it. We don't store
                            who created the board or who added each member.</p>
                        <p><strong>Technical data.</strong> We use your IP address to rate-limit requests and
                            protect the Site from abuse. It may appear in our server logs, for example when a
                            request is rate-limited, and our hosting provider may keep standard request logs.</p>
                    </article>

                    <article className="policySection">
                        <h2>3. How we use data</h2>
                        <ul>
                            <li>To generate and display your personalized stats page</li>
                            <li>To keep your stats updated as new matches are played</li>
                            <li>To understand overall Site usage and improve performance</li>
                            <li>To send a one-time "your Wrapped is ready" email, if you opted in</li>
                            <li>To show public leaderboards, the player cards on the home page, and friends boards</li>
                            <li>To prevent abuse, such as excessive requests</li>
                        </ul>
                    </article>

                    <article className="policySection">
                        <h2>4. Data about other players and public listings</h2>
                        <p>
                            Because League of Legends matches involve multiple players, a Wrapped page may include
                            publicly available gameplay data connected to other players from the same matches.
                            This data is already public through Riot's own API and in-client match history. We do not collect or expose anything beyond what
                            Riot itself makes publicly available.
                        </p>
                        <p>
                            Once a Riot ID is tracked, its name, tag, profile icon and summary stats (such as games
                            or hours played) may be shown publicly on the Site: on the leaderboards, in the player
                            cards on the home page, and on any friends board it has been added to. The public
                            leaderboards only list players above a minimum number of games for the period. Anyone
                            with a friends board's invite link can view that board and add tracked players to it.
                            To have a Riot ID removed from these listings, contact us using the details below.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>5. Third-party services</h2>
                        <p>We rely on a small number of third-party services to run Rifting Wrapped:</p>
                        <ul>
                            <li><strong>Riot Games API</strong>: the source of all match and gameplay data</li>
                            <li><strong>Google Analytics</strong>: for aggregate, anonymized usage statistics</li>
                            <li><strong>Resend</strong>: to deliver the optional "your Wrapped is ready" email</li>
                            <li><strong>Hosting and infrastructure providers</strong>: to run the Site and store match data</li>
                        </ul>
                        <p>
                            Each of these providers has its own privacy practices governing any data they process
                            on our behalf.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>6. Cookies and local storage</h2>
                        <p>
                            The Site uses cookies associated with Google Analytics to help us understand usage
                            patterns. If you're in the European Economic Area, the UK or Switzerland, these cookies
                            stay off unless you accept them in the cookie banner. Elsewhere they're on by default.
                            You can accept or reject them at any time with "Cookie settings" in the footer, and
                            you can also block cookies in your browser without affecting the Site's core features.
                        </p>
                        <p>
                            If analytics cookies are off, Google Analytics may still receive basic signals without
                            cookies, such as that a page was viewed, which don't identify you or your device. We
                            don't use advertising cookies.
                        </p>
                        <p>
                            The Site also saves some data in your browser's local storage so it loads faster and
                            remembers your activity: cached stats, the players you've looked up, the friends boards
                            you've created or joined, a snapshot of your totals from your last visit, and when you last
                            visited. This data stays on your device and isn't sent to us. You can clear it at any
                            time through your browser settings.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>7. Data retention</h2>
                        <p>
                            We retain tracked account data for as long as needed to keep your Wrapped up to date.
                            If you'd like your Riot ID and associated match data removed from our tracker, contact
                            us using the details below and we'll process your request.
                        </p>
                        <p>
                            If you asked to be emailed when your Wrapped is ready, we delete your email address as
                            soon as that email is sent, or after 14 days if it never is.
                        </p>
                        <p>
                            Friends boards that nobody opens for 180 days are deleted automatically.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>8. Children's privacy</h2>
                        <p>
                            Rifting Wrapped is not directed at children under the age required by Riot Games or
                            applicable local law to independently use online services, and we do not knowingly
                            collect personal information from children under that age. If you believe a child has
                            provided us with personal information, please contact us so we can remove it.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>9. Your choices</h2>
                        <p>
                            You can use most of Rifting Wrapped without providing any personal information.
                            Riot IDs are public information, not personal account data.
                            If you provided an email for notifications, you can ask us to delete it at any time.
                            You can turn analytics cookies on or off with "Cookie settings" in the footer, and
                            clear local storage through your browser.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>10. Changes to this policy</h2>
                        <p>
                            We may update this Privacy Policy from time to time to reflect changes in how the Site
                            works. We'll update the "Last updated" date above whenever changes are made.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>11. Contact</h2>
                        <p>
                            Questions about this policy, or want your data removed? Reach out at{" "}
                            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                        </p>
                    </article>
                </section>

            </main>
        </>
    );
}