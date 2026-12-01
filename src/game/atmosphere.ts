import * as THREE from 'three';
import type { TimeOfDayId, WeatherMode } from './types';

export const TIME_OF_DAY_ORDER: TimeOfDayId[] = [
  'morning',
  'afternoon',
  'golden-hour',
  'dusk',
  'night',
];

export const TIME_OF_DAY_LABELS: Record<TimeOfDayId, string> = {
  morning: 'Morning',
  afternoon: 'Midday',
  'golden-hour': 'Golden Hr',
  dusk: 'Coral Dusk',
  night: 'Night',
};

export const TIME_OF_DAY_ICONS: Record<TimeOfDayId, string> = {
  morning: '🌤',
  afternoon: '☀',
  'golden-hour': '🌅',
  dusk: '🌇',
  night: '🌙',
};

export interface AtmosphereState {
  timeOfDay: TimeOfDayId;
  weather: WeatherMode;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunDir: { x: number; y: number; z: number };
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  fogHex: number;
  fogDensity: number;
  skyZenithHex: number;
  skyHorizonHex: number;
  groundBounceHex: number;
  sunGlowHex: number;
  cloudTintHex: number;
  cloudOpacity: number;
  starStrength: number;
  skyTurbidity: number;
  skyRayleigh: number;
  skyMie: number;
  skyMieG: number;
  usePhysicalSky: boolean;
  exposure: number;
  envIntensity: number;
  lampsOn: boolean;
  lampEmissiveIntensity: number;
  headlightsOn: boolean;
  isNight: boolean;
}

interface BaseTimePreset {
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  fogHex: number;
  fogDensity: number;
  skyZenithHex: number;
  skyHorizonHex: number;
  groundBounceHex: number;
  sunGlowHex: number;
  cloudTintHex: number;
  cloudOpacity: number;
  starStrength: number;
  skyTurbidity: number;
  skyRayleigh: number;
  skyMie: number;
  skyMieG: number;
  usePhysicalSky: boolean;
  exposure: number;
  envIntensity: number;
  lampsOn: boolean;
  lampEmissiveIntensity: number;
  headlightsOn: boolean;
  isNight: boolean;
}

