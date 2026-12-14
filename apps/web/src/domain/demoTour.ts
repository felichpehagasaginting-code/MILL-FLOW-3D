export interface DemoTourStep {
  id: string;
  title: string;
  caption: string;
  durationMs: number;
}

export const DEMO_TOUR_STEPS: readonly DemoTourStep[] = [
  {
    id: 'overview_day',
    title: '1/8 · Overview Pabrik (Siang)',
    caption: 'Peta 3D menyeluruh 4 zona PKS hulu-ke-hilir lengkap dengan aliran proses real-time.',
    durationMs: 7000,
  },
  {
    id: 'truck_weighing',
    title: '2/8 · Zona 1 — Jembatan Timbang',
    caption: 'Truk TBS masuk menimbang bobot kotor live di papan LED sambil antrean truk menunggu.',
    durationMs: 7500,
  },
  {
    id: 'truck_dumping',
    title: '3/8 · Zona 1 — Bongkar Muatan TBS',
    caption: 'Bak hidrolik terangkat menuangkan tandan TBS ke hopper & konveyor menuju perebusan.',
    durationMs: 7500,
  },
  {
    id: 'sterilizer_process',
    title: '4/8 · Zona 2 — Sterilizer Triple-Peak',
    caption: 'Kurva tekanan uap 3 puncak & kepulan uap blowdown berdenyut mengikuti telemetri live.',
    durationMs: 7500,
  },
  {
    id: 'night_floodlights',
    title: '5/8 · Mode Malam & Pencahayaan Pabrik',
    caption: '6 menara high-mast floodlight, lampu jalan perimeter & glow malam aktif otomatis.',
    durationMs: 7500,
  },
  {
    id: 'xray_tank',
    title: '6/8 · Zona 4 — X-Ray Tangki CPO',
    caption: 'Shader Fresnel volumetrik menyingkap level cairan CPO, koil pemanas, dan suhu live.',
    durationMs: 8000,
  },
  {
    id: 'vision_pip',
    title: '7/8 · Computer Vision 2D → 3D Bridge',
    caption: 'PiP kamera CCTV & Drone mendeteksi anomali dan memproyeksikan pin 3D tepat di aset.',
    durationMs: 8000,
  },
  {
    id: 'chaos_h3_3dgs',
    title: '8/8 · Chaos Mode + H3 Heatmap + 3DGS',
    caption: 'Simulasi 3 krisis serentak dengan overlay H3 Hexagonal Heatmap & Hybrid 3DGS udara.',
    durationMs: 9500,
  },
] as const;
