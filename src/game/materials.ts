import type { AtmosphereState } from './atmosphere';
import type { WeatherMode } from './types';

export interface PostProcessState {
  bloomThreshold: number;
  bloomStrength: number;
  bloomRadius: number;
  contrast: number;
  saturation: number;
  vignetteDarkness: number;
  grainAmount: number;
}

export interface AsphaltPbrParams {
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  roadTintHex: number;
  apronTintHex: number;
  secRoadTintHex: number;
}

export interface BuildingEmissiveParams {
  techIntensity: number;
  commercialIntensity: number;
  residentialIntensity: number;
  graniteWarmthIntensity: number;
}

/**
 * Converts a single-channel tileable grayscale height array (length = width * height,
 * values 0..255) into a wrapped tangent-space normal RGBA buffer (length = width * height * 4)
 * using a 3x3 Sobel filter.
 *
 * Orientation matches Three.js `CanvasTexture` (`flipY = true`, `TangentSpaceNormalMap`):
 * - R encodes +X tangent normal: (-dh/dx)
 * - G encodes +Y tangent normal (+V points upward, opposite canvas +Y downward: +dh/dCanvasY)
 * - B encodes +Z outward normal
 */
export function heightDataToNormalRgba(
  heights: Uint8ClampedArray | Uint8Array | number[],
  width: number,
  height: number,
  strength = 2.0,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  if (width <= 0 || height <= 0) return out;

  const sample = (x: number, y: number): number => {
    const wx = ((x % width) + width) % width;
    const wy = ((y % height) + height) % height;
    return (heights[wy * width + wx] ?? 128) / 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      const nx = -dX * strength;
      const ny = dY * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * width + x) * 4;
      out[idx] = Math.round(((nx * invLen) * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round(((ny * invLen) * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  return out;
}

/**
 * Computes Look-Bible calibrated bloom + subtle filmic grade parameters per time of day & weather.
 */
export function computePostProcessState(atmo: AtmosphereState): PostProcessState {
  const isRain = atmo.weather === 'rain';
  switch (atmo.timeOfDay) {
    case 'night':
      return {
        bloomThreshold: 0.90,
        bloomStrength: isRain ? 0.52 : 0.44,
        bloomRadius: 0.45,
        contrast: 1.08,
        saturation: isRain ? 0.94 : 0.96,
        vignetteDarkness: 0.24,
        grainAmount: 0.030,
      };
    case 'dusk':
      return {
        bloomThreshold: 0.95,
        bloomStrength: isRain ? 0.42 : 0.30,
        bloomRadius: 0.42,
        contrast: 1.07,
        saturation: 0.97,
        vignetteDarkness: 0.22,
        grainAmount: 0.026,
      };
    case 'golden-hour':
      return {
        bloomThreshold: 1.08,
        bloomStrength: isRain ? 0.34 : 0.15,
        bloomRadius: 0.38,
        contrast: 1.07,
        saturation: isRain ? 0.94 : 0.97,
        vignetteDarkness: 0.20,
        grainAmount: 0.022,
      };
    case 'afternoon':
    case 'morning':
    default:
      return {
        bloomThreshold: 1.18,
        bloomStrength: isRain ? 0.28 : 0.10,
        bloomRadius: 0.34,
        contrast: 1.07,
        saturation: isRain ? 0.93 : 0.96,
        vignetteDarkness: 0.19,
        grainAmount: 0.020,
      };
  }
}

/**
 * Calibrated dry vs rain asphalt parameters matching LOOK_BIBLE.md Section 2D.
 */
export function getAsphaltPbrParams(weather: WeatherMode): AsphaltPbrParams {
  if (weather === 'rain') {
    return {
      roughness: 0.24,
      metalness: 0.08,
      clearcoat: 0.58,
      clearcoatRoughness: 0.08,
      roadTintHex: 0x747b86,
      apronTintHex: 0x707782,
      secRoadTintHex: 0x7a818c,
    };
  }
  return {
    roughness: 0.86,
    metalness: 0.04,
    clearcoat: 0.0,
    clearcoatRoughness: 0.14,
    roadTintHex: 0xffffff,
    apronTintHex: 0xffffff,
    secRoadTintHex: 0xffffff,
  };
}

/**
 * Computes window & floodlight emissive intensities for skyline & Darshini facades.
 */
export function computeBuildingEmissiveParams(atmo: AtmosphereState): BuildingEmissiveParams {
  const rainBoost = atmo.weather === 'rain' ? 0.16 : 0;
  switch (atmo.timeOfDay) {
    case 'night':
      return {
        techIntensity: 1.25,
        commercialIntensity: 1.38,
        residentialIntensity: 1.15,
        graniteWarmthIntensity: 0.88,
      };
    case 'dusk':
      return {
        techIntensity: 0.92 + rainBoost,
        commercialIntensity: 1.05 + rainBoost,
        residentialIntensity: 0.82 + rainBoost,
        graniteWarmthIntensity: 0.55,
      };
    case 'golden-hour':
      return {
        techIntensity: 0.32 + rainBoost,
        commercialIntensity: 0.42 + rainBoost,
        residentialIntensity: 0.26 + rainBoost,
        graniteWarmthIntensity: 0.24,
      };
    case 'afternoon':
    case 'morning':
    default:
      return {
        techIntensity: 0.10 + rainBoost,
        commercialIntensity: 0.14 + rainBoost,
        residentialIntensity: 0.08 + rainBoost,
        graniteWarmthIntensity: 0.14,
      };
  }
}

export const FilmicGradeShader = {
  name: 'FilmicGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.06 },
    uSaturation: { value: 0.96 },
    uVignette: { value: 0.20 },
    uGrain: { value: 0.024 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Subtle filmic saturation & midtone contrast around 0.5
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

      // Gentle peripheral lens vignette (preserves center clarity)
      vec2 centered = vUv - 0.5;
      float dist = dot(centered, centered);
      float vig = smoothstep(0.18, 0.72, dist);
      col *= 1.0 - vig * uVignette;

      // Subtle high-frequency photographic grain
      float n = (hash12(gl_FragCoord.xy) - 0.5) * uGrain;
      col = clamp(col + n, 0.0, 1.0);

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};
