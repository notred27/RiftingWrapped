import type { ComponentProps } from 'react';

/** Keeps taps on the controls inside it from also changing slide. */
export default function TapGuard(props: ComponentProps<'div'>) {
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- only stops clicks, does nothing itself
    return <div {...props} onClick={(e) => e.stopPropagation()} />;
}
