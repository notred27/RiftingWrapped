import './KofiBadge.css';

export const KOFI_URL = "https://ko-fi.com/notred27";

// A plain link rather than Ko-fi's overlay script: nothing is requested from Ko-fi
// until someone clicks, and the Content-Security-Policy doesn't need to allow it.
export default function KofiBadge() {
    return (
        <a className="kofi-badge" href={KOFI_URL} target="_blank" rel="noopener noreferrer">
            <svg className="kofi-badge__cup" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 6h14v7a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z" />
                <path d="M17 8h1.5a3 3 0 0 1 0 6H17" />
                <path className="kofi-badge__heart" d="M10 15l-3-3a2 2 0 0 1 3-2.6 2 2 0 0 1 3 2.6z" />
            </svg>
            <span className="kofi-badge__label">Support Us</span>
        </a>
    );
}
