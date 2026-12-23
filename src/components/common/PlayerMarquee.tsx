import { Suspense, type CSSProperties } from 'react';

import ErrorBoundary from '../error/ErrorBoundary.tsx';
import SpotlightMarqueeContent from './SpotlightMarqueeContent.tsx'

// import PillPreviewCard from './PillPreviewCard';
// const demoCards = [ /* ...your existing fallback data... */ ];



const placeholderStyle: CSSProperties = {
    textAlign: 'center',
    color: 'var(--text-muted-color)',
    fontSize: 'var(--fs-xs)',
    padding: 'var(--space-5) 0',
};

export default function PlayerMarquee() {
    return (
        <div className='marqueeContainer'>
            <ErrorBoundary fallback={() => <div style={placeholderStyle}>Couldn't load player spotlights.</div>}>
                <Suspense fallback={<div style={placeholderStyle}>Loading player spotlights...</div>}>
                    <SpotlightMarqueeContent />
                </Suspense>
            </ErrorBoundary>
        </div>
    );
}