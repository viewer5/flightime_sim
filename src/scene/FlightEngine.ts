import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

import {
  DEFAULT_AIRCRAFT_ID,
  getAircraftById,
  type AircraftSpec,
} from '../data/aircraftFleet';
import { DEFAULT_AIRPORT_ICAO, getAirportByIcao } from '../data/airports';
import type { AirportRecord } from '../sim/airportsMath';
import {
  buildTelemetrySnapshot,
  createInitialFlightState,
  stepFlightPhysics,
} from '../sim/flightPhysics';
import {
  SEA_LEVEL,
  getActiveTerrainConfig,
  setActiveAirportTerrain,
  terrainHeightAt,
} from '../sim/terrainMath';
import type {
  AtmosphereSettings,
  CameraMode,
  ControlsInput,
  DifficultyMode,
  FlightPreset,
  FlightState,
  GamePhase,
  TelemetrySnapshot,
} from '../sim/types';
import { createAircraft, type AircraftRig } from './aircraft';
import { FlightAudio } from './audio';
import {
  createCloudLayer,
  createOceanMesh,
  createSkyDome,
  createTerrainDepthTexture,
  updateAtmosphereState,
  type AtmosphereState,
} from './shaders';
import { createTextureBundle, type TextureBundle } from './textures';
import { createVFXSystem, type VFXSystem } from './vfx';
import { buildWorld, type WorldObjects } from './world';

const TIME_PRESETS = [6.35, 12.6, 17.55, 22.4];
const CAMERA_ORDER: CameraMode[] = ['chase', 'cockpit', 'wing', 'orbit'];
const PHYSICS_STEP = 1 / 120;

export interface EngineCallbacks {
  onTelemetry: (snap: TelemetrySnapshot) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onAtmosphereCycle?: (timeOfDay: number) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class FlightEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private textures: TextureBundle;
  private aircraft: AircraftRig;
  private world: WorldObjects;
  private skyDome: THREE.Mesh;
  private oceanMesh: THREE.Mesh;
  private depthTex: THREE.DataTexture;
  private clouds: THREE.Group;
  private vfx: VFXSystem;
  private audio = new FlightAudio();

  private activeAirport: AirportRecord;
  private activeAircraft: AircraftSpec;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  private atmosphere: AtmosphereState = {
    sunDir: new THREE.Vector3(-0.7, 0.2, -0.6).normalize(),
    sunElevation: 0.2,
    sunColor: new THREE.Color(0xffe1b0),
    sunIntensity: 2.5,
    zenithColor: new THREE.Color(0x1b5fa8),
    horizonColor: new THREE.Color(0xf49d62),
    groundBounceColor: new THREE.Color(0x615948),
    fogColor: new THREE.Color(0xf49d62),
    fogDensity: 0.00014,
    hemiSkyColor: new THREE.Color(0x86b8e8),
    hemiIntensity: 0.8,
    cloudTint: new THREE.Color(0xffd2a6),
    cloudShadowTint: new THREE.Color(0x5b6a82),
    starIntensity: 0,
    nightFactor: 0,
    exposure: 1.05,
  };

  private atmosphereSettings: AtmosphereSettings = {
    timeOfDay: 16.55,
    cloudDensity: 0.62,
    fogDensity: 0.20,
  };

  private state: FlightState;
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'chase';
  private difficulty: DifficultyMode = 'arcade';
  private lastPreset: FlightPreset = 'runway';

  private keys = new Set<string>();
  private orbitYaw = 0.62;
  private orbitPitch = 0.22;
  private orbitDist = 14.5;
  private isDraggingOrbit = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private cameraTrauma = 0;

  private frameId = 0;
  private disposed = false;
  private lastFrameMs = performance.now();
  private accumulator = 0;
  private elapsedSec = 0;
  private lastHudEmit = 0;
  private smoothFps = 60;

