import { X } from 'lucide-react';
import type { AtmosphereSettings, CameraMode, DifficultyMode, FlightPreset } from '../sim/types';

interface AtmosphereDrawerProps {
  atmosphere: AtmosphereSettings;
  cameraMode: CameraMode;
  difficulty: DifficultyMode;
  runwayLabel?: string;
  onAtmosphereChange: (next: Partial<AtmosphereSettings>) => void;
  onCameraSelect: (mode: CameraMode) => void;
  onDifficultyChange: (mode: DifficultyMode) => void;
  onPreset: (preset: FlightPreset) => void;
  onClose: () => void;
}

const TIME_STOPS = [
  { label: 'Sunrise', value: 6.35 },
  { label: 'Noon', value: 12.6 },
  { label: 'Sunset', value: 16.55 },
  { label: 'Night', value: 22.4 },
];

const CAMERAS: { label: string; value: CameraMode }[] = [
  { label: 'Chase', value: 'chase' },
  { label: 'Cockpit', value: 'cockpit' },
  { label: 'Wing', value: 'wing' },
  { label: 'Orbit', value: 'orbit' },
];

function formatHour(h: number): string {
  const norm = ((h % 24) + 24) % 24;
  const hrs = Math.floor(norm);
  const mins = Math.round((norm - hrs) * 60) % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function AtmosphereDrawer({
  atmosphere,
  cameraMode,
  difficulty,
  runwayLabel = '36',
  onAtmosphereChange,
  onCameraSelect,
  onDifficultyChange,
  onPreset,
  onClose,
}: AtmosphereDrawerProps) {
  return (
    <aside
      aria-label="Graphics and Atmosphere Controls"
      className="hud-panel pointer-events-auto absolute right-4 top-16 z-30 w-72 rounded-xl p-4 text-slate-100"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-sm font-semibold tracking-wider text-white">
          Graphics &amp; Atmosphere
        </h2>
        <button
          type="button"
          aria-label="Close settings drawer"
          onClick={onClose}
          className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Time of Day */}
      <div className="space-y-2 border-t border-slate-700/60 pt-3">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="tod-slider" className="text-slate-300">
            Time of Day
          </label>
          <span className="font-mono-hud font-medium text-amber-400">
            {formatHour(atmosphere.timeOfDay)}
          </span>
        </div>
        <input
          id="tod-slider"
          type="range"
          min={0}
          max={24}
          step={0.1}
          value={atmosphere.timeOfDay}
          onChange={(e) => onAtmosphereChange({ timeOfDay: parseFloat(e.target.value) })}
          className="av-slider"
        />
        <div className="grid grid-cols-4 gap-1">
          {TIME_STOPS.map((stop) => {
            const active = Math.abs(atmosphere.timeOfDay - stop.value) < 0.7;
            return (
              <button
                key={stop.label}
                type="button"
                onClick={() => onAtmosphereChange({ timeOfDay: stop.value })}
                className={`rounded px-1.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {stop.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cloud & Fog Density */}
      <div className="mt-3 space-y-2.5 border-t border-slate-700/60 pt-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="cloud-slider" className="text-slate-300">
              Cloud Density
            </label>
            <span className="font-mono-hud text-slate-200">
              {Math.round(atmosphere.cloudDensity * 100)}%
            </span>
          </div>
          <input
            id="cloud-slider"
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={atmosphere.cloudDensity}
            onChange={(e) => onAtmosphereChange({ cloudDensity: parseFloat(e.target.value) })}
            className="av-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="fog-slider" className="text-slate-300">
              Fog / Haze
            </label>
            <span className="font-mono-hud text-slate-200">
              {Math.round(atmosphere.fogDensity * 100)}%
            </span>
          </div>
          <input
            id="fog-slider"
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={atmosphere.fogDensity}
            onChange={(e) => onAtmosphereChange({ fogDensity: parseFloat(e.target.value) })}
            className="av-slider"
          />
        </div>
      </div>

      {/* Flight Model Difficulty */}
      <div className="mt-3 space-y-1.5 border-t border-slate-700/60 pt-3">
        <div className="text-xs text-slate-300">Flight Physics</div>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900/90 p-1">
          {(['arcade', 'realistic'] as DifficultyMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onDifficultyChange(mode)}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                difficulty === mode
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {mode === 'arcade' ? 'Arcade' : 'Realistic'}
            </button>
          ))}
        </div>
      </div>

      {/* Camera Viewpoint */}
      <div className="mt-3 space-y-1.5 border-t border-slate-700/60 pt-3">
        <div className="text-xs text-slate-300">Camera View</div>
        <div className="grid grid-cols-4 gap-1">
          {CAMERAS.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => onCameraSelect(c.value)}
              className={`rounded py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                cameraMode === c.value
                  ? 'bg-slate-100 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Start Flight Presets */}
      <div className="mt-3 space-y-1.5 border-t border-slate-700/60 pt-3">
        <div className="text-xs text-slate-300">Quick Start</div>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onPreset('runway')}
            className="w-full rounded-md bg-slate-800/90 px-3 py-1.5 text-left text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
          >
            Runway Takeoff (Rwy {runwayLabel})
          </button>
          <button
            type="button"
            onClick={() => onPreset('approach')}
            className="w-full rounded-md bg-slate-800/90 px-3 py-1.5 text-left text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
          >
            5 NM Final Approach (Rwy {runwayLabel})
          </button>
          <button
            type="button"
            onClick={() => onPreset('cruise')}
            className="w-full rounded-md bg-slate-800/90 px-3 py-1.5 text-left text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
          >
            Quick Cruise
          </button>
        </div>
      </div>
    </aside>
  );
}
