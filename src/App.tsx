import { useCallback, useEffect, useRef, useState } from 'react';
import { FlightHUD } from './components/FlightHUD';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import {
  DEFAULT_AIRCRAFT_ID,
  getAircraftById,
  type AircraftSpec,
} from './data/aircraftFleet';
import { DEFAULT_AIRPORT_ICAO, getAirportByIcao } from './data/airports';
import { FlightEngine } from './scene/FlightEngine';
import type { AirportRecord } from './sim/airportsMath';
import type {
  AtmosphereSettings,
  CameraMode,
  DifficultyMode,
  FlightPreset,
  GamePhase,
  TelemetrySnapshot,
} from './sim/types';

const INITIAL_AIRPORT = getAirportByIcao(DEFAULT_AIRPORT_ICAO);
const INITIAL_AIRCRAFT = getAircraftById(DEFAULT_AIRCRAFT_ID);

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  airspeedKts: 0,
  altitudeFt: 26,
  aglFt: 0,
  verticalSpeedFpm: 0,
  headingDeg: INITIAL_AIRPORT.primaryRunwayHeading,
  pitchDeg: 1.1,
  bankDeg: 0,
  throttlePct: 0,
  rpm: 720,
  gLoad: 1,
  aoaDeg: 0,
  gearDown: true,
  gearDeploy: 1,
  flapsIndex: 0,
  brakes: false,
  onGround: true,
  stallWarning: false,
  overSpeed: false,
  terrainWarning: false,
  rotatePrompt: false,
  cameraMode: 'chase',
  difficulty: 'arcade',
  distanceNm: 0,
  flightTimeSec: 0,
  maxAltitudeFt: 26,
  maxSpeedKts: 0,
  lastTouchdownFpm: null,
  crashReason: '',
  fps: 60,
  muted: false,
  posX: 0,
  posZ: 615,
  airportIcao: INITIAL_AIRPORT.icao,
  aircraftId: INITIAL_AIRCRAFT.id,
  retractableGear: INITIAL_AIRCRAFT.retractableGear,
  fbwAssist: INITIAL_AIRCRAFT.fbwAssist,
  vneKts: INITIAL_AIRCRAFT.vneKts,
  stallSpeedKts: INITIAL_AIRCRAFT.stallSpeedKts,
  headingOffsetDeg: INITIAL_AIRPORT.primaryRunwayHeading,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FlightEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [activeAirport, setActiveAirport] = useState<AirportRecord>(INITIAL_AIRPORT);
  const [activeAircraft, setActiveAircraft] = useState<AircraftSpec>(INITIAL_AIRCRAFT);
  const [atmosphere, setAtmosphere] = useState<AtmosphereSettings>({
    timeOfDay: 16.55,
    cloudDensity: 0.62,
    fogDensity: 0.20,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    const engine = new FlightEngine(
      container,
      {
        onTelemetry: (snap) => setTelemetry(snap),
        onPhaseChange: (nextPhase) => setPhase(nextPhase),
        onAtmosphereCycle: (tod) =>
          setAtmosphere((prev) => ({ ...prev, timeOfDay: tod })),
      },
      autoStart,
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback((preset?: FlightPreset) => {
    engineRef.current?.startFlight(preset);
  }, []);

  const handleAtmosphereChange = useCallback((next: Partial<AtmosphereSettings>) => {
    setAtmosphere((prev) => {
      const merged = { ...prev, ...next };
      engineRef.current?.setAtmosphere(merged);
      return merged;
    });
  }, []);

  const handlePreset = useCallback((preset: FlightPreset) => {
    engineRef.current?.startFlight(preset);
  }, []);

  const handleSelectAirport = useCallback((airport: AirportRecord, preset: FlightPreset) => {
    setActiveAirport(airport);
    engineRef.current?.setAirport(airport, preset);
  }, []);

  const handleSelectAircraft = useCallback((spec: AircraftSpec) => {
    setActiveAircraft(spec);
    engineRef.current?.setAircraft(spec);
  }, []);

  const handleCameraCycle = useCallback(() => {
    engineRef.current?.cycleCamera();
  }, []);

  const handleCameraSelect = useCallback((mode: CameraMode) => {
    engineRef.current?.setCameraMode(mode);
  }, []);

  const handleDifficultyChange = useCallback((mode: DifficultyMode) => {
    engineRef.current?.setDifficulty(mode);
  }, []);

  const handleToggleGear = useCallback(() => {
    engineRef.current?.toggleGear();
  }, []);

  const handleCycleFlaps = useCallback(() => {
    engineRef.current?.cycleFlaps();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restart();
  }, []);

  const handleTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#08111c]">
      <div ref={mountRef} className="h-full w-full" />

      {phase === 'title' && <TitleOverlay onStart={handleStart} />}

      {phase !== 'title' && (
        <FlightHUD
          telemetry={telemetry}
          atmosphere={atmosphere}
          activeAirport={activeAirport}
          activeAircraft={activeAircraft}
          onAtmosphereChange={handleAtmosphereChange}
          onPreset={handlePreset}
          onSelectAirport={handleSelectAirport}
          onSelectAircraft={handleSelectAircraft}
          onCameraCycle={handleCameraCycle}
          onCameraSelect={handleCameraSelect}
          onDifficultyChange={handleDifficultyChange}
          onToggleGear={handleToggleGear}
          onCycleFlaps={handleCycleFlaps}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
        />
      )}

      {(phase === 'paused' || phase === 'gameover') && (
        <PauseModal
          phase={phase}
          telemetry={telemetry}
          onResume={handlePause}
          onRestart={handleRestart}
          onTitle={handleTitle}
        />
      )}
    </main>
  );
}