const BASE_PRESETS: Record<TimeOfDayId, BaseTimePreset> = {
  morning: {
    sunElevationDeg: 34,
    sunAzimuthDeg: 116,
    sunColorHex: 0xffe4bc,
    sunIntensity: 1.24,
    hemiSkyHex: 0x85bbe8,
    hemiGroundHex: 0x41592b,
    hemiIntensity: 0.56,
    fogHex: 0x99bfe0,
    fogDensity: 0.00046,
    skyZenithHex: 0x1a68cc,
    skyHorizonHex: 0x99bfe0,
    groundBounceHex: 0x42522f,
    sunGlowHex: 0xffecc7,
    cloudTintHex: 0xeaf0f6,
    cloudOpacity: 0.28,
    starStrength: 0,
    skyTurbidity: 2.0,
    skyRayleigh: 1.65,
    skyMie: 0.0016,
    skyMieG: 0.74,
    usePhysicalSky: true,
    exposure: 0.85,
    envIntensity: 0.55,
    lampsOn: false,
    lampEmissiveIntensity: 0.2,
    headlightsOn: false,
    isNight: false,
  },
  afternoon: {
    sunElevationDeg: 56,
    sunAzimuthDeg: 98,
    sunColorHex: 0xfff1dc,
    sunIntensity: 1.26,
    hemiSkyHex: 0x82b4e3,
    hemiGroundHex: 0x435135,
    hemiIntensity: 0.58,
    fogHex: 0x9ec0de,
    fogDensity: 0.00048,
    skyZenithHex: 0x326eb5,
    skyHorizonHex: 0x9ec0de,
    groundBounceHex: 0x4a5046,
    sunGlowHex: 0xfff5e0,
    cloudTintHex: 0xe8eef4,
    cloudOpacity: 0.30,
    starStrength: 0,
    skyTurbidity: 2.2,
    skyRayleigh: 1.35,
    skyMie: 0.0018,
    skyMieG: 0.74,
    usePhysicalSky: true,
    exposure: 0.84,
    envIntensity: 0.56,
    lampsOn: false,
    lampEmissiveIntensity: 0.15,
    headlightsOn: false,
    isNight: false,
  },
  'golden-hour': {
    sunElevationDeg: 15.5,
    sunAzimuthDeg: 128,
    sunColorHex: 0xffcf8e,
    sunIntensity: 1.72,
    hemiSkyHex: 0x769ec9,
    hemiGroundHex: 0x405924,
    hemiIntensity: 0.60,
    fogHex: 0xd9b68e,
    fogDensity: 0.00095,
    skyZenithHex: 0x2b679c,
    skyHorizonHex: 0xe8ab56,
    groundBounceHex: 0x4f412f,
    sunGlowHex: 0xffbe64,
    cloudTintHex: 0xf5d6a6,
    cloudOpacity: 0.44,
    starStrength: 0,
    skyTurbidity: 6.8,
    skyRayleigh: 2.45,
    skyMie: 0.010,
    skyMieG: 0.88,
    usePhysicalSky: true,
    exposure: 0.92,
    envIntensity: 0.64,
    lampsOn: false,
    lampEmissiveIntensity: 0.35,
    headlightsOn: false,
    isNight: false,
  },
  dusk: {
    sunElevationDeg: 4.5,
    sunAzimuthDeg: 132,
    sunColorHex: 0xff9866,
    sunIntensity: 1.15,
    hemiSkyHex: 0x61729c,
    hemiGroundHex: 0x252a36,
    hemiIntensity: 0.58,
    fogHex: 0xa66f6d,
    fogDensity: 0.00125,
    skyZenithHex: 0x1c3659,
    skyHorizonHex: 0xe38067,
    groundBounceHex: 0x2b2530,
    sunGlowHex: 0xf27d4e,
    cloudTintHex: 0xe89680,
    cloudOpacity: 0.54,
    starStrength: 0.18,
    skyTurbidity: 9.2,
    skyRayleigh: 3.1,
    skyMie: 0.015,
    skyMieG: 0.90,
    usePhysicalSky: true,
    exposure: 0.90,
    envIntensity: 0.54,
    lampsOn: true,
    lampEmissiveIntensity: 1.75,
    headlightsOn: true,
    isNight: false,
  },
  night: {
    sunElevationDeg: 38,
    sunAzimuthDeg: 145,
    sunColorHex: 0x99bef5,
    sunIntensity: 0.68,
    hemiSkyHex: 0x35508a,
    hemiGroundHex: 0x182130,
    hemiIntensity: 0.54,
    fogHex: 0x0f1729,
    fogDensity: 0.00145,
    skyZenithHex: 0x060b14,
    skyHorizonHex: 0x18233b,
    groundBounceHex: 0x151c2b,
    sunGlowHex: 0xb8c5d9,
    cloudTintHex: 0x222e45,
    cloudOpacity: 0.34,
    starStrength: 0.9,
    skyTurbidity: 2.0,
    skyRayleigh: 0.4,
    skyMie: 0.002,
    skyMieG: 0.65,
    usePhysicalSky: false,
    exposure: 0.92,
    envIntensity: 0.48,
    lampsOn: true,
    lampEmissiveIntensity: 2.8,
    headlightsOn: true,
    isNight: true,
  },
};

