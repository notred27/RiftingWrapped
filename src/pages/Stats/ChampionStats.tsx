import { useState } from 'react';
import { Helmet } from 'react-helmet-async';

import Bars, { championIcon } from '../../components/graphs/Bars.tsx';
import DivergingBars from '../../components/graphs/DivergingBars.tsx';
import Button, { ButtonLink } from '../../components/ui/Button.tsx';
import Toggle from '../../components/ui/Toggle.tsx';
import { Breadcrumbs } from '../../components/common/JsonLd.tsx';
import { ROLE_ORDER, type RoleLabel } from '../../resources/roles.ts';
import Section from './Section.tsx';
import stats from './championStats.json';
import './ChampionStats.css';

const ROLES = ['All', ...ROLE_ORDER] as const;
type Role = 'All' | RoleLabel;
type Champion = typeof stats.champions.All[number];

const COLUMNS = [
    { id: 'share', label: 'Played', text: (n: number) => `${n.toFixed(2)}%` },
    { id: 'winRate', label: 'Win rate', text: (n: number) => `${n.toFixed(1)}%` },
    { id: 'kda', label: 'KDA', text: (n: number) => n.toFixed(2) },
    { id: 'deaths', label: 'Deaths', text: (n: number) => n.toFixed(1) },
    { id: 'damage', label: 'Damage a min', text: (n: number) => n.toLocaleString('en') },
] as const;
type SortKey = 'name' | typeof COLUMNS[number]['id'];

function ChampionTable({ role }: { role: Role }) {
    const [sort, setSort] = useState<{ by: SortKey; up: boolean }>({ by: 'share', up: false });

    // Names start at A, numbers at the highest; a second press reverses either.
    const press = (by: SortKey) => setSort((s) => ({ by, up: s.by === by ? !s.up : by === 'name' }));
    const compare = (a: Champion, b: Champion) => (sort.by === 'name' ? a.name.localeCompare(b.name) : a[sort.by] - b[sort.by]);
    const rows = [...stats.champions[role]].sort((a, b) => (sort.up ? compare(a, b) : compare(b, a)));

    const header = (id: SortKey, label: string) => {
        const direction = sort.up ? 'ascending' : 'descending';
        return (
            <th key={id} scope="col" aria-sort={sort.by === id ? direction : undefined}>
                <Button variant="bare" onClick={() => press(id)}>
                    {label}{sort.by === id && <span aria-hidden="true">{sort.up ? ' ↑' : ' ↓'}</span>}
                </Button>
            </th>
        );
    };

    return (
        <table className="cs-table">
            <caption>{rows.length} champions{role !== 'All' && ` with enough ${role} games`}. Press a heading to sort by it.</caption>
            <thead><tr>{header('name', 'Champion')}{COLUMNS.map((c) => header(c.id, c.label))}</tr></thead>
            <tbody>
                {rows.map((champ) => (
                    <tr key={champ.id}>
                        <th scope="row">
                            <span className="cs-champ">
                                <img src={championIcon(champ.id)} alt="" width="28" height="28" loading="lazy" />
                                {champ.name}
                            </span>
                        </th>
                        {COLUMNS.map((c) => <td key={c.id} className={sort.by === c.id ? 'cs-sorted' : undefined}>{c.text(champ[c.id])}</td>)}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

export default function ChampionStats() {
    const [role, setRole] = useState<Role>('All');

    return (
        <>
            <Helmet defer={false}>
                <title>LoL Champion Stats 2026: Win Rates, KDA and Play Rates | Rifting Wrapped</title>
                <meta name="description" content="Win rate, play rate, KDA, deaths and damage for all 173 League of Legends champions in 2026, by role, from 589,000 real games. Sort by any column." />
                <link rel="canonical" href="https://www.riftingwrapped.com/champions" />
            </Helmet>
            <Breadcrumbs name="Champion stats" path="/champions" />

            <div className="ls-page">
                <header className="ls-header">
                    <h1>Champion stats 2026</h1>
                    <p>How all {stats.champions.All.length} champions did for {stats.players.toLocaleString('en')} Rifting Wrapped players, January to November.</p>
                </header>

                <Section
                    title="Wins above and below average"
                    takeaway={<>Briar and Rammus win about 6 more games per 100 than the average pick. Nidalee and Elise win about 10 fewer.</>}
                >
                    <DivergingBars
                        caption={`The six highest and six lowest win rates, in points above or below the average of ${stats.averageWinRate}%`}
                        head="Champion"
                        rows={stats.winners.map((w) => ({ ...w, icon: w.id }))}
                    />
                    <p className="ls-note">Thin lines show the 95% range.</p>
                </Section>

                <Section
                    title="Every champion"
                    takeaway={<>Yone and Seraphine are almost tied as the most played. Yuumi has the best KDA, Karthus deals the most damage, and Pyke dies the most.</>}
                >
                    <Toggle className="ls-roles" label="Role" options={ROLES.map((r) => ({ id: r, label: r }))} value={role} onChange={setRole} />
                    <ChampionTable role={role} />
                </Section>

                <Section
                    title="Champions people stick with"
                    takeaway={<>Anyone who tried Aurora this year played 12.6 games on Aurora, on average. For Elise it was 2.9.</>}
                >
                    <Bars
                        caption="Average games per player who picked the champion at least once"
                        head={['Champion', 'Games per player']}
                        rows={stats.loyal.map((c) => ({ label: c.name, value: c.games, text: c.games.toFixed(1), icon: c.id }))}
                    />
                </Section>

                <section className="ls-section">
                    <h2>About these numbers</h2>
                    <p className="ls-note">
                        They come from public match data for {stats.matches.toLocaleString('en')} Summoner's Rift games between January 1 and November 30, 2026.
                        We only used players whose whole year we have, and left out remakes. That makes this a picture of Rifting Wrapped players
                        across normal and ranked games, not a tier list. A role lists champions with at least 500 games from 100 players there.
                        Most win rates could be off by 2 or 3 points. Damage is damage to champions per minute.
                    </p>
                    <p className="ls-cta"><ButtonLink variant="primary" to="/">See your own champions</ButtonLink></p>
                </section>
            </div>
        </>
    );
}
