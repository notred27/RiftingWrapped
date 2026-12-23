
import type { CSSProperties } from 'react';

/** Row of small stat tiles. */
export default function StatGrid({ items }: { items: { label: string; value: string }[] }) {
	return (
		<div className="subsection-row" style={{ '--cols': items.length || 1 } as CSSProperties}>
			{items.map((item) => (
				<div className="subsection" key={item.label}>
					<p className="subsection__label">{item.label}</p>
					<p className="subsection__value">{item.value}</p>
				</div>
			))}
		</div>
	);
}
