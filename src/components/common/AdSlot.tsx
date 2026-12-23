import { useEffect, useRef, useState } from 'react';

import { classify } from '../../resources/usePageTracking.ts';
import './AdSlot.css';

// Our AdSense publisher ID. It is public: it is also in the <meta> tag in index.html and in ads.txt.
export const ADSENSE_CLIENT = 'ca-pub-1051273762093956';
const SCRIPT_SRC = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;

let scriptPromise: Promise<void> | null = null;

// Loads Google's ad script the first time a slot appears, so pages without ads never
// contact Google for it. In the EEA, the UK and Switzerland, the script also brings up
// Google's consent message (set up under "Privacy & messaging" in AdSense) and holds
// ad requests until the visitor has answered it.
function loadAdScript() {
	if (!scriptPromise) {
		scriptPromise = new Promise((resolve, reject) => {
			const script = document.createElement('script');
			script.async = true;
			script.crossOrigin = 'anonymous';
			script.src = SCRIPT_SRC;
			script.onload = () => resolve();
			script.onerror = () => {
				scriptPromise = null;      // blocked or offline: a later slot may try again
				reject(new Error('ad script failed to load'));
			};
			document.head.appendChild(script);
		});
	}
	return scriptPromise;
}

/**
 * One responsive AdSense display ad. Renders nothing until `slot` (the ad unit ID from
 * AdSense) is set, so the site stays ad-free until each placement is configured, and
 * nothing when the ad script is blocked (ad blockers) or the page is being pre-rendered.
 */
export default function AdSlot({ slot, className = '' }: { slot?: string; className?: string }) {
	const ref = useRef<HTMLModElement>(null);
	const [blocked, setBlocked] = useState(false);

	// The build's pre-render browser reports webdriver; its snapshot must stay ad-free.
	const prerendering = typeof navigator !== 'undefined' && navigator.webdriver === true;
	const enabled = Boolean(slot) && !prerendering;

	useEffect(() => {
		if (!enabled) return undefined;
		let cancelled = false;
		loadAdScript().then(() => {
			// An ad already filled this element (a re-render): asking again would throw.
			if (cancelled || !ref.current || ref.current.dataset.adsbygoogleStatus) return;
			try {
				(window.adsbygoogle = window.adsbygoogle || []).push({});
			} catch { /* the ad script rejected the request; the slot stays empty */ }
		}).catch(() => { if (!cancelled) setBlocked(true); });
		return () => { cancelled = true; };
	}, [enabled]);

	if (!enabled || blocked) return null;

	// Player pages carry the player's ID in the address. Google is told the generic address
	// instead (the same one Analytics gets), so the ID isn't what its ads are matched on.
	const pageUrl = `${window.location.origin}${classify(window.location.pathname).path}`;

	return (
		<aside className={`ad-slot ${className}`.trim()} aria-label="Advertisement">
			<span className="ad-slot__label">Advertisement</span>
			<ins
				ref={ref}
				className="adsbygoogle"
				style={{ display: 'block' }}
				data-ad-client={ADSENSE_CLIENT}
				data-ad-slot={slot}
				data-page-url={pageUrl}
				data-ad-format="auto"
				data-full-width-responsive="true"
			/>
		</aside>
	);
}
