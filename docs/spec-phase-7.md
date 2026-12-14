# Fase 7 — Realisme 3D, Grafis & Tekstur Lanjutan (`#1`–`#10`)

## Ruang Lingkup
1. **#1 True Sobel Normal Maps & Metalness Maps** — konversi heightfield prosedural menjadi RGB tangent-space normal maps (`concreteNormal`, `asphaltNormal`, `steelPlateNormal`, `corrugatedNormal`, `tbsFruitNormal`, `palmBarkMap`, `palmBarkNormal`) + `steelMetalness` map.
2. **#2 Soft-Particle Volumetric GLSL Steam & Smoke Plumes** — mengganti partikel bola dengan custom GLSL billboard fBM noise shader untuk asap boiler dan uap sterilizer.
3. **#3 Real Post-Processing Selective UnrealBloom** — memakai `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass` bawaan `three@0.187.0` (zero new npm deps), aktif halus di `High`, penuh di `Ultra`, nonaktif di `Smooth`/`Medium`/`Bloom: Off`.
4. **#4 Curved Oil-Palm Trees & Tropical Vegetation** — batang bertekstur diamond palm bark, pelepah melengkung alami, vertex shader tiupan angin (menguat saat hujan), dan semak perimeter instanced.
5. **#5 Industrial Weathering, Rust & K3 Floor Decals** — bekas ban truk di jalur jembatan timbang/ramp, noda minyak/grime, zebra cross, panah jalur truk, dan rust streaks di bawah tangki.
6. **#6 Rain Puddles & GLSL Raindrop Ripple Shader** — 14 genangan air organik reflektif dengan cincin riak tetesan hujan dinamis saat mode Hujan (`R`) aktif.
7. **#7 Sky-Synced IBL Reflections, Horizon Mist & Sun God-Rays** — `Lightformer` dinamis mengikuti 4 profil langit (`morning`/`day`/`sunset`/`night`) + volumetric sun god-rays saat Pagi/Senja.
8. **#8 Instanced Industrial Micro-Props & Pipe Instrumentation** — katup roda merah (*handwheel valves*) + flange, panel SCADA LED hidup, tabung APAR merah di tiang baja, drum oli & palet.
9. **#9 3D Tank Stencils, Zone Wayfinding & Live LED Safety Marquee** — nomor tangki melengkung (`CPO-01/02/03 · 2000T`), papan petunjuk arah zona, dan papan LED keselamatan kerja real-time.
10. **#10 Upgraded PBR Operator Avatar K3 & 1st-Person Inspection Tablet** — proporsi tubuh ergonomis (*capsule limbs*, radio HT, ID badge, tablet di tangan) + mini 3D inspection tablet saat mendekati aset di 1st-Person.
