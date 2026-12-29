import * as THREE from 'three';
import type { CityBlueprint } from '../data/cities50';
import {
  generateCityLayout,
  type CityBuildingInstance,
  type WaterfrontPoint,
} from '../sim/cityLayout';
import { RUNWAY_ELEVATION, terrainHeightAt } from '../sim/terrainMath';
import { createCityWindowTextures } from './cityTextures';
import { buildLandmark } from './landmarks';

export interface CityObjects {
  group: THREE.Group;
  updateCity: (elapsedSec: number, nightFactor: number, aircraftX: number, aircraftZ: number) => void;
  dispose: () => void;
}

const LOD_DETAIL_DIST_M = 25000;

function buildWaterRibbon(
  spline: WaterfrontPoint[],
  widthM: number,
  waterY: number,
  waterMat: THREE.Material,
  quayMat: THREE.Material,
): THREE.Group {
  const ribbonGroup = new THREE.Group();
  const n = spline.length;
  if (n < 2) return ribbonGroup;

  const halfW = widthM * 0.5;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const p = spline[i];
    const lx = p.x - p.nx * halfW;
    const lz = p.z - p.nz * halfW;
    const rx = p.x + p.nx * halfW;
    const rz = p.z + p.nz * halfW;

    positions[i * 6] = lx;
    positions[i * 6 + 1] = waterY;
    positions[i * 6 + 2] = lz;

    positions[i * 6 + 3] = rx;
    positions[i * 6 + 4] = waterY;
    positions[i * 6 + 5] = rz;

    uvs[i * 4] = 0;
    uvs[i * 4 + 1] = i * 0.5;
    uvs[i * 4 + 2] = 1;
    uvs[i * 4 + 3] = i * 0.5;

    if (i < n - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, waterMat);
  ribbonGroup.add(mesh);

  // Subtle concrete/stone quay embankments bordering both edges of the river/strait
  for (const side of [-1, 1]) {
    const ePos = new Float32Array(n * 2 * 3);
    const eIdx: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = spline[i];
      const inner = halfW * side;
      const outer = (halfW + 10) * side;
      ePos[i * 6] = p.x + p.nx * inner;
      ePos[i * 6 + 1] = waterY + 0.5;
      ePos[i * 6 + 2] = p.z + p.nz * inner;
      ePos[i * 6 + 3] = p.x + p.nx * outer;
      ePos[i * 6 + 4] = waterY + 1.3;
      ePos[i * 6 + 5] = p.z + p.nz * outer;
      if (i < n - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        if (side > 0) eIdx.push(a, b, c, b, d, c);
        else eIdx.push(a, c, b, b, c, d);
      }
    }
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
    eGeo.setIndex(eIdx);
    eGeo.computeVertexNormals();
    ribbonGroup.add(new THREE.Mesh(eGeo, quayMat));
  }

  return ribbonGroup;
}

