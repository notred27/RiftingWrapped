import { useState, type ReactNode } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';

import { Breadcrumbs } from '../../components/common/JsonLd.tsx';
import { ROLE_ORDER, type RoleLabel } from '../../resources/roles.ts';
import stats from './leagueStats.json';
import './LeagueStats.css';

// The patch the icons come from; old patches stay online.
const DDRAGON = 'https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion';
const ROLES = ['All', ...ROLE_ORDER] as const;
type Role = 'All' | RoleLabel;

const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`;

function Section({ title, takeaway, children }: { title: string; takeaway: ReactNode; children: ReactNode }) {
    return (
        <section className="ls-section">
            <h2>{title}</h2>
            <p className="ls-takeaway">{takeaway}</p>
            {children}
        </section>
    );
}

interface Bar { label: string; value: number; text: string; icon?: string }

/** A bar chart that is also a table, so its numbers are readable without the bars. The largest is highlighted. */
function Bars({ caption, head, rows }: { caption: string; head: [string, string]; rows: Bar[] }) {
    const max = Math.max(...rows.map((r) => r.value));
    const top = rows.findIndex((r) => r.value === max);
    return (
        <table className="ls-bars">
            <caption>{caption}</caption>
            <thead className="sr-only"><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>
                {rows.map((r, i) => (
                    <tr key={r.label}>
                        <th scope="row">
                            {r.icon && <img src={`${DDRAGON}/${r.icon}.png`} alt="" width="28" height="28" loading="lazy" />}
                            {r.label}
                        </th>
                        <td>
                            <span className={`ls-bar${i === top ? ' ls-bar--top' : ''}`} style={{ width: `${r.value / max * 82}%` }} />
                            <span>{r.text}</span>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

/** One panel per role. All of them are in the page, so the hidden ones can still be found by search engines. */
function ByRole({ label, children }: { label: string; children: (role: Role) => ReactNode }) {
    const [role, setRole] = useState<Role>('All');
    return (
        <>
            <div className="lb-toggle ls-roles" role="group" aria-label={label}>
                {ROLES.map((r) => (
                    <button key={r} type="button" aria-pressed={r === role} onClick={() => setRole(r)}>{r}</button>
                ))}
            </div>
            {ROLES.map((r) => <div key={r} hidden={r !== role}>{children(r)}</div>)}
        </>
    );
}

const forRole = (role: Role) => (role === 'All' ? 'all roles' : role);

export default function LeagueStats() {
    const widest = Math.max(...stats.afterResults.flatMap((r) => [Math.abs(r.low), Math.abs(r.high)]));
    const at = (n: number) => 50 + n / widest * 50;

    return (
        <>
            <Helmet defer={false}>
                <title>League of Legends Stats 2026: Champions, Surrenders and Tilt | Rifting Wrapped</title>
                <meta name="description" content="League of Legends in 2026, from 474,000 real games: the most played champions by role, how long games last, how often teams surrender, and whether tilt is real." />
                <link rel="canonical" href="https://www.riftingwrapped.com/stats" />
            </Helmet>
            <Breadcrumbs name="League in 2026" path="/stats" />

            <div className="ls-page">
                <header className="ls-header">
                    <h1>League in 2026</h1>
                    <p>What {stats.players.toLocaleString('en')} Rifting Wrapped players got up to on Summoner's Rift, January to November.</p>
                </header>

                <dl className="ls-tiles">
                    <div><dt>Games counted</dt><dd>{Math.floor(stats.matches / 1000)}k</dd></div>
                    <div><dt>Typical game</dt><dd>{stats.medianMinutes} min</dd></div>
                    <div><dt>End in surrender</dt><dd>{stats.surrendered}%</dd></div>
                    <div><dt>Spent dead per game</dt><dd>{Math.floor(stats.deadPerGameSeconds / 60)}m {stats.deadPerGameSeconds % 60}s</dd></div>
                </dl>

                <Section
                    title="Most played champions"
                    takeaway={<>Our support players pick Seraphine in 1 of every 12 games. Caitlyn leads the ADCs, Viego the junglers, Sett the top laners and Ahri, just barely, the mids.</>}
                >
                    <ByRole label="Champions by role">
                        {(role) => (
                            <Bars
                                caption={`Share of games played on each champion, ${forRole(role)}`}
                                head={['Champion', 'Share of games']}
                                rows={stats.champions[role].map((c) => ({ label: c.name, value: c.share, text: `${c.share.toFixed(1)}%`, icon: c.id }))}
                            />
                        )}
                    </ByRole>
                </Section>

                <Section
                    title="Game length and surrenders"
                    takeaway={<>Half of all games end between 25 and 35 minutes. If a game is over before 20, it's almost always because someone gave up.</>}
                >
                    <div className="ls-pair">
                        <Bars
                            caption="How long games last"
                            head={['Minutes', 'Share of games']}
                            rows={stats.lengths.map((l) => ({ label: `${l.minutes} min`, value: l.share, text: `${l.share.toFixed(1)}%` }))}
                        />
                        <Bars
                            caption="Games of that length ending in surrender"
                            head={['Minutes', 'Surrendered']}
                            rows={stats.lengths.map((l) => ({ label: `${l.minutes} min`, value: l.surrendered, text: `${l.surrendered}%` }))}
                        />
                    </div>
                    <Bars
                        caption="Surrenders by mode: normal games are given up twice as often as Solo/Duo"
                        head={['Mode', 'Surrendered']}
                        rows={stats.surrenderByMode.map((m) => ({ label: m.name, value: m.rate, text: `${m.rate}%` }))}
                    />
                </Section>

                <Section
                    title="Is tilt real?"
                    takeaway={<>A little. After two or more losses in a row, players win about 1 game fewer per 100 than they usually do. After two or more wins, they win 1 or 2 more. One loss barely matters.</>}
                >
                    <table className="ls-bars ls-diverging">
                        <caption>Win rate in the next ranked game of the same session, in points above or below the player's own usual rate</caption>
                        <thead className="sr-only"><tr><th scope="col">After</th><th scope="col">Difference, with 95% range</th></tr></thead>
                        <tbody>
                            {stats.afterResults.map((r) => (
                                <tr key={r.label}>
                                    <th scope="row">{r.label}</th>
                                    <td>
                                        <span className="ls-axis">
                                            <span
                                                className={`ls-bar${r.low > 0 || r.high < 0 ? ' ls-bar--top' : ''}`}
                                                style={{ left: `${Math.min(50, at(r.diff))}%`, width: `${Math.abs(at(r.diff) - 50)}%` }}
                                            />
                                            <span className="ls-range" style={{ left: `${at(r.low)}%`, width: `${at(r.high) - at(r.low)}%` }} />
                                        </span>
                                        <span>{signed(r.diff)}<span className="sr-only"> ({signed(r.low)} to {signed(r.high)})</span></span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <p className="ls-note">Thin lines show the 95% range. Gray bars are small enough to be chance. Some of this is form, not mood: a player on a win streak may simply be improving.</p>
                </Section>

                <Section
                    title="What people ping"
                    takeaway={<>Junglers ping "On My Way" more than twice as often as ADCs, and mid laners lead on "Enemy Missing". Winners send more "On My Way" (6.9 a game to 5.4); losers send more "Enemy Missing" (4.2 to 3.8).</>}
                >
                    <ByRole label="Pings by role">
                        {(role) => (
                            <Bars
                                caption={`Average pings per player per game, ${forRole(role)}`}
                                head={['Ping', 'Per game']}
                                rows={stats.pings[role].map((p) => ({ label: p.name, value: p.perGame, text: p.perGame.toFixed(1) }))}
                            />
                        )}
                    </ByRole>
                </Section>

                <Section
                    title="Time spent dead"
                    takeaway={<>Top laners stare at the gray screen the longest, and supports the least. Losing costs you too: {stats.deadLoss}% of the game in losses, {stats.deadWin}% in wins.</>}
                >
                    <Bars
                        caption="Share of the game spent waiting to respawn"
                        head={['Role', 'Share of game']}
                        rows={stats.timeDead.map((r) => ({ label: r.role, value: r.share, text: `${r.share.toFixed(1)}%` }))}
                    />
                </Section>

                <section className="ls-section">
                    <h2>About these numbers</h2>
                    <p className="ls-note">
                        They come from public match data for {stats.matches.toLocaleString('en')} Summoner's Rift games between January 1 and November 30, 2026.
                        We only used players whose whole year we have, and left out remakes. That makes this a picture of Rifting Wrapped players, not of
                        everyone who plays League. Game length and surrenders cover normal draft and ranked, since Swiftplay games are shorter. The
                        tilt chart uses 1,011 players with at least 50 ranked games; a session ends after an hour's break.
                    </p>
                    <p className="ls-cta"><Link className="btn btn--primary" to="/">See your own year</Link></p>
                </section>
            </div>
        </>
    );
}
