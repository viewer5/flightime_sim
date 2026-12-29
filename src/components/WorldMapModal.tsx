import { useMemo, useState } from 'react';
import { Compass, Navigation, PlaneTakeoff, X } from 'lucide-react';
import { AIRPORTS } from '../data/airports';
import {
  greatCircleBearingDeg,
  greatCircleDistanceNm,
  projectEquirectangular,
  runwayDesignator,
  sampleGreatCircleSegments,
  type AirportRecord,
} from '../sim/airportsMath';
import type { FlightPreset } from '../sim/types';

interface WorldMapModalProps {
  activeAirport: AirportRecord;
  onSpawn: (airport: AirportRecord, preset: FlightPreset) => void;
  onClose: () => void;
}

const MAP_W = 1000;
const MAP_H = 500;

/** Lightweight simplified equirectangular continent paths (zero external assets) */
const CONTINENT_PATHS: string[] = [
  // North America + Central America
  'M 42 78 L 105 56 L 185 52 L 260 66 L 315 88 L 328 118 L 302 135 L 285 154 L 278 178 L 264 195 L 240 198 L 230 218 L 218 232 L 198 228 L 178 205 L 154 185 L 138 158 L 112 132 L 84 114 L 58 98 Z',
  // Greenland
  'M 332 32 L 408 26 L 430 58 L 395 88 L 352 92 L 328 68 Z',
  // South America
  'M 272 222 L 320 228 L 368 248 L 408 278 L 402 315 L 368 365 L 336 410 L 312 448 L 296 442 L 298 388 L 280 342 L 268 292 L 262 248 Z',
  // Europe + UK + Scandinavia
  'M 472 134 L 478 106 L 498 86 L 520 68 L 568 62 L 598 78 L 592 128 L 570 150 L 542 152 L 516 158 L 486 158 L 472 146 Z',
  // UK & Ireland
  'M 474 96 L 488 92 L 494 112 L 478 114 Z',
  // Africa + Madagascar
  'M 454 186 L 486 164 L 548 164 L 594 176 L 622 212 L 642 224 L 632 268 L 605 318 L 578 358 L 552 356 L 534 316 L 514 274 L 472 252 L 448 222 Z',
  'M 628 302 L 638 298 L 642 328 L 630 334 Z',
  // Eurasia / Middle East / India / Southeast Asia
  'M 578 148 L 598 72 L 718 52 L 875 62 L 968 82 L 948 116 L 892 126 L 866 156 L 842 192 L 802 226 L 788 262 L 758 268 L 740 226 L 716 232 L 702 248 L 682 212 L 642 218 L 608 205 L 584 182 Z',
  // Japan
  'M 880 132 L 896 138 L 890 162 L 874 156 Z',
  // Indonesia / Philippines
  'M 768 258 L 818 268 L 862 274 L 858 292 L 806 286 L 764 272 Z',
  'M 838 204 L 854 208 L 850 232 L 836 226 Z',
  // Australia
  'M 818 312 L 898 308 L 938 342 L 928 386 L 892 406 L 848 394 L 812 372 Z',
  // New Zealand
  'M 956 392 L 972 402 L 958 434 L 942 424 Z',
];

const BIOME_DOT_COLOR: Record<AirportRecord['biome'], string> = {
  coastal: '#38bdf8',
  desert: '#f59e0b',
  temperate: '#4ade80',
  tropical: '#2dd4bf',
  alpine: '#e2e8f0',
  urban: '#a78bfa',
  island: '#22d3ee',
};

