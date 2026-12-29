import { useState } from 'react';
import {
  Camera,
  Globe,
  MapPin,
  Pause,
  Plane,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AircraftSpec } from '../data/aircraftFleet';
import { getCityBlueprintForAirport } from '../data/cities50';
import { runwayDesignator, type AirportRecord } from '../sim/airportsMath';
import type {
  AtmosphereSettings,
  CameraMode,
  DifficultyMode,
  FlightPreset,
  TelemetrySnapshot,
} from '../sim/types';
import { AircraftSelectorDrawer } from './AircraftSelectorDrawer';
import { AirportBrowserDrawer } from './AirportBrowserDrawer';
import { AtmosphereDrawer } from './AtmosphereDrawer';
import { WorldMapModal } from './WorldMapModal';

interface FlightHUDProps {
  telemetry: TelemetrySnapshot;
  atmosphere: AtmosphereSettings;
  activeAirport: AirportRecord;
  activeAircraft: AircraftSpec;
  onAtmosphereChange: (next: Partial<AtmosphereSettings>) => void;
  onPreset: (preset: FlightPreset) => void;
  onSelectAirport: (airport: AirportRecord, preset: FlightPreset) => void;
  onSelectAircraft: (spec: AircraftSpec) => void;
  onCameraCycle: () => void;
  onCameraSelect: (mode: CameraMode) => void;
  onDifficultyChange: (mode: DifficultyMode) => void;
  onToggleGear: () => void;
  onCycleFlaps: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

const FLAP_LABELS = ['UP', '15°', '35°'];
const CAM_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  cockpit: 'Cockpit',
  wing: 'Wing',
  orbit: 'Orbit',
};

function formatHeading(hdg: number): string {
  const n = ((Math.round(hdg) % 360) + 360) % 360;
  return String(n === 0 ? 360 : n).padStart(3, '0');
}

function compassLabel(deg: number): string {
  const d = ((deg % 360) + 360) % 360;
  if (d === 0) return 'N';
  if (d === 90) return 'E';
  if (d === 180) return 'S';
  if (d === 270) return 'W';
  return String(d / 10).padStart(2, '0');
}

type PanelKey = 'none' | 'sky' | 'airports' | 'fleet' | 'map';

