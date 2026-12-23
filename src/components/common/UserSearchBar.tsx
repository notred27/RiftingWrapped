import { useState, useEffect, useRef, type KeyboardEvent } from "react";

import type { PlayerSearchResult } from "../../types/api.ts";

const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_LIMIT = 5;

export default function UserSearchBar({ placeholder = "Game Name#Tag", defaultRegion = "NA1" }: { placeholder?: string; defaultRegion?: string }) {
    const [query, setQuery] = useState("");
    const [visible, setVisible] = useState(false);
    const [highlightIndex, setHighlightIndex] = useState(-1);
    const [results, setResults] = useState<PlayerSearchResult[]>([]);

    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    // Ask the API for the top matches once typing pauses. Each new keystroke
    // cancels the pending timer and any request still in flight, so a slow
    // older response can't overwrite a newer one.
    useEffect(() => {
        const trimmed = query.trim();
        if (!trimmed.split("#")[0]?.trim()) {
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
                if (!(err instanceof Error && err.name === "AbortError")) setResults([]);   // suggestions are optional: typing a full ID still works
            }
        }, SEARCH_DEBOUNCE_MS);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [query]);

    // close when clicking outside
    useEffect(() => {
        function onDocClick(e: MouseEvent) {
            if (!containerRef.current) return;
            if (!containerRef.current.contains(e.target as Node)) {
                setVisible(false);
            }
        }
        document.addEventListener("mousedown", onDocClick);
        return () => document.removeEventListener("mousedown", onDocClick);
    }, []);

    function selectUser(user: PlayerSearchResult) {
        const name = (user.displayName ?? "") + "#" + (user.tag ?? "");
        setQuery(name);
        setVisible(false);
        setResults([]);
        setHighlightIndex(-1);
        (document.getElementById("regionSelect") as HTMLSelectElement).value = user.region;

    }

    function onKeyDown(e: KeyboardEvent) {
        if (!visible) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlightIndex((h) => Math.min(h + 1, results.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlightIndex((h) => Math.max(h - 1, 0));
        } else if (e.key === "Enter") {
            e.preventDefault();
            const picked = results[highlightIndex] ?? (results.length === 1 ? results[0] : undefined);
            if (picked) selectUser(picked);
        } else if (e.key === "Escape") {
            setVisible(false);
        }
    }

    function renderRow(user: PlayerSearchResult) {
        return (
            <div style={{ color: "var(--text-color)", display: "flex", flexDirection: "row", justifyContent: "flex-start", alignItems: "center" }}>
                <img alt="user-icon" src={user.icon ?? undefined} style={{ width: "25px", height: "25px", borderRadius: "4px", marginRight: "var(--space-1)" }} />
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

    // A combobox: aria-controls may only name the suggestion list while it is
    // on the page, or the accessibility tree points at nothing.
    const listOpen = visible && results.length > 0;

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
                    placeholder={placeholder}
                    onFocus={() => setVisible(true)}
                    onBlur={() => setTimeout(() => setVisible(false), 120)}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setVisible(true);
                    }}
                    onKeyDown={onKeyDown}
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={listOpen}
                    aria-controls={listOpen ? "player-listbox" : undefined}
                    aria-activedescendant={listOpen && highlightIndex >= 0 ? `player-option-${highlightIndex}` : undefined}
                />

                {listOpen && (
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
                                    id={`player-option-${i}`}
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
                )}
            </div>

            <span className="region-picker">
                <svg className="region-picker__chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <select defaultValue={defaultRegion} aria-label="Region" id="regionSelect">
                    <option value="BR1">BR</option>
                    <option value="EUN1">EUNE</option>
                    <option value="EUW1">EUW</option>
                    <option value="JP1">JP</option>
                    <option value="KR">KR</option>
                    <option value="LA1">LAN</option>
                    <option value="LA2">LAS</option>
                    <option value="ME1">ME</option>
                    <option value="NA1">NA</option>
                    <option value="OC1">OCE</option>
                    <option value="RU">RU</option>
                    <option value="SG2">SEA</option>
                    <option value="TR1">TR</option>
                    <option value="TW2">TW</option>
                    <option value="VN2">VN</option>
                </select>
            </span>

          
        </>

    );
}
