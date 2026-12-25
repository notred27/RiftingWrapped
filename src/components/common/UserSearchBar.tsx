import { useState, useEffect, useRef, type KeyboardEvent } from "react";

import type { PlayerSearchResult } from "../../types/api.ts";
import RegionSelect from "./RegionSelect.tsx";
import "./UserSearchBar.css";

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
            <div className="player-suggest__row">
                <img alt="" src={user.icon ?? undefined} />
                <span>{user.displayName}#{user.tag ?? ""}</span>
                <span className="player-suggest__region">{user.region ?? ""}</span>
            </div>
        );
    }

    // A combobox: aria-controls may only name the suggestion list while it is
    // on the page, or the accessibility tree points at nothing.
    const listOpen = visible && results.length > 0;

    return (
        <>

          <div ref={containerRef} className="player-suggest">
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
                            className="player-suggest__list"
                        >
                            {results.map((user, i) => (
                                // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- arrow keys and Enter are handled on the input
                                <li
                                    key={`${user.displayName}#${user.tag}-${user.region}`}
                                    id={`player-option-${i}`}
                                    className="player-suggest__item"
                                    role="option"
                                    aria-selected={highlightIndex === i}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => selectUser(user)}
                                    onMouseEnter={() => setHighlightIndex(i)}
                                >
                                    {renderRow(user)}
                                </li>
                            ))}
                        </ul>
                )}
            </div>

            <RegionSelect defaultRegion={defaultRegion} />

          
        </>

    );
}
