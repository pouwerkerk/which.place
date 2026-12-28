import {
  ImageBitmapLoader,
  PerspectiveCamera,
  Raycaster,
  ShaderMaterial,
  Sphere,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { regionalLight, regionalShader } from "./regional-light";

// WebGL2 guarantees 16 fragment texture units. Reserve two for the atlas
// fade and two for regional lighting.
const SLOTS = 12;
const SIZE = 900;
const GUTTER = 4;
const DETAIL_COLUMNS = 24;
const loader = new TextureLoader();

export function createTerrain(projection?: string) {
  const textures: (Texture | null)[] = Array(SLOTS).fill(null);
  const bounds = Array.from({ length: SLOTS }, () => new Vector4(0, 0, 0, 0));
  const light = regionalLight();
  const material = new ShaderMaterial({
    uniforms: {
      ...light.uniforms,
      atlas: { value: null },
      preview: { value: null },
      atlasMix: { value: 1 },
      ready: { value: false },
      tiles: { value: textures },
      bounds: { value: bounds },
      neighbors: { value: bounds.map((b) => b.clone()) },
    },
    vertexShader:
      projection ??
      `
      varying vec3 n, eye;
      varying vec2 coord;
      void main() {
        vec4 pos = modelViewMatrix * vec4(position, 1.);
        eye = -pos.xyz;
        n = normalMatrix * normal;
        coord = uv;
        gl_Position = projectionMatrix * pos;
      }`,
    fragmentShader: `
      varying vec3 n, eye;
      ${projection ? "varying vec2 projected; varying float polarY; uniform float fold;" : "varying vec2 coord;"}
      uniform sampler2D atlas;
      uniform sampler2D preview;
      uniform float atlasMix;
      uniform bool ready;
      uniform sampler2D tiles[${SLOTS}];
      uniform vec4 bounds[${SLOTS}];
      uniform vec4 neighbors[${SLOTS}];

      ${regionalShader}

      // Approximate a Mitchell cubic filter with five bilinear samples. The
      // tile gutter supplies the neighboring texels across each boundary.
      vec3 upsample(sampler2D tile, vec2 uv) {
        const float size = ${SIZE + GUTTER * 2}.;
        vec2 pixel = uv * size - 0.5;
        vec2 base = floor(pixel) + 0.5;
        vec2 t = fract(pixel);
        vec2 left = (1.0 - t) * (1.0 - t) * (1.0 - 7.0 * t) / 18.0;
        vec2 right = t * t * (7.0 * t - 6.0) / 18.0;
        vec2 mid = 1.0 - left - right;
        vec2 offset = (1.0 + t * (9.0 + t * (27.0 - 21.0 * t))) / (18.0 * mid);
        vec2 center = (base + offset) / size;
        vec2 lo = (base - 1.0) / size;
        vec2 hi = (base + 2.0) / size;
        vec3 c = textureLod(tile, center, 0.0).rgb * mid.x * mid.y;
        c += textureLod(tile, vec2(lo.x, center.y), 0.0).rgb * left.x * mid.y;
        c += textureLod(tile, vec2(hi.x, center.y), 0.0).rgb * right.x * mid.y;
        c += textureLod(tile, vec2(center.x, lo.y), 0.0).rgb * mid.x * left.y;
        c += textureLod(tile, vec2(center.x, hi.y), 0.0).rgb * mid.x * right.y;
        // Normalize after omitting the four small corner weights.
        return c / (mid.x + mid.y - mid.x * mid.y);
      }

      void main() {
        ${
          projection
            ? `
        vec2 coord = projected;
        if (fold == 0.) coord.y = .5 + atan(sinh(projected.y)) / 3.14159265;
        `
            : ""
        }
        vec2 dx = dFdx(coord), dy = dFdy(coord);
        ${projection ? "coord.x = fract(coord.x);" : ""}
        vec3 c = ready ? textureGrad(atlas, coord, dx, dy).rgb : vec3(.09,.31,.49);
        if (atlasMix < 1.) c = mix(textureGrad(preview, coord, dx, dy).rgb, c, atlasMix);
        // Each slot holds a tile's lower left UV, column count and fade.
        // Sampler array indices must be compile-time constants on WebGL2.
        ${Array.from(
          { length: SLOTS },
          (_, i) => `{
          vec4 b = bounds[${i}];
          vec2 scale = vec2(b.z, b.z * .5);
          vec2 uv = (coord - b.xy) * scale;
          if (b.w > 0. && all(greaterThanEqual(uv,vec2(0.))) && all(lessThan(uv,vec2(1.)))) {
            const float inset = ${GUTTER}. / ${SIZE + GUTTER * 2}.;
            vec2 st = inset + uv * (1. - 2. * inset);
            vec2 gx = dx * scale * (1. - 2. * inset);
            vec2 gy = dy * scale * (1. - 2. * inset);
            // Only reconstruct magnified pixels at the finest level. Keep
            // hardware filtering at grazing angles and on the smaller tiles.
            float footprint = max(length(gx), length(gy)) * ${SIZE + GUTTER * 2}.;
            float amount = b.z == ${DETAIL_COLUMNS}. ? 1. - smoothstep(.45, .9, footprint) : 0.;
            vec3 detail = vec3(0.);
            if (amount < 1.) detail = textureGrad(tiles[${i}], st, gx, gy).rgb;
            if (amount > 0.) detail = mix(detail, upsample(tiles[${i}], st), amount);
            // Feather only exposed edges where the neighboring tile is unavailable.
            vec4 edge = max(neighbors[${i}], smoothstep(0., .11, vec4(uv, 1. - uv)));
            c = mix(c, detail, b.w * min(min(edge.x, edge.y), min(edge.z, edge.w)));
          }
        }`,
        ).join("\n")}
        // Incarta's daylight and rim, with the view ray for a perspective camera.
        vec3 N = normalize(n);
        float l = dot(N, normalize(vec3(-.45,.61,.68)));
        float f = 1. - clamp(dot(N,normalize(eye)),0.,1.);
        c = c * (.60 + .50 * smoothstep(-.44,.98,l)) + vec3(.01,.012,.026);
        if (regional) c = regionalLight(c, coord);
        c = mix(c,vec3(.04,.22,.38),.35*pow(f,1.6));
        c += pow(f,3.)*vec3(.30,.59,.66) + vec3(.12,.17,.22)*pow(f,8.);
        gl_FragColor = vec4(c,1.);
        ${
          projection
            ? `
        // Mercator stretches the poles without bound on tall screens.
        float edge = smoothstep(polarY > 0. ? 2.45 : 1.55, 3.14159265, abs(polarY));
        gl_FragColor *= 1. - edge;
        `
            : ""
        }
      }`,
  });
  return { material, light };
}

type Tile = {
  key: string;
  x: number;
  y: number;
  columns: number;
  priority: number;
};

// Intersect rays with the sphere itself, without raycasting the country meshes.
// Sample the viewport rather than a longitude rectangle, including at the poles.
export function visibleTiles(
  camera: PerspectiveCamera,
  radius: number,
): Tile[] {
  const altitude = camera.position.length() / radius - 1;
  if (altitude > 1.15) return [];
  const columns = altitude < 0.5 ? DETAIL_COLUMNS : 12;
  const rows = columns / 2;
  const sphere = new Sphere(new Vector3(), radius);
  const ray = new Raycaster();
  const point = new Vector3();
  const screen = new Vector2();
  const tiles = new Map<string, Tile>();
  for (let i = -10; i <= 10; i++) {
    for (let j = -7; j <= 7; j++) {
      screen.set(i / 10, j / 7);
      ray.setFromCamera(screen, camera);
      if (!ray.ray.intersectSphere(sphere, point)) continue;
      const u = Math.atan2(point.x, point.z) / (2 * Math.PI) + 0.5;
      const v =
        Math.acos(Math.max(-1, Math.min(1, point.y / radius))) / Math.PI;
      const x = Math.floor(u * columns) % columns;
      const y = Math.min(rows - 1, Math.floor(v * rows));
      const key = `${columns}/${x}-${y}`;
      const tile = tiles.get(key) ?? { key, x, y, columns, priority: 0 };
      tile.priority += 1 / (0.1 + screen.lengthSq());
      tiles.set(key, tile);
    }
  }
  return [...tiles.values()]
    .sort((a, b) => b.priority - a.priority)
    .slice(0, SLOTS);
}

// Uploading the 4096px atlas as an HTML image can block the first
// keystroke while WebGL decodes it. Prepare the pixels asynchronously
// and flip them here because WebGL ignores flipY for ImageBitmaps.
function loadAtlas(ready: (texture: Texture) => void, failed: () => void) {
  const url = "/terrain/atlas.webp";
  if (typeof createImageBitmap !== "function") {
    loader.load(url, ready, undefined, failed);
    return;
  }
  const bitmaps = new ImageBitmapLoader();
  bitmaps.setOptions({ imageOrientation: "flipY" });
  bitmaps.load(
    url,
    (bitmap) => {
      const texture = new Texture(bitmap);
      texture.needsUpdate = true;
      texture.addEventListener("dispose", () => bitmap.close());
      ready(texture);
    },
    undefined,
    failed,
  );
}

type Overview =
  | { status: "loading" | "preview" | "atlas" | "failed" | "disposed" }
  | { status: "fading"; since: number };

export function attachTerrain(
  { material, light }: ReturnType<typeof createTerrain>,
  onError: () => void,
  invalidate: () => void = () => {},
) {
  light.onLoad(invalidate);
  const { atlas, ready, preview, atlasMix, tiles, bounds } = material.uniforms;
  const textures: (Texture | null)[] = tiles.value;
  const rects: Vector4[] = bounds.value;
  const neighbors: Vector4[] = material.uniforms.neighbors.value;
  const slots = new Map<string, number>();
  const pending = new Set<string>();
  const start = new Float64Array(SLOTS);
  let wanted: Tile[] = [];
  let overview: Overview = { status: "loading" };
  let timer: number;
  const fade = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 240;
  let failures = 0;
  function failed() {
    failures++;
    if (overview.status === "loading" && failures === 2) {
      overview = { status: "failed" };
      onError();
    }
  }

  // Only the preview is preloaded so the atlas does not compete with game code.
  // A cached atlas can still win the race.
  loader.load(
    "/terrain/preview.webp",
    (texture) => {
      if (overview.status !== "loading") {
        texture.dispose();
        return;
      }
      overview = { status: "preview" };
      atlas.value = texture;
      ready.value = true;
      invalidate();
    },
    undefined,
    failed,
  );
  loadAtlas(
    (texture) => {
      if (overview.status === "disposed") {
        texture.dispose();
        return;
      }
      if (overview.status === "preview" && fade) {
        preview.value = atlas.value;
        atlasMix.value = 0;
        overview = { status: "fading", since: performance.now() };
      } else {
        overview = { status: "atlas" };
        atlas.value?.dispose();
      }
      texture.anisotropy = 4;
      atlas.value = texture;
      ready.value = true;
      invalidate();
    },
    failed,
  );

  material.onBeforeRender = () => {
    const now = performance.now();
    if (light.update(now, fade > 0)) invalidate();
    if (overview.status === "fading") {
      invalidate();
      atlasMix.value = Math.min(1, (now - overview.since) / fade);
      if (atlasMix.value === 1) {
        preview.value.dispose();
        preview.value = null;
        overview = { status: "atlas" };
      }
    }
    slots.forEach((i) => {
      if (rects[i].w < 1) {
        rects[i].w = fade ? Math.min(1, (now - start[i]) / fade) : 1;
        invalidate();
      }
    });
  };

  function updateEdges() {
    for (const { key, x, y, columns } of wanted) {
      const index = slots.get(key);
      if (index === undefined) continue;
      const has = (dx: number, dy: number) =>
        Number(
          slots.has(`${columns}/${(x + dx + columns) % columns}-${y + dy}`),
        );
      neighbors[index].set(has(-1, 0), has(0, 1), has(1, 0), has(0, -1));
    }
  }

  function pump() {
    if (overview.status === "disposed") return;
    for (const tile of wanted) {
      if (pending.size >= 4) return;
      const { key, x, y, columns } = tile;
      if (slots.has(key) || pending.has(key)) continue;
      pending.add(key);
      loader.load(
        `/terrain/${key}.webp`,
        (texture) => {
          pending.delete(key);
          if (
            overview.status === "disposed" ||
            !wanted.some((t) => t.key === key)
          ) {
            texture.dispose();
            pump();
            return;
          }
          // wanted is capped at SLOTS and stale entries are removed on each update.
          const i = textures.indexOf(null);
          slots.set(key, i);
          texture.anisotropy = 4;
          textures[i] = texture;
          rects[i].set(x / columns, 1 - ((y + 1) * 2) / columns, columns, 0);
          start[i] = performance.now();
          invalidate();
          updateEdges();
          pump();
        },
        undefined,
        () => {
          // The overview remains usable. Retry only after a new camera movement.
          pending.delete(key);
          wanted = wanted.filter((t) => t.key !== key);
          pump();
        },
      );
    }
  }

  function schedule(select: () => Tile[]) {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      wanted = select();
      for (const [key, i] of slots) {
        if (!wanted.some((t) => t.key === key)) {
          slots.delete(key);
          textures[i]?.dispose();
          textures[i] = null;
          rects[i].w = 0;
        }
      }
      updateEdges();
      pump();
    }, 120);
  }

  return {
    setArea: light.setArea,
    update(camera: PerspectiveCamera, radius: number) {
      schedule(() => visibleTiles(camera, radius));
    },
    updateFlat(
      lng: number,
      mercator: number,
      scale: number,
      screenWidth: number,
      screenHeight: number,
    ) {
      schedule(() =>
        flatTiles(lng, mercator, scale, screenWidth, screenHeight),
      );
    },
    dispose() {
      overview = { status: "disposed" };
      clearTimeout(timer);
      preview.value?.dispose();
      atlas.value?.dispose();
      atlas.value = preview.value = null;
      atlasMix.value = 1;
      ready.value = false;
      textures.forEach((texture) => texture?.dispose());
      textures.fill(null);
      rects.forEach((rect) => {
        rect.w = 0;
      });
      light.dispose();
      material.dispose();
    },
  };
}

