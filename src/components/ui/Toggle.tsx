import Button from './Button.tsx';

/** Pick one of a few options. */
export default function Toggle<T extends string>({ label, options, value, onChange, className = '' }: {
    label: string;
    options: readonly { id: T; label: string }[];
    value: T;
    onChange: (id: T) => void;
    className?: string;
}) {
    return (
        <div className={`toggle ${className}`} role="group" aria-label={label}>
            {options.map((o) => (
                <Button key={o.id} variant="bare" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}</Button>
            ))}
        </div>
    );
}
