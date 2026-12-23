import './CoverageNote.css';
import { useStatText } from '../../resources/statText.tsx';

/**
 * Says so when a player's stats don't cover the whole year: while sign-ups are
 * high, new players start from their newest games only. `matchCap` is on the
 * player record when older games were left out.
 */
export default function CoverageNote({ matchCap, year }: { matchCap?: number; year: number | string }) {
    const t = useStatText();
    if (!matchCap) return null;
    return (
        <p className="coverage-note">
            {t.coverage(matchCap, year)}
        </p>
    );
}