export function computeSunDirection(
  elevationDeg: number,
  azimuthDeg: number,
): { x: number; y: number; z: number } {
  const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
  const theta = THREE.MathUtils.degToRad(azimuthDeg);
  const sinPhi = Math.sin(phi);
  const x = sinPhi * Math.sin(theta);
  const y = Math.cos(phi);
  const z = sinPhi * Math.cos(theta);
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

export function computeAtmosphereState(
  timeOfDay: TimeOfDayId,
  weather: WeatherMode,
): AtmosphereState {
  const base = BASE_PRESETS[timeOfDay];
  const isRain = weather === 'rain';

  if (!isRain) {
    return {
      timeOfDay,
      weather,
      ...base,
      sunDir: computeSunDirection(base.sunElevationDeg, base.sunAzimuthDeg),
    };
  }

  const darkRain = timeOfDay === 'night' || timeOfDay === 'dusk';
  const sunElev = darkRain ? 34 : 42;
  const sunAz = base.sunAzimuthDeg;
  return {
    timeOfDay,
    weather,
    sunElevationDeg: sunElev,
    sunAzimuthDeg: sunAz,
    sunDir: computeSunDirection(sunElev, sunAz),
    sunColorHex: darkRain ? 0x89addc : 0xaac0d9,
    sunIntensity: darkRain ? 0.90 : 0.88,
    hemiSkyHex: darkRain ? 0x3b4d66 : 0x586b82,
    hemiGroundHex: darkRain ? 0x202b3d : 0x202b3b,
    hemiIntensity: darkRain ? 0.72 : 0.66,
    fogHex: darkRain ? 0x162033 : 0x354559,
    fogDensity: darkRain ? 0.0028 : 0.0030,
    skyZenithHex: darkRain ? 0x0a101d : 0x202e40,
    skyHorizonHex: darkRain ? 0x1a2942 : 0x3d4f63,
    groundBounceHex: darkRain ? 0x182333 : 0x1f2a38,
    sunGlowHex: darkRain ? 0x58687d : 0x8493a6,
    cloudTintHex: darkRain ? 0x1b273b : 0x3f4c5e,
    cloudOpacity: 0.76,
    starStrength: 0,
    skyTurbidity: 10,
    skyRayleigh: 1.0,
    skyMie: 0.02,
    skyMieG: 0.6,
    usePhysicalSky: false,
    exposure: darkRain ? 0.98 : 0.90,
    envIntensity: darkRain ? 0.62 : 0.56,
    lampsOn: true,
    lampEmissiveIntensity: darkRain ? 3.0 : 2.3,
    headlightsOn: true,
    isNight: darkRain,
  };
}

const _zenithCol = new THREE.Color();
const _horizonCol = new THREE.Color();
const _groundCol = new THREE.Color();
const _sunCol = new THREE.Color();
const _pxCol = new THREE.Color();

export function createOutdoorEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  atmo: AtmosphereState,
): THREE.Texture {
  const width = 256;
  const height = 128;
  const data = new Uint8Array(width * height * 4);

  _zenithCol.setHex(atmo.skyZenithHex);
  _horizonCol.setHex(atmo.skyHorizonHex);
  _groundCol.setHex(atmo.groundBounceHex);
  _sunCol.setHex(atmo.sunGlowHex);

  const sx = atmo.sunDir.x;
  const sy = atmo.sunDir.y;
  const sz = atmo.sunDir.z;

  for (let y = 0; y < height; y++) {
    // v = 1 at top (zenith), 0 at bottom (nadir)
    const v = 1 - (y + 0.5) / height;
    const phi = (1 - v) * Math.PI; // 0 = +Y zenith, PI = -Y nadir
    const sinPhi = Math.sin(phi);
    const dirY = Math.cos(phi);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const theta = u * Math.PI * 2;
      const dirX = -sinPhi * Math.sin(theta);
      const dirZ = -sinPhi * Math.cos(theta);

      if (dirY >= 0) {
        // Sky hemisphere: smooth warm/hazy horizon falloff toward zenith
        const t = Math.pow(dirY, 0.55);
        _pxCol.copy(_horizonCol).lerp(_zenithCol, t);

        const dot = Math.max(0, dirX * sx + dirY * sy + dirZ * sz);
        const halo = Math.pow(dot, 8) * (atmo.weather === 'rain' ? 0.14 : 0.35);
        const disc = Math.pow(dot, 44) * (atmo.isNight ? 0.35 : 0.65);
        _pxCol.r = Math.min(1, _pxCol.r + _sunCol.r * (halo + disc));
        _pxCol.g = Math.min(1, _pxCol.g + _sunCol.g * (halo + disc));
        _pxCol.b = Math.min(1, _pxCol.b + _sunCol.b * (halo + disc));
      } else {
        // Ground hemisphere bounce (darker tarmac + park foliage reflection)
        const t = Math.pow(-dirY, 0.45);
        _pxCol.copy(_horizonCol).lerp(_groundCol, Math.min(1, 0.35 + t * 0.65));
      }

      const idx = (y * width + x) * 4;
      data[idx] = Math.round(Math.max(0, Math.min(1, _pxCol.r)) * 255);
      data[idx + 1] = Math.round(Math.max(0, Math.min(1, _pxCol.g)) * 255);
      data[idx + 2] = Math.round(Math.max(0, Math.min(1, _pxCol.b)) * 255);
      data[idx + 3] = 255;
    }
  }

  const equirect = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;
  equirect.magFilter = THREE.LinearFilter;
  equirect.minFilter = THREE.LinearFilter;
  equirect.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTarget = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return envTarget.texture;
}

