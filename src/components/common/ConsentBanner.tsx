import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import Button from '../ui/Button.tsx';
import { likelyEU, onOpenConsentSettings, setConsent, storedConsent, type Consent } from '../../resources/consent.ts';
import './ConsentBanner.css';

// Asks EU/UK visitors before Google Analytics may set cookies. Accept and
// Reject carry equal weight, as EU rules expect. "Cookie settings" in the
// footer reopens it for anyone, so a choice can be changed at any time.
export default function ConsentBanner() {
	const [open, setOpen] = useState(() => storedConsent() === null && likelyEU());

	useEffect(() => onOpenConsentSettings(() => setOpen(true)), []);

	if (!open) return null;

	const choose = (choice: Consent) => {
		setConsent(choice);
		setOpen(false);
	};

	return (
		<section className="consent" aria-label="Cookie consent">
			<p className="consent__text">
				We use Google Analytics cookies to see how people use Rifting Wrapped. They stay off
				unless you accept. <Link to="/privacy">Privacy policy</Link>
			</p>
			<div className="consent__actions">
				<Button variant="secondary" onClick={() => choose('denied')}>Reject</Button>
				<Button variant="secondary" onClick={() => choose('granted')}>Accept</Button>
			</div>
		</section>
	);
}
