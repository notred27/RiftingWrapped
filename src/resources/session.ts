// The signed-in player, from "Sign in with Riot". The API signs a session
// token naming the player; it's kept here in local storage and sent as
// "Authorization: Bearer <token>" to the routes that need it (friends boards).
// Not a cookie: the API is on another domain, where browsers block cookies.
// The API's tokens last 90 days; a 401 from it means this one has expired.
import type { PlayerRef } from '../types/api.ts';

const STORAGE_KEY = 'rw-session';
/** Fired on window when this tab signs in or out. */
export const SESSION_EVENT = 'rw-session';

export interface Session extends Omit<PlayerRef, 'region'> {
    token: string;
}

/** The signed-in player, or null. */
export function getSession(): Session | null {
    try {
        const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        return s?.token && s?.puuid ? s : null;
    } catch {
        return null;
    }
}

export function saveSession(session: Session) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
        // storage unavailable (some private modes): signed in for this page only
    }
    window.dispatchEvent(new Event(SESSION_EVENT));
}

export function clearSession() {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch {
        // nothing stored
    }
    window.dispatchEvent(new Event(SESSION_EVENT));
}

/**
 * fetch() an API path as the signed-in player. Signs out locally if the API
 * says the session is no longer valid, so the page can offer sign-in again.
 */
export async function authFetch(path: string, options: RequestInit & { headers?: Record<string, string> } = {}) {
    const session = getSession();
    const res = await fetch(`${import.meta.env.REACT_APP_API_ENDPOINT}${path}`, {
        ...options,
        headers: {
            ...(options.headers || {}),
            ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
        },
    });
    if (res.status === 401) clearSession();
    return res;
}
