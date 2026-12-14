import * as THREE from 'three';

const FLOW_PIPE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalDir = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FLOW_PIPE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uHeatRatio;
  uniform vec3 uBaseColor;
  uniform vec3 uFlowColor;
  uniform vec3 uHotColor;

  varying vec2 vUv;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;

  void main() {
    float ndotv = clamp(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.2);

    // Repeating directional chevron-like flow pulses scrolling along pipe length (vUv.x)
    float flowCoord = vUv.x * 14.0 - uTime * uSpeed;
    float wave = smoothstep(0.35, 0.85, fract(flowCoord)) * (1.0 - smoothstep(0.85, 0.99, fract(flowCoord)));
    float secondary = 0.25 * (0.5 + 0.5 * sin(flowCoord * 6.28318));

    vec3 activeTint = mix(uFlowColor, uHotColor, clamp(uHeatRatio, 0.0, 1.0));
    vec3 pipeShade = uBaseColor * (0.55 + 0.45 * ndotv);
    vec3 finalColor = mix(pipeShade, activeTint, clamp(wave * 0.78 + secondary * 0.18, 0.0, 0.92));
    finalColor += activeTint * fresnel * 0.35;

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

export interface FlowPipeMaterialOptions {
  baseColor: string;
  flowColor: string;
  hotColor?: string;
}

export function createFlowPipeMaterial(
  options: FlowPipeMaterialOptions,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FLOW_PIPE_VERTEX_SHADER,
    fragmentShader: FLOW_PIPE_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: 1.2 },
      uHeatRatio: { value: 0 },
      uBaseColor: { value: new THREE.Color(options.baseColor) },
      uFlowColor: { value: new THREE.Color(options.flowColor) },
      uHotColor: { value: new THREE.Color(options.hotColor ?? '#E5484D') },
    },
  });
}
