import * as THREE from 'three';
import type { AirportBiome } from '../sim/airportsMath';
import { OUTER_WORLD_SIZE, WORLD_SIZE, terrainHeightAt } from '../sim/terrainMath';

export interface AtmosphereState {
  sunDir: THREE.Vector3;
  sunElevation: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  zenithColor: THREE.Color;
  horizonColor: THREE.Color;
  groundBounceColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  hemiSkyColor: THREE.Color;
  hemiIntensity: number;
  cloudTint: THREE.Color;
  cloudShadowTint: THREE.Color;
  starIntensity: number;
  nightFactor: number;
  exposure: number;
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();

function lerpColor(out: THREE.Color, hexA: number, hexB: number, t: number): THREE.Color {
  _cA.setHex(hexA);
  _cB.setHex(hexB);
  return out.copy(_cA).lerp(_cB, Math.max(0, Math.min(1, t)));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Biome-specific daytime sky/haze tuning */
function biomeSkyTuning(biome: AirportBiome): {
  horizonTint: number;
  horizonMix: number;
  zenithTint: number;
  zenithMix: number;
  fogBias: number;
  groundTint: number;
} {
  switch (biome) {
    case 'desert':
      return {
        horizonTint: 0xe8c499,
        horizonMix: 0.48,
        zenithTint: 0x1d62a8,
        zenithMix: 0.25,
        fogBias: 0.000042,
        groundTint: 0x9b794e,
      };
    case 'alpine':
      return {
        horizonTint: 0xb6d6f2,
        horizonMix: 0.26,
        zenithTint: 0x0e478c,
        zenithMix: 0.35,
        fogBias: -0.00002,
        groundTint: 0x626b75,
      };
    case 'tropical':
    case 'island':
      return {
        horizonTint: 0x9ee0e8,
        horizonMix: 0.32,
        zenithTint: 0x0f6db5,
        zenithMix: 0.32,
        fogBias: 0.000018,
        groundTint: 0x3b6346,
      };
    case 'urban':
      return {
        horizonTint: 0xbecad6,
        horizonMix: 0.32,
        zenithTint: 0x1c5998,
        zenithMix: 0.2,
        fogBias: 0.000032,
        groundTint: 0x5c5b58,
      };
    case 'temperate':
      return {
        horizonTint: 0xaad0ea,
        horizonMix: 0.22,
        zenithTint: 0x1759a4,
        zenithMix: 0.25,
        fogBias: 0.00001,
        groundTint: 0x455639,
      };
    case 'coastal':
    default:
      return {
        horizonTint: 0x9ac8eb,
        horizonMix: 0,
        zenithTint: 0x165aa6,
        zenithMix: 0,
        fogBias: 0,
        groundTint: 0x4c4a3e,
      };
  }
}

export function updateAtmosphereState(
  out: AtmosphereState,
  timeOfDay: number,
  fogSlider: number,
  biome: AirportBiome = 'coastal',
): AtmosphereState {
  const dayAngle = ((timeOfDay - 6) / 12) * Math.PI;
  const rawSin = Math.sin(dayAngle);
  const cosA = Math.cos(dayAngle);

  const sunElev = rawSin * 0.84;
  const sunAzimX = cosA * 0.88;
  const sunAzimZ = -0.48 - Math.abs(cosA) * 0.25;
  out.sunDir.set(sunAzimX, sunElev, sunAzimZ).normalize();
  out.sunElevation = out.sunDir.y;

  const dayT = smoothstep(-0.08, 0.34, out.sunElevation);
  const goldenT =
    smoothstep(-0.08, 0.14, out.sunElevation) * (1 - smoothstep(0.18, 0.48, out.sunElevation));
  const nightT = 1 - smoothstep(-0.18, 0.08, out.sunElevation);
  out.nightFactor = nightT;
  out.starIntensity = smoothstep(0.06, -0.14, out.sunElevation);

  const bt = biomeSkyTuning(biome);

  lerpColor(out.zenithColor, 0x050b16, 0x165aa6, dayT);
  if (bt.zenithMix > 0 && dayT > 0.05) {
    _cB.setHex(bt.zenithTint);
    out.zenithColor.lerp(_cB, bt.zenithMix * dayT);
  }
  if (goldenT > 0.01) {
    _cB.setHex(biome === 'desert' ? 0x26548a : 0x1f4b85);
    out.zenithColor.lerp(_cB, goldenT * 0.72);
  }

  lerpColor(out.horizonColor, 0x0d1b30, 0x9ac8eb, dayT);
  if (bt.horizonMix > 0 && dayT > 0.05) {
    _cB.setHex(bt.horizonTint);
    out.horizonColor.lerp(_cB, bt.horizonMix * dayT);
  }
  if (goldenT > 0.01) {
    _cB.setHex(biome === 'desert' ? 0xf2b578 : 0xe9b07e);
    out.horizonColor.lerp(_cB, goldenT * 0.78);
  }

  lerpColor(out.sunColor, 0xffb26b, 0xfff7ea, smoothstep(0.02, 0.32, out.sunElevation));
  if (nightT > 0.5) out.sunColor.setHex(0x7ca2d6);
  out.sunIntensity =
    nightT > 0.72
      ? 0.65
      : THREE.MathUtils.lerp(1.4, biome === 'desert' ? 3.55 : 3.3, smoothstep(-0.02, 0.24, out.sunElevation));

  lerpColor(out.hemiSkyColor, 0x192b48, 0x89bcf0, dayT);
  lerpColor(out.groundBounceColor, 0x0b1118, bt.groundTint, dayT);
  out.hemiIntensity = THREE.MathUtils.lerp(0.38, biome === 'desert' ? 0.96 : 0.88, dayT) + goldenT * 0.16;

  lerpColor(out.cloudTint, 0x1d283b, 0xffffff, dayT);
  if (goldenT > 0.01) {
    _cB.setHex(0xffe1bc);
    out.cloudTint.lerp(_cB, goldenT * 0.75);
  }
  lerpColor(out.cloudShadowTint, 0x0a111d, 0x7389a6, dayT);
  if (goldenT > 0.01) {
    _cB.setHex(0x636f8f);
    out.cloudShadowTint.lerp(_cB, goldenT * 0.58);
  }

  out.fogColor.copy(out.horizonColor);
  out.fogDensity = Math.max(0.000035, 0.000062 + fogSlider * 0.00024 + bt.fogBias + goldenT * 0.00002);
  out.exposure = THREE.MathUtils.lerp(1.06, 0.98, dayT) + nightT * 0.18;

  return out;
}

/** Custom GLSL Rayleigh/Mie atmospheric scattering sky dome with sun disc, moon & stars */
export function createSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(24000, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(-0.7, 0.18, -0.6).normalize() },
      uZenithColor: { value: new THREE.Color(0x1b5fa8) },
      uHorizonColor: { value: new THREE.Color(0xf49d62) },
      uSunColor: { value: new THREE.Color(0xffe1b0) },
      uStarIntensity: { value: 0 },
      uNightFactor: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uStarIntensity;
      uniform float uNightFactor;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash31(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = max(dir.y, 0.0);

        float hCurve = pow(1.0 - elev, 4.8);
        vec3 sky = mix(uZenithColor, uHorizonColor, hCurve);

        if (dir.y < 0.0) {
          float below = clamp(-dir.y * 4.0, 0.0, 1.0);
          sky = mix(uHorizonColor, uHorizonColor * 0.42, below);
        }

        float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
        float mieWide = pow(sunCos, 9.0) * (1.0 - uNightFactor * 0.88);
        float mieTight = pow(sunCos, 64.0) * (1.0 - uNightFactor * 0.92);
        float horizonBoost = mix(0.42, 1.08, pow(1.0 - elev, 3.2));
        sky += uSunColor * (mieWide * 0.24 * horizonBoost + mieTight * 0.58);

        float sunDisc = smoothstep(0.99905, 0.99955, dot(dir, normalize(uSunDir)));
        sky += uSunColor * sunDisc * 3.8 * (1.0 - uNightFactor * 0.95);

        float belt = exp(-abs(dir.y) * 9.5) * (1.0 - uNightFactor * 0.7);
        sky += uHorizonColor * belt * 0.14;

        if (uNightFactor > 0.05) {
          vec3 moonDir = normalize(vec3(-uSunDir.x, max(0.32, -uSunDir.y * 0.85), -uSunDir.z));
          float mDot = dot(dir, moonDir);
          float moonDisc = smoothstep(0.99915, 0.99945, mDot);
          float moonHalo = pow(max(mDot, 0.0), 42.0) * 0.25;
          sky += vec3(0.76, 0.86, 1.0) * (moonDisc * 1.45 + moonHalo) * uNightFactor;
        }

        if (uStarIntensity > 0.01 && dir.y > -0.02) {
          vec3 starCell = floor(dir * 260.0);
          float sRand = hash31(starCell);
          if (sRand > 0.9915) {
            float twinkle = 0.72 + 0.28 * sin(uTime * 2.5 + sRand * 900.0);
            float brightness = smoothstep(0.9915, 0.999, sRand) * twinkle;
            float horizonFade = smoothstep(-0.02, 0.16, dir.y);
            vec3 starCol = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.92, 0.78), fract(sRand * 37.3));
            sky += starCol * brightness * horizonFade * uStarIntensity * 1.35;
          }
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** Bake active terrain elevation into linear DataTexture for ocean shallows & surf foam */
export function createTerrainDepthTexture(): THREE.DataTexture {
  const res = 256;
  const data = new Uint8Array(res * res * 4);
  const half = WORLD_SIZE / 2;

  for (let iy = 0; iy < res; iy++) {
    const z = (iy / (res - 1)) * WORLD_SIZE - half;
    for (let ix = 0; ix < res; ix++) {
      const x = (ix / (res - 1)) * WORLD_SIZE - half;
      const h = terrainHeightAt(x, z);
      const norm = Math.max(0, Math.min(1, (h + 35) / 50));
      const v = Math.round(norm * 255);
      const idx = (iy * res + ix) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createOceanMesh(depthTex: THREE.DataTexture): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(OUTER_WORLD_SIZE + 4000, OUTER_WORLD_SIZE + 4000, 96, 96);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.7, 0.18, -0.6).normalize() },
      uSunColor: { value: new THREE.Color(0xffe1b0) },
      uHorizonColor: { value: new THREE.Color(0xf49d62) },
      uZenithColor: { value: new THREE.Color(0x1b5fa8) },
      uFogColor: { value: new THREE.Color(0xf49d62) },
      uFogDensity: { value: 0.00014 },
      uDepthMap: { value: depthTex },
      uWorldSize: { value: WORLD_SIZE },
      uNightFactor: { value: 0 },
      uTropical: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vFogDist;

      void main() {
        vec3 pos = position;
        float w1 = sin(pos.x * 0.018 + uTime * 0.65) * cos(pos.z * 0.014 + uTime * 0.45);
        float w2 = sin((pos.x * 0.032 - pos.z * 0.024) + uTime * 0.9);
        pos.y += (w1 * 0.22 + w2 * 0.12);

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vFogDist = length(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uZenithColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform sampler2D uDepthMap;
      uniform float uWorldSize;
      uniform float uNightFactor;
      uniform float uTropical;

      varying vec3 vWorldPos;
      varying float vFogDist;

      vec3 computeWaveNormal(vec2 p) {
        float eps = 1.6;
        float t = uTime;
        float hC =
          sin(dot(p, vec2(0.86, 0.51)) * 0.055 + t * 0.9) * 0.42 +
          sin(dot(p, vec2(-0.42, 0.91)) * 0.088 + t * 1.15) * 0.28 +
          sin(dot(p, vec2(0.28, -0.96)) * 0.17 + t * 1.6) * 0.18 +
          sin(dot(p, vec2(0.95, -0.31)) * 0.34 + t * 2.1) * 0.11 +
          sin(dot(p, vec2(-0.71, -0.70)) * 0.62 + t * 2.7) * 0.065;

        vec2 pX = p + vec2(eps, 0.0);
        float hX =
          sin(dot(pX, vec2(0.86, 0.51)) * 0.055 + t * 0.9) * 0.42 +
          sin(dot(pX, vec2(-0.42, 0.91)) * 0.088 + t * 1.15) * 0.28 +
          sin(dot(pX, vec2(0.28, -0.96)) * 0.17 + t * 1.6) * 0.18 +
          sin(dot(pX, vec2(0.95, -0.31)) * 0.34 + t * 2.1) * 0.11 +
          sin(dot(pX, vec2(-0.71, -0.70)) * 0.62 + t * 2.7) * 0.065;

        vec2 pZ = p + vec2(0.0, eps);
        float hZ =
          sin(dot(pZ, vec2(0.86, 0.51)) * 0.055 + t * 0.9) * 0.42 +
          sin(dot(pZ, vec2(-0.42, 0.91)) * 0.088 + t * 1.15) * 0.28 +
          sin(dot(pZ, vec2(0.28, -0.96)) * 0.17 + t * 1.6) * 0.18 +
          sin(dot(pZ, vec2(0.95, -0.31)) * 0.34 + t * 2.1) * 0.11 +
          sin(dot(pZ, vec2(-0.71, -0.70)) * 0.62 + t * 2.7) * 0.065;

        return normalize(vec3((hC - hX) * 0.24, 1.0, (hC - hZ) * 0.24));
      }

      void main() {
        vec2 uv = (vWorldPos.xz + uWorldSize * 0.5) / uWorldSize;
        float heightSample = texture2D(uDepthMap, clamp(uv, 0.0, 1.0)).r;
        float terrainH = heightSample * 50.0 - 35.0;
        float inBounds = step(0.01, uv.x) * step(uv.x, 0.99) * step(0.01, uv.y) * step(uv.y, 0.99);
        float depth = mix(35.0, max(0.0, -terrainH), inBounds);

        vec3 N = computeWaveNormal(vWorldPos.xz);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 sunD = normalize(uSunDir);

        float cosTheta = max(dot(N, V), 0.0);
        float fresnel = 0.03 + 0.97 * pow(1.0 - cosTheta, 4.2);

        vec3 R = reflect(-V, N);
        float reflElev = max(R.y, 0.0);
        vec3 skyRefl = mix(uHorizonColor, uZenithColor, pow(reflElev, 0.65));

        vec3 shallowBase = mix(vec3(0.08, 0.42, 0.46), vec3(0.08, 0.64, 0.66), uTropical);
        vec3 deepBase = mix(vec3(0.025, 0.115, 0.23), vec3(0.02, 0.19, 0.34), uTropical);
        vec3 shallowCol = mix(shallowBase, vec3(0.03, 0.14, 0.20), uNightFactor);
        vec3 deepCol = mix(deepBase, vec3(0.01, 0.035, 0.075), uNightFactor);
        float shallowMask = exp(-depth * mix(0.14, 0.09, uTropical));
        vec3 waterBody = mix(deepCol, shallowCol, shallowMask);

        vec3 col = mix(waterBody, skyRefl, clamp(fresnel * 0.88, 0.08, 0.92));

        vec3 H = normalize(V + sunD);
        float specTight = pow(max(dot(N, H), 0.0), 260.0) * 2.2;
        float specBroad = pow(max(dot(N, H), 0.0), 24.0) * 0.18;
        col += uSunColor * (specTight + specBroad) * (1.0 - uNightFactor * 0.85);

        if (inBounds > 0.5 && depth < 4.8) {
          float foamLine = sin(depth * 2.6 - uTime * 2.2 + vWorldPos.x * 0.06 + vWorldPos.z * 0.04) * 0.5 + 0.5;
          float shore = smoothstep(4.2, 0.35, depth);
          float foamMask = smoothstep(0.45, 0.85, shore * (0.65 + foamLine * 0.55));
          vec3 foamCol = mix(vec3(0.92, 0.96, 0.99), uHorizonColor * 0.85, 0.25) * (1.0 - uNightFactor * 0.68);
          col = mix(col, foamCol, foamMask * 0.72);
        }

        float fogAmt = 1.0 - exp(-pow(vFogDist * uFogDensity, 1.55));
        col = mix(col, uFogColor, clamp(fogAmt, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0;
  mesh.receiveShadow = false;
  return mesh;
}

export function createCloudLayer(): THREE.Group {
  const group = new THREE.Group();

  const makeDeck = (altitude: number, scale: number, densityBias: number, speed: number, opacity: number) => {
    const geo = new THREE.PlaneGeometry(34000, 34000, 1, 1);
    geo.rotateX(Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uDensity: { value: 0.52 },
        uDensityBias: { value: densityBias },
        uScale: { value: scale },
        uSpeed: { value: speed },
        uOpacity: { value: opacity },
        uSunDir: { value: new THREE.Vector3(-0.7, 0.18, -0.6).normalize() },
        uSunColor: { value: new THREE.Color(0xffe1b0) },
        uCloudTint: { value: new THREE.Color(0xfff4e6) },
        uCloudShadow: { value: new THREE.Color(0x5b6a82) },
        uFogColor: { value: new THREE.Color(0xf49d62) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying float vDist;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vDist = length(cameraPosition.xz - wp.xz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uDensity;
        uniform float uDensityBias;
        uniform float uScale;
        uniform float uSpeed;
        uniform float uOpacity;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uCloudTint;
        uniform vec3 uCloudShadow;
        uniform vec3 uFogColor;

        varying vec3 vWorldPos;
        varying float vDist;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p = rot * p * 2.04 + vec2(13.1, -7.7);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 drift = vec2(uTime * uSpeed, uTime * uSpeed * 0.42);
          vec2 p = vWorldPos.xz * uScale + drift;

          float n = fbm(p);
          vec2 sunOff = normalize(uSunDir.xz + vec2(0.001)) * 0.28;
          float nSun = fbm(p + sunOff);

          float thresh = mix(0.76, 0.30, uDensity) + uDensityBias;
          float cloudAlpha = smoothstep(thresh, thresh + 0.24, n);

          float edgeFade = 1.0 - smoothstep(8500.0, 16500.0, vDist);
          float alpha = cloudAlpha * edgeFade * uOpacity * smoothstep(0.02, 0.14, uDensity);
          if (alpha < 0.01) discard;

          float lit = clamp((n - nSun) * 2.8 + 0.56, 0.0, 1.0);
          vec3 baseCol = mix(uCloudShadow, uCloudTint, lit);

          vec3 V = normalize(vWorldPos - cameraPosition);
          float forwardScatter = pow(max(dot(V, normalize(uSunDir)), 0.0), 5.0);
          float rimThin = 1.0 - smoothstep(thresh + 0.04, thresh + 0.28, n);
          baseCol += uSunColor * forwardScatter * (0.48 + rimThin * 0.65);

          float hazeMix = smoothstep(5500.0, 15500.0, vDist);
          vec3 col = mix(baseCol, uFogColor, hazeMix * 0.62);

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = altitude;
    mesh.renderOrder = -2;
    return mesh;
  };

  group.add(makeDeck(480, 0.00068, -0.02, 0.008, 0.86));
  group.add(makeDeck(1080, 0.00042, 0.07, 0.0048, 0.46));
  return group;
}

interface BiomePalette {
  wetSand: [number, number, number];
  drySand: [number, number, number];
  grassLow: [number, number, number];
  grassDry: [number, number, number];
  forestCol: [number, number, number];
  rockDark: [number, number, number];
  rockLight: [number, number, number];
  snowCol: [number, number, number];
  turfA: [number, number, number];
  turfB: [number, number, number];
  snowLine: number;
  forestStart: number;
}

function getBiomePalette(biome: AirportBiome): BiomePalette {
  switch (biome) {
    case 'desert':
      return {
        wetSand: [0.64, 0.50, 0.34],
        drySand: [0.82, 0.67, 0.45],
        grassLow: [0.76, 0.59, 0.38],
        grassDry: [0.84, 0.70, 0.48],
        forestCol: [0.66, 0.49, 0.31],
        rockDark: [0.42, 0.30, 0.21],
        rockLight: [0.62, 0.45, 0.30],
        snowCol: [0.82, 0.70, 0.52], // sandstone mesas, no snow
        turfA: [0.68, 0.56, 0.39],
        turfB: [0.75, 0.62, 0.44],
        snowLine: 950,
        forestStart: 900,
      };
    case 'alpine':
      return {
        wetSand: [0.34, 0.35, 0.32],
        drySand: [0.44, 0.45, 0.40],
        grassLow: [0.18, 0.30, 0.14],
        grassDry: [0.28, 0.35, 0.18],
        forestCol: [0.08, 0.18, 0.09],
        rockDark: [0.22, 0.24, 0.28],
        rockLight: [0.46, 0.48, 0.52],
        snowCol: [0.94, 0.96, 0.99],
        turfA: [0.19, 0.31, 0.13],
        turfB: [0.24, 0.36, 0.16],
        snowLine: 155,
        forestStart: 18,
      };
    case 'tropical':
    case 'island':
      return {
        wetSand: [0.66, 0.58, 0.44],
        drySand: [0.88, 0.80, 0.62],
        grassLow: [0.14, 0.38, 0.14],
        grassDry: [0.24, 0.44, 0.17],
        forestCol: [0.07, 0.24, 0.09],
        rockDark: [0.20, 0.21, 0.19],
        rockLight: [0.38, 0.37, 0.33],
        snowCol: [0.24, 0.42, 0.18], // lush peak vegetation
        turfA: [0.17, 0.38, 0.14],
        turfB: [0.23, 0.44, 0.18],
        snowLine: 950,
        forestStart: 22,
      };
    case 'urban':
      return {
        wetSand: [0.34, 0.35, 0.34],
        drySand: [0.48, 0.47, 0.44],
        grassLow: [0.24, 0.32, 0.19],
        grassDry: [0.36, 0.38, 0.28],
        forestCol: [0.18, 0.25, 0.16],
        rockDark: [0.28, 0.29, 0.31],
        rockLight: [0.46, 0.46, 0.47],
        snowCol: [0.84, 0.86, 0.89],
        turfA: [0.22, 0.31, 0.16],
        turfB: [0.30, 0.35, 0.22],
        snowLine: 440,
        forestStart: 42,
      };
    case 'temperate':
      return {
        wetSand: [0.36, 0.33, 0.24],
        drySand: [0.56, 0.50, 0.36],
        grassLow: [0.17, 0.34, 0.12],
        grassDry: [0.31, 0.40, 0.17],
        forestCol: [0.10, 0.22, 0.09],
        rockDark: [0.22, 0.23, 0.25],
        rockLight: [0.40, 0.38, 0.35],
        snowCol: [0.90, 0.93, 0.96],
        turfA: [0.18, 0.32, 0.12],
        turfB: [0.25, 0.38, 0.16],
        snowLine: 295,
        forestStart: 28,
      };
    case 'coastal':
    default:
      return {
        wetSand: [0.42, 0.35, 0.25],
        drySand: [0.72, 0.62, 0.44],
        grassLow: [0.18, 0.31, 0.12],
        grassDry: [0.30, 0.36, 0.16],
        forestCol: [0.10, 0.20, 0.09],
        rockDark: [0.20, 0.21, 0.23],
        rockLight: [0.38, 0.36, 0.33],
        snowCol: [0.92, 0.94, 0.97],
        turfA: [0.17, 0.28, 0.12],
        turfB: [0.23, 0.34, 0.14],
        snowLine: 235,
        forestStart: 28,
      };
  }
}

export function createTerrainMaterial(
  biome: AirportBiome = 'coastal',
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number } = {
    minX: -75,
    maxX: 220,
    minZ: -790,
    maxZ: 790,
  },
): THREE.MeshStandardMaterial {
  const pal = getBiomePalette(biome);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: biome === 'desert' ? 0.96 : 0.92,
    metalness: 0.02,
    flatShading: false,
  });

  const v3 = (rgb: [number, number, number]) => `vec3(${rgb[0].toFixed(3)}, ${rgb[1].toFixed(3)}, ${rgb[2].toFixed(3)})`;

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;

        float tHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float tNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x),
            mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float elev = vTerrainWorldPos.y;
        float slope = 1.0 - clamp(vTerrainWorldNorm.y, 0.0, 1.0);

        float nMacro = tNoise(vTerrainWorldPos.xz * 0.0045);
        float nMed = tNoise(vTerrainWorldPos.xz * 0.024);
        float nFine = tNoise(vTerrainWorldPos.xz * 0.11);
        float ripple = sin(vTerrainWorldPos.x * 0.085 + vTerrainWorldPos.z * 0.032 + nMed * 3.8) * 0.5 + 0.5;
        float detail = nMacro * 0.42 + nMed * 0.28 + nFine * 0.18 + ripple * 0.12;

        vec3 wetSand = pow(${v3(pal.wetSand)}, vec3(2.2));
        vec3 drySand = pow(${v3(pal.drySand)}, vec3(2.2));
        vec3 grassLow = pow(${v3(pal.grassLow)}, vec3(2.2));
        vec3 grassDry = pow(${v3(pal.grassDry)}, vec3(2.2));
        vec3 forestCol = pow(${v3(pal.forestCol)}, vec3(2.2));
        vec3 rockDark = pow(${v3(pal.rockDark)}, vec3(2.2));
        vec3 rockLight = pow(${v3(pal.rockLight)}, vec3(2.2));
        vec3 snowCol = pow(${v3(pal.snowCol)}, vec3(2.2));

        vec3 sand = mix(wetSand, drySand, smoothstep(0.0, 4.2, elev));
        vec3 meadow = mix(grassLow, grassDry, detail * 0.85);
        vec3 biome = mix(sand, meadow, smoothstep(3.8, 11.0, elev + (detail - 0.5) * 4.5));

        float forestBand = smoothstep(${pal.forestStart.toFixed(1)}, ${(pal.forestStart + 54).toFixed(1)}, elev)
          * (1.0 - smoothstep(${(pal.snowLine - 40).toFixed(1)}, ${(pal.snowLine + 30).toFixed(1)}, elev));
        biome = mix(biome, forestCol * (0.82 + 0.38 * nFine), forestBand * 0.78);

        float strata = sin(elev * 0.14 + nMacro * 6.5) * 0.5 + 0.5;
        vec3 rock = mix(rockDark, rockLight, strata * 0.6 + nMed * 0.4);
        float rockMask = smoothstep(0.11, 0.24, slope + (detail - 0.5) * 0.07);
        biome = mix(biome, rock, rockMask);

        float snowLine = ${pal.snowLine.toFixed(1)} + (nMacro - 0.5) * 48.0;
        float snowMask = smoothstep(snowLine - 24.0, snowLine + 32.0, elev) * (1.0 - smoothstep(0.28, 0.48, slope));
        biome = mix(biome, snowCol, snowMask);

        float airportX = smoothstep(${bounds.minX.toFixed(1)}, ${(bounds.minX + 25).toFixed(1)}, vTerrainWorldPos.x)
          * (1.0 - smoothstep(${(bounds.maxX - 30).toFixed(1)}, ${bounds.maxX.toFixed(1)}, vTerrainWorldPos.x));
        float airportZ = smoothstep(${bounds.minZ.toFixed(1)}, ${(bounds.minZ + 30).toFixed(1)}, vTerrainWorldPos.z)
          * (1.0 - smoothstep(${(bounds.maxZ - 30).toFixed(1)}, ${bounds.maxZ.toFixed(1)}, vTerrainWorldPos.z));
        vec3 turf = mix(pow(${v3(pal.turfA)}, vec3(2.2)), pow(${v3(pal.turfB)}, vec3(2.2)), nFine);
        biome = mix(biome, turf, airportX * airportZ * 0.88);

        diffuseColor.rgb = biome;`,
      );
  };

  // Unique cache key per biome so Three.js compiles separate shader variants cleanly
  mat.customProgramCacheKey = () => `terrain-biome-${biome}-${Math.round(bounds.maxX)}-${Math.round(bounds.maxZ)}`;
  return mat;
}
