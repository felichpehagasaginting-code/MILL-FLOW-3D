import * as THREE from 'three';

const XRAY_SHELL_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying float vHeightRatio;

  uniform float uTankHeight;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalDir = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    vHeightRatio = clamp((position.y + uTankHeight * 0.5) / uTankHeight, 0.0, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const XRAY_SHELL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uEdgeColor;
  uniform vec3 uFillColor;
  uniform float uSelected;
  uniform float uTime;

  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying float vHeightRatio;

  void main() {
    float ndotv = clamp(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.1);

    // Subtle 10% elevation graduation lines on the X-Ray shell
    float band = abs(fract(vHeightRatio * 10.0) - 0.5);
    float gradLine = smoothstep(0.47, 0.5, band) * 0.28;

    // Major 25% markers
    float majorBand = abs(fract(vHeightRatio * 4.0) - 0.5);
    float majorLine = smoothstep(0.475, 0.5, majorBand) * 0.42;

    float scan = 0.06 * smoothstep(0.95, 1.0, sin(vHeightRatio * 24.0 - uTime * 2.0));
    float intensity = fresnel * (0.85 + 0.25 * uSelected) + gradLine + majorLine + scan;

    vec3 color = mix(uFillColor, uEdgeColor, clamp(fresnel * 1.15 + majorLine, 0.0, 1.0));
    float alpha = clamp(0.08 + intensity * 0.72, 0.08, 0.84);

    gl_FragColor = vec4(color, alpha);
  }
`;

const CPO_LIQUID_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uLiquidHeight;
  uniform float uReducedMotion;

  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  varying float vHeightRatio;

  void main() {
    vec3 transformed = position;
    float heightRatio = clamp((position.y + uLiquidHeight * 0.5) / max(uLiquidHeight, 0.001), 0.0, 1.0);
    vHeightRatio = heightRatio;
    vLocalPos = position;

    // Smooth gentle slosh along the top surface without distorting cylinder rim vertices
    float surfaceMask = smoothstep(0.95, 1.0, heightRatio);
    float motionScale = mix(1.0, 0.15, uReducedMotion);
    float slosh =
      (sin(position.x * 0.65 + uTime * 1.6) * 0.009 +
        cos(position.z * 0.65 - uTime * 1.35) * 0.009) *
      surfaceMask *
      motionScale;
    transformed.y += slosh;

    vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
    vNormalDir = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const CPO_LIQUID_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uTempC;
  uniform float uReducedMotion;

  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  varying float vHeightRatio;

  void main() {
    // Temperature color ramp per SPEC:
    // Optimal 45-55 C = golden amber CPO
    // Warning 58-64 C = deep orange
    // Overheat >= 65 C = industrial red-orange alert
    vec3 coolCpo = vec3(0.76, 0.50, 0.06);
    vec3 optimalCpo = vec3(0.92, 0.65, 0.07);
    vec3 warmCpo = vec3(0.93, 0.43, 0.10);
    vec3 overheatCpo = vec3(0.90, 0.24, 0.22);

    float tWarm = smoothstep(54.0, 61.0, uTempC);
    float tHot = smoothstep(61.0, 67.0, uTempC);
    vec3 baseColor = mix(optimalCpo, warmCpo, tWarm);
    baseColor = mix(baseColor, overheatCpo, tHot);

    // Thermal stratification: warmer near bottom heating coil, brighter meniscus at top
    vec3 coilTint = mix(baseColor * 1.18, overheatCpo * 1.25, tHot);
    vec3 verticalColor = mix(coilTint, mix(coolCpo, baseColor, 0.72), smoothstep(0.0, 0.35, vHeightRatio));

    float ndotv = clamp(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 1.8);

    // Smooth concentric surface ripple shimmer on the top liquid cap
    float r = length(vLocalPos.xz);
    float waveSpeed = mix(2.2, 0.4, uReducedMotion);
    float surfaceRipple = 0.5 + 0.5 * sin(r * 4.2 - uTime * waveSpeed);
    float meniscus = smoothstep(0.95, 1.0, vHeightRatio);
    vec3 meniscusColor = mix(vec3(1.0, 0.87, 0.46), vec3(1.0, 0.56, 0.48), tHot);

    float overheatPulse =
      tHot * (0.14 * (0.5 + 0.5 * sin(uTime * mix(5.5, 1.2, uReducedMotion))));

    vec3 finalColor = verticalColor * (0.72 + 0.28 * ndotv);
    finalColor = mix(finalColor, meniscusColor, meniscus * (0.45 + 0.22 * surfaceRipple));
    finalColor += baseColor * fresnel * 0.42 + overheatCpo * overheatPulse;

    gl_FragColor = vec4(finalColor, 0.90);
  }
`;

export function createXrayShellMaterial(tankHeight: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: XRAY_SHELL_VERTEX_SHADER,
    fragmentShader: XRAY_SHELL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTankHeight: { value: tankHeight },
      uEdgeColor: { value: new THREE.Color('#7CC4FA') },
      uFillColor: { value: new THREE.Color('#132234') },
      uSelected: { value: 0 },
      uTime: { value: 0 },
    },
  });
}

export function createCpoLiquidMaterial(initialHeight: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: CPO_LIQUID_VERTEX_SHADER,
    fragmentShader: CPO_LIQUID_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uLiquidHeight: { value: initialHeight },
      uTempC: { value: 52.0 },
      uReducedMotion: { value: 0 },
    },
  });
}
