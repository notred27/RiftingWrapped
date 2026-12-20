// The signed-in player, from "Sign in with Riot". The API signs a session
// token naming the player; it's kept here in local storage and sent as
// "Authorization: Bearer <token>" to the routes that need it (friends boards).
// Not a cookie: the API is on another domain, where browsers block cookies.
// The API's tokens last 90 days; a 401 from it means this one has expired.
const KEY = 'rw-session';

/** {token, puuid, displayName, tag, icon} for the signed-in player, or null. */
export function getSession() {
    try {
        const s = JSON.parse(localStorage.getItem(KEY) || 'null');
        return s?.token && s?.puuid ? s : null;
    } catch {
        return null;
    }
}

export function saveSession(session) {
    try {
        localStorage.setItem(KEY, JSON.stringify(session));
    } catch {
        // storage unavailable (some private modes): signed in for this page only
    }
    window.dispatchEvent(new Event('rw-session'));
}

export function clearSession() {
    try {
        localStorage.removeItem(KEY);
    } catch {
        // nothing stored
    }
    window.dispatchEvent(new Event('rw-session'));
}

/**
 * fetch() an API path as the signed-in player. Signs out locally if the API
 * says the session is no longer valid, so the page can offer sign-in again.
 */
export async function authFetch(path, options = {}) {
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
