import * as THREE from 'three';
import type { CityPaletteId } from '../data/cities50';

export interface CityWindowTextureSet {
  albedo: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  highwayAlbedo: THREE.CanvasTexture;
  highwayEmissive: THREE.CanvasTexture;
  colors: number[];
  dispose: () => void;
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

const PALETTE_DEFS: Record<
  CityPaletteId,
  {
    baseBg: string;
    mullion: string;
    winDay: string[];
    winNight: string[];
    litProb: number;
    accentNeon?: string[];
    colors: number[];
    seed: number;
  }
> = {
  glass_blue: {
    baseBg: '#3a4e64',
    mullion: '#223040',
    winDay: ['#6b8fad', '#517393', '#8cb0cc', '#44607d'],
    winNight: ['#ffe3ad', '#cbe8ff', '#ffd07d', '#9dd1ff'],
    litProb: 0.42,
    colors: [0xc6d6e6, 0x9ab3cb, 0xe1ecf5, 0x7e99b5, 0xb2c5d8],
    seed: 11,
  },
  limestone_terracotta: {
    baseBg: '#b8aa94',
    mullion: '#8f816d',
    winDay: ['#5c6873', '#49525c', '#6c7782', '#3d454d'],
    winNight: ['#ffca7a', '#ffad52', '#ffe0a3', '#ffb966'],
    litProb: 0.36,
    colors: [0xe6dac5, 0xd4be9f, 0xc9b29a, 0xdfd3c0, 0xc4a48a],
    seed: 23,
  },
  modernist_concrete: {
    baseBg: '#7f868e',
    mullion: '#5a6066',
    winDay: ['#455463', '#394654', '#5c6f82', '#2e3842'],
    winNight: ['#ffd99a', '#d7e6f5', '#ffc670', '#f5e2ba'],
    litProb: 0.34,
    colors: [0xc9cdd2, 0xa8aeb5, 0xd8dce0, 0x8f969e, 0xb8b2a8],
    seed: 37,
  },
  red_brick_historic: {
    baseBg: '#8c5a4b',
    mullion: '#5e3d33',
    winDay: ['#3d4a57', '#4e5d6b', '#607080', '#2c3640'],
    winNight: ['#ffcb78', '#ffba5c', '#ffe1a8', '#ffd285'],
    litProb: 0.38,
    colors: [0xd9b3a3, 0xc99c8c, 0xb8a397, 0xd6c7b4, 0xa6b2be],
    seed: 49,
  },
  neon_night_core: {
    baseBg: '#273446',
    mullion: '#161e29',
    winDay: ['#4f7396', '#3d5a78', '#6e94b8', '#2f455c'],
    winNight: ['#d6f0ff', '#ffdf9e', '#8ce0ff', '#ffd1f2', '#9ef5e8'],
    litProb: 0.56,
    accentNeon: ['#38bdf8', '#f43f5e', '#22d3ee', '#f59e0b'],
    colors: [0x9eb4cc, 0x7a96b4, 0xc8d9ea, 0x627c98, 0xb0c2d4],
    seed: 61,
  },
  desert_gold_glass: {
    baseBg: '#877861',
    mullion: '#594e3f',
    winDay: ['#b59c72', '#8aa3b8', '#cbb286', '#728da3'],
    winNight: ['#ffdf99', '#ffe8be', '#ffd070', '#c8e4ff'],
    litProb: 0.44,
    colors: [0xeadbc2, 0xd6c19f, 0xb9cad8, 0xf0e4ce, 0xc4b092],
    seed: 73,
  },
  tropical_white_glass: {
    baseBg: '#b8c4cc',
    mullion: '#8896a0',
    winDay: ['#4a809c', '#3c6c87', '#619cb8', '#528ba6'],
    winNight: ['#ffe6b8', '#b8e8ff', '#ffd080', '#d4f2ff'],
    litProb: 0.4,
    colors: [0xf2f4f5, 0xd9e4eb, 0xc5d8e2, 0xe8e5dc, 0xb8cdd8],
    seed: 89,
  },
};

export function createCityWindowTextures(
  paletteId: CityPaletteId,
  anisotropy: number,
): CityWindowTextureSet {
  const def = PALETTE_DEFS[paletteId];
  const rand = mulberry32(def.seed * 997);
  const w = 256;
  const h = 512;

  const cAlb = document.createElement('canvas');
  cAlb.width = w;
  cAlb.height = h;
  const ctxA = cAlb.getContext('2d')!;

  const cEmi = document.createElement('canvas');
  cEmi.width = w;
  cEmi.height = h;
  const ctxE = cEmi.getContext('2d')!;

  ctxA.fillStyle = def.baseBg;
  ctxA.fillRect(0, 0, w, h);

  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 24;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    // Occasional dark mechanical floor band for realism
    const isMech = r === 0 || r === 12 || r === rows - 1;
    if (isMech) {
      ctxA.fillStyle = def.mullion;
      ctxA.fillRect(0, r * rh, w, rh);
      continue;
    }
    // Slight floor occupancy clustering
    const floorLitBias = rand() < 0.28 ? 0.65 : def.litProb;
    for (let c = 0; c < cols; c++) {
      const px = c * cw + 3;
      const py = r * rh + 3;
      const pw = cw - 6;
      const ph = rh - 5;

      ctxA.fillStyle = def.winDay[Math.floor(rand() * def.winDay.length)];
      ctxA.fillRect(px, py, pw, ph);

      if (rand() < floorLitBias) {
        ctxE.fillStyle = def.winNight[Math.floor(rand() * def.winNight.length)];
        ctxE.fillRect(px, py, pw, ph);
      }
    }

    // Horizontal spandrel mullions
    ctxA.fillStyle = def.mullion;
    ctxA.fillRect(0, r * rh, w, 2);
  }

