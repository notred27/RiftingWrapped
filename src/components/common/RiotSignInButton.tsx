import Button from '../ui/Button.tsx';
import { trackEvent } from '../../resources/analytics.ts';
import { startRiotSignIn, type SignInOptions } from '../../resources/riotSignIn.ts';

/**
 * The red "Sign in with Riot" button. `options` go to startRiotSignIn and come
 * back on the callback page; pass a function to read them at click time. `placement` says where it was clicked, for Analytics.
 */
export default function RiotSignInButton({ label = 'Sign in with Riot', options = {}, placement, className = '' }: {
    label?: string;
    options?: SignInOptions | (() => SignInOptions);
    placement: string;
    className?: string;
}) {
    return (
        <Button
            variant="riot"
            pill
            className={className}
            onClick={() => {
                const opts = typeof options === 'function' ? options() : options;
                trackEvent('riot_signin_start', { lang: opts.lang, mode: opts.mode, placement });
                startRiotSignIn(opts);
            }}
        >
            {/* Riot's fist mark, as served on riotgames.com. */}
            <svg className="riot-signin-icon" viewBox="0 0 176.14 165" aria-hidden="true" focusable="false">
                <path fill="currentColor" d="M98.77.33 0 46.07l24.61 93.66 18.73-2.3-5.15-58.89 6.15-2.74L54.96 136l32.01-3.93-5.69-65 6.09-2.71 11.68 66.23 32.38-3.98-6.23-71.25 6.16-2.74 12.77 72.43 32.01-3.93V19.71L98.77.33zm2.32 142.05 1.63 9.22 73.42 12.24v-30.68l-75.01 9.22h-.04z" />
            </svg>
            {label}
        </Button>
    );
}
