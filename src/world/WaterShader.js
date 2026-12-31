import * as THREE from 'three';
import { PALETTE } from '../config/GameConstants.js';
import { SUN_DIRECTION } from './SkyDome.js';

// Single-draw-call animated river water shader:
// Dual-scrolling procedural normal ripples flowing downstream along river bends,
// Fresnel sky reflection, shallow-to-deep teal-blue water tinting,
// subtle sun specular sparkle, soft bank foam, and matched aerial fog.

export function createWaterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIRECTION.clone() },
      uSunColor: { value: new THREE.Color(0xffe2b3) },
      uShallowColor: { value: new THREE.Color(0x4c8a8d) },
      uDeepColor: { value: new THREE.Color(0x1f4b58) },
      uSkyZenith: { value: new THREE.Color(PALETTE.skyZenith) },
      uSkyHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      uFoamColor: { value: new THREE.Color(0xdce4e0) },
      uFogColor: { value: new THREE.Color(PALETTE.fogColor) },
      uFogNear: { value: 72 },
      uFogFar: { value: 285 },
    },
    vertexShader: `
      attribute vec2 aFlowUv;
      attribute float aDepth;
      attribute float aBankDist;

      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec2 vFlowUv;
      varying float vDepth;
      varying float vBankDist;

      void main() {
        vec3 pos = position;
        float wave =
          sin(aFlowUv.y * 18.0 - uTime * 2.1 + aFlowUv.x * 5.0) * 0.032 +
          cos(aFlowUv.x * 11.0 + aFlowUv.y * 9.0 - uTime * 1.45) * 0.018;
        pos.y += wave * smoothstep(0.0, 0.28, aDepth);

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vFlowUv = aFlowUv;
        vDepth = aDepth;
        vBankDist = aBankDist;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFoamColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;

      varying vec3 vWorldPos;
      varying vec2 vFlowUv;
      varying float vDepth;
      varying float vBankDist;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      // Dual-scrolling procedural ripple heightfield (fine water wavelets, no chunky cells)
      float rippleHeight(vec2 uv, vec2 wp, float t) {
        vec2 uv1 = vec2(uv.x * 7.5, uv.y * 10.5 - t * 0.52);
        vec2 uv2 = vec2(uv.x * 13.0 + wp.x * 0.28, uv.y * 17.5 - t * 0.85);
        vec2 uv3 = wp * 1.35 + vec2(t * 0.22, -t * 0.45);
        float n1 = noise(uv1);
        float n2 = noise(uv2 + vec2(3.7, 9.1));
        float n3 = noise(uv3 + vec2(11.3, 2.5));
        return n1 * 0.46 + n2 * 0.32 + n3 * 0.22;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float eps = 0.08;
        float hC = rippleHeight(vFlowUv, wp, uTime);
        float hX = rippleHeight(vFlowUv + vec2(eps, 0.0), wp + vec2(eps, 0.0), uTime);
        float hZ = rippleHeight(vFlowUv + vec2(0.0, eps), wp + vec2(0.0, eps), uTime);
        // Gentle, natural wave normal tilt (prevents wild orange/navy blotches)
        vec3 N = normalize(vec3((hC - hX) * 0.62, 1.0, (hC - hZ) * 0.62));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        // Rich shallow-to-deep teal-blue river water tinting
        float depthT = smoothstep(0.02, 0.92, vDepth);
        vec3 waterCol = mix(uShallowColor, uDeepColor, depthT);

        // Subtle sunlit caustic glimmer in clear shallows
        float caustic = smoothstep(0.58, 0.86, hC) * (1.0 - depthT) * 0.2;
        waterCol += vec3(0.42, 0.68, 0.66) * caustic;

        // Smooth cool-sky Fresnel reflection (warm golden glow strictly toward sun azimuth)
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 3.2);
        vec3 reflDir = reflect(-V, N);
        float skyH = clamp(reflDir.y, 0.0, 1.0);
        float sunAzimuth = pow(max(dot(reflDir, L), 0.0), 4.0);
        vec3 coolHorizon = mix(uFogColor, vec3(0.62, 0.76, 0.84), 0.45);
        vec3 skyRefl = mix(coolHorizon, uSkyZenith * 1.25, smoothstep(0.0, 0.6, skyH));
        skyRefl = mix(skyRefl, uSunColor * 0.92, sunAzimuth * 0.32);

        vec3 col = mix(waterCol, skyRefl, clamp(fresnel * 0.56 + 0.14, 0.0, 0.68));

        // Crisp, delicate sun specular sparkle dancing across fine ripples
        float ndoth = max(dot(N, H), 0.0);
        float specTight = pow(ndoth, 160.0) * 1.15;
        float specBroad = pow(ndoth, 30.0) * 0.16;
        col += uSunColor * (specTight + specBroad) * smoothstep(0.0, 0.16, vDepth);

        // Soft animated foam ribbon along shallow banks
        float foamNoise = noise(vec2(vFlowUv.x * 11.0, vFlowUv.y * 16.0 - uTime * 0.58));
        float foamNoise2 = noise(wp * 1.25 + vec2(uTime * 0.18, -uTime * 0.52));
        float shoreBand = 1.0 - smoothstep(0.0, 0.32, vDepth);
        float bankRibbon = (1.0 - smoothstep(0.0, 0.2, vBankDist)) * smoothstep(-0.04, 0.08, vDepth);
        float foamMask = smoothstep(0.46, 0.76, foamNoise * 0.65 + foamNoise2 * 0.45 + shoreBand * 0.36);
        float foam = clamp((shoreBand * 0.68 + bankRibbon * 0.45) * foamMask, 0.0, 0.7);
        col = mix(col, uFoamColor, foam);

        // Smooth distance fog matching aerial perspective haze
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = smoothstep(uFogNear, uFogFar, camDist);
        col = mix(col, uFogColor, fogFactor);

        // Crisp soft alpha fade right at wet shore contact edge, rich opaque mid-channel
        float edgeAlpha = smoothstep(0.0, 0.12, vDepth);
        float alpha = mix(0.66, 0.96, depthT) * edgeAlpha + foam * 0.3;
        alpha = clamp(alpha, 0.0, 0.97);
        if (alpha < 0.02) discard;

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
