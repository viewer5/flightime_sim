import * as THREE from 'three';
import type { CityLandmarkSpec } from '../data/cities50';

export interface LandmarkBuildResult {
  group: THREE.Group;
  beaconTips: THREE.Mesh[];
  glowMats: THREE.MeshStandardMaterial[];
}

function makeMat(
  color: number,
  roughness: number,
  metalness: number,
  emissive = 0x000000,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

function addBeaconTip(
  g: THREE.Group,
  x: number,
  y: number,
  z: number,
  beaconTips: THREE.Mesh[],
  radius = 1.6,
) {
  const mat = makeMat(0xff2222, 0.2, 0.0, 0xff2222, 3.0);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 8), mat);
  orb.position.set(x, y, z);
  g.add(orb);
  beaconTips.push(orb);
}

/**
 * Builds a crisp, silhouette-accurate composite Three.js hero landmark
 * grounded cleanly at y = 0 (bottom-center pivot).
 * Real-world heights are scaled proportionally to match the sim skyline compression.
 */
export function buildLandmark(spec: CityLandmarkSpec): LandmarkBuildResult {
  const g = new THREE.Group();
  const beaconTips: THREE.Mesh[] = [];
  const glowMats: THREE.MeshStandardMaterial[] = [];

  // Compress real-world heights gracefully so 300-828m icons read crisply against 80-250m skylines
  const H = Math.max(42, Math.min(440, spec.heightM * 0.56));
  const addGlow = (m: THREE.MeshStandardMaterial) => {
    glowMats.push(m);
    return m;
  };

  switch (spec.kind) {
    case 'eiffel_tower': {
      const iron = addGlow(makeMat(0x6e5948, 0.55, 0.72, 0xffaa44, 0.14));
      const deckMat = makeMat(0x524234, 0.6, 0.68);
      // 4 sweeping tapered lattice legs
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(sx * H * 0.22, 0, sz * H * 0.22),
            new THREE.Vector3(sx * H * 0.14, H * 0.22, sz * H * 0.14),
            new THREE.Vector3(sx * H * 0.068, H * 0.52, sz * H * 0.068),
            new THREE.Vector3(sx * H * 0.025, H * 0.85, sz * H * 0.025),
          ]);
          g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, H * 0.022, 6, false), iron));
        }
      }
      // 1st & 2nd observation decks + arches
      const d1 = new THREE.Mesh(new THREE.BoxGeometry(H * 0.28, H * 0.032, H * 0.28), deckMat);
      d1.position.y = H * 0.21;
      g.add(d1);
      const d2 = new THREE.Mesh(new THREE.BoxGeometry(H * 0.17, H * 0.028, H * 0.17), deckMat);
      d2.position.y = H * 0.43;
      g.add(d2);
      const d3 = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.042, H * 0.048, H * 0.05, 8), deckMat);
      d3.position.y = H * 0.84;
      g.add(d3);
      // Central tapered core & needle spire
      const core = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.016, H * 0.038, H * 0.42, 4), iron);
      core.rotation.y = Math.PI / 4;
      core.position.y = H * 0.64;
      g.add(core);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, H * 0.012, H * 0.16, 8), iron);
      spire.position.y = H * 0.92;
      g.add(spire);
      addBeaconTip(g, 0, H, 0, beaconTips, 2.0);
      break;
    }

    case 'arc_triomphe': {
      const stone = addGlow(makeMat(0xdcd1bc, 0.82, 0.05, 0xffd194, 0.12));
      const dark = makeMat(0x8e8474, 0.9, 0.05);
      const legL = new THREE.Mesh(new THREE.BoxGeometry(H * 0.34, H * 0.85, H * 0.46), stone);
      legL.position.set(-H * 0.34, H * 0.425, 0);
      const legR = legL.clone();
      legR.position.x = H * 0.34;
      const top = new THREE.Mesh(new THREE.BoxGeometry(H * 1.05, H * 0.34, H * 0.48), stone);
      top.position.y = H * 0.83;
      const frieze = new THREE.Mesh(new THREE.BoxGeometry(H * 1.1, H * 0.08, H * 0.52), dark);
      frieze.position.y = H * 0.98;
      g.add(legL, legR, top, frieze);
      break;
    }

    case 'one_wtc': {
      const glass = addGlow(makeMat(0x6ea6d4, 0.18, 0.82, 0x8cc8f2, 0.18));
      const podium = makeMat(0x9fb2c2, 0.4, 0.5);
      const steel = makeMat(0xdde6f0, 0.32, 0.85);
      const base = new THREE.Mesh(new THREE.BoxGeometry(H * 0.19, H * 0.17, H * 0.19), podium);
      base.position.y = H * 0.085;
      g.add(base);
      // Iconic chamfered antiprism glass shaft
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.068, H * 0.095, H * 0.62, 8), glass);
      shaft.position.y = H * 0.48;
      g.add(shaft);
      // Parapet ring + needle spire
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.062, H * 0.066, H * 0.025, 16), steel);
      ring.position.y = H * 0.79;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, H * 0.012, H * 0.21, 8), steel);
      spire.position.y = H * 0.9;
      g.add(ring, spire);
      addBeaconTip(g, 0, H, 0, beaconTips, 2.1);
      break;
    }

    case 'empire_state': {
      const stone = addGlow(makeMat(0xcac3b6, 0.72, 0.12, 0xffd28c, 0.14));
      const crown = addGlow(makeMat(0xe8eef2, 0.32, 0.75, 0xffe4b8, 0.42));
      const tiers = [
        [0.21, 0.16, 0.08, 0.16],
        [0.15, 0.12, 0.25, 0.34],
        [0.11, 0.09, 0.52, 0.24],
        [0.075, 0.065, 0.70, 0.12],
        [0.048, 0.048, 0.79, 0.07],
      ];
      for (const [w, d, yc, th] of tiers) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(H * w, H * th, H * d), stone);
        m.position.y = H * yc;
        g.add(m);
      }
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.012, H * 0.032, H * 0.13, 12), crown);
      mast.position.y = H * 0.89;
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, H * 0.08, 8), crown);
      antenna.position.y = H * 0.97;
      g.add(mast, antenna);
      addBeaconTip(g, 0, H, 0, beaconTips, 2.0);
      break;
    }

    case 'chrysler': {
      const stone = addGlow(makeMat(0xd4cdc0, 0.65, 0.2, 0xffe3b0, 0.12));
      const steel = addGlow(makeMat(0xe6edf2, 0.18, 0.92, 0xfff0cc, 0.28));
      const base = new THREE.Mesh(new THREE.BoxGeometry(H * 0.22, H * 0.28, H * 0.18), stone);
      base.position.y = H * 0.14;
      const mid = new THREE.Mesh(new THREE.BoxGeometry(H * 0.14, H * 0.42, H * 0.14), stone);
      mid.position.y = H * 0.49;
      g.add(base, mid);
      // Terraced Art Deco sunburst arches
      for (let i = 0; i < 4; i++) {
        const r = H * (0.078 - i * 0.014);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), steel);
        dome.position.y = H * (0.69 + i * 0.038);
        g.add(dome);
      }
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, H * 0.012, H * 0.18, 8), steel);
      spire.position.y = H * 0.91;
      g.add(spire);
      addBeaconTip(g, 0, H, 0, beaconTips, 1.8);
      break;
    }

    case 'statue_of_liberty': {
      const islandMat = makeMat(0x5f745c, 0.9, 0.04);
      const stone = makeMat(0xc9c0b0, 0.85, 0.05);
      const patina = addGlow(makeMat(0x5ca38f, 0.55, 0.35, 0x6ee7b7, 0.08));
      const flame = addGlow(makeMat(0xffd060, 0.2, 0.0, 0xffaa33, 2.2));
      const island = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.48, H * 0.54, H * 0.1, 8), islandMat);
      island.position.y = H * 0.05;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(H * 0.24, H * 0.36, H * 0.24), stone);
      plinth.position.y = H * 0.28;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.055, H * 0.09, H * 0.36, 8), patina);
      body.position.y = H * 0.64;
      const head = new THREE.Mesh(new THREE.SphereGeometry(H * 0.04, 10, 10), patina);
      head.position.y = H * 0.84;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.015, H * 0.022, H * 0.22, 6), patina);
      arm.position.set(H * 0.06, H * 0.85, 0);
      arm.rotation.z = -0.25;
      const torch = new THREE.Mesh(new THREE.ConeGeometry(H * 0.028, H * 0.075, 8), flame);
      torch.position.set(H * 0.095, H * 0.97, 0);
      g.add(island, plinth, body, head, arm, torch);
      break;
    }

    case 'shanghai_tower': {
      const glass = addGlow(makeMat(0x78b0dc, 0.16, 0.84, 0x6ec5ff, 0.18));
      const segs = 9;
      for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1);
        const r = H * (0.098 - t * 0.042);
        const sh = (H * 0.96) / segs + 1.5;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, sh, 6), glass);
        m.position.y = (i + 0.5) * (H * 0.96 / segs);
        m.rotation.y = t * (Math.PI * 0.65);
        g.add(m);
      }
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.046, H * 0.056, H * 0.06, 12), makeMat(0xe2eef8, 0.3, 0.8));
      crown.position.y = H * 0.97;
      g.add(crown);
      addBeaconTip(g, 0, H, 0, beaconTips, 2.2);
      break;
    }

    case 'oriental_pearl': {
      const shaftMat = makeMat(0xdce6f2, 0.38, 0.62);
      const pearlMat = addGlow(makeMat(0xec4899, 0.24, 0.45, 0xf43f5e, 0.42));
      const cyanGlow = addGlow(makeMat(0x38bdf8, 0.25, 0.45, 0x22d3ee, 0.4));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.015, H * 0.024, H * 0.28, 8), shaftMat);
        leg.position.set(Math.cos(a) * H * 0.08, H * 0.11, Math.sin(a) * H * 0.08);
        leg.rotation.z = Math.cos(a) * 0.38;
        leg.rotation.x = -Math.sin(a) * 0.38;
        g.add(leg);
      }
      const core = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.022, H * 0.032, H * 0.72, 10), shaftMat);
      core.position.y = H * 0.38;
      const orbLo = new THREE.Mesh(new THREE.SphereGeometry(H * 0.088, 16, 14), pearlMat);
      orbLo.position.y = H * 0.26;
      const orbHi = new THREE.Mesh(new THREE.SphereGeometry(H * 0.068, 16, 14), cyanGlow);
      orbHi.position.y = H * 0.56;
      const orbTop = new THREE.Mesh(new THREE.SphereGeometry(H * 0.032, 12, 12), pearlMat);
      orbTop.position.y = H * 0.76;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, H * 0.012, H * 0.24, 8), shaftMat);
      spire.position.y = H * 0.88;
      g.add(core, orbLo, orbHi, orbTop, spire);
      addBeaconTip(g, 0, H, 0, beaconTips, 2.0);
      break;
    }

    case 'jin_mao': {
      const steel = addGlow(makeMat(0xa8bdd0, 0.32, 0.78, 0xc8e4ff, 0.15));
      for (let i = 0; i < 8; i++) {
        const s = 1 - i * 0.095;
        const sh = H * 0.11;
        const m = new THREE.Mesh(new THREE.BoxGeometry(H * 0.14 * s, sh, H * 0.14 * s), steel);
        m.position.y = i * H * 0.1 + sh * 0.5;
        g.add(m);
      }
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, H * 0.014, H * 0.18, 8), steel);
      spire.position.y = H * 0.91;
      g.add(spire);
      addBeaconTip(g, 0, H, 0, beaconTips, 2.0);
      break;
    }

    case 'tokyo_skytree': {
      const white = addGlow(makeMat(0xedf2f7, 0.35, 0.55, 0x99d6ff, 0.22));
      const blueRing = addGlow(makeMat(0x38bdf8, 0.2, 0.5, 0x38bdf8, 0.6));
      const base = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.06, H * 0.12, H * 0.32, 3), white);
      base.position.y = H * 0.16;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.025, H * 0.058, H * 0.44, 12), white);
      shaft.position.y = H * 0.52;
      const deck1 = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.056, H * 0.052, H * 0.036, 16), blueRing);
      deck1.position.y = H * 0.55;
      const deck2 = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.038, H * 0.036, H * 0.028, 16), blueRing);
      deck2.position.y = H * 0.7;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, H * 0.015, H * 0.28, 8), white);
      spire.position.y = H * 0.86;
      g.add(base, shaft, deck1, deck2, spire);
      addBeaconTip(g, 0, H, 0, beaconTips, 2.2);
      break;
    }

    case 'tokyo_tower': {
      const orange = addGlow(makeMat(0xf05023, 0.45, 0.5, 0xff7733, 0.26));
      const white = makeMat(0xf5f5f5, 0.45, 0.5);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(sx * H * 0.2, 0, sz * H * 0.2),
            new THREE.Vector3(sx * H * 0.11, H * 0.3, sz * H * 0.11),
            new THREE.Vector3(sx * H * 0.04, H * 0.65, sz * H * 0.04),
            new THREE.Vector3(0, H * 0.85, 0),
          ]);
          g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, H * 0.018, 6, false), orange));
        }
      }
      const d1 = new THREE.Mesh(new THREE.BoxGeometry(H * 0.18, H * 0.04, H * 0.18), white);
      d1.position.y = H * 0.42;
      const d2 = new THREE.Mesh(new THREE.BoxGeometry(H * 0.09, H * 0.032, H * 0.09), white);
      d2.position.y = H * 0.68;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, H * 0.012, H * 0.22, 8), orange);
      spire.position.y = H * 0.89;
      g.add(d1, d2, spire);
      addBeaconTip(g, 0, H, 0, beaconTips, 2.0);
      break;
    }

    case 'london_shard': {
      const glass = addGlow(makeMat(0x9bc4e2, 0.14, 0.86, 0xbfe2ff, 0.2));
      const core = new THREE.Mesh(new THREE.ConeGeometry(H * 0.14, H, 4), glass);
      core.rotation.y = Math.PI / 4;
      core.position.y = H * 0.5;
      g.add(core);
      // Offset faceted glass fins forming jagged open tip
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(H * 0.025, H * (0.72 + (i % 2) * 0.14), H * 0.09), glass);
        fin.position.set(Math.cos(a) * H * 0.055, H * 0.36, Math.sin(a) * H * 0.055);
        fin.rotation.y = -a;
        fin.rotation.z = 0.09;
        g.add(fin);
      }
      addBeaconTip(g, 0, H, 0, beaconTips, 1.8);
      break;
    }

    case 'london_gherkin': {
      const glass = addGlow(makeMat(0x4b6e82, 0.16, 0.84, 0x8fd1ff, 0.16));
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const r = H * (0.11 + Math.sin(t * Math.PI * 0.92) * 0.09 - Math.pow(t, 2.2) * 0.14);
        pts.push(new THREE.Vector2(Math.max(0.5, r), t * H));
      }
      const lathe = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), glass);
      g.add(lathe);
      addBeaconTip(g, 0, H, 0, beaconTips, 1.6);
      break;
    }

    case 'big_ben': {
      const stone = addGlow(makeMat(0xcbb896, 0.82, 0.08, 0xffd185, 0.14));
      const roof = makeMat(0x3a4a50, 0.65, 0.45);
      const clock = addGlow(makeMat(0xfff4d4, 0.2, 0.0, 0xffd888, 1.15));
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(H * 0.18, H * 0.62, H * 0.18), stone);
      shaft.position.y = H * 0.31;
      const belfry = new THREE.Mesh(new THREE.BoxGeometry(H * 0.21, H * 0.16, H * 0.21), stone);
      belfry.position.y = H * 0.66;
      for (let i = 0; i < 4; i++) {
        const face = new THREE.Mesh(new THREE.CircleGeometry(H * 0.055, 16), clock);
        const a = (i * Math.PI) / 2;
        face.position.set(Math.sin(a) * H * 0.108, H * 0.66, Math.cos(a) * H * 0.108);
        face.rotation.y = a;
        g.add(face);
      }
      const spire = new THREE.Mesh(new THREE.ConeGeometry(H * 0.14, H * 0.28, 4), roof);
      spire.rotation.y = Math.PI / 4;
      spire.position.y = H * 0.88;
      g.add(shaft, belfry, spire);
      break;
    }

    case 'burj_khalifa': {
      const metal = addGlow(makeMat(0xd4dde6, 0.18, 0.88, 0xfff0cc, 0.22));
      // Y-shaped spiraling setback tiers rising cleanly to a needle spire
      const tiers = 7;
      for (let t = 0; t < tiers; t++) {
        const frac = t / tiers;
        const th = H * 0.125;
        const tierY = t * H * 0.115 + th * 0.5;
        const r = H * (0.095 * Math.pow(0.76, t));
        // Central core lobe
        const core = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.68, r * 0.78, th, 8), metal);
        core.position.y = tierY;
        g.add(core);
        // 3 radial Y-wings stepping down spirally
        for (let w = 0; w < 3; w++) {
          const a = (w * Math.PI * 2) / 3 + (t % 3) * 0.08;
          const wingLen = r * (2.35 - frac * 0.6);
          const wing = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.5, th * (1 - w * 0.08), 8), metal);
          wing.position.set(Math.cos(a) * wingLen * 0.45, tierY - w * 1.5, Math.sin(a) * wingLen * 0.45);
          g.add(wing);
        }
      }
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.4, H * 0.014, H * 0.22, 8), metal);
      needle.position.y = H * 0.9;
      g.add(needle);
      addBeaconTip(g, 0, H * 1.01, 0, beaconTips, 2.5);
      break;
    }

    case 'christ_redeemer': {
      const rock = makeMat(0x52644e, 0.95, 0.02);
      const stone = addGlow(makeMat(0xf4f4f0, 0.62, 0.08, 0xfff6e0, 0.32));
      const peak = new THREE.Mesh(new THREE.ConeGeometry(H * 0.62, H * 0.72, 10), rock);
      peak.position.y = H * 0.36;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(H * 0.14, H * 0.08, H * 0.14), stone);
      plinth.position.y = H * 0.72;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.032, H * 0.044, H * 0.24, 8), stone);
      body.position.y = H * 0.87;
      const arms = new THREE.Mesh(new THREE.BoxGeometry(H * 0.24, H * 0.032, H * 0.026), stone);
      arms.position.y = H * 0.93;
      const head = new THREE.Mesh(new THREE.SphereGeometry(H * 0.028, 8, 8), stone);
      head.position.y = H * 1.0;
      g.add(peak, plinth, body, arms, head);
      break;
    }

    case 'sugarloaf': {
      const rock = makeMat(0x69706a, 0.94, 0.04);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(H * 0.62, 16, 12), rock);
      dome.scale.set(1.15, 1.48, 0.92);
      dome.position.y = H * 0.12;
      const sister = new THREE.Mesh(new THREE.SphereGeometry(H * 0.42, 12, 10), rock);
      sister.scale.set(1.1, 1.2, 0.95);
      sister.position.set(-H * 0.65, H * 0.08, H * 0.18);
      g.add(dome, sister);
      break;
    }

    case 'giza_pyramids': {
      const sand = makeMat(0xdcb984, 0.92, 0.04);
      const cap = makeMat(0xf0dec0, 0.76, 0.06);
      const defs: [number, number, number][] = [
        [0, 0, H],
        [H * 1.45, -H * 0.95, H * 0.92],
        [-H * 1.15, H * 0.85, H * 0.48],
      ];
      for (const [px, pz, ph] of defs) {
        const pyr = new THREE.Mesh(new THREE.ConeGeometry(ph * 0.86, ph, 4), sand);
        pyr.rotation.y = Math.PI / 4;
        pyr.position.set(px, ph * 0.5 - 2, pz);
        g.add(pyr);
        if (ph > H * 0.8) {
          const topCap = new THREE.Mesh(new THREE.ConeGeometry(ph * 0.22, ph * 0.26, 4), cap);
          topCap.rotation.y = Math.PI / 4;
          topCap.position.set(px, ph * 0.87 - 2, pz);
          g.add(topCap);
        }
      }
      break;
    }

    case 'petronas_twins': {
      const steel = addGlow(makeMat(0xd2dde8, 0.24, 0.86, 0xd8f0ff, 0.2));
      for (const sx of [-1, 1]) {
        const tx = sx * H * 0.13;
        for (let i = 0; i < 6; i++) {
          const r = H * (0.068 - i * 0.008);
          const sh = H * 0.15;
          const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r, sh, 8), steel);
          m.position.set(tx, i * H * 0.135 + sh * 0.5, 0);
          g.add(m);
        }
        const pin = new THREE.Mesh(new THREE.ConeGeometry(H * 0.022, H * 0.2, 8), steel);
        pin.position.set(tx, H * 0.9, 0);
        g.add(pin);
        addBeaconTip(g, tx, H, 0, beaconTips, 1.8);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(H * 0.26, H * 0.032, H * 0.042), steel);
      bridge.position.y = H * 0.42;
      g.add(bridge);
      break;
    }

    case 'taipei_101': {
      const jade = addGlow(makeMat(0x528f8e, 0.22, 0.72, 0x6ee7d4, 0.2));
      const base = new THREE.Mesh(new THREE.BoxGeometry(H * 0.16, H * 0.22, H * 0.16), jade);
      base.position.y = H * 0.11;
      g.add(base);
      // 8 iconic inverted trapezoid pagoda modules
      for (let i = 0; i < 8; i++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(H * 0.072, H * 0.056, H * 0.075, 4),
          jade,
        );
        seg.rotation.y = Math.PI / 4;
        seg.position.y = H * (0.24 + i * 0.078);
        g.add(seg);
      }
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, H * 0.015, H * 0.16, 8), makeMat(0xe5edf2, 0.3, 0.85));
      spire.position.y = H * 0.92;
      g.add(spire);
      addBeaconTip(g, 0, H, 0, beaconTips, 2.0);
      break;
    }

    case 'galata_tower': {
      const stone = addGlow(makeMat(0xc4b59c, 0.86, 0.06, 0xffd088, 0.14));
      const roof = makeMat(0x474f59, 0.72, 0.32);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.16, H * 0.19, H * 0.68, 16), stone);
      body.position.y = H * 0.34;
      const gallery = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.2, H * 0.18, H * 0.08, 16), stone);
      gallery.position.y = H * 0.69;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(H * 0.185, H * 0.28, 16), roof);
      cap.position.y = H * 0.86;
      g.add(body, gallery, cap);
      break;
    }

    case 'bosphorus_bridge':
    case 'cable_bridge': {
      const len = Math.max(280, H * 3.8);
      const deckY = H * 0.34;
      const steel = makeMat(0xd6dee6, 0.42, 0.7);
      const deckMat = makeMat(0x3a4048, 0.8, 0.2);
      const glow = addGlow(makeMat(0xffd080, 0.2, 0.0, 0xffb24c, 1.4));
      const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 4.5, 22), deckMat);
      deck.position.y = deckY;
      g.add(deck);
      for (const tx of [-len * 0.26, len * 0.26]) {
        for (const tz of [-9, 9]) {
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(8, H, 7), steel);
          pylon.position.set(tx, H * 0.5, tz);
          g.add(pylon);
        }
        const cross = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 22), steel);
        cross.position.set(tx, H * 0.84, 0);
        g.add(cross);
        const lamps = new THREE.Mesh(new THREE.BoxGeometry(len * 0.9, 1.4, 1.4), glow);
        lamps.position.set(0, deckY + 4, 11);
        g.add(lamps);
        addBeaconTip(g, tx, H, 0, beaconTips, 1.8);
      }
      for (const tz of [-9, 9]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-len * 0.48, deckY + 2, tz),
          new THREE.Vector3(-len * 0.26, H * 0.94, tz),
          new THREE.Vector3(0, deckY + 12, tz),
          new THREE.Vector3(len * 0.26, H * 0.94, tz),
          new THREE.Vector3(len * 0.48, deckY + 2, tz),
        ]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 1.2, 6, false), steel));
      }
      break;
    }

    case 'willis_tower': {
      const dark = addGlow(makeMat(0x28323e, 0.22, 0.78, 0xffe4ad, 0.14));
      const white = makeMat(0xf0f4f8, 0.3, 0.4);
      // 3x3 bundled tubes rising to staggered heights
      const heights = [
        [0.48, 0.74, 0.62],
        [0.84, 0.84, 0.68],
        [0.48, 0.68, 0.52],
      ];
      const cell = H * 0.068;
      for (let ix = 0; ix < 3; ix++) {
        for (let iz = 0; iz < 3; iz++) {
          const th = H * heights[ix][iz];
          const tube = new THREE.Mesh(new THREE.BoxGeometry(cell, th, cell), dark);
          tube.position.set((ix - 1) * cell, th * 0.5, (iz - 1) * cell);
          g.add(tube);
        }
      }
      for (const ax of [-cell * 0.5, cell * 0.5]) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.1, H * 0.2, 8), white);
        ant.position.set(ax, H * 0.92, 0);
        g.add(ant);
        addBeaconTip(g, ax, H * 1.02, 0, beaconTips, 1.8);
      }
      break;
    }

    case 'john_hancock': {
      const dark = addGlow(makeMat(0x252e38, 0.24, 0.75, 0xffe0a6, 0.14));
      const white = makeMat(0xf0f4f8, 0.3, 0.4);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.072, H * 0.118, H * 0.78, 4), dark);
      body.rotation.y = Math.PI / 4;
      body.position.y = H * 0.39;
      g.add(body);
      for (const ax of [-H * 0.04, H * 0.04]) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.9, H * 0.24, 8), white);
        ant.position.set(ax, H * 0.89, 0);
        g.add(ant);
        addBeaconTip(g, ax, H * 1.01, 0, beaconTips, 1.7);
      }
      break;
    }

    case 'marina_bay_sands': {
      const glass = addGlow(makeMat(0x88b4cc, 0.2, 0.75, 0xffe4b8, 0.22));
      const deckMat = makeMat(0xe5edf2, 0.4, 0.55);
      for (const ox of [-H * 0.34, 0, H * 0.34]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(H * 0.16, H * 0.82, H * 0.22), glass);
        leg.position.set(ox, H * 0.41, 0);
        leg.rotation.z = ox * 0.0005;
        g.add(leg);
      }
      // Iconic boat-shaped cantilevered SkyPark deck spanning across all 3 towers
      const deck = new THREE.Mesh(new THREE.BoxGeometry(H * 1.18, H * 0.08, H * 0.28), deckMat);
      deck.position.set(H * 0.08, H * 0.86, 0);
      g.add(deck);
      addBeaconTip(g, -H * 0.34, H * 0.92, 0, beaconTips, 1.6);
      addBeaconTip(g, H * 0.44, H * 0.92, 0, beaconTips, 1.6);
      break;
    }

    case 'canton_tower':
    case 'hyperboloid_tower': {
      const lattice = addGlow(makeMat(0xc8d8ea, 0.3, 0.65, 0xf43f5e, 0.34));
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const r = H * (0.042 + Math.pow(t - 0.58, 2) * 0.22);
        pts.push(new THREE.Vector2(r, t * H * 0.78));
      }
      const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), lattice);
      g.add(body);
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.068, H * 0.06, H * 0.045, 16), lattice);
      deck.position.y = H * 0.76;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, H * 0.015, H * 0.26, 8), lattice);
      spire.position.y = H * 0.9;
      g.add(deck, spire);
      addBeaconTip(g, 0, H * 1.02, 0, beaconTips, 2.0);
      break;
    }

    case 'lotte_world_tower':
    case 'ping_an': {
      const glass = addGlow(makeMat(0xa8cbe6, 0.14, 0.88, 0x99d6ff, 0.2));
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.032, H * 0.095, H * 0.92, 8), glass);
      cone.position.y = H * 0.46;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.5, H * 0.03, H * 0.12, 8), glass);
      crown.position.y = H * 0.96;
      g.add(cone, crown);
      addBeaconTip(g, 0, H * 1.02, 0, beaconTips, 2.2);
      break;
    }

    case 'cctv_hq': {
      const steel = addGlow(makeMat(0x64788c, 0.25, 0.75, 0x8cc8f2, 0.16));
      const legL = new THREE.Mesh(new THREE.BoxGeometry(H * 0.16, H * 0.88, H * 0.14), steel);
      legL.position.set(-H * 0.18, H * 0.42, 0);
      legL.rotation.z = -0.14;
      const legR = new THREE.Mesh(new THREE.BoxGeometry(H * 0.16, H * 0.88, H * 0.14), steel);
      legR.position.set(H * 0.18, H * 0.42, 0);
      legR.rotation.z = 0.14;
      const top = new THREE.Mesh(new THREE.BoxGeometry(H * 0.56, H * 0.18, H * 0.16), steel);
      top.position.set(0, H * 0.82, 0);
      g.add(legL, legR, top);
      break;
    }

    case 'citic_zun': {
      const glass = addGlow(makeMat(0x7ca2c4, 0.18, 0.84, 0xffe4ad, 0.16));
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        // Flared bottom & flared top ceremonial zun vessel silhouette
        const r = H * (0.068 + Math.pow((t - 0.52) * 1.45, 2) * 0.055);
        pts.push(new THREE.Vector2(r, t * H));
      }
      g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 12), glass));
      addBeaconTip(g, 0, H, 0, beaconTips, 2.0);
      break;
    }

    case 'osaka_castle':
    case 'pagoda_tower': {
      const stone = makeMat(0xcac3b6, 0.88, 0.04);
      const wall = addGlow(makeMat(0xf0ece4, 0.78, 0.04, 0xffd288, 0.14));
      const tile = makeMat(0x3a6b5e, 0.58, 0.25);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.34, H * 0.42, H * 0.24, 4), stone);
      base.rotation.y = Math.PI / 4;
      base.position.y = H * 0.12;
      g.add(base);
      for (let i = 0; i < 4; i++) {
        const s = 1 - i * 0.18;
        const w = new THREE.Mesh(new THREE.BoxGeometry(H * 0.44 * s, H * 0.14, H * 0.44 * s), wall);
        w.position.y = H * (0.28 + i * 0.15);
        const rf = new THREE.Mesh(new THREE.ConeGeometry(H * 0.4 * s, H * 0.08, 4), tile);
        rf.rotation.y = Math.PI / 4;
        rf.position.y = H * (0.37 + i * 0.15);
        g.add(w, rf);
      }
      break;
    }

    case 'india_gate':
    case 'azadi_tower': {
      const stone = addGlow(makeMat(0xd6b48c, 0.82, 0.04, 0xffd194, 0.2));
      const legL = new THREE.Mesh(new THREE.BoxGeometry(H * 0.28, H * 0.74, H * 0.38), stone);
      legL.position.set(-H * 0.3, H * 0.37, 0);
      const legR = legL.clone();
      legR.position.x = H * 0.3;
      const top = new THREE.Mesh(new THREE.BoxGeometry(H * 0.94, H * 0.28, H * 0.42), stone);
      top.position.y = H * 0.84;
      g.add(legL, legR, top);
      break;
    }

    case 'domed_citadel': {
      const marble = addGlow(makeMat(0xeae2d2, 0.72, 0.06, 0xffe0a8, 0.15));
      const body = new THREE.Mesh(new THREE.BoxGeometry(H * 0.9, H * 0.48, H * 0.7), marble);
      body.position.y = H * 0.24;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(H * 0.28, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), marble);
      dome.position.y = H * 0.48;
      g.add(body, dome);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const min = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.032, H * 0.042, H * 0.82, 8), marble);
          min.position.set(sx * H * 0.42, H * 0.41, sz * H * 0.32);
          g.add(min);
        }
      }
      break;
    }

    case 'transamerica_pyramid': {
      const stone = addGlow(makeMat(0xe2e4e6, 0.42, 0.25, 0xfff0cc, 0.16));
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(H * 0.16, H * 0.96, 4), stone);
      pyr.rotation.y = Math.PI / 4;
      pyr.position.y = H * 0.48;
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(H * 0.045, H * 0.65, H * 0.08), stone);
      wingL.position.set(-H * 0.068, H * 0.38, 0);
      const wingR = wingL.clone();
      wingR.position.x = H * 0.068;
      g.add(pyr, wingL, wingR);
      addBeaconTip(g, 0, H, 0, beaconTips, 1.8);
      break;
    }

    case 'bank_of_china_hk': {
      const glass = addGlow(makeMat(0x88b8d6, 0.14, 0.86, 0xbae6fd, 0.22));
      const tri1 = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.068, H * 0.092, H * 0.78, 3), glass);
      tri1.position.y = H * 0.39;
      const tri2 = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.042, H * 0.068, H * 0.22, 3), glass);
      tri2.position.y = H * 0.82;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.0, H * 0.2, 6), makeMat(0xffffff, 0.3, 0.8));
      mast.position.y = H * 0.94;
      g.add(tri1, tri2, mast);
      addBeaconTip(g, 0, H * 1.04, 0, beaconTips, 1.8);
      break;
    }

    case 'mahanakhon': {
      const glass = addGlow(makeMat(0x456078, 0.2, 0.8, 0x8fd6ff, 0.22));
      const body = new THREE.Mesh(new THREE.BoxGeometry(H * 0.16, H * 0.96, H * 0.16), glass);
      body.position.y = H * 0.48;
      g.add(body);
      // Iconic carved spiral pixel setbacks along exterior
      for (let i = 0; i < 6; i++) {
        const cut = new THREE.Mesh(new THREE.BoxGeometry(H * 0.075, H * 0.08, H * 0.075), makeMat(0xf59e0b, 0.25, 0.4, 0xf59e0b, 0.4));
        const a = i * 1.1;
        cut.position.set(Math.cos(a) * H * 0.07, H * (0.2 + i * 0.13), Math.sin(a) * H * 0.07);
        g.add(cut);
      }
      addBeaconTip(g, 0, H, 0, beaconTips, 1.8);
      break;
    }

    case 'ostankino_tower':
    case 'milad_tower':
    case 'n_seoul_tower': {
      const white = addGlow(makeMat(0xdfe7f0, 0.38, 0.52, 0xffe4ad, 0.2));
      const base = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.04, H * 0.12, H * 0.24, 12), white);
      base.position.y = H * 0.12;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.018, H * 0.04, H * 0.56, 12), white);
      shaft.position.y = H * 0.48;
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.078, H * 0.062, H * 0.065, 16), white);
      pod.position.y = H * 0.68;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, H * 0.014, H * 0.26, 8), white);
      spire.position.y = H * 0.88;
      g.add(base, shaft, pod, spire);
      addBeaconTip(g, 0, H * 1.01, 0, beaconTips, 2.0);
      break;
    }

    case 'landmark_81':
    case 'abeno_harukas':
    case 'moscow_spire':
    case 'us_bank_tower':
    case 'stepped_supertall':
    default: {
      const glass = addGlow(makeMat(0x7ca2c4, 0.2, 0.82, 0xd8eeff, 0.18));
      const accent = makeMat(0xcfdce8, 0.34, 0.72);
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(H * 0.18, H * 0.38, H * 0.18), glass);
      t1.position.y = H * 0.19;
      const t2 = new THREE.Mesh(new THREE.BoxGeometry(H * 0.135, H * 0.38, H * 0.135), glass);
      t2.position.y = H * 0.54;
      const t3 = new THREE.Mesh(new THREE.BoxGeometry(H * 0.088, H * 0.18, H * 0.088), accent);
      t3.position.y = H * 0.8;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, H * 0.012, H * 0.14, 8), accent);
      spire.position.y = H * 0.94;
      g.add(t1, t2, t3, spire);
      addBeaconTip(g, 0, H * 1.01, 0, beaconTips, 1.8);
      break;
    }

    case 'twin_glass_spires': {
      const glass = addGlow(makeMat(0x88b4d4, 0.18, 0.82, 0xc8e4ff, 0.2));
      for (const sx of [-1, 1]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(H * 0.12, H * 0.88, H * 0.12), glass);
        tower.position.set(sx * H * 0.12, H * 0.44, 0);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(H * 0.085, H * 0.18, 4), glass);
        cap.rotation.y = Math.PI / 4;
        cap.position.set(sx * H * 0.12, H * 0.94, 0);
        g.add(tower, cap);
        addBeaconTip(g, sx * H * 0.12, H * 1.03, 0, beaconTips, 1.6);
      }
      break;
    }

    case 'qutub_minar':
    case 'monas':
    case 'obelisk_ba':
    case 'memorial_obelisk': {
      const stone = addGlow(makeMat(0xeadfce, 0.62, 0.08, 0xffe4b2, 0.18));
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(H * 0.24, H * 0.14, H * 0.24), stone);
      plinth.position.y = H * 0.07;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.042, H * 0.078, H * 0.72, 4), stone);
      shaft.rotation.y = Math.PI / 4;
      shaft.position.y = H * 0.48;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(H * 0.056, H * 0.16, 4), makeMat(0xf5b841, 0.25, 0.75));
      cap.rotation.y = Math.PI / 4;
      cap.position.y = H * 0.92;
      g.add(plinth, shaft, cap);
      break;
    }
  }

  if (spec.rotationDeg) {
    g.rotation.y = (spec.rotationDeg * Math.PI) / 180;
  }

  return { group: g, beaconTips, glowMats };
}
