// "Sign in with Riot" (Riot Sign On). Riot tells us which account signed in,
// so nothing needs typing: the API registers the account, forgets Riot's
// token and returns a Rifting Wrapped session (see session.ts), which friends
// boards need.
import { saveSession } from './session.ts';
import type { ExistingPlayerBody, PlayerStatus, RegisteredPlayer, RiotSignInResponse } from '../types/api.ts';

const CLIENT_ID = import.meta.env.REACT_APP_RSO_CLIENT_ID ?? '';
const AUTHORIZE_URL = 'https://auth.riotgames.com/authorize';
const PENDING_KEY = 'rw-riot-sign-in';

export const riotSignInEnabled = Boolean(CLIENT_ID);

export interface SignInOptions {
    mode?: string;
    region?: string;
    lang?: string;
    /** Path to go back to after signing in. */
    returnTo?: string;
}

/** The API refused the sign-in. `message` is its explanation, if any; `reason` is its error name, for Analytics. */
export class RiotSignInError extends Error {
    reason: string;

    constructor(message = '', reason = 'unknown') {
        super(message);
        this.reason = reason;
    }
}

/** Where Riot sends the visitor back to; must be registered on the RSO client. */
export function riotRedirectUri() {
    return `${window.location.origin}/auth/riot/callback`;
}

/**
 * Leave for Riot's sign-in page. `options` come back on the callback
 * page, kept in sessionStorage with a random `state` that guards the callback
 * against requests this browser didn't start.
 */
export function startRiotSignIn(options: SignInOptions = {}) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const state = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    try {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify({ state, ...options }));
    } catch {
        // No sessionStorage (some private modes): the callback can't check `state`, so it will refuse.
    }
    const params = new URLSearchParams({
        client_id: CLIENT_ID,
        redirect_uri: riotRedirectUri(),
        response_type: 'code',
        scope: 'openid',
        state,
    });
    window.location.assign(`${AUTHORIZE_URL}?${params}`);
}

/** The options saved by startRiotSignIn if `state` matches, else null. Usable once. */
export function takePendingSignIn(state: string | null): SignInOptions | null {
    let pending: (SignInOptions & { state: string }) | null = null;
    try {
        pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) || 'null');
        sessionStorage.removeItem(PENDING_KEY);
    } catch {
        return null;
    }
    return pending && state && pending.state === state ? pending : null;
}

/**
 * Trade Riot's one-time code for the signed-in player (the API signs them up
 * if needed) and save their session. Rejects with a
 * RiotSignInError, or fetch's own error if the connection drops.
 */
export async function finishRiotSignIn(code: string, region?: string) {
    const apiUrl = import.meta.env.REACT_APP_API_ENDPOINT;
    const res = await fetch(`${apiUrl}/auth/riot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, redirect_uri: riotRedirectUri(), region }),
    });
    const body: (RiotSignInResponse & Partial<RegisteredPlayer & ExistingPlayerBody>) | null = await res.json().catch(() => null);
    if (!res.ok && res.status !== 409) {
        throw new RiotSignInError(body?.message, body?.error);
    }
    const puuid = body?.puuid || body?.user?.puuid;
    if (!puuid) throw new RiotSignInError();
    if (body?.session) saveSession({ token: body.session, puuid, displayName: body.displayName, tag: body.tag, icon: body.icon });
    // A new sign-up is "starting"; for a known player the 409 carries their status.
    const status: PlayerStatus = body?.user?.status || body?.status || 'starting';
    return { puuid, status };
}
