import { useEffect, useRef, useState } from 'react';
import h337 from 'heatmap.js';
import { useStatsResources } from "./../../resources/UserResourceContext.tsx";
import { useStatText } from '../../resources/statText.jsx';

const GAME_MAP_SIZE = 15000;

const TYPE_CONFIG = {
    kills: {
        label: 'killMap',
        ariaLabel: 'killMapAria',
        gradient: { '.4': '#F2A65A', '.6': '#D85A30', '.9': '#8C3210' },
    },
    deaths: {
        label: 'deathMap',
        ariaLabel: 'deathMapAria',
        gradient: { '.4': '#8FB8E8', '.6': '#378ADD', '.9': '#1A4E85' },
    },
};

const HEAT_MAX = 5;

// Turn the API's events into heatmap.js points for a map drawn at `size` px.
//
// The API sends counts per cell of a grid laid over the map:
//   { grid: 40, kills: { "<row * grid + col>": count }, deaths: { ... } }
// (older API versions sent every event: { kills: [{ x, y }], ... }; both work).
// Each cell is drawn once at its centre. A point adds 1/HEAT_MAX opacity, so n
// events in one cell are drawn as value HEAT_MAX * (1 - (1 - 1/HEAT_MAX)^n),
// which is what n stacked points would have looked like.
function toHeatPoints(mapData, type, size) {
    const events = type === 'kills' ? mapData.kills : mapData.deaths;
    if (!events) return [];

    if (Array.isArray(events)) {
        return events.map((pos) => ({
            x: Math.floor((pos.x / GAME_MAP_SIZE) * size),
            y: Math.floor(size - (pos.y / GAME_MAP_SIZE) * size),
            value: 1,
        }));
    }

    const grid = mapData.grid;
    return Object.entries(events).map(([cell, count]) => {
        const row = Math.floor(Number(cell) / grid);
        const col = Number(cell) % grid;
        return {
            x: Math.round(((col + 0.5) / grid) * size),
            y: Math.round(size - ((row + 0.5) / grid) * size),
            value: HEAT_MAX * (1 - Math.pow(1 - 1 / HEAT_MAX, count)),
        };
    });
}

export default function HeatmapOverlay({ type = 'kills' }) {
    const { mapEvents } = useStatsResources();
    const mapData = mapEvents.read();
    const t = useStatText();

    const containerRef = useRef(null);
    const heatmapRef = useRef(null);
    const [size, setSize] = useState(null);

    const config = TYPE_CONFIG[type] || TYPE_CONFIG.kills;

    // Measure the container and re-measure whenever it resizes (grid column
    // width changes at the mobile breakpoint, window resize, etc.)
    useEffect(() => {
        if (!containerRef.current) return;

        const observer = new ResizeObserver((entries) => {
            const { width, height } = entries[0].contentRect;
            // Container is a forced square (aspect-ratio: 1 in CSS), so width === height
            const next = Math.round(Math.min(width, height));
            if (next > 0) setSize(next);
        });

        observer.observe(containerRef.current);
        return () => observer.disconnect();
    }, []);


    useEffect(() => {
        if (!containerRef.current || !size) return;

        containerRef.current.innerHTML = '';
        heatmapRef.current = h337.create({
            container: containerRef.current,
            radius: Math.max(4, Math.round(size * 0.033)), // scales with container, ~10px at 300px
            maxOpacity: 0.6,
            minOpacity: 0.3,
            blur: 0.85,
            gradient: config.gradient,
        });

        if (mapData) {
            heatmapRef.current.setData({ max: HEAT_MAX, data: toHeatPoints(mapData, type, size) });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [size, config.gradient]);


    useEffect(() => {
        if (!mapData || !heatmapRef.current || !size) return;

        heatmapRef.current.setData({ max: HEAT_MAX, data: toHeatPoints(mapData, type, size) });
    }, [mapData, type, size]);

    return (
        <div className="kill-detail-map" style={{ textAlign: "center" }}>
            <div style={{ position: "relative", width: "100%", height: "100%", aspectRatio: "1 / 1" }}>

                <img
                    src="https://wiki.leagueoflegends.com/en-us/images/thumb/Summoner%27s_Rift_Minimap.png/300px-Summoner%27s_Rift_Minimap.png?332ac"
                    alt={t.mapAlt}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 0, objectFit: 'cover' }}
                />
                <div
                    role="img"
                    aria-label={t[config.ariaLabel]}
                    ref={containerRef}
                    style={{
                        position: 'absolute',
                        inset: 0,
                        zIndex: 1,
                        pointerEvents: 'none',
                        borderRadius: '4px',
                        overflow: 'hidden',
                        width: "100%", height: "100%",
                    }}
                >
                </div>
            </div>
            <p className="tableLabel">{t[config.label]}</p>
        </div>
    );
}