export function WorldMapModal({ activeAirport, onSpawn, onClose }: WorldMapModalProps) {
  const [origin, setOrigin] = useState<AirportRecord>(activeAirport);
  const [dest, setDest] = useState<AirportRecord | null>(null);
  const [hovered, setHovered] = useState<AirportRecord | null>(null);

  const routeInfo = useMemo(() => {
    if (!dest) return null;
    const distanceNm = Math.round(greatCircleDistanceNm(origin, dest));
    const bearingDeg = Math.round(greatCircleBearingDeg(origin, dest));
    const segments = sampleGreatCircleSegments(origin, dest, 56).map((seg) =>
      seg
        .map(([lon, lat]) => {
          const [x, y] = projectEquirectangular(lon, lat, MAP_W, MAP_H);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' '),
    );
    return { distanceNm, bearingDeg, segments };
  }, [origin, dest]);

  const handlePinClick = (airport: AirportRecord) => {
    if (!dest) {
      if (airport.icao === origin.icao) return;
      setDest(airport);
    } else if (airport.icao === dest.icao) {
      setDest(null);
    } else {
      setOrigin(airport);
      setDest(null);
    }
  };

  const focusAirport = dest ?? origin;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global 100-Airport World Map and Route Planner"
      data-testid="world-map-modal"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-4"
    >
      <div className="hud-panel flex w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-700/70 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Compass className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold tracking-wider text-white">
              Global 100-Airport Radar &amp; Route Planner
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close world map"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Equirectangular SVG World Map */}
        <div className="relative bg-[#07111f] px-3 py-2">
          <svg
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            className="h-auto w-full rounded-lg border border-slate-800/80 bg-[#081526]"
          >
            {/* Subtle lat/lon graticule lines */}
            {[-60, -30, 0, 30, 60].map((lat) => {
              const [, y] = projectEquirectangular(0, lat, MAP_W, MAP_H);
              return (
                <line
                  key={`lat-${lat}`}
                  x1={0}
                  y1={y}
                  x2={MAP_W}
                  y2={y}
                  stroke={lat === 0 ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.1)'}
                  strokeWidth={lat === 0 ? 1 : 0.6}
                  strokeDasharray={lat === 0 ? undefined : '4 6'}
                />
              );
            })}
            {[-120, -60, 0, 60, 120].map((lon) => {
              const [x] = projectEquirectangular(lon, 0, MAP_W, MAP_H);
              return (
                <line
                  key={`lon-${lon}`}
                  x1={x}
                  y1={0}
                  x2={x}
                  y2={MAP_H}
                  stroke="rgba(148,163,184,0.1)"
                  strokeWidth={0.6}
                  strokeDasharray="4 6"
                />
              );
            })}

            {/* Simplified landmass silhouettes */}
            {CONTINENT_PATHS.map((d, i) => (
              <path
                key={i}
                d={d}
                fill="#14263b"
                stroke="#294666"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            ))}

            {/* Great-Circle Route Arc(s) */}
            {routeInfo &&
              routeInfo.segments.map((pts, i) => (
                <polyline
                  key={i}
                  points={pts}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeDasharray="7 5"
                />
              ))}

            {/* All 100 Airport Pins */}
            {AIRPORTS.map((a) => {
              const [x, y] = projectEquirectangular(a.lon, a.lat, MAP_W, MAP_H);
              const isOrigin = a.icao === origin.icao;
              const isDest = dest?.icao === a.icao;
              const isHov = hovered?.icao === a.icao;
              const r = isOrigin || isDest ? 6.2 : isHov ? 5.2 : 3.2;
              return (
                <g
                  key={a.icao}
                  data-map-icao={a.icao}
                  className="cursor-pointer"
                  onClick={() => handlePinClick(a)}
                  onMouseEnter={() => setHovered(a)}
                  onMouseLeave={() => setHovered(null)}
                >
                  {(isOrigin || isDest) && (
                    <circle
                      cx={x}
                      cy={y}
                      r={10.5}
                      fill="none"
                      stroke={isOrigin ? '#38bdf8' : '#f59e0b'}
                      strokeWidth="1.6"
                      opacity={0.75}
                    />
                  )}
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill={
                      isOrigin
                        ? '#38bdf8'
                        : isDest
                          ? '#f59e0b'
                          : BIOME_DOT_COLOR[a.biome]
                    }
                    stroke="#060d18"
                    strokeWidth="1"
                  />
                  {(isOrigin || isDest || isHov) && (
                    <text
                      x={x + 9}
                      y={y + 4}
                      fontSize="11.5"
                      fontFamily="IBM Plex Mono, monospace"
                      fontWeight="700"
                      fill="#f8fafc"
                      stroke="#060d18"
                      strokeWidth="3.5"
                      paintOrder="stroke"
                    >
                      {a.icao}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Hover Tooltip */}
          {hovered && (
            <div className="pointer-events-none absolute left-6 top-4 rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-1.5 text-xs">
              <span className="font-mono-hud font-bold text-amber-400">{hovered.icao}</span>{' '}
              <span className="text-slate-300">({hovered.iata})</span> — {hovered.city}, {hovered.country}{' '}
              <span className="ml-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                {hovered.biome}
              </span>
            </div>
          )}
        </div>

        {/* Footer Route Readout & Spawn Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-700/70 bg-slate-950/80 px-5 py-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-slate-400">Origin: </span>
              <span className="font-mono-hud font-bold text-sky-300">{origin.icao}</span>
              <span className="ml-1.5 text-slate-300">{origin.city}</span>
            </div>

            {dest ? (
              <>
                <Navigation className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <div>
                  <span className="text-slate-400">Dest: </span>
                  <span className="font-mono-hud font-bold text-amber-400">{dest.icao}</span>
                  <span className="ml-1.5 text-slate-300">{dest.city}</span>
                </div>
                {routeInfo && (
                  <div className="rounded bg-amber-500/15 px-2.5 py-1 font-mono-hud text-[11px] font-semibold text-amber-300 border border-amber-400/40">
                    {routeInfo.distanceNm.toLocaleString()} NM · HDG {String(routeInfo.bearingDeg).padStart(3, '0')}°
                  </div>
                )}
              </>
            ) : (
              <span className="text-slate-400">
                Click any second airport pin to plot a great-circle route.
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline font-mono-hud text-[11px] text-slate-400">
              Spawn {focusAirport.icao} (RWY {runwayDesignator(focusAirport.primaryRunwayHeading)}):
            </span>
            <button
              type="button"
              onClick={() => { onSpawn(focusAirport, 'runway'); onClose(); }}
              className="flex items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
            >
              <PlaneTakeoff className="h-3.5 w-3.5" aria-hidden="true" />
              Runway
            </button>
            <button
              type="button"
              onClick={() => { onSpawn(focusAirport, 'approach'); onClose(); }}
              className="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
            >
              5 NM Final
            </button>
            <button
              type="button"
              onClick={() => { onSpawn(focusAirport, 'cruise'); onClose(); }}
              className="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
            >
              Cruise
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
