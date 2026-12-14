import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { getMillTextures, heightTextureToNormalMap } from './proceduralTextures';

describe('Procedural PBR Texture & Normal Map Generator', () => {
  it('generates Sobel RGB tangent-space normal maps and steel metalness map with NoColorSpace', () => {
    const tex = getMillTextures();
    expect(tex.concreteNormal).toBeInstanceOf(THREE.CanvasTexture);
    expect(tex.asphaltNormal).toBeInstanceOf(THREE.CanvasTexture);
    expect(tex.steelPlateNormal).toBeInstanceOf(THREE.CanvasTexture);
    expect(tex.corrugatedNormal).toBeInstanceOf(THREE.CanvasTexture);
    expect(tex.tbsFruitNormal).toBeInstanceOf(THREE.CanvasTexture);
    expect(tex.palmBarkMap).toBeInstanceOf(THREE.CanvasTexture);
    expect(tex.palmBarkNormal).toBeInstanceOf(THREE.CanvasTexture);
    expect(tex.steelMetalness).toBeInstanceOf(THREE.CanvasTexture);

    expect(tex.concreteNormal.colorSpace).toBe(THREE.NoColorSpace);
    expect(tex.steelPlateNormal.colorSpace).toBe(THREE.NoColorSpace);
    expect(tex.steelMetalness.colorSpace).toBe(THREE.NoColorSpace);
  });

  it('preserves wrap and repeat parameters when converting heightmap to normal map', () => {
    const tex = getMillTextures();
    const customNormal = heightTextureToNormalMap(tex.concreteBump, 2.0);
    expect(customNormal.wrapS).toBe(tex.concreteBump.wrapS);
    expect(customNormal.repeat.x).toBe(tex.concreteBump.repeat.x);
    expect(customNormal.colorSpace).toBe(THREE.NoColorSpace);
    customNormal.dispose();
  });
});
