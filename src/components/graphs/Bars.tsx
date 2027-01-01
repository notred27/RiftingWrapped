import './Bars.css';

// The patch the icons come from; old patches stay online.
export const championIcon = (id: string) => `https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/${id}.png`;

interface Bar { label: string; value: number; text: string; icon?: string }

/** A bar chart that is also a table, so its numbers are readable without the bars. The largest is highlighted. */
export default function Bars({ caption, head, rows }: { caption: string; head: [string, string]; rows: Bar[] }) {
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
                            {r.icon && <img src={championIcon(r.icon)} alt="" width="28" height="28" loading="lazy" />}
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
