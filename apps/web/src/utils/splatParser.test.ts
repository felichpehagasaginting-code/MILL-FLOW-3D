import { describe, expect, it } from 'vitest';
import {
  buildSyntheticAerialSplatCloud,
  BYTES_PER_SPLAT,
  parseStandardSplatBuffer,
} from './splatParser';

describe('splatParser 3DGS loader', () => {
  it('parses valid standard 32-byte-per-splat binary buffers accurately', () => {
    const buf = new ArrayBuffer(BYTES_PER_SPLAT * 2);
    const view = new DataView(buf);
    const u8 = new Uint8Array(buf);

    // Splat #0 at (12.5, 4.0, -3.25) with amber color
    view.setFloat32(0, 12.5, true);
    view.setFloat32(4, 4.0, true);
    view.setFloat32(8, -3.25, true);
    view.setFloat32(12, 0.5, true);
    view.setFloat32(16, 0.5, true);
    view.setFloat32(20, 0.5, true);
    u8[24] = 229;
    u8[25] = 160;
    u8[26] = 13;
    u8[27] = 255;

    // Splat #1 at (-5, 1, 2)
    view.setFloat32(32, -5.0, true);
    view.setFloat32(36, 1.0, true);
    view.setFloat32(40, 2.0, true);

    const parsed = parseStandardSplatBuffer(buf, 'drone_scan.splat');
    expect(parsed.count).toBe(2);
    expect(parsed.positions[0]).toBeCloseTo(12.5, 3);
    expect(parsed.positions[1]).toBeCloseTo(4.0, 3);
    expect(parsed.positions[2]).toBeCloseTo(-3.25, 3);
    expect(parsed.colors[0]).toBeCloseTo(229 / 255, 2);
  });

  it('rejects malformed non-32-byte-aligned buffers', () => {
    const invalid = new ArrayBuffer(50);
    expect(() => parseStandardSplatBuffer(invalid, 'bad.splat')).toThrow(/32 byte/i);
  });

  it('builds synthetic aerial 3DGS cloud keeping the central mill footprint clear', () => {
    const cloud = buildSyntheticAerialSplatCloud(1200);
    expect(cloud.count).toBe(1200);
    expect(cloud.positions.length).toBe(1200 * 3);
    // Spot check that splats do not cover the center of the factory floor (x=0, z=0)
    let insideCore = 0;
    for (let i = 0; i < cloud.count; i += 1) {
      const x = cloud.positions[i * 3] ?? 0;
      const z = cloud.positions[i * 3 + 2] ?? 0;
      if (Math.abs(x) < 40 && Math.abs(z) < 14) {
        insideCore += 1;
      }
    }
    expect(insideCore).toBe(0);
  });
});
