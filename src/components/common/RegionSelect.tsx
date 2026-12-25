const REGIONS = {
    BR1: 'BR', EUN1: 'EUNE', EUW1: 'EUW', JP1: 'JP', KR: 'KR', LA1: 'LAN', LA2: 'LAS', ME1: 'ME',
    NA1: 'NA', OC1: 'OCE', RU: 'RU', SG2: 'SEA', TR1: 'TR', TW2: 'TW', VN2: 'VN',
};

export default function RegionSelect({ defaultRegion = 'NA1' }: { defaultRegion?: string }) {
    return (
        <span className="region-picker">
            <svg className="region-picker__chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <select defaultValue={defaultRegion} aria-label="Region" id="regionSelect">
                {Object.entries(REGIONS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
        </span>
    );
}
