import { HttpError } from './HttpError.ts';

/** GET `url` as JSON, cached in local storage. `T` is trusted, not checked. */
export async function fetchCached<T>(url: string, key: string, ttl = 30 * 60 * 1000): Promise<T> {
	let cached: { data: T; timestamp: number } | null = null;
	try {
		cached = JSON.parse(localStorage.getItem(key) || 'null');
	} catch (e) {
		console.warn('fetchCached: bad cache for', key, e);
		forget(key);
		cached = null;
	}

	const now = Date.now();

	if (cached && cached.data && typeof cached.timestamp === 'number' && (now - cached.timestamp) < ttl) {
		console.debug('fetchCached: cache HIT for', key);
		const isEmptyArray = Array.isArray(cached.data) && cached.data.length === 0;
		if (isEmptyArray) {
			forget(key);
		}
		return Promise.resolve(cached.data);
	}

	return fetch(url)
		.then((res) => {
			if (!res.ok) throw new HttpError(res.status);
			return res.json() as Promise<T>;
		})
		.then((data) => {
			const isNonEmptyArray = Array.isArray(data) && data.length > 0;
			const isObject = data && typeof data === 'object' && !Array.isArray(data);
			if (isNonEmptyArray || isObject) {
				try {
					localStorage.setItem(key, JSON.stringify({ data, timestamp: now }));
				} catch {
					// storage full or blocked: just not cached
				}
			} else {
				forget(key);
			}
			return data;
		});
}

function forget(key: string) {
	try {
		localStorage.removeItem(key);
	} catch {
		// storage unavailable
	}
}

/** Drop every cached response whose key contains `fragment` (e.g. a puuid). */
export function clearCached(fragment: string) {
	try {
		for (const key of Object.keys(localStorage)) {
			if (key.includes(fragment)) localStorage.removeItem(key);
		}
	} catch {
		// storage unavailable
	}
}
