import { trackEvent } from './analytics.ts';
import type { ApiErrorBody, ExistingPlayerBody, Player, RegisteredPlayer } from '../types/api.ts';

// When Riot is rate-limiting the site (a 503 "riot_busy"), sign-ups wait and try
// again instead of failing: Riot's limit resets every 2 minutes, so these waits
// (unless Riot says how long) cover a little over one window. A Riot error (502)
// or a dropped connection gets two quick retries.
export const BUSY_WAITS = [15, 30, 45, 60] as const;
export const ERROR_WAITS = [5, 10] as const;

type SignUpErrorCode = NonNullable<ApiErrorBody['code']> | 'too_many' | 'bad_id' | 'error';

/** Any answer to POST /users. */
type SignUpBody = Partial<RegisteredPlayer & ExistingPlayerBody>;

/** A failed sign-up. `code` says why, so the page can explain it in its own language. */
export class SignUpError extends Error {
    code: SignUpErrorCode;

    constructor(code: SignUpErrorCode, message?: string) {
        super(message || code);
        this.code = code;
    }
}

function errorCode(status: number, body: SignUpBody | null): SignUpErrorCode {
    if (body?.code) return body.code;
    if (status === 404) return 'no_riot_id';
    if (status === 503) return 'riot_busy';
    if (status === 429) return 'too_many';
    if (status === 400) return 'bad_id';
    return 'error';
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Wait `seconds`, calling onWaiting(secondsLeft) once a second for a countdown. */
async function countdown(seconds: number, onWaiting?: (secondsLeft: number) => void) {
    for (let left = seconds; left > 0; left--) {
        onWaiting?.(left);
        await sleep(1000);
    }
}

/** POST the sign-up, waiting and retrying while Riot is busy or erroring. */
async function register(apiUrl: string, displayName: string, tag: string, region: string, onWaiting?: (secondsLeft: number) => void) {
    let busyTries = 0, errorTries = 0;
    for (;;) {
        let res: Response | null = null, body: SignUpBody | null = null;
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
        const busyWait = BUSY_WAITS[busyTries], errorWait = ERROR_WAITS[errorTries];
        let wait: number | null = null;
        if (code === 'riot_busy' && busyWait !== undefined) {
            wait = Math.max(body?.retryAfter || 0, busyWait);
            busyTries++;
        } else if ((status >= 500 || !res) && code !== 'riot_busy' && errorWait !== undefined) {
            wait = errorWait;
            errorTries++;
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
 * before; the API restarts its processing). Rejects with a SignUpError.
 * `onRegistering` is called before the (slow) registration request, and
 * `onWaiting(secondsLeft)` each second while it waits to try again.
 */
export async function findOrRegisterPlayer(
    displayName: string,
    tag: string,
    region: string,
    onRegistering?: () => void,
    onWaiting?: (secondsLeft: number) => void,
): Promise<Player> {
    const apiUrl = import.meta.env.REACT_APP_API_ENDPOINT;
    const lookupUrl = `${apiUrl}/users/by-riot-id/${encodeURIComponent(displayName)}/${encodeURIComponent(tag)}/${region}`;
    let response = await fetch(lookupUrl);
    const found: Player | null = response.ok ? await response.clone().json() : null;

    if (response.status === 404 || found?.status === 'failed') {
        trackEvent('register_start', { region });
        onRegistering?.();

        const addBody = await register(apiUrl, displayName, tag, region, onWaiting);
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

    const player: Player = await response.json();
    if (!player.puuid) throw new SignUpError('error', "Registration didn't complete successfully. Please try again.");
    return player;
}

/** "Name#Tag" -> [name, tag], or null if it isn't in that shape. */
export function parseRiotId(value: string | null | undefined): [name: string, tag: string] | null {
    const [name, tag, ...rest] = (value || '').split('#').map((n) => n.trim());
    return name && tag && !rest.length ? [name, tag] : null;
}
