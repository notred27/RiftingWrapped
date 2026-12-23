import type { ReactNode } from 'react';
import { Helmet } from 'react-helmet-async';
import { Breadcrumbs } from '../../components/common/JsonLd.tsx';
import { Link } from 'react-router-dom';

import "./Policy.css";

const CONTACT_EMAIL = "support@riftingwrapped.com";
const GITHUB_URL = "https://github.com/notred27";
const REPO_URL = "https://github.com/notred27/RiftingWrapped";
const PORTFOLIO_URL = "https://mreidy.com";

function External({ href, children }: { href: string; children: ReactNode }) {
    return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

export default function About() {
    return (
        <>
            <Helmet defer={false}>
                <title>About | Rifting Wrapped</title>
                <meta name="description" content="Rifting Wrapped is a hobby project that turns your League of Legends year into a recap. Meet its maker and see how it started and how it's built." />
                <link rel="canonical" href={`https://www.riftingwrapped.com/about`} />
            </Helmet>
            <Breadcrumbs name="About" path="/about" />

            <main className="policyContainer">
                <header className="policyHeader">
                    <h1>About me and this project</h1>
                    <p className="policySubtitle">Who makes Rifting Wrapped, and how it came to be.</p>
                </header>

                <section className="policyBody">
                    <article className="policySection">
                        <h2>About me</h2>
                        {/* A copy of the GitHub avatar, so visitors' browsers don't have to contact GitHub. */}
                        <img className="policyAvatar" src="/about-avatar.jpg" alt="notred27's profile picture" width="96" height="96" />
                        <p>
                            Hi, I'm <External href={GITHUB_URL}>notred27</External>. I'm a software engineer with a
                            background in full-stack development and applied machine learning.
                        </p>
                        <p>
                            I studied computer science and mathematics, and researched how to detect AI-generated
                            images. Outside of work I build apps and games with friends. You can see more of my
                            work at <External href={PORTFOLIO_URL}>mreidy.com</External>.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>How Rifting Wrapped started</h2>
                        <p>
                            Rifting Wrapped is a hobby project. I started the code in August 2024, and that December
                            it began turning into a year in review for League of Legends: your top champions, your
                            hours played and your best and worst games.
                        </p>
                        <p>
                            At first it was a small project shared between friends. It has since grown into a site
                            that any League player can use.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>What it does now</h2>
                        <ul>
                            <li><strong>Yearly Wrapped:</strong> champions, roles, hours, objectives, pings and a map of where you get kills and die</li>
                            <li><strong>Weekly recap:</strong> the same idea for a single week</li>
                            <li><strong><Link to="/leaderboards">Leaderboards</Link> and friends boards:</strong> see how you compare, with everyone or just your group</li>
                            <li><strong>Share cards:</strong> a link and an image to send your friends</li>
                        </ul>
                    </article>

                    <article className="policySection">
                        <h2>Running it as a side project</h2>
                        <p>
                            I look after the site in my spare time. It's free to use and supported by a few ads and donations. How fast it can
                            fetch matches is limited by Riot's API rate limits, so when many people sign up at once,
                            a new Wrapped can take a while to be ready. <Link to="/how-it-works">How it works</Link>{" "}
                            explains more.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>How it's built</h2>
                        <p>
                            The site is a React app backed by a Flask API and a MongoDB database. Python jobs running
                            on GitHub Actions fetch matches from Riot's official API, and the site is hosted on AWS
                            Amplify and Render. The <External href={REPO_URL}>source code is on GitHub</External>.
                        </p>
                    </article>

                    <article className="policySection">
                        <h2>Other things I've made</h2>
                        <ul>
                            <li><strong>URaBot:</strong> a Chrome extension that detects bot-generated posts on Twitter and Bluesky</li>
                            <li><strong>Under Pressure:</strong> a 3D Godot game made with friends that won first place and Best Overall at a hackathon</li>
                            <li><strong>AI-generated image classifiers:</strong> tools for telling generated images from real ones</li>
                        </ul>
                    </article>

                    <article className="policySection">
                        <h2>Say hello</h2>
                        <p>
                            Found a bug or have an idea? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                        </p>
                    </article>
                </section>
            </main>
        </>
    );
}
