import { useState, useEffect, useRef } from "react";

const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_LIMIT = 5;

export default function UserSearchBar() {
    const [query, setQuery] = useState("");
    const [visible, setVisible] = useState(false);
    const [highlightIndex, setHighlightIndex] = useState(-1);
    const [results, setResults] = useState([]);

    const containerRef = useRef(null);
    const inputRef = useRef(null);

    // Ask the API for the top matches once typing pauses. Each new keystroke
    // cancels the pending timer and any request still in flight, so a slow
    // older response can't overwrite a newer one.
    useEffect(() => {
        const trimmed = query.trim();
        if (!trimmed.split("#")[0].trim()) {
            setResults([]);
            return;
        }
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const url = `${import.meta.env.REACT_APP_API_ENDPOINT}/users/search?q=${encodeURIComponent(trimmed)}&limit=${SEARCH_LIMIT}`;
                const resp = await fetch(url, { signal: controller.signal });
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                setResults(await resp.json());
                setHighlightIndex(-1);
            } catch (err) {
                if (err.name !== "AbortError") setResults([]);   // suggestions are optional: typing a full ID still works
            }
        }, SEARCH_DEBOUNCE_MS);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [query]);

    // close when clicking outside
    useEffect(() => {
        function onDocClick(e) {
            if (!containerRef.current) return;
            if (!containerRef.current.contains(e.target)) {
                setVisible(false);
            }
        }
        document.addEventListener("mousedown", onDocClick);
        return () => document.removeEventListener("mousedown", onDocClick);
    }, []);

    function selectUser(user) {
        const name = (user.displayName ?? "") + "#" + (user.tag ?? "");
        setQuery(name);
        setVisible(false);
        setResults([]);
        setHighlightIndex(-1);
        document.getElementById("regionSelect").value = user.region;

    }

    function onKeyDown(e) {
        if (!visible) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlightIndex((h) => Math.min(h + 1, results.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlightIndex((h) => Math.max(h - 1, 0));
        } else if (e.key === "Enter") {
            e.preventDefault();
            if (highlightIndex >= 0 && results[highlightIndex]) {
                selectUser(results[highlightIndex]);
            } else if (results.length === 1) {
                selectUser(results[0]);
            }
        } else if (e.key === "Escape") {
            setVisible(false);
        }
    }

    function renderRow(user) {
        return (
            <div style={{ color: "var(--text-color)", display: "flex", flexDirection: "row", justifyContent: "flex-start", alignItems: "center" }}>
                <img alt="user-icon" src={user.icon} style={{ width: "25px", height: "25px", borderRadius: "4px", marginRight: "var(--space-1)" }} />
                <span>{user.displayName}#{user.tag ?? ""}</span>
                <span style={{
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    color: "var(--text-muted-color)",
                    marginLeft: "var(--space-2)",
                    padding: "var(--space-1) var(--space-1)",
                    borderRadius: "3px",
                    fontSize: "var(--fs-2xs)",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                }}>{user.region ?? ""}</span>
            </div>
        );
    }

    return (
        <>

          <div ref={containerRef} style={{ width:"100%", padding:"0px" }}>
                <input
                    ref={inputRef}
                    id="nameInput"
                    aria-label="Riot ID (Game Name#Tag)"
                    type="text"
                    name="summoner-search"
                    autoComplete="off"
                    value={query}
                    placeholder={"Game Name#Tag"}
                    onFocus={() => setVisible(true)}
                    onBlur={() => setTimeout(() => setVisible(false), 120)}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setVisible(true);
                    }}
                    onKeyDown={onKeyDown}
                    aria-autocomplete="list"
                    aria-controls="player-listbox"
                />

                {visible &&

                    (results.length > 0 ? (
                        <ul
                            id="player-listbox"
                            role="listbox"
                            style={{
                                position: "absolute",
                                top: "calc(100% + 6px)",
                                left: 0,
                                right:0,
                                maxHeight: 260,
                                overflowY: "auto",
                                border: "1px solid var(--border-subtle)",
                                borderRadius: "var(--radius-lg)",
                                background: "var(--second-bg-color)",
                                margin: 0,
                                padding: 0,
                                listStyle: "none",
                                zIndex: 1000,
                            }}
                        >
                            {results.map((user, i) => (
                                <li
                                    key={`${user.displayName}#${user.tag}-${user.region}`}
                                    className="dropdownItem"
                                    role="option"
                                    aria-selected={highlightIndex === i}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => selectUser(user)}
                                    onMouseEnter={() => setHighlightIndex(i)}
                                    style={{
                                        padding: "var(--space-2) var(--space-3)",
                                        cursor: "pointer",
                                    }}
                                >
                                    {renderRow(user)}
                                </li>
                            ))}
                        </ul>

                    ) : null)}
            </div>

            <span className="region-picker">
                <svg className="region-picker__chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <select defaultValue="NA1" aria-label="Region" id="regionSelect">
                    <option value="BR1">BR1</option>
                    <option value="EUN1">EUN1</option>
                    <option value="EUW1">EUW1</option>
                    <option value="JP1">JP1</option>
                    <option value="KR">KR</option>
                    <option value="LA1">LA1</option>
                    <option value="LA2">LA2</option>
                    <option value="ME1">ME1</option>
                    <option value="NA1">NA1</option>
                    <option value="OC1">OC1</option>
                    <option value="RU">RU</option>
                    <option value="SG2">SG2</option>
                    <option value="TR1">TR1</option>
                    <option value="TW2">TW2</option>
                    <option value="VN2">VN2</option>
                    <option value="TH2">TH2</option>
                    <option value="PH2">PH2</option>
                </select>
            </span>

          
        </>

    );
}
