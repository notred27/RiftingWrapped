import { useEffect, useState } from 'react';

import { getSession } from './session.js';

/** The signed-in player (see session.js), kept current when signing in or out, in any tab. */
export function useSession() {
    const [session, setSession] = useState(getSession);
    useEffect(() => {
        const update = () => setSession(getSession());
        window.addEventListener('rw-session', update);
        window.addEventListener('storage', update);
        return () => {
            window.removeEventListener('rw-session', update);
            window.removeEventListener('storage', update);
        };
    }, []);
    return session;
}
