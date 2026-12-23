/// <reference types="vite/client" />

// Makes a name missing from ImportMetaEnv an error.
interface ViteTypeOptions {
    strictImportMetaEnv: unknown;
}

interface Window {
    /** Google Analytics (index.html). Missing when blocked or not loaded yet. */
    gtag?: (...args: unknown[]) => void;
    /** AdSense's request queue (AdSlot.tsx). */
    adsbygoogle?: object[];
}

interface ImportMetaEnv {
    readonly REACT_APP_API_ENDPOINT: string;
    readonly REACT_APP_WRAP_YEAR?: string;
    readonly REACT_APP_USER_COUNT?: string;
    readonly REACT_APP_RSO_CLIENT_ID?: string;
    readonly REACT_APP_ADSENSE_SLOT_HOME?: string;
    readonly REACT_APP_ADSENSE_SLOT_WAITING?: string;
}