  // Subtle vertical neon signage strips for Asian/night-core metros
  if (def.accentNeon) {
    for (let s = 0; s < 2; s++) {
      const sx = Math.floor(rand() * cols) * cw + 2;
      const sy = Math.floor((0.15 + rand() * 0.5) * h);
      const sh = Math.floor((0.1 + rand() * 0.25) * h);
      const col = def.accentNeon[Math.floor(rand() * def.accentNeon.length)];
      ctxE.fillStyle = col;
      ctxE.fillRect(sx, sy, 4, sh);
    }
  }

  // Highway arterial strip texture (asphalt + amber streetlamp glow at night)
  const hw = 128;
  const hh = 256;
  const cHwA = document.createElement('canvas');
  cHwA.width = hw;
  cHwA.height = hh;
  const hA = cHwA.getContext('2d')!;
  hA.fillStyle = '#2c3138';
  hA.fillRect(0, 0, hw, hh);
  hA.fillStyle = '#d4d8de';
  for (let y = 8; y < hh; y += 36) {
    hA.fillRect(hw * 0.5 - 2, y, 4, 18);
  }
  hA.fillStyle = '#737982';
  hA.fillRect(6, 0, 5, hh);
  hA.fillRect(hw - 11, 0, 5, hh);

  const cHwE = document.createElement('canvas');
  cHwE.width = hw;
  cHwE.height = hh;
  const hE = cHwE.getContext('2d')!;
  hE.fillStyle = '#000000';
  hE.fillRect(0, 0, hw, hh);
  for (let y = 0; y < hh; y += 32) {
    hE.fillStyle = '#ffb85c';
    hE.fillRect(4, y + 6, 8, 10);
    hE.fillRect(hw - 12, y + 6, 8, 10);
    // Scattered warm headlights / red taillights flowing in lanes
    hE.fillStyle = '#fff0cf';
    hE.fillRect(28 + (y % 17), y + 4, 5, 8);
    hE.fillStyle = '#ff4d4d';
    hE.fillRect(hw - 36 - (y % 11), y + 18, 5, 7);
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean, repY = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, repY);
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const albedo = setup(cAlb, true, 1);
  const emissive = setup(cEmi, true, 1);
  const highwayAlbedo = setup(cHwA, true, 12);
  const highwayEmissive = setup(cHwE, true, 12);

  return {
    albedo,
    emissive,
    highwayAlbedo,
    highwayEmissive,
    colors: def.colors,
    dispose: () => {
      albedo.dispose();
      emissive.dispose();
      highwayAlbedo.dispose();
      highwayEmissive.dispose();
    },
  };
}
