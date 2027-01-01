import { championIcon } from './Bars.tsx';
import './Bars.css';

export interface Difference { label: string; diff: number; low: number; high: number; icon?: string }

const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`;

/** Bars left or right of zero, with each one's 95% range. Gray when the range includes zero. */
export default function DivergingBars({ caption, head, rows }: { caption: string; head: string; rows: Difference[] }) {
    const widest = Math.max(...rows.flatMap((r) => [Math.abs(r.low), Math.abs(r.high)]));
    const at = (n: number) => 50 + n / widest * 50;
    return (
        <table className="ls-bars">
            <caption>{caption}</caption>
            <thead className="sr-only"><tr><th scope="col">{head}</th><th scope="col">Difference, with 95% range</th></tr></thead>
            <tbody>
                {rows.map((r) => (
                    <tr key={r.label}>
                        <th scope="row">
                            {r.icon && <img src={championIcon(r.icon)} alt="" width="28" height="28" loading="lazy" />}
                            {r.label}
                        </th>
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
    );
}
