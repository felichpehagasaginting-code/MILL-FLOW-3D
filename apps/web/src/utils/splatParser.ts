/**
 * Standard 3D Gaussian Splatting `.splat` binary parser (32 bytes per splat:
 * float32[3] position, float32[3] scale, uint8[4] rgba, uint8[4] rotation)
 * plus a deterministic synthetic aerial plantation & mill perimeter generator.
 */

export const BYTES_PER_SPLAT = 32;
export const MAX_SPLAT_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_RENDER_SPLATS = 120_000;

export interface SplatCloudData {
  count: number;
  sourceLabel: string;
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  opacities: Float32Array;
}

export function parseStandardSplatBuffer(
  buffer: ArrayBuffer,
  sourceLabel: string,
): SplatCloudData {
  if (buffer.byteLength === 0 || buffer.byteLength % BYTES_PER_SPLAT !== 0) {
    throw new Error('Format file .splat tidak valid (ukuran byte harus kelipatan 32 byte).');
  }
  if (buffer.byteLength > MAX_SPLAT_FILE_BYTES) {
    throw new Error('Ukuran file .splat melebihi batas maksimum 100 MB.');
  }

  const totalSplats = buffer.byteLength / BYTES_PER_SPLAT;
  const stride = Math.max(1, Math.ceil(totalSplats / MAX_RENDER_SPLATS));
  const count = Math.ceil(totalSplats / stride);

  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const opacities = new Float32Array(count);

  let outIdx = 0;
  for (let i = 0; i < totalSplats && outIdx < count; i += stride) {
    const base = i * BYTES_PER_SPLAT;
    const x = view.getFloat32(base, true);
    const y = view.getFloat32(base + 4, true);
    const z = view.getFloat32(base + 8, true);
    const sx = view.getFloat32(base + 12, true);
    const sy = view.getFloat32(base + 16, true);
    const sz = view.getFloat32(base + 20, true);

    const r = (bytes[base + 24] ?? 200) / 255;
    const g = (bytes[base + 25] ?? 200) / 255;
    const b = (bytes[base + 26] ?? 200) / 255;
    const a = (bytes[base + 27] ?? 220) / 255;

    positions[outIdx * 3] = Number.isFinite(x) ? x : 0;
    positions[outIdx * 3 + 1] = Number.isFinite(y) ? y : 0;
    positions[outIdx * 3 + 2] = Number.isFinite(z) ? z : 0;

    colors[outIdx * 3] = r;
    colors[outIdx * 3 + 1] = g;
    colors[outIdx * 3 + 2] = b;

    const avgScale = (Math.abs(sx) + Math.abs(sy) + Math.abs(sz)) / 3;
    sizes[outIdx] = Math.min(4.5, Math.max(0.35, Number.isFinite(avgScale) ? avgScale * 2.4 : 0.8));
    opacities[outIdx] = Math.min(1, Math.max(0.15, a));
    outIdx += 1;
  }

  return {
    count: outIdx,
    sourceLabel,
    positions,
    colors,
    sizes,
    opacities,
  };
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
 * Generates an ~18,000-splat photorealistic aerial 3DGS exterior terrain cloud surrounding
 * the palm oil mill compound (dense oil-palm plantation ridges, tropical canopy clusters,
 * perimeter earthen berms, access track, and IPAL embankment) while keeping the core
 * concrete factory apron unobstructed for the interactive 3D assets.
 */
export function buildSyntheticAerialSplatCloud(count = 18_000): SplatCloudData {
  const rand = mulberry32(20261214);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const opacities = new Float32Array(count);

  let idx = 0;
  const writeSplat = (
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    size: number,
    opacity: number,
  ) => {
    if (idx >= count) {
      return;
    }
    positions[idx * 3] = x;
    positions[idx * 3 + 1] = y;
    positions[idx * 3 + 2] = z;
    colors[idx * 3] = r;
    colors[idx * 3 + 1] = g;
    colors[idx * 3 + 2] = b;
    sizes[idx] = size;
    opacities[idx] = opacity;
    idx += 1;
  };

  // 1. Dense aerial oil-palm plantation canopy clusters around north, east, west & far south hills
  const canopyCenters: [number, number, number][] = [];
  for (let gx = -105; gx <= 105; gx += 9.5) {
    for (let gz = -80; gz <= 74; gz += 9.5) {
      // Leave the central factory apron + IPAL pond clear so interactive assets stay razor crisp
      const insideMill = gx > -55 && gx < 56 && gz > -21 && gz < 31;
      if (insideMill) {
        continue;
      }
      const jitterX = (rand() - 0.5) * 4.5;
      const jitterZ = (rand() - 0.5) * 4.5;
      const hillY =
        Math.max(0, (Math.hypot(gx * 0.55, gz) - 42) * 0.14) +
        Math.sin(gx * 0.05) * Math.cos(gz * 0.06) * 2.2;
      canopyCenters.push([gx + jitterX, Math.max(0, hillY), gz + jitterZ]);
    }
  }

  const splatsPerTree = Math.max(12, Math.floor((count * 0.72) / Math.max(1, canopyCenters.length)));
  for (const [cx, cy, cz] of canopyCenters) {
    // Trunk cluster
    for (let k = 0; k < 3; k += 1) {
      writeSplat(
        cx + (rand() - 0.5) * 0.6,
        cy + 1.2 + k * 1.4,
        cz + (rand() - 0.5) * 0.6,
        0.32 + rand() * 0.1,
        0.24 + rand() * 0.08,
        0.16 + rand() * 0.05,
        1.45 + rand() * 0.5,
        0.72,
      );
    }
    // Lush palm frond canopy crown splats
    for (let k = 0; k < splatsPerTree; k += 1) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.pow(rand(), 0.6) * 4.4;
      const fx = cx + Math.cos(ang) * rad;
      const fz = cz + Math.sin(ang) * rad;
      const fy = cy + 5.8 - (rad / 4.4) * 1.65 + (rand() - 0.5) * 0.9;
      const shade = 0.75 + rand() * 0.45;
      writeSplat(
        fx,
        fy,
        fz,
        0.15 * shade,
        0.36 * shade,
        0.14 * shade,
        2.0 + rand() * 1.4,
        0.58 + rand() * 0.25,
      );
    }
  }

  // 2. Remaining splats form rolling tropical soil contours & perimeter earthen berms
  while (idx < count) {
    const x = (rand() - 0.5) * 230;
    const z = (rand() - 0.5) * 170;
    const insideMill = x > -53 && x < 54 && z > -19 && z < 29;
    if (insideMill) {
      continue;
    }
    const ridgeY =
      Math.max(0, (Math.hypot(x * 0.55, z) - 44) * 0.13) +
      Math.sin(x * 0.05) * Math.cos(z * 0.06) * 2.0;
    const isSoil = rand() < 0.28;
    const r = isSoil ? 0.34 + rand() * 0.12 : 0.18 + rand() * 0.1;
    const g = isSoil ? 0.27 + rand() * 0.09 : 0.31 + rand() * 0.13;
    const b = isSoil ? 0.18 + rand() * 0.06 : 0.15 + rand() * 0.07;
    writeSplat(x, Math.max(0.08, ridgeY), z, r, g, b, 2.8 + rand() * 2.0, 0.48 + rand() * 0.22);
  }

  return {
    count: idx,
    sourceLabel: 'Aerial Plantation 3DGS (Built-in 18k Splats)',
    positions,
    colors,
    sizes,
    opacities,
  };
}
