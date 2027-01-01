import type { ReactNode } from 'react';

import './LeagueStats.css';

export default function Section({ title, takeaway, children }: { title: string; takeaway: ReactNode; children: ReactNode }) {
    return (
        <section className="ls-section">
            <h2>{title}</h2>
            <p className="ls-takeaway">{takeaway}</p>
            {children}
        </section>
    );
}
