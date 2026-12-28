import {
  Camera,
  Mesh,
  PlaneGeometry,
  Scene,
  Vector2,
  WebGLRenderer,
} from "three";
import type Map from "ol/Map";
import { unByKey } from "ol/Observable";
import { attachTerrain, createTerrain } from "../globe/terrain";
import type { Projection } from "../../types";
import type { PlayArea } from "../globe/play-area";

const pi = Math.PI;
const radians = pi / 180;

// The flat path is a single quad with inverse Mercator in the fragment
// shader. During the fold, bend meridians and parallels on a subdivided
// sheet. At curvature 1 it is a unit sphere seen by the globe camera.
const vertex = `
  uniform vec2 screen, center;
  uniform float fold, scale, perspective, offsetY;
  varying vec3 n, eye;
  varying vec2 projected;
  varying float polarY;
  const float PI = 3.14159265359;
  void main() {
    if (fold == 0.) {
      vec2 p = center + position.xy * screen / (2. * scale);
      polarY = p.y;
      projected = vec2(.5 + p.x / (2.*PI), p.y);
      n = eye = vec3(0.,0.,1.);
      gl_Position = vec4(position.xy, 0., 1.);
      return;
    }
    float lon = position.x * PI;
    float merc = position.y * max(PI, abs(center.y) + screen.y / (2. * scale));
    polarY = merc * (1. - smoothstep(0., .3, fold));
    float lat = atan(sinh(merc));
    // Ease the map's polar cutoffs all the way to the poles.
    lat += fold * (sign(merc)*PI*.5 - lat) * pow(abs(position.y), 6.);
    projected = vec2(.5 + (center.x + lon)/(2.*PI), .5 + lat/PI);
    // Close the polar caps before the two edges meet at the date line.
    float bend = max(.001, smoothstep(.02,.85,fold));
    float pitch = atan(sinh(center.y)) * bend * smoothstep(.26, .95, fold);
    vec2 ring = vec2(sin(lon*fold), cos(lon*fold)) * cos(lat*bend);
    vec2 yz = mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch)) * vec2(sin(lat*bend),ring.y);
    n = vec3(ring.x, yz);
    vec3 p = (n - vec3(0.,0.,1.)) / fold;
    p.y = mix(merc - center.y, yz.x / bend, smoothstep(0., .61, fold));
    float w = 1. - p.z * perspective;
    eye = vec3(0.,0.,1.) - p * perspective;
    vec2 clip = (p.xy * scale + vec2(0.,offsetY*w)) * 2. / screen;
    gl_Position = vec4(clip, w - 1., w);
  }`;

