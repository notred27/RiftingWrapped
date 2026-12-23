import { useStatText } from '../../resources/statText.tsx';
export default function UserError({ error }) {
    const t = useStatText();
    const message = error?.message || "Unknown error";

    let status = 500;
    if (message.includes("404")) status = 404;

    return (
        <div className="fade-in" style={{ textAlign: "center", padding: "var(--space-7)" }}>
            <h1>{status === 404 ? t.notFoundTitle : t.serverErrorTitle}</h1>
            <p>{status === 404 ? t.notFoundText : t.serverErrorText}</p>
        </div>
    );
}
