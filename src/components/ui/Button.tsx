import type { ComponentProps } from 'react';
import { Link } from 'react-router-dom';

interface Look {
    /** "bare" has no look of its own: it's for text links and controls styled by className. */
    variant: 'primary' | 'secondary' | 'ghost' | 'riot' | 'bare';
    pill?: boolean;
    /** Square, for a single symbol; "sm" is the compact round one. Needs an aria-label. */
    icon?: boolean | 'sm';
    className?: string;
}

function look({ variant, pill, icon, className }: Look) {
    return [
        variant === 'bare' ? 'btn-bare' : `btn btn--${variant}`,
        pill && 'btn--pill',
        icon && 'btn--icon',
        icon === 'sm' && 'btn--sm',
        className,
    ].filter(Boolean).join(' ');
}

export default function Button({ variant, pill, icon, className, type = 'button', ...rest }: Look & ComponentProps<'button'>) {
    // oxlint-disable-next-line react/forbid-elements -- the one real <button>
    return <button type={type} className={look({ variant, pill, icon, className })} {...rest} />;
}

/** A link that looks like a button. */
export function ButtonLink({ variant, pill, icon, className, ...rest }: Look & ComponentProps<typeof Link>) {
    return <Link className={look({ variant, pill, icon, className })} {...rest} />;
}