export function surface(
  host: HTMLElement,
  map: Map,
  projection: Projection,
  failed: () => void,
) {
  const canvas = document.createElement("canvas");
  canvas.className = "terrain";
  host.prepend(canvas);
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) return canvasTerrain(canvas, map, failed);
  const renderer = new WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    premultipliedAlpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new Scene();
  const camera = new Camera();
  const terrain = createTerrain(vertex);
  const params = {
    fold: { value: 0 },
    screen: { value: new Vector2() },
    center: { value: new Vector2() },
    scale: { value: 1 },
    perspective: { value: 0 },
    offsetY: { value: 0 },
  };
  Object.assign(terrain.material.uniforms, params);
  const quad = new PlaneGeometry(2, 2);
  const mesh = new Mesh(quad, terrain.material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const layer = attachTerrain(terrain, failed, () => map.render());
  const view = map.getView();
  const radius = view.getProjection().getExtent()[2] / pi;

  function readMap() {
    const [width, height] = map.getSize()!;
    if (params.screen.value.x !== width || params.screen.value.y !== height) {
      // Resize the displayed canvas with the OpenLayers frame. Stretching
      // it to fit the host would move terrain ahead of the borders.
      renderer.setSize(width, height);
      params.screen.value.set(width, height);
    }
    const [x, y] = view.getCenter()!;
    return {
      lng: x / radius,
      north: y / radius,
      scale: radius / view.getResolution()!,
      width,
      height,
    };
  }
  let animating = false;
  const keys = [
    map.on("postrender", () => {
      if (animating || !view.getCenter()) return;
      const { lng, north, scale } = readMap();
      params.center.value.set(lng, north);
      params.scale.value = scale;
      renderer.render(scene, camera);
    }),
    map.on("moveend", () => {
      const { lng, north, scale, width, height } = readMap();
      layer.updateFlat(lng, north, scale, width, height);
    }),
  ];

  projection.bend = (to, globe, stage, done) => {
    const flat = readMap();
    const north = Math.asinh(Math.tan((globe.lat * pi) / 180));
    const delta = globe.lng * radians - flat.lng;
    const arc = Math.atan2(Math.sin(delta), Math.cos(delta));
    const grid = new PlaneGeometry(2, 2, 240, 180);
    mesh.geometry = grid;
    animating = true;
    const requested = performance.now();
    let start = 0;
    let frame = 0;
    function draw(now: number) {
      // Give a newly mounted renderer time to upload the small overview.
      if (!terrain.material.uniforms.ready.value && now - requested < 650) {
        frame = requestAnimationFrame(draw);
        return;
      }
      if (!start) start = now;
      const t = Math.min(1, (now - start) / 1450);
      const progress = to === "globe" ? t : 1 - t;
      // Crossfade only when the two projections agree exactly.
      const phase = Math.min(1, Math.max(0, (progress - 0.09) / 0.8));
      // Let the sheet curl while the camera is still pulling back. Run
      // the same path in reverse when unfolding, easing at both ends.
      const curl = phase + 0.25 * phase * (1 - phase);
      const k = curl * curl * (3 - 2 * curl);
      params.fold.value = k;
      params.center.value.set(
        flat.lng + arc * k,
        flat.north + (north - flat.north) * k,
      );
      // The edges are already curling inward at mid-flight, so the
      // camera can stay closer than it would to fit the full flat map.
      const overview =
        (1.68 * Math.min(flat.width, flat.height * 1.2)) / (2 * pi);
      const zoom =
        flat.scale * (globe.focal / globe.altitude / flat.scale) ** k;
      const lift = Math.sin(pi * phase) ** 2;
      params.scale.value = zoom * Math.min(1, overview / zoom) ** lift;
      params.offsetY.value = (flat.height / 2 - globe.centerY) * k;
      params.perspective.value = (k * params.scale.value) / globe.focal;
      renderer.render(scene, camera);
      const handoff = Math.max(0, (progress - 0.89) / 0.11);
      stage.style.setProperty("--sphere", String(Math.min(1, handoff * 2)));
      stage.style.setProperty("--sheet", String(1 - handoff));
      stage.style.setProperty(
        "--outlines",
        String(Math.max(0, 1 - progress / 0.09)),
      );
      if (t < 1) frame = requestAnimationFrame(draw);
      else done();
    }
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      for (const name of ["--sphere", "--sheet", "--outlines"])
        stage.style.removeProperty(name);
      mesh.geometry = quad;
      grid.dispose();
      params.fold.value = 0;
      animating = false;
      map.render();
    };
  };

  return {
    setArea(area: PlayArea, lng: number) {
      layer.setArea(area, lng);
      map.render();
    },
    dispose() {
      delete projection.bend;
      unByKey(keys);
      layer.dispose();
      quad.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

// Without WebGL, project horizontal bands of the same image on a 2D canvas.
function canvasTerrain(
  canvas: HTMLCanvasElement,
  map: Map,
  failed: () => void,
) {
  const ctx = canvas.getContext("2d")!;
  const image = new Image();
  const url = "/terrain/atlas.webp";
  image.onload = () => map.render();
  image.onerror = failed;
  image.src = document.getElementById(url)?.textContent ?? url;
  const key = map.on("postrender", () => {
    const view = map.getView();
    if (!image.naturalWidth || !view.getCenter()) return;
    const [w, h] = map.getSize()!;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const world = view.getProjection().getExtent()[2] * 2;
    const span = world / view.getResolution()!;
    const [x, y] = view.getCenter()!;
    const left = w / 2 - (x / world + 0.5) * span;
    // Fade the polar cutoffs into the same background as the globe.
    const pixelY = (merc: number) =>
      h / 2 + (y / world - merc / (2 * pi)) * span;
    canvas.style.maskImage = `linear-gradient(transparent ${pixelY(pi)}px, black ${pixelY(2.45)}px, black ${pixelY(-1.55)}px, transparent ${pixelY(-pi)}px)`;
    const row = (p: number) =>
      image.height *
      (0.5 -
        Math.atan(Math.sinh(2 * pi * (y / world + (h / 2 - p) / span))) / pi);
    for (let i = (left % span) - span; i < w; i += span) {
      for (let j = 0; j < h; j += 2) {
        const a = row(j);
        ctx.drawImage(image, 0, a, image.width, row(j + 2) - a, i, j, span, 2);
      }
    }
  });
  return {
    setArea() {},
    dispose() {
      unByKey(key);
      image.onload = image.onerror = null;
      canvas.remove();
    },
  };
}
