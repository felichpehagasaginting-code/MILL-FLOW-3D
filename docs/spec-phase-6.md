# Technical Specification: Fase 6 — Advanced 3D Realism (#1–#10)

**Status:** Approved & In Execution  
**Branch:** `feat/phase-6-3d-realism` (4 verified checkpoint commits: Wave A – Wave D)  
**Zero New Dependencies:** Pure Three.js GLSL shaders, procedural PBR maps, and `THREE.InstancedMesh` integrated with `GraphicsSettings` (`Smooth/Medium/High/Ultra`).

---

## Wave A — Dynamic Atmosphere, Tropical Rain, IPAL Water Shader & Full PBR (`#1`, `#4`, `#6`)
- `skyTime: 'morning' | 'day' | 'sunset' | 'night'` + `weatherMode: 'clear' | 'rain'` (`R` hotkey + controls in `GraphicsSettingsPanel`).
- `SkyAndWeatherLayer.tsx`: Procedural Atmospheric Sky Dome GLSL shader (1 draw call) + 900-streak instanced tropical rain (`1 InstancedMesh`).
- `EffluentPondWater.tsx`: Custom GLSL dual-octave ripple water shader with Fresnel sky/night reflections, rain ripples, and 2 spinning surface aerators.
- `proceduralTextures.ts`: Add `concreteRoughness`, `asphaltRoughness`, `steelRoughness`, `tbsUnripeMap`, and dynamic wet-road specular sheen during rain.

## Wave B — Industrial Architecture, Full-Plant Logistics & Perimeter Framing (`#2`, `#3`, `#8`)
- `MillArchitecture.tsx`: Instanced open-bay steel portal frames & roof trusses (Zones 2–3), spiral staircases & safety handrails wrapping `cpo_tank_01–03`, elevated operator catwalk & pipe rack.
- `Zone2Process.tsx`: Animated rail-guided FFB Fruit Cages (Lori) outside Horizontal Sterilizers #1 & #2.
- `Zone4TankFarm.tsx`: CPO Export Tanker Truck + articulated overhead loading arm at East Dispatch Bay.
- `MillPerimeter.tsx`: Instanced perimeter security fence, West Security Gatehouse + entry barrier, K3 safety signs, and backlit 3D `"MILL-FLOW 3D · PALM OIL MILL"` entrance monument.

## Wave C — Live Mechanical Motion, 3D Inspection Drone & Physical Chaos FX (`#5`, `#7`, `#9`)
- `Zone2Process.tsx` & `Zone3Clarification.tsx`: Live RPM-driven rotating Thresher drum, Digester shaft, cooling exhaust fans, and 3-color industrial stack lights.
- `InspectionDrone3D.tsx`: Autonomous 3D quadcopter with 4 spinning rotors, navigation LEDs, and volumetric scanning laser frustum that locks onto `VISION_DRONE` / `TANK_OVERHEAT` targets.
- `CrisisFxLayer.tsx` & `Zone1Upstream.tsx`: Rising thermal shimmer aura + spinning red bundwall rotary beacons (`TANK_OVERHEAT`), high-pressure horizontal side steam jet (`STERILIZER_DROP`), and visual unripe-TBS fruit swap on Loading Ramp & conveyor (`LOW_GRADE_TBS`).

## Wave D — Ground Contact Shadows & First-Person / Drone Walkthrough (`#10`)
- `GroundContactShadows.tsx`: Soft radial Ground Contact AO decals (`1 InstancedMesh`) active even when dynamic shadow maps are disabled on `Smooth`.
- `CameraRig.tsx` + `WalkthroughHudPill.tsx`: First-Person / Free-Roam Walkthrough Mode (`F` hotkey): WASD/Arrows movement, Click-Drag look, E/C elevation (`1.75m..18m`), soft compound boundary clamping.