export function FlightHUD({
  telemetry,
  atmosphere,
  activeAirport,
  activeAircraft,
  onAtmosphereChange,
  onPreset,
  onSelectAirport,
  onSelectAircraft,
  onCameraCycle,
  onCameraSelect,
  onDifficultyChange,
  onToggleGear,
  onCycleFlaps,
  onToggleMute,
  onPause,
}: FlightHUDProps) {
  const [openPanel, setOpenPanel] = useState<PanelKey>('none');
  const t = telemetry;
  const togglePanel = (key: PanelKey) =>
    setOpenPanel((cur) => (cur === key ? 'none' : key));

  const headingTicks: { deg: number; offsetPx: number }[] = [];
  const baseDeg = Math.floor(t.headingDeg / 10) * 10;
  for (let d = baseDeg - 50; d <= baseDeg + 50; d += 10) {
    headingTicks.push({ deg: d, offsetPx: (d - t.headingDeg) * 3.1 });
  }

  const spdStep = t.vneKts > 320 ? 40 : 20;
  const spdScale = t.vneKts > 320 ? 1.05 : 2.1;
  const spdTicks: { val: number; offsetPx: number }[] = [];
  const baseSpd = Math.floor(t.airspeedKts / spdStep) * spdStep;
  for (let s = Math.max(0, baseSpd - spdStep * 3); s <= baseSpd + spdStep * 3; s += spdStep) {
    spdTicks.push({ val: s, offsetPx: (t.airspeedKts - s) * spdScale });
  }

  const altTicks: { val: number; offsetPx: number }[] = [];
  const baseAlt = Math.floor(t.altitudeFt / 200) * 200;
  for (let a = Math.max(0, baseAlt - 600); a <= baseAlt + 600; a += 200) {
    altTicks.push({ val: a, offsetPx: (t.altitudeFt - a) * 0.21 });
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Top-left Active Callsign / Airport Pill */}
      <div className="pointer-events-auto absolute left-4 top-4 flex items-center gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          data-testid="active-callsign-pill"
          onClick={(e) => {
            e.currentTarget.blur();
            togglePanel('fleet');
          }}
          className="hud-panel-light flex h-9 items-center gap-2 rounded-md px-2.5 text-left transition-colors hover:bg-slate-800/80 cursor-pointer"
        >
          <span className="font-mono-hud text-[11px] font-bold text-amber-400">
            {activeAirport.icao}
          </span>
          {(() => {
            const bp = getCityBlueprintForAirport(activeAirport.icao);
            return bp ? (
              <span className="hidden lg:inline text-[11px] font-medium text-sky-300 whitespace-nowrap">
                {bp.city}
              </span>
            ) : null;
          })()}
          <span className="text-slate-500">·</span>
          <span className="font-display text-xs font-semibold text-white whitespace-nowrap">
            {activeAircraft.manufacturer} {activeAircraft.model}
          </span>
          <span className="hidden xl:inline text-slate-500">·</span>
          <span className="hidden xl:inline text-[11px] text-slate-300 whitespace-nowrap">
            {activeAircraft.role}
          </span>
        </button>
      </div>

      {/* Top-center Heading Compass Ribbon */}
      <div className="absolute left-1/2 top-4 -translate-x-1/2 hidden md:block">
        <div className="hud-panel-light relative h-10 w-[268px] overflow-hidden rounded-lg">
          <div className="relative h-full w-full">
            {headingTicks.map((tk) => (
              <div
                key={tk.deg}
                className="absolute bottom-0 flex flex-col items-center -translate-x-1/2"
                style={{ left: `calc(50% + ${tk.offsetPx}px)` }}
              >
                <span className="font-mono-hud text-[10px] font-medium text-slate-200/90">
                  {compassLabel(tk.deg)}
                </span>
                <div className="mt-0.5 h-2 w-px bg-slate-300/60" />
              </div>
            ))}
          </div>
          <div className="pointer-events-none absolute left-1/2 top-0.5 -translate-x-1/2 rounded bg-slate-950/90 px-2 py-0.5 text-center border border-amber-400/50">
            <span className="font-mono-hud text-[11px] font-semibold text-amber-400">
              {formatHeading(t.headingDeg)}°
            </span>
          </div>
        </div>
      </div>

      {/* Top-right compact utility strip: Fleet, Airports, Map, Camera, Audio, Sky, Pause */}
      <div className="pointer-events-auto absolute right-4 top-4 flex items-center gap-1.5">
        <span className="hud-panel-light hidden 2xl:inline-block rounded-md px-2 py-1.5 font-mono-hud text-[11px] text-slate-300">
          {t.fps} FPS
        </span>

        <button
          type="button"
          tabIndex={-1}
          data-testid="btn-fleet"
          aria-expanded={openPanel === 'fleet'}
          onClick={(e) => {
            e.currentTarget.blur();
            togglePanel('fleet');
          }}
          className={`flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
            openPanel === 'fleet'
              ? 'bg-amber-500 text-slate-950'
              : 'hud-panel-light text-slate-100 hover:bg-slate-800/80'
          }`}
        >
          <Plane className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Fleet</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-testid="btn-airports"
          aria-expanded={openPanel === 'airports'}
          onClick={(e) => {
            e.currentTarget.blur();
            togglePanel('airports');
          }}
          className={`flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
            openPanel === 'airports'
              ? 'bg-amber-500 text-slate-950'
              : 'hud-panel-light text-slate-100 hover:bg-slate-800/80'
          }`}
        >
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Airports</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-testid="btn-map"
          aria-expanded={openPanel === 'map'}
          onClick={(e) => {
            e.currentTarget.blur();
            togglePanel('map');
          }}
          className={`flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
            openPanel === 'map'
              ? 'bg-amber-500 text-slate-950'
              : 'hud-panel-light text-slate-100 hover:bg-slate-800/80'
          }`}
        >
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Map</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label={`Cycle camera view (current: ${CAM_LABELS[t.cameraMode]})`}
          onClick={(e) => {
            e.currentTarget.blur();
            onCameraCycle();
          }}
          className="hud-panel-light flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800/80 cursor-pointer"
        >
          <Camera className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          <span className="hidden lg:inline">{CAM_LABELS[t.cameraMode]}</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label={t.muted ? 'Unmute audio' : 'Mute audio'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="hud-panel-light flex h-9 w-9 items-center justify-center rounded-md text-slate-100 transition-colors hover:bg-slate-800/80 cursor-pointer"
        >
          {t.muted ? (
            <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4 text-slate-100" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-expanded={openPanel === 'sky'}
          aria-label="Atmosphere and graphics settings"
          onClick={(e) => {
            e.currentTarget.blur();
            togglePanel('sky');
          }}
          className={`flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
            openPanel === 'sky'
              ? 'bg-amber-500 text-slate-950'
              : 'hud-panel-light text-slate-100 hover:bg-slate-800/80'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Sky</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause simulation"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="hud-panel-light flex h-9 w-9 items-center justify-center rounded-md text-slate-100 transition-colors hover:bg-slate-800/80 cursor-pointer"
        >
          <Pause className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Drawers & World Map Modal */}
      {openPanel === 'sky' && (
        <AtmosphereDrawer
          atmosphere={atmosphere}
          cameraMode={t.cameraMode}
          difficulty={t.difficulty}
          runwayLabel={runwayDesignator(activeAirport.primaryRunwayHeading)}
          onAtmosphereChange={onAtmosphereChange}
          onCameraSelect={onCameraSelect}
          onDifficultyChange={onDifficultyChange}
          onPreset={(p) => {
            onPreset(p);
            setOpenPanel('none');
          }}
          onClose={() => setOpenPanel('none')}
        />
      )}

      {openPanel === 'fleet' && (
        <AircraftSelectorDrawer
          activeAircraft={activeAircraft}
          onSelect={(spec) => {
            onSelectAircraft(spec);
          }}
          onClose={() => setOpenPanel('none')}
        />
      )}

      {openPanel === 'airports' && (
        <AirportBrowserDrawer
          activeAirport={activeAirport}
          onSelectAirport={(airport, preset) => {
            onSelectAirport(airport, preset);
            setOpenPanel('none');
          }}
          onOpenWorldMap={() => setOpenPanel('map')}
          onClose={() => setOpenPanel('none')}
        />
      )}

      {openPanel === 'map' && (
        <WorldMapModal
          activeAirport={activeAirport}
          onSpawn={(airport, preset) => {
            onSelectAirport(airport, preset);
          }}
          onClose={() => setOpenPanel('none')}
        />
      )}

      {/* Left perimeter Airspeed Tape (KTS) */}
      <div className="absolute left-4 top-1/2 -translate-y-1/2 hidden sm:block">
        <div className="hud-panel relative h-52 w-[74px] overflow-hidden rounded-lg flex flex-col">
          <div className="z-10 w-full border-b border-slate-700/60 bg-slate-950/85 py-1 text-center font-mono-hud text-[9px] font-semibold tracking-widest text-slate-300">
            KTS
          </div>
          <div className="relative flex-1 overflow-hidden">
            {spdTicks.map((tk) => (
              <div
                key={tk.val}
                className="absolute right-0 flex items-center gap-1.5 -translate-y-1/2 pr-1"
                style={{ top: `calc(50% + ${tk.offsetPx}px)` }}
              >
                <span className="font-mono-hud text-[11px] text-slate-200/85">{tk.val}</span>
                <div className="h-px w-2 bg-slate-300/60" />
              </div>
            ))}
            <div className="pointer-events-none absolute left-1 right-1 top-1/2 -translate-y-1/2 rounded border border-amber-400/80 bg-slate-950/95 px-1.5 py-1 text-right">
              <span className="font-mono-hud text-sm font-bold text-white" data-testid="hud-airspeed">
                {t.airspeedKts}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right perimeter Altitude Tape (FT) + VSI */}
      <div className="absolute right-4 top-1/2 -translate-y-1/2 hidden sm:flex flex-col items-end gap-1.5">
        <div className="hud-panel relative h-52 w-[82px] overflow-hidden rounded-lg flex flex-col">
          <div className="z-10 w-full border-b border-slate-700/60 bg-slate-950/85 py-1 text-center font-mono-hud text-[9px] font-semibold tracking-widest text-slate-300">
            ALT FT
          </div>
          <div className="relative flex-1 overflow-hidden">
            {altTicks.map((tk) => (
              <div
                key={tk.val}
                className="absolute left-0 flex items-center gap-1.5 -translate-y-1/2 pl-1"
                style={{ top: `calc(50% + ${tk.offsetPx}px)` }}
              >
                <div className="h-px w-2 bg-slate-300/60" />
                <span className="font-mono-hud text-[10px] text-slate-200/85">{tk.val}</span>
              </div>
            ))}
            <div className="pointer-events-none absolute left-1 right-1 top-1/2 -translate-y-1/2 rounded border border-amber-400/80 bg-slate-950/95 px-1.5 py-1 text-right">
              <span className="font-mono-hud text-sm font-bold text-white" data-testid="hud-altitude">
                {t.altitudeFt}
              </span>
            </div>
          </div>
        </div>
        <div className="hud-panel rounded px-2 py-0.5 font-mono-hud text-[10px] text-slate-100">
          {t.verticalSpeedFpm >= 0 ? '+' : ''}
          {t.verticalSpeedFpm} fpm
        </div>
      </div>

      {/* Center Artificial Horizon Bore Sight */}
      {openPanel !== 'map' && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-80">
          <svg width="160" height="160" viewBox="-80 -80 160 160" aria-hidden="true">
            <g
              transform={`rotate(${-t.bankDeg.toFixed(1)}) translate(0, ${Math.max(-42, Math.min(42, t.pitchDeg * 1.45)).toFixed(1)})`}
            >
              <line x1="-46" y1="0" x2="-16" y2="0" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" />
              <line x1="16" y1="0" x2="46" y2="0" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" />
              <line x1="-18" y1="-15" x2="18" y2="-15" stroke="rgba(255,255,255,0.38)" strokeWidth="1" strokeDasharray="4 4" />
              <line x1="-18" y1="15" x2="18" y2="15" stroke="rgba(255,255,255,0.38)" strokeWidth="1" strokeDasharray="4 4" />
            </g>
            <path
              d="M -22 0 H -7 L -4 4 M 22 0 H 7 L 4 4"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="0" cy="0" r="1.8" fill="#f59e0b" />
          </svg>
        </div>
      )}

      {/* Contextual Flight Callouts */}
      <div className="pointer-events-none absolute left-1/2 top-20 flex -translate-x-1/2 flex-col items-center gap-1.5">
        {t.stallWarning && (
          <div className="rounded bg-red-600/90 px-4 py-1 font-display text-xs font-bold tracking-[0.18em] text-white border border-red-300/60">
            Stall Warning · Lower Nose
          </div>
        )}
        {!t.stallWarning && t.terrainWarning && (
          <div className="rounded bg-amber-600/90 px-4 py-1 font-display text-xs font-bold tracking-[0.18em] text-white border border-amber-300/60">
            Pull Up · Low Terrain
          </div>
        )}
        {t.rotatePrompt && (
          <div className="hud-panel rounded px-3.5 py-1 font-display text-xs font-semibold tracking-[0.16em] text-amber-300">
            Rotate · Hold S or ↓
          </div>
        )}
      </div>

      {/* Bottom-left compact Throttle / Systems Cluster */}
      <div className="pointer-events-auto absolute bottom-4 left-4 flex items-end gap-2">
        <div className="hud-panel-light flex items-center gap-3 rounded-lg px-3 py-2">
          <div>
            <div className="font-mono-hud text-[9px] font-semibold tracking-widest text-slate-400">
              THR
            </div>
            <div className="font-mono-hud text-sm font-bold text-white leading-tight">
              {t.throttlePct}%
            </div>
          </div>
          <div className="h-9 w-2 rounded-full bg-slate-800/90 relative overflow-hidden">
            <div
              className="absolute bottom-0 left-0 right-0 bg-amber-400 transition-all duration-75"
              style={{ height: `${Math.max(2, t.throttlePct)}%` }}
            />
          </div>
          <div className="hidden md:block">
            <div className="font-mono-hud text-[9px] font-semibold tracking-widest text-slate-400">
              {t.fbwAssist ? 'MODE' : 'RPM'}
            </div>
            <div className="font-mono-hud text-xs font-medium text-sky-300 leading-tight">
              {t.fbwAssist ? 'FBW' : t.rpm}
            </div>
          </div>
        </div>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle landing gear"
          disabled={!t.retractableGear}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleGear();
          }}
          className={`hud-panel-light rounded-lg px-2.5 py-2 text-left transition-colors ${
            t.retractableGear ? 'cursor-pointer' : 'cursor-default opacity-75'
          } ${t.gearDown ? 'border-emerald-400/50' : 'border-slate-500/30'}`}
        >
          <div className="font-mono-hud text-[9px] tracking-widest text-slate-400">
            {t.retractableGear ? 'GEAR [G]' : 'GEAR'}
          </div>
          <div
            className={`font-mono-hud text-xs font-semibold ${
              t.gearDown ? 'text-emerald-400' : 'text-slate-300'
            }`}
          >
            {t.retractableGear ? (t.gearDown ? 'DOWN' : 'UP') : 'FIXED'}
          </div>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Cycle flaps"
          onClick={(e) => {
            e.currentTarget.blur();
            onCycleFlaps();
          }}
          className="hud-panel-light rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-800/80 cursor-pointer"
        >
          <div className="font-mono-hud text-[9px] tracking-widest text-slate-400">FLAP [F]</div>
          <div className="font-mono-hud text-xs font-semibold text-amber-300">
            {FLAP_LABELS[t.flapsIndex]}
          </div>
        </button>

        {t.brakes && (
          <div className="rounded-lg bg-red-600/85 border border-red-300/50 px-2.5 py-2 font-mono-hud text-xs font-semibold text-white">
            BRK
          </div>
        )}
      </div>

      {/* Bottom-right compact quiet key hint & mode readout */}
      <div className="hud-panel-light absolute bottom-4 right-4 hidden lg:flex items-center gap-2 rounded-md px-2.5 py-1.5 font-mono-hud text-[11px] text-slate-200/95">
        <span>{t.difficulty === 'arcade' ? 'Arcade' : 'Realistic'}</span>
        <span aria-hidden="true">·</span>
        <span>W/S Pitch · A/D Roll · Shift/Ctrl Thr · T Sky</span>
      </div>
    </div>
  );
}
