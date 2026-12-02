import './CoverageNote.css';

/**
 * Says so when a player's stats don't cover the whole year: while sign-ups are
 * high, new players start from their newest games only. `matchCap` is on the
 * player record when older games were left out.
 */
export default function CoverageNote({ matchCap, year }) {
    if (!matchCap) return null;
    return (
        <p className="coverage-note">
            Starts from the newest {matchCap} games. Older {year} games aren't included yet.
        </p>
    );
}