function buildInstancedTier(
  items: CityBuildingInstance[],
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  colors: number[],
): THREE.InstancedMesh | null {
  if (items.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  items.forEach((b, idx) => {
    const gy = Math.max(RUNWAY_ELEVATION - 2, terrainHeightAt(b.x, b.z));
    dummy.position.set(b.x, gy + b.height * 0.5 - 2.0, b.z);
    dummy.rotation.set(0, b.yawRad, 0);
    dummy.scale.set(b.width, b.height + 2.0, b.depth);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx, dummy.matrix);

    tmpColor.setHex(colors[b.paletteIdx % colors.length]);
    mesh.setColorAt(idx, tmpColor);
  });

  mesh.computeBoundingSphere();
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/**
 * Builds an accurate, data-driven city skyline with waterfront geometry, arterial highways,
 * green-belt parks, procedural window emissives, flashing beacons, and composite hero landmarks.
 */
export function buildCity(
  bp: CityBlueprint,
  anisotropy: number,
  runwayHalfL: number,
  citySeed?: number,
): CityObjects {
  const group = new THREE.Group();
  const layout = generateCityLayout(bp, runwayHalfL, citySeed);
  const winTex = createCityWindowTextures(bp.architecturalPalette, anisotropy);

  const cityGroundY = Math.max(
    RUNWAY_ELEVATION - 0.8,
    terrainHeightAt(layout.centerX, layout.centerZ),
  );

  // Materials
  const downtownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winTex.albedo,
    emissive: 0xffffff,
    emissiveMap: winTex.emissive,
    emissiveIntensity: 0.08,
    roughness: 0.34,
    metalness: bp.architecturalPalette === 'limestone_terracotta' ? 0.14 : 0.48,
  });

  const midriseMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winTex.albedo,
    emissive: 0xffd28c,
    emissiveMap: winTex.emissive,
    emissiveIntensity: 0.06,
    roughness: 0.56,
    metalness: 0.18,
  });

  const suburbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.05,
  });

  const highwayMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winTex.highwayAlbedo,
    emissive: 0xffffff,
    emissiveMap: winTex.highwayEmissive,
    emissiveIntensity: 0.05,
    roughness: 0.85,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x164a6c,
    emissive: 0x0b2540,
    emissiveIntensity: 0.12,
    roughness: 0.12,
    metalness: 0.72,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  const quayMat = new THREE.MeshStandardMaterial({
    color: 0xa8a298,
    roughness: 0.9,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  // 1. Waterfront Spline Ribbon (Rivers, Bays, Straits)
  const waterfrontGroup = new THREE.Group();
  const riverY = cityGroundY + 0.18;
  if (layout.waterSpline.length >= 2) {
    waterfrontGroup.add(
      buildWaterRibbon(layout.waterSpline, bp.waterfront.widthM, riverY, waterMat, quayMat),
    );
  }
  if (layout.waterSplineSecondary && layout.waterSplineSecondary.length >= 2) {
    waterfrontGroup.add(
      buildWaterRibbon(
        layout.waterSplineSecondary,
        bp.waterfront.widthM * 0.72,
        riverY,
        waterMat,
        quayMat,
      ),
    );
  }
  group.add(waterfrontGroup);

  // 2. Green-belt Park Patch (e.g., Central Park, Hyde Park, Champ de Mars)
  if (bp.park) {
    const px = layout.centerX + bp.park.relX;
    const pz = layout.centerZ + bp.park.relZ;
    const py = Math.max(RUNWAY_ELEVATION - 0.6, terrainHeightAt(px, pz));
    const parkMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(bp.park.widthM, bp.park.lengthM),
      new THREE.MeshStandardMaterial({
        color: 0x3b6e3f,
        roughness: 0.94,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    parkMesh.rotation.x = -Math.PI / 2;
    parkMesh.position.set(px, py + 0.34, pz);
    group.add(parkMesh);
  }

  // 3. Illuminated Arterial Highways
  const detailGroup = new THREE.Group();
  const hwGeo = new THREE.PlaneGeometry(1, 1);
  for (const seg of layout.highways) {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    if (len < 10) continue;
    const mx = (seg.x1 + seg.x2) * 0.5;
    const mz = (seg.z1 + seg.z2) * 0.5;
    const my = Math.max(cityGroundY, terrainHeightAt(mx, mz)) + 0.62;
    const road = new THREE.Mesh(hwGeo, highwayMat);
    road.scale.set(seg.width, len, 1);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = -Math.atan2(dx, dz);
    road.position.set(mx, my, mz);
    detailGroup.add(road);
  }

  // 4. Three-tier InstancedMesh Urban Fabric
  const downtownMesh = buildInstancedTier(layout.downtown, boxGeo, downtownMat, winTex.colors);
  if (downtownMesh) group.add(downtownMesh);

  const midriseMesh = buildInstancedTier(layout.midrise, boxGeo, midriseMat, winTex.colors);
  if (midriseMesh) detailGroup.add(midriseMesh);

  const suburbMesh = buildInstancedTier(layout.suburbs, boxGeo, suburbMat, winTex.colors);
  if (suburbMesh) detailGroup.add(suburbMesh);

  group.add(detailGroup);

  // 5. Aviation Obstacle Beacons on Supertall Towers
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff2222,
    emissiveIntensity: 3.2,
    roughness: 0.2,
  });
  let beaconsMesh: THREE.InstancedMesh | null = null;
  if (layout.beacons.length > 0) {
    const bGeo = new THREE.SphereGeometry(2.1, 6, 6);
    beaconsMesh = new THREE.InstancedMesh(bGeo, beaconMat, layout.beacons.length);
    const dummy = new THREE.Object3D();
    layout.beacons.forEach((b, idx) => {
      const gy = Math.max(RUNWAY_ELEVATION - 2, terrainHeightAt(b.x, b.z));
      dummy.position.set(b.x, gy + b.yOffset + 2.2, b.z);
      dummy.updateMatrix();
      beaconsMesh!.setMatrixAt(idx, dummy.matrix);
    });
    beaconsMesh.computeBoundingSphere();
    detailGroup.add(beaconsMesh);
  }

  // 6. Composite Silhouette-Accurate Hero Landmarks
  const landmarkGroup = new THREE.Group();
  const landmarkBeacons: THREE.Mesh[] = [];
  const landmarkGlowMats: THREE.MeshStandardMaterial[] = [];

  for (const spec of bp.landmarks) {
    const lx = layout.centerX + spec.relX;
    const lz = layout.centerZ + spec.relZ;
    // Allow bridges to sit flush on river height; ground other monuments flush on terrain
    const isBridge = spec.kind === 'bosphorus_bridge' || spec.kind === 'cable_bridge';
    const ly = isBridge ? riverY - 0.15 : Math.max(RUNWAY_ELEVATION - 1.0, terrainHeightAt(lx, lz)) - 0.8;

    const built = buildLandmark(spec);
    built.group.position.set(lx, ly, lz);
    landmarkGroup.add(built.group);
    landmarkBeacons.push(...built.beaconTips);
    landmarkGlowMats.push(...built.glowMats);
  }
  group.add(landmarkGroup);

  const updateCity = (
    elapsedSec: number,
    nightFactor: number,
    aircraftX: number,
    aircraftZ: number,
  ) => {
    // 25 km LOD streaming toggle: hide midrise/suburbs/highways beyond 25 km while keeping skyline silhouette
    const dist = Math.hypot(aircraftX - layout.centerX, aircraftZ - layout.centerZ);
    detailGroup.visible = dist <= LOD_DETAIL_DIST_M;

    // Day-to-night emissive window illumination ramp
    downtownMat.emissiveIntensity = 0.04 + nightFactor * 1.45;
    midriseMat.emissiveIntensity = 0.02 + nightFactor * 1.05;
    highwayMat.emissiveIntensity = 0.03 + nightFactor * 1.65;
    waterMat.emissiveIntensity = 0.08 + nightFactor * 0.45;

    for (const gm of landmarkGlowMats) {
      gm.emissiveIntensity = 0.14 + nightFactor * 1.25;
    }

    // Blinking red aviation obstacle beacons
    const pulse = Math.pow(Math.max(0, Math.sin(elapsedSec * 2.8)), 8);
    beaconMat.emissiveIntensity = 1.1 + pulse * (4.2 + nightFactor * 3.0);
    for (let i = 0; i < landmarkBeacons.length; i++) {
      const m = landmarkBeacons[i].material as THREE.MeshStandardMaterial;
      const p = Math.pow(Math.max(0, Math.sin(elapsedSec * 2.6 + i * 1.3)), 8);
      m.emissiveIntensity = 1.2 + p * (4.6 + nightFactor * 3.2);
    }
  };

  const dispose = () => {
    const seenGeo = new Set<THREE.BufferGeometry>();
    const seenMat = new Set<THREE.Material>();
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.geometry && !seenGeo.has(m.geometry)) {
          seenGeo.add(m.geometry);
          m.geometry.dispose();
        }
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mm of mats) {
          if (mm && !seenMat.has(mm)) {
            seenMat.add(mm);
            mm.dispose();
          }
        }
      }
    });
    winTex.dispose();
  };

  return { group, updateCity, dispose };
}
