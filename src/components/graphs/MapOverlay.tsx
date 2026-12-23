import { useEffect, useRef, useState } from 'react';
import h337 from 'heatmap.js';
import { useStatsResources } from "../../resources/UserResourceContext.tsx";
import { useStatText } from '../../resources/statText.tsx';
import type { MapEvents } from '../../types/api.ts';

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
} as const;

type MapType = keyof typeof TYPE_CONFIG;

const HEAT_MAX = 5;

// Heatmap.js points for a map drawn at `size` px, from counts per grid cell (key = row * grid + col).
// The value formula matches n stacked points.
function toHeatPoints({ grid, ...events }: MapEvents, type: MapType, size: number) {
    return Object.entries(events[type]).map(([cell, count]) => {
        const row = Math.floor(Number(cell) / grid);
        const col = Number(cell) % grid;
        return {
            x: Math.round(((col + 0.5) / grid) * size),
            y: Math.round(size - ((row + 0.5) / grid) * size),
            value: HEAT_MAX * (1 - Math.pow(1 - 1 / HEAT_MAX, count)),
        };
    });
}

export default function HeatmapOverlay({ type }: { type: MapType }) {
    const { mapEvents } = useStatsResources();
    const mapData = mapEvents.read();
    const t = useStatText();

    const containerRef = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState<number | null>(null);

    const config = TYPE_CONFIG[type];

    useEffect(() => {
        if (!containerRef.current) return;

        const observer = new ResizeObserver(([entry]) => {
            if (!entry) return;
            const { width, height } = entry.contentRect;
            const next = Math.round(Math.min(width, height));
            if (next > 0) setSize(next);
        });

        observer.observe(containerRef.current);
        return () => observer.disconnect();
    }, []);


    useEffect(() => {
        if (!containerRef.current || !size) return;

        containerRef.current.innerHTML = '';
        const heatmap = h337.create({
            container: containerRef.current,
            radius: Math.max(4, Math.round(size * 0.033)),
            maxOpacity: 0.6,
            minOpacity: 0.3,
            blur: 0.85,
            gradient: TYPE_CONFIG[type].gradient,
        });

        heatmap.setData({ min: 0, max: HEAT_MAX, data: toHeatPoints(mapData, type, size) });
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