export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
    uniforms: {
      uZenith: { value: new THREE.Color(0x2e6ea6) },
      uHorizon: { value: new THREE.Color(0xf4b860) },
      uGround: { value: new THREE.Color(0x5b4b36) },
      uSunDir: { value: new THREE.Vector3(0.75, 0.27, -0.58).normalize() },
      uSunGlowColor: { value: new THREE.Color(0xffc870) },
      uCloudTint: { value: new THREE.Color(0xffe1b0) },
      uCloudOpacity: { value: 0.44 },
      uStarStrength: { value: 0.0 },
      uFullSkyMix: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlowColor;
      uniform vec3 uCloudTint;
      uniform float uCloudOpacity;
      uniform float uStarStrength;
      uniform float uFullSkyMix;
      uniform float uTime;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float val = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          val += amp * noise2D(p);
          p = p * 2.04 + vec2(17.1, 31.7);
          amp *= 0.5;
        }
        return val;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = dir.y;

        // Atmospheric sky gradient (active at night and heavy rain when Sky.js is off)
        float skyT = pow(clamp(elev, 0.0, 1.0), 0.52);
        vec3 baseSky = mix(uHorizon, uZenith, skyT);
        if (elev < 0.0) {
          baseSky = mix(uHorizon, uGround, clamp(-elev * 4.5, 0.0, 1.0));
        }

        // Moon / sun atmospheric scatter when Sky.js is hidden
        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        baseSky += uSunGlowColor * pow(sunDot, 12.0) * 0.25 * uFullSkyMix;
        baseSky += uSunGlowColor * smoothstep(0.9985, 0.9996, sunDot) * 0.85 * uFullSkyMix;

        // Subtle procedural night stars above horizon
        if (uStarStrength > 0.01 && elev > 0.06) {
          vec2 starUv = floor(dir.xz / max(0.18, elev + 0.14) * 140.0);
          float s = hash21(starUv);
          float starMask = smoothstep(0.994, 0.9995, s) * smoothstep(0.06, 0.35, elev);
          float twinkle = 0.72 + 0.28 * sin(uTime * 1.8 + s * 60.0);
          baseSky += vec3(0.85, 0.92, 1.0) * starMask * uStarStrength * twinkle;
        }

        // High-altitude wispy Bengaluru cumulus/stratus cloud bands
        float cloudAlpha = 0.0;
        vec3 cloudCol = uCloudTint;
        if (elev > 0.025) {
          vec2 cloudUv = dir.xz / (elev + 0.16) * 0.95 + vec2(uTime * 0.0045, uTime * 0.002);
          float n = fbm(cloudUv);
          float horizonFade = smoothstep(0.025, 0.22, elev) * (1.0 - smoothstep(0.65, 0.98, elev) * 0.45);
          cloudAlpha = smoothstep(0.46, 0.78, n) * uCloudOpacity * horizonFade;
          float silverLining = pow(sunDot, 5.0) * 0.45;
          cloudCol = mix(uCloudTint, uSunGlowColor, clamp(silverLining, 0.0, 0.75));
        }

        if (uFullSkyMix > 0.5) {
          vec3 finalCol = mix(baseSky, cloudCol, cloudAlpha);
          gl_FragColor = vec4(finalCol, 1.0);
        } else {
          gl_FragColor = vec4(cloudCol, cloudAlpha);
        }

        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function syncSkyDomeMaterial(
  mat: THREE.ShaderMaterial,
  atmo: AtmosphereState,
  elapsedTime: number,
): void {
  const u = mat.uniforms;
  (u.uZenith.value as THREE.Color).setHex(atmo.skyZenithHex);
  (u.uHorizon.value as THREE.Color).setHex(atmo.skyHorizonHex);
  (u.uGround.value as THREE.Color).setHex(atmo.groundBounceHex);
  (u.uSunDir.value as THREE.Vector3).set(atmo.sunDir.x, atmo.sunDir.y, atmo.sunDir.z);
  (u.uSunGlowColor.value as THREE.Color).setHex(atmo.sunGlowHex);
  (u.uCloudTint.value as THREE.Color).setHex(atmo.cloudTintHex);
  u.uCloudOpacity.value = atmo.cloudOpacity;
  u.uStarStrength.value = atmo.starStrength;
  u.uFullSkyMix.value = atmo.usePhysicalSky ? 0.0 : 1.0;
  u.uTime.value = elapsedTime;
}
