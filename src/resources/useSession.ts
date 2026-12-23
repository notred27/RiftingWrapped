import { useEffect, useState } from 'react';

import { getSession, SESSION_EVENT } from './session.ts';

/** The signed-in player (see session.ts), kept current when signing in or out, in any tab. */
export function useSession() {
    const [session, setSession] = useState(getSession);
    useEffect(() => {
        const update = () => setSession(getSession());
        window.addEventListener(SESSION_EVENT, update);
        window.addEventListener('storage', update);
        return () => {
            window.removeEventListener(SESSION_EVENT, update);
            window.removeEventListener('storage', update);
        };
    }, []);
    return session;
}