// The flat camera uses radians and CSS pixels per radian. Rank tiles by
// proximity to the viewport center and wrap a view across the date line.
export function flatTiles(
  lng: number,
  mercator: number,
  scale: number,
  screenWidth: number,
  screenHeight: number,
) {
  const width = scale * 2 * Math.PI;
  if (width < 3300) return [];
  const columns = width < 9000 ? 12 : DETAIL_COLUMNS;
  const rows = columns / 2;
  const center = (lng / (2 * Math.PI) + 0.5) * columns;
  const span = (screenWidth * columns) / width / 2;
  const row = (y: number) => (0.5 - Math.atan(Math.sinh(y)) / Math.PI) * rows;
  const top = row(mercator + (screenHeight * 0.5) / scale);
  const bottom = row(mercator - (screenHeight * 0.5) / scale);
  const tiles = new Map<string, Tile>();
  for (let j = Math.floor(center - span); j <= center + span; j++) {
    const x = ((j % columns) + columns) % columns;
    for (let y = Math.floor(top); y <= bottom && y < rows; y++) {
      const priority = (j + 0.5 - center) ** 2 + (y + 0.5 - row(mercator)) ** 2;
      const key = `${columns}/${x}-${y}`;
      if (priority < (tiles.get(key)?.priority ?? Infinity))
        tiles.set(key, { key, x, y, columns, priority });
    }
  }
  return [...tiles.values()]
    .sort((a, b) => a.priority - b.priority)
    .slice(0, SLOTS);
}
