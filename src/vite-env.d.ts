/// <reference types="vite/client" />

// Makes import.meta.env accept only the names below, so a typo is an error.
interface ViteTypeOptions {
    strictImportMetaEnv: unknown;
}

// Set in Amplify, or in .env locally. REACT_APP_USER_COUNT is written by scripts/user-count.mjs.
interface ImportMetaEnv {
    readonly REACT_APP_API_ENDPOINT: string;
    readonly REACT_APP_WRAP_YEAR?: string;
    readonly REACT_APP_USER_COUNT?: string;
    readonly REACT_APP_RSO_CLIENT_ID?: string;
    readonly REACT_APP_ADSENSE_SLOT_HOME?: string;
    readonly REACT_APP_ADSENSE_SLOT_WAITING?: string;
}
