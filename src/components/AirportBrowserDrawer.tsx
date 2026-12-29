import { useMemo, useState } from 'react';
import { Globe, MapPin, Search, X } from 'lucide-react';
import { AIRPORTS } from '../data/airports';
import { getCityBlueprintForAirport } from '../data/cities50';
import {
  runwayDesignator,
  type AirportBiome,
  type AirportRecord,
  type AirportRegion,
} from '../sim/airportsMath';
import type { FlightPreset } from '../sim/types';

interface AirportBrowserDrawerProps {
  activeAirport: AirportRecord;
  onSelectAirport: (airport: AirportRecord, preset: FlightPreset) => void;
  onOpenWorldMap: () => void;
  onClose: () => void;
}

const REGIONS: ('All' | AirportRegion)[] = [
  'All',
  'North America',
  'Europe',
  'Asia-Pacific',
  'Middle East',
  'Latin America',
  'Africa',
  'Oceania',
];

const BIOMES: ('all' | AirportBiome)[] = [
  'all',
  'coastal',
  'desert',
  'temperate',
  'tropical',
  'alpine',
  'urban',
  'island',
];

const BIOME_LABELS: Record<'all' | AirportBiome, string> = {
  all: 'All',
  coastal: 'Coastal',
  desert: 'Desert',
  temperate: 'Temperate',
  tropical: 'Tropical',
  alpine: 'Alpine',
  urban: 'Urban',
  island: 'Island',
};

export function AirportBrowserDrawer({
  activeAirport,
  onSelectAirport,
  onOpenWorldMap,
  onClose,
}: AirportBrowserDrawerProps) {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<'All' | AirportRegion>('All');
  const [biome, setBiome] = useState<'all' | AirportBiome>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AIRPORTS.filter((a) => {
      if (region !== 'All' && a.region !== region) return false;
      if (biome !== 'all' && a.biome !== biome) return false;
      if (!q) return true;
      return (
        a.icao.toLowerCase().includes(q) ||
        a.iata.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q)
      );
    });
  }, [query, region, biome]);

  return (
    <aside
      aria-label="Global Airport Browser"
      data-testid="airport-drawer"
      className="hud-panel pointer-events-auto absolute right-4 top-16 bottom-20 z-30 flex w-[360px] max-w-[92vw] flex-col rounded-xl p-4 text-slate-100"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold tracking-wider text-white">
            Airports ({filtered.length}/100)
          </h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenWorldMap}
            className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] font-medium text-sky-300 transition-colors hover:bg-slate-700 cursor-pointer"
          >
            <Globe className="h-3 w-3" aria-hidden="true" />
            Map
          </button>
          <button
            type="button"
            aria-label="Close airport browser"
            onClick={onClose}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Search Input */}
      <div className="relative mb-2">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search ICAO, IATA, city, or name..."
          data-testid="airport-search-input"
          className="w-full rounded-lg border border-slate-700 bg-slate-950/90 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
        />
      </div>

      {/* Region Dropdown */}
      <div className="mb-2 flex items-center gap-2">
        <label htmlFor="region-select" className="text-[11px] text-slate-400 shrink-0">
          Region
        </label>
        <select
          id="region-select"
          value={region}
          onChange={(e) => setRegion(e.target.value as 'All' | AirportRegion)}
          className="flex-1 rounded-md border border-slate-700 bg-slate-950/90 px-2 py-1 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
        >
          {REGIONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {/* Biome Chips */}
      <div className="mb-3 flex flex-wrap gap-1">
        {BIOMES.map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => setBiome(b)}
            className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
              biome === b
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {BIOME_LABELS[b]}
          </button>
        ))}
      </div>

      {/* Scrollable Airport Results */}
      <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
        {filtered.map((airport) => {
          const isCurrent = airport.icao === activeAirport.icao;
          const cityBp = getCityBlueprintForAirport(airport.icao);
          return (
            <div
              key={airport.icao}
              data-airport-icao={airport.icao}
              className={`rounded-lg border p-2.5 ${
                isCurrent
                  ? 'border-amber-400/80 bg-amber-500/15'
                  : 'border-slate-700/60 bg-slate-900/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-hud text-xs font-bold text-amber-400">
                      {airport.icao}
                    </span>
                    <span className="font-mono-hud text-[10px] text-slate-400">
                      ({airport.iata})
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-slate-300">
                      {airport.biome}
                    </span>
                  </div>
                  <div className="truncate text-xs font-semibold text-white">
                    {airport.city}, {airport.country}
                  </div>
                  <div className="truncate text-[10px] text-slate-400">{airport.name}</div>
                  {cityBp && (
                    <div className="mt-0.5 truncate text-[10px] text-sky-300/90">
                      {cityBp.landmarks.map((l) => l.name).join(' · ')}
                    </div>
                  )}
                </div>
                <div className="shrink-0 text-right font-mono-hud text-[10px] text-slate-400">
                  <div>RWY {runwayDesignator(airport.primaryRunwayHeading)}</div>
                  <div>{airport.runwayCount}× · {airport.elevationFt} ft</div>
                </div>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => onSelectAirport(airport, 'runway')}
                  className="rounded bg-amber-500/90 py-1 text-[10px] font-semibold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
                >
                  Runway
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAirport(airport, 'approach')}
                  className="rounded bg-slate-800 py-1 text-[10px] font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
                >
                  5 NM Final
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAirport(airport, 'cruise')}
                  className="rounded bg-slate-800 py-1 text-[10px] font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
                >
                  Cruise
                </button>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="py-8 text-center text-xs text-slate-400">
            No airports match your filter.
          </div>
        )}
      </div>
    </aside>
  );
}
