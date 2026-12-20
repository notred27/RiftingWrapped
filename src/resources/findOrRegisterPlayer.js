import { trackEvent } from './analytics';

// When Riot is rate-limiting the site (a 503 "riot_busy"), sign-ups wait and try
// again instead of failing: Riot's limit resets every 2 minutes, so these waits
// (unless Riot says how long) cover a little over one window. A Riot error (502)
// or a dropped connection gets two quick retries.
export const BUSY_WAITS = [15, 30, 45, 60];
export const ERROR_WAITS = [5, 10];

/**
 * A failed sign-up. `code` says why, so the page can explain it in its own
 * language: no_riot_id, wrong_region, riot_busy, too_many, bad_id or error.
 */
export class SignUpError extends Error {
    constructor(code, message) {
        super(message || code);
        this.code = code;
    }
}

function errorCode(status, body) {
    if (body?.code) return body.code;
    if (status === 404) return 'no_riot_id';
    if (status === 503) return 'riot_busy';
    if (status === 429) return 'too_many';
    if (status === 400) return 'bad_id';
    return 'error';
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Wait `seconds`, calling onWaiting(secondsLeft) once a second for a countdown. */
async function countdown(seconds, onWaiting) {
    for (let left = seconds; left > 0; left--) {
        onWaiting?.(left);
        await sleep(1000);
    }
}

/** POST the sign-up, waiting and retrying while Riot is busy or erroring. */
async function register(apiUrl, displayName, tag, region, onWaiting) {
    let busyTries = 0, errorTries = 0;
    for (;;) {
        let res = null, body = null;
        try {
            res = await fetch(`${apiUrl}/users`, {
                method: "POST",
                body: new URLSearchParams({ displayName, tag, region }),
            });
            body = await res.json().catch(() => null);
        } catch {
            // Network error or the API restarting: treated like a Riot error.
        }
        const status = res?.status ?? 0;
        if (res && (res.ok || status === 409)) {
            if (busyTries + errorTries) trackEvent('register_retry_ok', { region, tries: busyTries + errorTries });
            return body;
        }

        const code = res ? errorCode(status, body) : 'error';
        let wait = null;
        if (code === 'riot_busy' && busyTries < BUSY_WAITS.length) {
            wait = Math.max(body?.retryAfter || 0, BUSY_WAITS[busyTries++]);
        } else if ((status >= 500 || !res) && code !== 'riot_busy' && errorTries < ERROR_WAITS.length) {
            wait = ERROR_WAITS[errorTries++];
        }
        if (wait === null) {
            // reason: the API's error name ("Not Found" = no such Riot ID, "Service Unavailable" = Riot
            // is rate-limiting us, "Too Many Requests" = this visitor's own limit...), so a spike in
            // failures can be told apart from typos. Register `reason` as a custom dimension in GA.
            trackEvent('register_fail', { region, status, reason: body?.error || 'unknown', tries: busyTries + errorTries });
            throw new SignUpError(code, body?.message);
        }
        trackEvent('register_retry', { region, status, wait });
        await countdown(wait, onWaiting);
    }
}

/**
 * Look a Riot ID up, registering it first if it isn't tracked yet (or failed
 * before; the API restarts its processing). Resolves to the player
 * ({puuid, status, ...}); rejects with a SignUpError.
 * `onRegistering` is called before the (slow) registration request, and
 * `onWaiting(secondsLeft)` each second while it waits to try again.
 */
export async function findOrRegisterPlayer(displayName, tag, region, onRegistering, onWaiting) {
    const apiUrl = import.meta.env.REACT_APP_API_ENDPOINT;
    const lookupUrl = `${apiUrl}/users/by-riot-id/${encodeURIComponent(displayName)}/${encodeURIComponent(tag)}/${region}`;
    let response = await fetch(lookupUrl);
    const found = response.ok ? await response.clone().json() : null;

    if (response.status === 404 || found?.status === 'failed') {
        trackEvent('register_start', { region });
        onRegistering?.();

        const addBody = await register(apiUrl, displayName, tag, region, (left) => onWaiting?.(left));
        onRegistering?.();
        if (addBody?.corrected_from) {
            // Picked the wrong server (e.g. LA1 for a LAS account); the API signed them up on the right one.
            trackEvent('region_corrected', { region: addBody.corrected_from, to: addBody.region });
        }

        // By puuid: the player may be stored under another region than the one picked.
        const puuid = addBody?.puuid || addBody?.user?.puuid;
        response = await fetch(puuid ? `${apiUrl}/users/${encodeURIComponent(puuid)}` : lookupUrl);
    }

    if (!response.ok) throw new SignUpError('error', "User could not be fetched after creation.");

    const player = await response.json();
    if (!player.puuid) throw new SignUpError('error', "Registration didn't complete successfully. Please try again.");
    return player;
}

/** "Name#Tag" -> [name, tag], or null if it isn't in that shape. */
export function parseRiotId(value) {
    const parts = (value || '').split('#').map((n) => n.trim());
    return parts.length === 2 && parts[0] && parts[1] ? parts : null;
}