  private _camPosTarget = new THREE.Vector3();
  private _camLookTarget = new THREE.Vector3();
  private _currentLook = new THREE.Vector3();
  private _camUpTarget = new THREE.Vector3(0, 1, 0);
  private _currentUp = new THREE.Vector3(0, 1, 0);
  private _fwd = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _up = new THREE.Vector3();
  private _quat = new THREE.Quaternion();
  private _leftTip = new THREE.Vector3();
  private _rightTip = new THREE.Vector3();
  private _aircraftPos = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: EngineCallbacks, autoStart = false) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.activeAirport = getAirportByIcao(DEFAULT_AIRPORT_ICAO);
    this.activeAircraft = getAircraftById(DEFAULT_AIRCRAFT_ID);
    setActiveAirportTerrain(this.activeAirport);
    this.state = createInitialFlightState('runway', this.activeAircraft);
    this.orbitDist = this.activeAircraft.cameraChaseDist * 1.05;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'flight-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xf49d62, 0.00014);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.25, 34000);

    this.hemiLight = new THREE.HemisphereLight(0x86b8e8, 0x615948, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe1b0, 2.8);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.updateShadowFrustumSize();
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x88b4e6, 0.45);
    this.rimLight.position.set(120, 60, 140);
    this.scene.add(this.rimLight);

    this.textures = createTextureBundle(this.renderer);
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome);

    this.depthTex = createTerrainDepthTexture();
    this.oceanMesh = createOceanMesh(this.depthTex);
    this.oceanMesh.visible = getActiveTerrainConfig().hasOcean;
    this.scene.add(this.oceanMesh);

    this.clouds = createCloudLayer();
    this.scene.add(this.clouds);

    this.world = buildWorld(this.textures, this.activeAirport);
    this.scene.add(this.world.group);

    this.aircraft = createAircraft(this.textures, this.activeAircraft);
    this.scene.add(this.aircraft.root);
    this.scene.add(this.aircraft.contactShadow);

    this.vfx = createVFXSystem(this.textures);
    this.scene.add(this.vfx.group);

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.45, 0.92);
      this.composer.addPass(this.bloomPass);
      const vignette = new ShaderPass(VignetteShader);
      vignette.uniforms['offset'].value = 0.96;
      vignette.uniforms['darkness'].value = 0.72;
      this.composer.addPass(vignette);
    }

    this.applyAtmosphereUniforms();
    const gY = Math.max(SEA_LEVEL, terrainHeightAt(this.state.position.x, this.state.position.z));
    this.aircraft.updateVisuals(this.state, 0, this.atmosphere.nightFactor, gY);
    this.snapCameraImmediate();

    if (autoStart) this.setPhase('playing');
    else this.setPhase('title');

    if (!this.isSoftwareGl) this.renderer.compile(this.scene, this.camera);

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.emitTelemetry(true);
    this.tick();
  }

  private updateShadowFrustumSize(): void {
    const d = Math.max(62, this.activeAircraft.wingspan * 1.38);
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = Math.max(360, d * 5.2);
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }

  /** Dynamically swap the active airport (rebuilds biome terrain, runways, skyline & disposes old GPU assets) */
  public setAirport(airport: AirportRecord, preset: FlightPreset = 'runway'): void {
    this.activeAirport = airport;
    setActiveAirportTerrain(airport);

    // Dispose old world & depth texture before building new airport patch
    this.scene.remove(this.world.group);
    this.world.dispose();
    this.depthTex.dispose();

    const cfg = getActiveTerrainConfig();
    this.depthTex = createTerrainDepthTexture();
    const oceanMat = this.oceanMesh.material as THREE.ShaderMaterial;
    oceanMat.uniforms.uDepthMap.value = this.depthTex;
    oceanMat.uniforms.uTropical.value =
      airport.biome === 'tropical' || airport.biome === 'island' ? 1.0 : 0.0;
    this.oceanMesh.visible = cfg.hasOcean;

    this.world = buildWorld(this.textures, airport);
    this.scene.add(this.world.group);

    this.applyAtmosphereUniforms();
    this.loadPreset(preset);
    if (this.phase === 'paused' || this.phase === 'gameover') {
      this.setPhase('playing');
    }
  }

  /** Hot-swap the active aircraft airframe, livery, physics & camera calibration */
  public setAircraft(spec: AircraftSpec): void {
    this.activeAircraft = spec;

    this.scene.remove(this.aircraft.root);
    this.scene.remove(this.aircraft.contactShadow);
    this.aircraft.dispose();

    this.aircraft = createAircraft(this.textures, spec);
    this.scene.add(this.aircraft.root);
    this.scene.add(this.aircraft.contactShadow);

    this.orbitDist = spec.cameraChaseDist * 1.06;
    this.updateShadowFrustumSize();

    // Preserve flight phase cleanly by respawning on active preset (runway/approach/cruise)
    this.loadPreset(this.state.onGround ? 'runway' : this.lastPreset);
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    document.body.dataset.state = phase;
    this.callbacks.onPhaseChange(phase);
    if (phase !== 'playing') this.keys.clear();
  }

  public startFlight(preset?: FlightPreset): void {
    this.audio.unlock();
    if (preset) this.loadPreset(preset);
    this.setPhase('playing');
    this.snapCameraImmediate();
    this.emitTelemetry(true);
  }

  public loadPreset(preset: FlightPreset): void {
    this.lastPreset = preset;
    this.state = createInitialFlightState(preset, this.activeAircraft);
    this.vfx.reset();
    this.cameraTrauma = 0;
    const gY = Math.max(SEA_LEVEL, terrainHeightAt(this.state.position.x, this.state.position.z));
    this.aircraft.updateVisuals(this.state, this.elapsedSec, this.atmosphere.nightFactor, gY);
    this.snapCameraImmediate();
    this.emitTelemetry(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') this.setPhase('paused');
    else if (this.phase === 'paused') this.setPhase('playing');
    this.emitTelemetry(true);
  }

  public returnToTitle(): void {
    this.loadPreset('runway');
    this.setPhase('title');
    this.emitTelemetry(true);
  }

  public restart(): void {
    this.audio.unlock();
    this.loadPreset(this.lastPreset);
    this.setPhase('playing');
    this.emitTelemetry(true);
  }

  public setAtmosphere(next: Partial<AtmosphereSettings>): void {
    this.atmosphereSettings = { ...this.atmosphereSettings, ...next };
    this.applyAtmosphereUniforms();
  }

  public cycleTimeOfDay(): void {
    const cur = this.atmosphereSettings.timeOfDay;
    const nextIdx = TIME_PRESETS.findIndex((t) => t > cur + 0.5);
    const next = TIME_PRESETS[nextIdx >= 0 ? nextIdx : 0];
    this.atmosphereSettings.timeOfDay = next;
    this.applyAtmosphereUniforms();
    this.callbacks.onAtmosphereCycle?.(next);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode !== 'orbit') this.isDraggingOrbit = false;
    this.emitTelemetry(true);
  }

  public cycleCamera(): void {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.setCameraMode(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]);
  }

  public setDifficulty(mode: DifficultyMode): void {
    this.difficulty = mode;
    this.emitTelemetry(true);
  }

  public toggleGear(): void {
    if (this.state.onGround || !this.activeAircraft.retractableGear) return;
    this.state.gearDown = !this.state.gearDown;
    this.audio.playServoClick();
    this.emitTelemetry(true);
  }

  public cycleFlaps(): void {
    this.state.flapsIndex = (this.state.flapsIndex + 1) % 3;
    this.audio.playServoClick();
    this.emitTelemetry(true);
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.emitTelemetry(true);
    return muted;
  }

  private applyAtmosphereUniforms(): void {
    updateAtmosphereState(
      this.atmosphere,
      this.atmosphereSettings.timeOfDay,
      this.atmosphereSettings.fogDensity,
      this.activeAirport.biome,
    );

    const a = this.atmosphere;
    this.renderer.toneMappingExposure = a.exposure;
    this.fog.color.copy(a.fogColor);
    this.fog.density = a.fogDensity;

    this.sunLight.color.copy(a.sunColor);
    this.sunLight.intensity = a.sunIntensity;
    this.hemiLight.color.copy(a.hemiSkyColor);
    this.hemiLight.groundColor.copy(a.groundBounceColor);
    this.hemiLight.intensity = a.hemiIntensity;
    this.rimLight.intensity = 0.25 + (1 - a.nightFactor) * 0.35;

    const skyMat = this.skyDome.material as THREE.ShaderMaterial;
    skyMat.uniforms.uSunDir.value.copy(a.sunDir);
    skyMat.uniforms.uZenithColor.value.copy(a.zenithColor);
    skyMat.uniforms.uHorizonColor.value.copy(a.horizonColor);
    skyMat.uniforms.uSunColor.value.copy(a.sunColor);
    skyMat.uniforms.uStarIntensity.value = a.starIntensity;
    skyMat.uniforms.uNightFactor.value = a.nightFactor;

    const oceanMat = this.oceanMesh.material as THREE.ShaderMaterial;
    oceanMat.uniforms.uSunDir.value.copy(a.sunDir);
    oceanMat.uniforms.uSunColor.value.copy(a.sunColor);
    oceanMat.uniforms.uHorizonColor.value.copy(a.horizonColor);
    oceanMat.uniforms.uZenithColor.value.copy(a.zenithColor);
    oceanMat.uniforms.uFogColor.value.copy(a.fogColor);
    oceanMat.uniforms.uFogDensity.value = a.fogDensity;
    oceanMat.uniforms.uNightFactor.value = a.nightFactor;

    this.clouds.children.forEach((child) => {
      const m = (child as THREE.Mesh).material as THREE.ShaderMaterial;
      m.uniforms.uDensity.value = this.atmosphereSettings.cloudDensity;
      m.uniforms.uSunDir.value.copy(a.sunDir);
      m.uniforms.uSunColor.value.copy(a.sunColor);
      m.uniforms.uCloudTint.value.copy(a.cloudTint);
      m.uniforms.uCloudShadow.value.copy(a.cloudShadowTint);
      m.uniforms.uFogColor.value.copy(a.fogColor);
    });
  }

  private sampleControls(): ControlsInput {
    const has = (k: string) => this.keys.has(k);
    const pitch = (has('KeyS') || has('ArrowDown') ? 1 : 0) - (has('KeyW') || has('ArrowUp') ? 1 : 0);
    const roll = (has('KeyD') || has('ArrowRight') ? 1 : 0) - (has('KeyA') || has('ArrowLeft') ? 1 : 0);
    const yaw = (has('KeyE') ? 1 : 0) - (has('KeyQ') ? 1 : 0);
    const throttleDelta =
      (has('ShiftLeft') || has('ShiftRight') || has('KeyR') ? 1 : 0) -
      (has('ControlLeft') || has('ControlRight') || has('KeyX') ? 1 : 0);
    const brakes = has('KeyB');
    return { pitch, roll, yaw, throttleDelta, brakes };
  }

  private snapCameraImmediate(): void {
    const dist = this.activeAircraft.cameraChaseDist;
    const h = this.activeAircraft.cameraChaseHeight;
    this._aircraftPos.set(this.state.position.x, this.state.position.y, this.state.position.z);
    this._quat.set(
      this.state.orientation.x,
      this.state.orientation.y,
      this.state.orientation.z,
      this.state.orientation.w,
    );
    this._fwd.set(0, 0, -1).applyQuaternion(this._quat);
    this._up.set(0, 1, 0).applyQuaternion(this._quat);
    this.camera.position
      .copy(this._aircraftPos)
      .addScaledVector(this._fwd, -dist)
      .add(new THREE.Vector3(0, h, 0));
    this._currentLook.copy(this._aircraftPos).addScaledVector(this._fwd, dist * 0.85);
    this._currentUp.set(0, 1, 0);
    this.camera.up.copy(this._currentUp);
    this.camera.lookAt(this._currentLook);
  }

  private updateCamera(dt: number): void {
    const dist = this.activeAircraft.cameraChaseDist;
    const h = this.activeAircraft.cameraChaseHeight;

    this._aircraftPos.set(this.state.position.x, this.state.position.y, this.state.position.z);
    this._quat.set(
      this.state.orientation.x,
      this.state.orientation.y,
      this.state.orientation.z,
      this.state.orientation.w,
    );
    this._fwd.set(0, 0, -1).applyQuaternion(this._quat);
    this._right.set(1, 0, 0).applyQuaternion(this._quat);
    this._up.set(0, 1, 0).applyQuaternion(this._quat);

    if (this.phase === 'title') {
      const t = this.elapsedSec * 0.14;
      const sway = Math.sin(t) * (dist * 0.1);
      this._camPosTarget.set(
        this._aircraftPos.x + dist * 0.78 + sway,
        this._aircraftPos.y + h * 0.95 + Math.cos(t * 0.8) * 0.45,
        this._aircraftPos.z + dist * 0.82,
      );
      this._camLookTarget.set(
        this._aircraftPos.x - dist * 0.08,
        this._aircraftPos.y + h * 0.3,
        this._aircraftPos.z - dist * 1.15,
      );
      this.camera.position.copy(this._camPosTarget);
      this.camera.up.set(0, 1, 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 4, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this._camLookTarget);
      return;
    }

    const speedFovTarget =
      this.cameraMode === 'cockpit'
        ? 64
        : 54 + Math.min(12, Math.max(0, (this.state.airspeedMs - 25) * 0.08));
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, speedFovTarget, 4, dt);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'cockpit') {
      this.aircraft.cockpitAnchor.getWorldPosition(this._camPosTarget);
      this.camera.position.copy(this._camPosTarget);
      this._camLookTarget.copy(this._camPosTarget).addScaledVector(this._fwd, 80).addScaledVector(this._up, -3.5);
      this.camera.up.copy(this._up);
      this.camera.lookAt(this._camLookTarget);
      return;
    }

    if (this.cameraMode === 'wing') {
      this.aircraft.wingCamAnchor.getWorldPosition(this._camPosTarget);
      this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-12 * dt));
      this._camLookTarget.copy(this._aircraftPos).addScaledVector(this._fwd, dist * 1.3);
      this._currentUp.lerp(this._up, 1 - Math.exp(-8 * dt)).normalize();
      this.camera.up.copy(this._currentUp);
      this.camera.lookAt(this._camLookTarget);
      return;
    }

    if (this.cameraMode === 'orbit') {
      const cosP = Math.cos(this.orbitPitch);
      this._camPosTarget.set(
        this._aircraftPos.x + Math.sin(this.orbitYaw) * cosP * this.orbitDist,
        this._aircraftPos.y + Math.sin(this.orbitPitch) * this.orbitDist + 1.2,
        this._aircraftPos.z + Math.cos(this.orbitYaw) * cosP * this.orbitDist,
      );
      const minY = Math.max(SEA_LEVEL, terrainHeightAt(this._camPosTarget.x, this._camPosTarget.z)) + 1.5;
      if (this._camPosTarget.y < minY) this._camPosTarget.y = minY;
      this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-10 * dt));
      this._camLookTarget.copy(this._aircraftPos).add(new THREE.Vector3(0, h * 0.14, 0));
      this._currentUp.lerp(new THREE.Vector3(0, 1, 0), 1 - Math.exp(-8 * dt)).normalize();
      this.camera.up.copy(this._currentUp);
      this.camera.lookAt(this._camLookTarget);
      return;
    }

    const chaseDist = dist + Math.min(dist * 0.25, this.state.airspeedMs * 0.04);
    this._camPosTarget
      .copy(this._aircraftPos)
      .addScaledVector(this._fwd, -chaseDist)
      .addScaledVector(this._up, h * 0.45);
    this._camPosTarget.y += h * 0.55;

    const groundCamY = Math.max(SEA_LEVEL, terrainHeightAt(this._camPosTarget.x, this._camPosTarget.z)) + 1.8;
    if (this._camPosTarget.y < groundCamY) this._camPosTarget.y = groundCamY;

    this.camera.position.lerp(this._camPosTarget, 1 - Math.exp(-7.2 * dt));
    this._camLookTarget.copy(this._aircraftPos).addScaledVector(this._fwd, dist).addScaledVector(this._up, h * 0.22);
    this._currentLook.lerp(this._camLookTarget, 1 - Math.exp(-11 * dt));

    this._camUpTarget.set(0, 1, 0).lerp(this._up, 0.26).normalize();
    this._currentUp.lerp(this._camUpTarget, 1 - Math.exp(-6.5 * dt)).normalize();

    if (this.cameraTrauma > 0.001) {
      const shake = this.cameraTrauma * this.cameraTrauma * 0.35;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.8);
    }

    this.camera.up.copy(this._currentUp);
    this.camera.lookAt(this._currentLook);
  }

  private updateShadowFrustum(): void {
    const dist = Math.max(180, this.activeAircraft.wingspan * 2.6);
    this.sunLight.target.position.set(this.state.position.x, this.state.position.y, this.state.position.z);
    this.sunLight.position
      .copy(this.sunLight.target.position)
      .addScaledVector(this.atmosphere.sunDir, dist);
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 85) return;
    this.lastHudEmit = now;
    this.callbacks.onTelemetry(
      buildTelemetrySnapshot(
        this.state,
        this.cameraMode,
        this.difficulty,
        this.smoothFps,
        this.audio.isMuted(),
        {
          airportIcao: this.activeAirport.icao,
          spec: this.activeAircraft,
          headingOffsetDeg: this.activeAirport.primaryRunwayHeading,
        },
      ),
    );
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    this.smoothFps = THREE.MathUtils.lerp(this.smoothFps, 1 / Math.max(0.001, rawDt), 0.12);
    this.elapsedSec += rawDt;

    if (this.phase === 'playing') {
      const input = this.sampleControls();
      this.accumulator += rawDt;
      while (this.accumulator >= PHYSICS_STEP) {
        const events = stepFlightPhysics(
          this.state,
          input,
          PHYSICS_STEP,
          this.difficulty,
          this.activeAircraft,
          this.activeAirport.primaryRunwayHeading,
        );
        this.accumulator -= PHYSICS_STEP;
        for (const ev of events) {
          if (ev.type === 'touchdown') {
            this._aircraftPos.set(this.state.position.x, this.state.position.y, this.state.position.z);
            this.vfx.spawnTouchdownSmoke(this._aircraftPos, ev.intensity);
            this.audio.playTouchdown(ev.intensity);
            this.cameraTrauma = Math.min(1, 0.25 + ev.intensity * 0.08);
          } else if (ev.type === 'crash') {
            this._aircraftPos.set(this.state.position.x, this.state.position.y, this.state.position.z);
            this.vfx.spawnTouchdownSmoke(this._aircraftPos, 10);
            this.cameraTrauma = 1;
            this.setPhase('gameover');
            this.emitTelemetry(true);
            break;
          }
        }
      }
      if (this.state.stallWarning) {
        this.cameraTrauma = Math.max(this.cameraTrauma, 0.14);
      }
    } else if (this.phase === 'title') {
      this.state.propAngle = (this.state.propAngle + (780 / 60) * Math.PI * 2 * rawDt) % (Math.PI * 200);
    }

    const skyMat = this.skyDome.material as THREE.ShaderMaterial;
    skyMat.uniforms.uTime.value = this.elapsedSec;
    const oceanMat = this.oceanMesh.material as THREE.ShaderMaterial;
    oceanMat.uniforms.uTime.value = this.elapsedSec;
    this.clouds.children.forEach((child) => {
      ((child as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uTime.value = this.elapsedSec;
    });

    const gY = Math.max(SEA_LEVEL, terrainHeightAt(this.state.position.x, this.state.position.z));
    this.aircraft.updateVisuals(this.state, this.elapsedSec, this.atmosphere.nightFactor, gY);
    this.world.updateWorld(
      this.elapsedSec,
      this.atmosphere.nightFactor,
      this.state.position.x,
      this.state.position.y,
      this.state.position.z,
    );
    this.updateShadowFrustum();
    this.updateCamera(rawDt);

    this.skyDome.position.copy(this.camera.position);

    this.aircraft.leftWingtipAnchor.getWorldPosition(this._leftTip);
    this.aircraft.rightWingtipAnchor.getWorldPosition(this._rightTip);
    this.vfx.update(
      rawDt,
      this.state,
      this._leftTip,
      this._rightTip,
      this.camera,
      this.atmosphere.sunDir,
      this.atmosphere.nightFactor,
    );

    this.audio.update(
      this.state.rpm,
      this.state.airspeedMs,
      this.state.stallWarning,
      this.phase === 'playing',
    );

    this.emitTelemetry(false);

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') this.startFlight();
      return;
    }

    if (e.repeat) {
      this.keys.add(e.code);
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.phase === 'playing' || this.phase === 'paused') this.togglePause();
      return;
    }
    if (e.code === 'KeyC') { this.cycleCamera(); return; }
    if (e.code === 'KeyG') { this.toggleGear(); return; }
    if (e.code === 'KeyF') { this.cycleFlaps(); return; }
    if (e.code === 'KeyT') { this.cycleTimeOfDay(); return; }
    if (e.code === 'KeyM') { this.toggleMute(); return; }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.isDraggingOrbit = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.cameraMode !== 'orbit' && this.phase === 'playing') return;
    this.isDraggingOrbit = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingOrbit || this.cameraMode !== 'orbit') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.orbitYaw -= dx * 0.007;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, -0.05, 1.18);
  };

  private handlePointerUp = (): void => {
    this.isDraggingOrbit = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.cameraMode !== 'orbit') return;
    const minD = Math.max(7.5, this.activeAircraft.wingspan * 0.72);
    const maxD = Math.max(48, this.activeAircraft.wingspan * 3.8);
    this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.04, minD, maxD);
  };

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.resolution.set(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleBlur);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: true });
    dom.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleBlur);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('wheel', this.handleWheel);

    this.aircraft.dispose();
    this.world.dispose();
    this.vfx.dispose();
    this.textures.dispose();
    this.depthTex.dispose();
    this.audio.dispose();

    this.composer?.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) this.container.removeChild(dom);
  }
}
