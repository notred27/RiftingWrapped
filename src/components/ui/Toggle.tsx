import Button from './Button.tsx';

/** Pick one of a few options. "quiet" is for a setting that sits beside a main button. */
export default function Toggle<T extends string>({ label, options, value, onChange, quiet, className = '' }: {
    label: string;
    options: readonly { id: T; label: string }[];
    value: T;
    onChange: (id: T) => void;
    quiet?: boolean;
    className?: string;
}) {
    return (
        <div className={`toggle ${quiet ? 'toggle--quiet' : ''} ${className}`} role="group" aria-label={label}>
            {options.map((o) => (
                <Button key={o.id} variant="bare" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}</Button>
            ))}
        </div>
    );
}
