import {
  DataTexture,
  LinearFilter,
  RepeatWrapping,
  RGFormat,
  type Texture,
  TextureLoader,
} from "three";
import type { PlayArea } from "./play-area";

// The upper half of sky.webp stores night lights, the lower half cloud density.
// Longitude is relative to the game, so the weather stays put as the globe turns.
export const regionalShader = `
  uniform sampler2D regionMap;
  uniform sampler2D sky;
  uniform float weatherMix;
  uniform float regionMix;
  uniform bool regional;
  uniform vec2 meridians;

  vec3 regionalLight(vec3 daylight, vec2 uv) {
    vec2 degrees = texture2D(regionMap, uv).rg * 25.5;
    vec2 outside = .45 * smoothstep(.6, 6., degrees)
                 + .55 * smoothstep(2., 21., degrees);
    float polar = smoothstep(0., .11, min(uv.y, 1. - uv.y));
    vec2 east = smoothstep(-.52, .42, polar * sin((uv.x - meridians) * 6.2831853));
    vec2 weight = vec2(1. - regionMix, regionMix) * outside;
    float fade = weight.x + weight.y;
    if (fade < .001) return daylight;

    float west = dot(weight, 1. - east);
    float lights = textureLod(sky, vec2(uv.x, .501 + .498 * uv.y), 0.).r;
    float clouds = textureLod(sky, vec2(uv.x, .001 + .498 * uv.y), 0.).r;
    float gray = dot(daylight, vec3(.21, .72, .07));
    vec3 night = vec3(.012, .04, .098) + daylight * vec3(.095, .14, .21);
    night += weatherMix * vec3(1., .72, .36) * min(.88, 1.35 * lights);
    vec3 haze = mix(daylight, vec3(gray), .55) * .48 + vec3(.04, .095, .16);
    haze = mix(haze, vec3(.82, .90, .96), weatherMix * clouds * .85);
    return daylight * (1. - fade) + haze * west + night * (fade - west);
  }
`;

export function regionalLight() {
  const field = new Uint8Array(360 * 180 * 2);
  const mask = new DataTexture(field, 360, 180, RGFormat);
  mask.wrapS = RepeatWrapping;
  mask.minFilter = mask.magFilter = LinearFilter;
  const uniforms = {
    regionMap: { value: mask },
    meridians: { value: [0, 0] },
    regionMix: { value: 1 },
    regional: { value: false },
    sky: { value: null as Texture | null },
    weatherMix: { value: 0 },
  };
  let current: PlayArea = null;
  let changed = 0;
  let loaded = 0;
  let invalidate = () => {};

  function setArea(area: PlayArea, lng: number) {
    if (current === area) return;
    // Keep the previous field in red and the new one in green until the
    // camera finishes moving. Zero distance leaves World in full daylight.
    for (let i = 0; i < field.length / 2; i++) {
      field[2 * i] = field[2 * i + 1];
      field[2 * i + 1] = area?.pixels[i] ?? 0;
    }
    mask.needsUpdate = true;
    uniforms.meridians.value = [uniforms.meridians.value[1], lng / 360 + 0.5];
    current = area;
    changed = performance.now();
    uniforms.regional.value = true;
    if (area && !uniforms.sky.value) {
      uniforms.sky.value = new TextureLoader().load("/terrain/sky.webp", () => {
        loaded = performance.now();
        invalidate();
      });
      // Sample the two bands at level zero to prevent mip bleed at the poles.
      uniforms.sky.value.generateMipmaps = false;
      uniforms.sky.value.minFilter = LinearFilter;
      uniforms.sky.value.wrapS = RepeatWrapping;
    }
  }

  function update(now: number, animate: boolean) {
    if (!uniforms.regional.value) return;
    const t = animate ? Math.min(1, (now - changed) / 650) : 1;
    uniforms.regionMix.value = t * t * (3 - 2 * t);
    if (loaded)
      uniforms.weatherMix.value = animate
        ? Math.min(1, (now - loaded) / 360)
        : 1;
    if (t === 1 && !current) uniforms.regional.value = false;
    return t < 1 || (loaded && uniforms.weatherMix.value < 1);
  }

  function dispose() {
    mask.dispose();
    uniforms.sky.value?.dispose();
    uniforms.sky.value = null;
    uniforms.weatherMix.value = 0;
    uniforms.regional.value = false;
    current = null;
    loaded = 0;
    field.fill(0);
  }
  return {
    uniforms,
    setArea,
    update,
    dispose,
    onLoad(callback: () => void) {
      invalidate = callback;
    },
  };
}
