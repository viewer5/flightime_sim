/**
 * Pure deterministic urban footprint, waterfront spline, highway artery, park belt,
 * and tiered building placement engine (zero Three.js dependencies).
 */

import type { CityBlueprint, WaterfrontSpec } from '../data/cities50';

export interface CityBuildingInstance {
  /** World-space X, Z relative to active airport origin */
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  yawRad: number;
  tier: 'downtown' | 'midrise' | 'suburb';
  paletteIdx: number;
  /** True for supertall towers needing flashing red aviation rooftop beacon */
  hasBeacon: boolean;
}

export interface HighwaySegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

export interface WaterfrontPoint {
  x: number;
  z: number;
  /** Local unit normal X, Z pointing perpendicular to river/coast */
  nx: number;
  nz: number;
}

export interface CityLayoutResult {
  centerX: number;
  centerZ: number;
  downtown: CityBuildingInstance[];
  midrise: CityBuildingInstance[];
  suburbs: CityBuildingInstance[];
  beacons: { x: number; z: number; yOffset: number }[];
  highways: HighwaySegment[];
  waterSpline: WaterfrontPoint[];
  waterSplineSecondary: WaterfrontPoint[] | null;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Evaluate the waterfront spline centerline in city-local coordinates (u = along axis, v = lateral).
 */
export function sampleWaterfrontCenterV(wf: WaterfrontSpec, u: number, lateralBias = 0): number {
  if (wf.kind === 'none' || wf.widthM <= 0) return 1e9;
  return (
    wf.offsetM +
    lateralBias +
    Math.sin(u * wf.curveFreq) * wf.curveAmpM +
    Math.cos(u * wf.curveFreq * 0.45 + 0.8) * (wf.curveAmpM * 0.35)
  );
}

function toWaterfrontUV(wf: WaterfrontSpec, lx: number, lz: number): [number, number] {
  const rad = (wf.angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  // Rotate so u runs along the river/coastline axis (0 deg => along Z)
  const u = -lx * s + lz * c;
  const v = lx * c + lz * s;
  return [u, v];
}

/** True when a city-local coordinate falls inside the primary (or secondary dual-river) waterfront */
export function isPointInWaterfront(wf: WaterfrontSpec, lx: number, lz: number, padM = 14): boolean {
  if (wf.kind === 'none' || wf.widthM <= 0) return false;
  const [u, v] = toWaterfrontUV(wf, lx, lz);
  const halfW = wf.widthM * 0.5 + padM;
  if (wf.kind === 'dual_river') {
    const v1 = sampleWaterfrontCenterV(wf, u, -245);
    const v2 = sampleWaterfrontCenterV(wf, u, 245);
    return Math.abs(v - v1) < halfW * 0.72 || Math.abs(v - v2) < halfW * 0.72;
  }
  const centerV = sampleWaterfrontCenterV(wf, u, 0);
  if (wf.kind === 'coast' || wf.kind === 'bay') {
    const sign = wf.offsetM < 0 ? -1 : 1;
    // Exclude only the water strip & offshore side near the waterfront band
    if (sign < 0 && v < centerV + halfW * 0.45 && v > centerV - wf.widthM * 1.45) return true;
    if (sign > 0 && v > centerV - halfW * 0.45 && v < centerV + wf.widthM * 1.45) return true;
    return false;
  }
  return Math.abs(v - centerV) < halfW;
}

/** Generate world-space ribbon centerline points for a waterfront body */
function buildSplinePoints(
  wf: WaterfrontSpec,
  centerX: number,
  centerZ: number,
  lateralBias = 0,
  halfSpan = 1650,
  steps = 36,
): WaterfrontPoint[] {
  const rad = (wf.angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const pts: WaterfrontPoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const u = -halfSpan + (i / steps) * halfSpan * 2;
    const v = sampleWaterfrontCenterV(wf, u, lateralBias);
    const lx = v * c - u * s;
    const lz = v * s + u * c;
    // Tangent wrt u
    const dvdu =
      Math.cos(u * wf.curveFreq) * wf.curveAmpM * wf.curveFreq -
      Math.sin(u * wf.curveFreq * 0.45 + 0.8) * (wf.curveAmpM * 0.35 * wf.curveFreq * 0.45);
    const tlx = dvdu * c - s;
    const tlz = dvdu * s + c;
    const len = Math.hypot(tlx, tlz) || 1;
    // Unit normal perpendicular to river tangent
    pts.push({
      x: centerX + lx,
      z: centerZ + lz,
      nx: -tlz / len,
      nz: tlx / len,
    });
  }
  return pts;
}

function isInsidePark(bp: CityBlueprint, lx: number, lz: number, pad = 20): boolean {
  if (!bp.park) return false;
  return (
    Math.abs(lx - bp.park.relX) < bp.park.widthM * 0.5 + pad &&
    Math.abs(lz - bp.park.relZ) < bp.park.lengthM * 0.5 + pad
  );
}

function isNearLandmark(bp: CityBlueprint, lx: number, lz: number, minDist = 68): boolean {
  for (const lm of bp.landmarks) {
    if (Math.hypot(lx - lm.relX, lz - lm.relZ) < minDist) return true;
  }
  return false;
}

function isInAirportSafetyCorridor(wx: number, wz: number, runwayHalfL: number): boolean {
  // Protect runway, parallel taxiway, apron & terminal east of runway
  if (wx > -420 && wx < 580 && Math.abs(wz) < runwayHalfL + 260) return true;
  // Protect approach/departure fans along ±Z
  if (Math.abs(wx) < 380 && Math.abs(wz) < runwayHalfL + 1150) return true;
  return false;
}

/** Deterministic string hash for city seeds */
export function hashCityName(city: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < city.length; i++) {
    h ^= city.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Generates a realistic, grid/radial/waterfront-aligned urban fabric layout
 * split into Downtown (high-detail skyscrapers), Mid-rise neighborhoods, and Suburban sprawl.
 */
export function generateCityLayout(
  bp: CityBlueprint,
  runwayHalfL: number,
  seedOverride?: number,
): CityLayoutResult {
  const rand = mulberry32(seedOverride ?? hashCityName(bp.city));
  const centerX = bp.offsetFromRunwayKm.x * 1000;
  const centerZ = bp.offsetFromRunwayKm.z * 1000;

  // Map real-world supertall scale cleanly so 500m-800m landmarks tower nicely over 80-220m downtown cores
  const coreMaxH = Math.max(70, Math.min(265, bp.maxBuildingHeightM * 0.68));
  const density = bp.skylineDensity;

  const downtown: CityBuildingInstance[] = [];
  const midrise: CityBuildingInstance[] = [];
  const suburbs: CityBuildingInstance[] = [];
  const beacons: { x: number; z: number; yOffset: number }[] = [];
  const highways: HighwaySegment[] = [];

  const wf = bp.waterfront;
  const waterSpline = wf.kind !== 'none' && wf.widthM > 0
    ? buildSplinePoints(wf, centerX, centerZ, wf.kind === 'dual_river' ? -245 : 0)
    : [];
  const waterSplineSecondary = wf.kind === 'dual_river' && wf.widthM > 0
    ? buildSplinePoints(wf, centerX, centerZ, 245)
    : null;

  // Build arterial highway network aligned to city layoutType
  const arteryAngle =
    bp.layoutType === 'grid_manhattan'
      ? (wf.angleDeg * Math.PI) / 180
      : 0;
  if (bp.layoutType === 'radial_european') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.15;
      highways.push({
        x1: centerX + Math.cos(a) * 140,
        z1: centerZ + Math.sin(a) * 140,
        x2: centerX + Math.cos(a) * 1350,
        z2: centerZ + Math.sin(a) * 1350,
        width: 14,
      });
    }
    // Ring boulevard
    const ringR = 540;
    const segs = 18;
    for (let i = 0; i < segs; i++) {
      const a1 = (i / segs) * Math.PI * 2;
      const a2 = ((i + 1) / segs) * Math.PI * 2;
      highways.push({
        x1: centerX + Math.cos(a1) * ringR,
        z1: centerZ + Math.sin(a1) * ringR,
        x2: centerX + Math.cos(a2) * ringR,
        z2: centerZ + Math.sin(a2) * ringR,
        width: 13,
      });
    }
  } else {
    const c = Math.cos(arteryAngle);
    const s = Math.sin(arteryAngle);
    for (const offset of [-320, 0, 320]) {
      highways.push({
        x1: centerX + offset * c - 1350 * s,
        z1: centerZ + offset * s + 1350 * c,
        x2: centerX + offset * c + 1350 * s,
        z2: centerZ + offset * s - 1350 * c,
        width: offset === 0 ? 18 : 13,
      });
      highways.push({
        x1: centerX - 1350 * c - offset * s,
        z1: centerZ - 1350 * s + offset * c,
        x2: centerX + 1350 * c - offset * s,
        z2: centerZ + 1350 * s + offset * c,
        width: offset === 0 ? 16 : 12,
      });
    }
  }

  const pushIfValid = (
    lx: number,
    lz: number,
    w: number,
    d: number,
    h: number,
    yawRad: number,
    tier: 'downtown' | 'midrise' | 'suburb',
  ) => {
    const wx = centerX + lx;
    const wz = centerZ + lz;
    if (isInAirportSafetyCorridor(wx, wz, runwayHalfL)) return;
    if (isPointInWaterfront(wf, lx, lz, tier === 'downtown' ? 18 : 12)) return;
    if (isInsidePark(bp, lx, lz, 14)) return;
    if (isNearLandmark(bp, lx, lz, tier === 'downtown' ? 68 : 54)) return;

    const paletteIdx = Math.floor(rand() * 5);
    const hasBeacon = tier === 'downtown' && h >= 115;
    const item: CityBuildingInstance = {
      x: wx,
      z: wz,
      width: w,
      depth: d,
      height: h,
      yawRad,
      tier,
      paletteIdx,
      hasBeacon,
    };

    if (tier === 'downtown') {
      downtown.push(item);
      if (hasBeacon) beacons.push({ x: wx, z: wz, yOffset: h });
    } else if (tier === 'midrise') {
      midrise.push(item);
    } else {
      suburbs.push(item);
    }
  };

  if (bp.layoutType === 'radial_european') {
    // Concentric historic rings radiating cleanly outward from central monument square
    const rings = [
      { r: 160, count: 16, tier: 'downtown' as const },
      { r: 290, count: 26, tier: 'downtown' as const },
      { r: 440, count: 38, tier: 'midrise' as const },
      { r: 620, count: 48, tier: 'midrise' as const },
      { r: 840, count: 52, tier: 'suburb' as const },
      { r: 1080, count: 58, tier: 'suburb' as const },
    ];
    for (const ring of rings) {
      for (let i = 0; i < ring.count; i++) {
        if (rand() > 0.72 + density * 0.25) continue;
        const angle = (i / ring.count) * Math.PI * 2 + (rand() - 0.5) * 0.06;
        const r = ring.r + (rand() - 0.5) * 32;
        const lx = Math.cos(angle) * r;
        const lz = Math.sin(angle) * r;
        const isCore = ring.tier === 'downtown';
        const h = isCore
          ? 28 + Math.pow(rand(), 1.35) * coreMaxH * 0.78
          : ring.tier === 'midrise'
            ? 18 + rand() * 32
            : 9 + rand() * 18;
        pushIfValid(lx, lz, 28 + rand() * 24, 24 + rand() * 20, h, -angle + Math.PI * 0.5, ring.tier);
      }
    }
  } else {
    // Road-grid aligned urban avenues (oriented along waterfront or Manhattan spine)
    const gridAngle = (wf.kind !== 'none' ? wf.angleDeg : 8) * (Math.PI / 180);
    const cosG = Math.cos(gridAngle);
    const sinG = Math.sin(gridAngle);
    const spacing = bp.layoutType === 'grid_manhattan' || bp.layoutType === 'dense_highrise_delta' ? 68 : 82;
    const gridHalf = 14;

    for (let gx = -gridHalf; gx <= gridHalf; gx++) {
      for (let gz = -gridHalf; gz <= gridHalf; gz++) {
        const u = gx * spacing + (rand() - 0.5) * 10;
        const v = gz * spacing + (rand() - 0.5) * 10;
        const dist = Math.hypot(u, v);
        if (dist > 1220) continue;

        // Leave clean avenues along central grid spines
        if (Math.abs(gx) % 5 === 0 && gx !== 0 && rand() < 0.35) continue;
        if (Math.abs(gz) % 5 === 0 && gz !== 0 && rand() < 0.35) continue;

        const lx = u * cosG - v * sinG;
        const lz = u * sinG + v * cosG;

        // Determine tier based on radial core falloff & skyline density
        const coreRatio = Math.max(0, 1 - dist / 460);
        const keepProb = dist < 440 ? 0.58 + density * 0.36 : dist < 820 ? 0.48 + density * 0.32 : 0.34 + density * 0.25;
        if (rand() > keepProb) continue;

        if (dist < 420) {
          const h = 34 + Math.pow(rand(), 1.25) * coreMaxH * (0.45 + coreRatio * 0.58);
          const w = 24 + rand() * 24;
          const d = 24 + rand() * 24;
          pushIfValid(lx, lz, w, d, h, -gridAngle, 'downtown');
        } else if (dist < 820) {
          const midBias = 1 - (dist - 420) / 400;
          const h = 18 + Math.pow(rand(), 1.35) * (48 * midBias + 24);
          pushIfValid(lx, lz, 26 + rand() * 28, 22 + rand() * 24, h, -gridAngle, 'midrise');
        } else {
          const h = 8 + rand() * 20;
          pushIfValid(lx, lz, 28 + rand() * 32, 22 + rand() * 28, h, -gridAngle, 'suburb');
        }
      }
    }
  }

  return {
    centerX,
    centerZ,
    downtown,
    midrise,
    suburbs,
    beacons,
    highways,
    waterSpline,
    waterSplineSecondary,
  };
}
