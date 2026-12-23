// Players this browser searched for itself, so a Wrapped page can tell its
// owner (who gets the share options) from a friend who followed a shared link
// (who gets a "make your own" prompt). Per-browser only; storage can be
// unavailable (private mode), in which case everyone counts as a visitor.
const KEY = 'rw-my-players';
const MAX = 20;

function read(): string[] {
	try {
		const list = JSON.parse(localStorage.getItem(KEY) || '[]');
		return Array.isArray(list) ? list : [];
	} catch {
		return [];
	}
}

export function rememberMyPlayer(puuid: string | undefined) {
	if (!puuid) return;
	try {
		const list = [puuid, ...read().filter((p) => p !== puuid)].slice(0, MAX);
		localStorage.setItem(KEY, JSON.stringify(list));
	} catch {
		// storage unavailable - nothing to remember
	}
}

/** The player this browser looked up most recently, or null. */
export function lastMyPlayer() {
	return read()[0] ?? null;
}

export function isMyPlayer(puuid: string) {
	return read().includes(puuid);
}
