import * as THREE from 'three';
import { PALETTE } from '../config/GameConstants.js';

// Horizon-inspired crisp late-afternoon atmospheric sky dome (1 draw call).
// Features zenith-to-horizon gradient, teal-blue aerial perspective haze band,
// soft Mie solar halo, crisp solar disc, and drifting high-altitude cloud wisps.

export const SUN_DIRECTION = new THREE.Vector3(-0.72, 0.36, 0.59).normalize();

export function createSkyDome() {
  const geo = new THREE.SphereGeometry(360, 32, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIRECTION.clone() },
      uZenith: { value: new THREE.Color(PALETTE.skyZenith) },
      uMid: { value: new THREE.Color(PALETTE.skyMid) },
      uHaze: { value: new THREE.Color(PALETTE.fogColor) },
      uHorizonWarm: { value: new THREE.Color(PALETTE.skyHorizon) },
      uSunColor: { value: new THREE.Color(0xffe7bf) },
      uCloudLight: { value: new THREE.Color(0xf2e4cc) },
      uCloudShade: { value: new THREE.Color(0x88a1b5) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHaze;
      uniform vec3 uHorizonWarm;
      uniform vec3 uSunColor;
      uniform vec3 uCloudLight;
      uniform vec3 uCloudShade;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbmCloud(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 3; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.07 + vec2(17.1, 9.2);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 sun = normalize(uSunDir);
        float h = clamp(d.y, 0.0, 1.0);
        float sunCos = max(dot(d, sun), 0.0);

        // Teal-blue aerial perspective haze near horizon rising to crisp cerulean zenith
        vec3 sky = mix(uHaze, uMid, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uZenith, smoothstep(0.24, 0.86, h));

        // Warm golden horizon glow weighted softly toward the sun azimuth
        float horizonBand = pow(1.0 - h, 4.2);
        float azimuthGlow = 0.28 + 0.72 * pow(sunCos, 1.8);
        sky = mix(sky, uHorizonWarm, horizonBand * azimuthGlow * 0.76);

        // Subtle high-altitude drifting cirrus / wispy clouds (only above horizon)
        if (d.y > 0.02) {
          vec2 cloudUv = d.xz / (d.y + 0.22) * 1.15;
          vec2 drift = vec2(uTime * 0.011, uTime * 0.004);
          float c1 = fbmCloud(cloudUv + drift);
          float c2 = fbmCloud(cloudUv * 2.1 - drift * 0.6 + vec2(4.2, 8.7));
          float wisps = smoothstep(0.42, 0.74, c1 * 0.76 + c2 * 0.34);
          float horizonFade = smoothstep(0.03, 0.22, d.y) * (1.0 - smoothstep(0.84, 1.0, h) * 0.28);
          float density = wisps * horizonFade * 0.78;

          // Silver/gold backlit rim toward sun, cool sky-blue shadow base away from sun
          float rim = pow(sunCos, 2.6) * 0.6 + 0.35 * (1.0 - c2);
          vec3 cloudCol = mix(uCloudShade, uCloudLight, clamp(rim, 0.0, 1.0));
          cloudCol = mix(cloudCol, uHorizonWarm, horizonBand * 0.42);
          sky = mix(sky, cloudCol, density);
        }

        // Mie forward-scattering solar halo + crisp subtle solar disc
        float halo = pow(sunCos, 10.0) * 0.2 + pow(sunCos, 64.0) * 0.3;
        float disc = smoothstep(0.9972, 0.9990, dot(d, sun));
        sky += uSunColor * (halo + disc * 1.05);

        // Ground hemisphere blends smoothly into aerial haze below horizon
        vec3 belowCol = mix(uHaze, vec3(0.32, 0.37, 0.38), smoothstep(0.0, -0.35, d.y));
        sky = d.y < 0.0 ? mix(sky, belowCol, smoothstep(0.0, -0.14, d.y)) : sky;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sky_dome';
  mesh.frustumCulled = false;

  return {
    mesh,
    sunDir: SUN_DIRECTION,
    update(time, playerPos) {
      mat.uniforms.uTime.value = time;
      if (playerPos) {
        mesh.position.set(playerPos.x, playerPos.y - 6, playerPos.z);
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
