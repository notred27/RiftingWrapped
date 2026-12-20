// One number format across the Wrapped slides.

// Hours: whole numbers from 10 up, one decimal below.
// `hrs` writes it with its unit, in the page's language (statText's t.hrs).
export function formatHours(hours, hrs = (n) => (n === 1 ? "1 hr" : `${n.toLocaleString()} hrs`)) {
	const n = hours >= 10 ? Math.round(hours) : Math.round(hours * 10) / 10;
	return hrs(n);
}

// Per-game averages and ratios: always one decimal, so 4 and 2.07 become 4.0 and 2.1.
export function formatOne(value) {
	const n = Number(value);
	return Number.isFinite(n) ? n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : String(value);
}
