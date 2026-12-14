import * as THREE from 'three';

export interface MillTextureSet {
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  concreteRoughness: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  steelPlateMap: THREE.CanvasTexture;
  steelPlateBump: THREE.CanvasTexture;
  steelRoughness: THREE.CanvasTexture;
  corrugatedMap: THREE.CanvasTexture;
  corrugatedBump: THREE.CanvasTexture;
  hazardMap: THREE.CanvasTexture;
  tbsFruitMap: THREE.CanvasTexture;
  tbsFruitBump: THREE.CanvasTexture;
  tbsUnripeMap: THREE.CanvasTexture;
  plantationGroundMap: THREE.CanvasTexture;
  waterMap: THREE.CanvasTexture;
  lightPoolMap: THREE.CanvasTexture;
}

let cachedTextures: MillTextureSet | null = null;

/** Deterministic PRNG so textures look crisp and identical across renders. */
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

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options: {
    repeatX?: number;
    repeatY?: number;
    isColor?: boolean;
  } = {},
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, width, height);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  texture.anisotropy = 8;
  texture.colorSpace =
    options.isColor === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function buildMillTextureSet(): MillTextureSet {
  // 1. Industrial Weathered Concrete Slab (albedo + bump)
  const concreteMap = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(101);
      ctx.fillStyle = '#535D69';
      ctx.fillRect(0, 0, w, h);

      // Subtle mottled aggregate & weathering patches
      for (let i = 0; i < 6500; i += 1) {
        const x = rand() * w;
        const y = rand() * h;
        const size = 1 + rand() * 3.5;
        const shade = Math.floor(62 + rand() * 44);
        ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 9}, 0.34)`;
        ctx.fillRect(x, y, size, size);
      }

      // Faint industrial tire/oil stains
      for (let i = 0; i < 18; i += 1) {
        const cx = rand() * w;
        const cy = rand() * h;
        const r = 16 + rand() * 48;
        const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
        grad.addColorStop(0, 'rgba(26, 30, 36, 0.24)');
        grad.addColorStop(1, 'rgba(26, 30, 36, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }

      // Expansion joint grid lines (4x4 slabs)
      ctx.strokeStyle = 'rgba(20, 26, 34, 0.58)';
      ctx.lineWidth = 2;
      const step = w / 4;
      for (let pos = 0; pos <= w; pos += step) {
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, h);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(w, pos);
        ctx.stroke();
      }
    },
    { repeatX: 12, repeatY: 6 },
  );

  const concreteBump = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(102);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4500; i += 1) {
        const v = Math.floor(96 + rand() * 64);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      ctx.strokeStyle = '#2A2A2A';
      ctx.lineWidth = 2;
      const step = w / 4;
      for (let pos = 0; pos <= w; pos += step) {
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(w, pos);
        ctx.stroke();
      }
    },
    { repeatX: 12, repeatY: 6, isColor: false },
  );

  // 2. Asphalt Access Road with shoulder markings & dashed amber center lane
  const asphaltMap = makeCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(202);
      ctx.fillStyle = '#2B313A';
      ctx.fillRect(0, 0, w, h);

      // Asphalt gravel speckle
      for (let i = 0; i < 6000; i += 1) {
        const v = Math.floor(32 + rand() * 38);
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.5)`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }

      // Subtle darker wheel track bands
      ctx.fillStyle = 'rgba(15, 19, 24, 0.28)';
      ctx.fillRect(0, h * 0.24, w, h * 0.14);
      ctx.fillRect(0, h * 0.62, w, h * 0.14);

      // Crisp shoulder lines
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(0, 12, w, 6);
      ctx.fillRect(0, h - 18, w, 6);

      // Dashed safety amber center lane
      ctx.fillStyle = '#E5A00D';
      for (let x = 18; x < w; x += 84) {
        ctx.fillRect(x, h / 2 - 4, 48, 8);
      }
    },
    { repeatX: 10, repeatY: 1 },
  );

  // 3. Welded Industrial Steel Tank / Pressure Vessel Plate
  const steelPlateMap = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(303);
      ctx.fillStyle = '#738496';
      ctx.fillRect(0, 0, w, h);

      // Fine horizontal brushed metal streaks
      for (let y = 0; y < h; y += 2) {
        const delta = Math.floor((rand() - 0.5) * 18);
        ctx.fillStyle = `rgba(${115 + delta}, ${130 + delta}, ${148 + delta}, 0.35)`;
        ctx.fillRect(0, y, w, 2);
      }

      // Horizontal & staggered vertical welded steel plate courses
      const rows = 4;
      const rowH = h / rows;
      for (let r = 0; r < rows; r += 1) {
        const y = r * rowH;
        // Subtle panel tint variation
        const tint = (r % 2 === 0 ? 1 : -1) * 7;
        ctx.fillStyle = `rgba(${120 + tint}, ${132 + tint}, ${146 + tint}, 0.18)`;
        ctx.fillRect(0, y, w, rowH);

        // Horizontal weld bead
        ctx.strokeStyle = 'rgba(30, 40, 52, 0.65)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();

        // Staggered vertical weld joints + subtle rust streak underneath
        const cols = 4;
        const offset = (r % 2) * (w / (cols * 2));
        for (let c = 0; c < cols; c += 1) {
          const x = (c * (w / cols) + offset) % w;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + rowH);
          ctx.stroke();

          // Subtle bolts along seam
          ctx.fillStyle = 'rgba(42, 52, 66, 0.72)';
          for (let by = y + 12; by < y + rowH - 8; by += 18) {
            ctx.fillRect(x + 4, by, 3, 3);
          }
        }
      }

      // Very subtle industrial weathering streaks
      for (let i = 0; i < 36; i += 1) {
        const sx = rand() * w;
        const sy = rand() * h;
        const sh = 18 + rand() * 44;
        ctx.fillStyle = 'rgba(92, 62, 42, 0.12)';
        ctx.fillRect(sx, sy, 3 + rand() * 4, sh);
      }
    },
    { repeatX: 2, repeatY: 2 },
  );

  const steelPlateBump = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#383838';
      ctx.lineWidth = 2;
      const rows = 4;
      const rowH = h / rows;
      for (let r = 0; r < rows; r += 1) {
        const y = r * rowH;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        const offset = (r % 2) * (w / 8);
        for (let c = 0; c < 4; c += 1) {
          const x = (c * (w / 4) + offset) % w;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + rowH);
          ctx.stroke();
        }
      }
    },
    { repeatX: 2, repeatY: 2, isColor: false },
  );

  // 4. Corrugated Galvanized Metal Siding & Roof
  const corrugatedMap = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const ribs = 16;
      const ribW = w / ribs;
      for (let i = 0; i < ribs; i += 1) {
        const x = i * ribW;
        const grad = ctx.createLinearGradient(x, 0, x + ribW, 0);
        grad.addColorStop(0, '#445263');
        grad.addColorStop(0.35, '#77889B');
        grad.addColorStop(0.55, '#8A9BB0');
        grad.addColorStop(1, '#3B4858');
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, ribW, h);
      }
      // Horizontal purlin seam
      ctx.fillStyle = 'rgba(20, 27, 36, 0.35)';
      ctx.fillRect(0, h * 0.5, w, 3);
    },
    { repeatX: 3, repeatY: 2 },
  );

  const corrugatedBump = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const ribs = 16;
      const ribW = w / ribs;
      for (let i = 0; i < ribs; i += 1) {
        const x = i * ribW;
        const grad = ctx.createLinearGradient(x, 0, x + ribW, 0);
        grad.addColorStop(0, '#303030');
        grad.addColorStop(0.5, '#E0E0E0');
        grad.addColorStop(1, '#303030');
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, ribW, h);
      }
    },
    { repeatX: 3, repeatY: 2, isColor: false },
  );

  // 5. Industrial Black & Amber Diagonal Safety Hazard Stripes
  const hazardMap = makeCanvasTexture(
    256,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#E5A00D';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#181D24';
      const stripeW = 24;
      for (let x = -h; x < w + h; x += stripeW * 2) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + stripeW, 0);
        ctx.lineTo(x + stripeW - h, h);
        ctx.lineTo(x - h, h);
        ctx.closePath();
        ctx.fill();
      }
    },
    { repeatX: 4, repeatY: 1 },
  );

  // 6. Fresh Fruit Bunch (TBS Sawit) Organic Fruit Texture
  const tbsFruitMap = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(606);
      ctx.fillStyle = '#3B180B';
      ctx.fillRect(0, 0, w, h);

      const palette = ['#B83B0E', '#D9531E', '#7A230D', '#E87A1E', '#2A1008', '#9C2D11'];
      for (let i = 0; i < 650; i += 1) {
        const cx = rand() * w;
        const cy = rand() * h;
        const rx = 4 + rand() * 8;
        const ry = 3 + rand() * 6;
        ctx.fillStyle = palette[Math.floor(rand() * palette.length)] ?? '#B83B0E';
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();

        // Dark spiny calyx tip
        ctx.fillStyle = 'rgba(20, 8, 4, 0.55)';
        ctx.fillRect(cx - 1, cy - 1, 2, 2);
      }
    },
    { repeatX: 2, repeatY: 2 },
  );

  const tbsFruitBump = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(607);
      ctx.fillStyle = '#353535';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 550; i += 1) {
        const cx = rand() * w;
        const cy = rand() * h;
        const r = 4 + rand() * 7;
        const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
        grad.addColorStop(0, '#F0F0F0');
        grad.addColorStop(1, '#303030');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeatX: 2, repeatY: 2, isColor: false },
  );

  // 7. Tropical Palm Oil Plantation Terrain (soil + muted grass turf)
  const plantationGroundMap = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(707);
      ctx.fillStyle = '#2C3D28';
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 8500; i += 1) {
        const x = rand() * w;
        const y = rand() * h;
        const isSoil = rand() < 0.22;
        if (isSoil) {
          ctx.fillStyle = `rgba(${78 + Math.floor(rand() * 24)}, ${62 + Math.floor(rand() * 20)}, ${42 + Math.floor(rand() * 14)}, 0.42)`;
        } else {
          ctx.fillStyle = `rgba(${34 + Math.floor(rand() * 32)}, ${58 + Math.floor(rand() * 38)}, ${30 + Math.floor(rand() * 24)}, 0.45)`;
        }
        ctx.fillRect(x, y, 2 + rand() * 5, 2 + rand() * 5);
      }
    },
    { repeatX: 18, repeatY: 14 },
  );

  // 8. IPAL Effluent Pond Water Ripples
  const waterMap = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(808);
      ctx.fillStyle = '#1E464C';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 240; i += 1) {
        const x = rand() * w;
        const y = rand() * h;
        ctx.fillStyle = `rgba(110, 178, 186, ${0.06 + rand() * 0.1})`;
        ctx.fillRect(x, y, 14 + rand() * 32, 2);
      }
    },
    { repeatX: 3, repeatY: 2 },
  );

  // 9. Soft radial falloff glow for street lamp road pools
  const lightPoolMap = makeCanvasTexture(128, 128, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255, 224, 150, 0.72)');
    grad.addColorStop(0.45, 'rgba(255, 206, 118, 0.28)');
    grad.addColorStop(1, 'rgba(255, 206, 118, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });

  // 10. PBR Roughness Maps (concrete, asphalt tire tracks & oil spots, weathered steel plates)
  const concreteRoughness = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(901);
      ctx.fillStyle = '#D4D4D4';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3000; i += 1) {
        const v = Math.floor(175 + rand() * 70);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * w, rand() * h, 3, 3);
      }
      // Subtle oil/puddle gloss patches (darker = smoother/glossier)
      for (let i = 0; i < 12; i += 1) {
        const cx = rand() * w;
        const cy = rand() * h;
        const r = 10 + rand() * 26;
        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
        g.addColorStop(0, 'rgba(72,72,72,0.75)');
        g.addColorStop(1, 'rgba(212,212,212,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    },
    { repeatX: 12, repeatY: 6, isColor: false },
  );

  const asphaltRoughness = makeCanvasTexture(
    256,
    128,
    (ctx, w, h) => {
      const rand = mulberry32(902);
      ctx.fillStyle = '#CFCFCF';
      ctx.fillRect(0, 0, w, h);
      // Polished tire-track bands reflect floodlights more strongly
      ctx.fillStyle = '#8C8C8C';
      ctx.fillRect(0, h * 0.22, w, h * 0.16);
      ctx.fillRect(0, h * 0.62, w, h * 0.16);
      for (let i = 0; i < 2400; i += 1) {
        const v = Math.floor(120 + rand() * 110);
        ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
    },
    { repeatX: 14, repeatY: 1, isColor: false },
  );

  const steelRoughness = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(903);
      ctx.fillStyle = '#7C7C7C';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i += 1) {
        const v = Math.floor(80 + rand() * 110);
        ctx.fillStyle = `rgba(${v},${v},${v},0.42)`;
        ctx.fillRect(rand() * w, rand() * h, 4, 2);
      }
      // Weathered matte weld seams
      ctx.strokeStyle = '#C8C8C8';
      ctx.lineWidth = 3;
      for (let y = 0; y <= h; y += h / 4) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    { repeatX: 3, repeatY: 2, isColor: false },
  );

  // 11. Unripe greenish-black TBS fruit texture for Chaos LOW_GRADE_TBS visual swap
  const tbsUnripeMap = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(904);
      ctx.fillStyle = '#192218';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 550; i += 1) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 4 + rand() * 7;
        const pick = rand();
        ctx.fillStyle =
          pick < 0.55
            ? `rgb(${24 + Math.floor(rand() * 26)}, ${64 + Math.floor(rand() * 52)}, ${24 + Math.floor(rand() * 20)})`
            : pick < 0.85
              ? `rgb(${18 + Math.floor(rand() * 20)}, ${32 + Math.floor(rand() * 24)}, ${18 + Math.floor(rand() * 14)})`
              : `rgb(${95 + Math.floor(rand() * 35)}, ${118 + Math.floor(rand() * 35)}, ${34 + Math.floor(rand() * 18)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeatX: 2, repeatY: 2 },
  );

  return {
    concreteMap,
    concreteBump,
    concreteRoughness,
    asphaltMap,
    asphaltRoughness,
    steelPlateMap,
    steelPlateBump,
    steelRoughness,
    corrugatedMap,
    corrugatedBump,
    hazardMap,
    tbsFruitMap,
    tbsFruitBump,
    tbsUnripeMap,
    plantationGroundMap,
    waterMap,
    lightPoolMap,
  };
}

export function getMillTextures(): MillTextureSet {
  if (!cachedTextures) {
    cachedTextures = buildMillTextureSet();
  }
  return cachedTextures;
}
