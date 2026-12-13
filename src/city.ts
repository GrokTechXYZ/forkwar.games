// The drowned city: a procedural neon skyline around the Fork, driven by the live Tezos chain.
// Everything is generated here: no models, no textures to download.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export interface CityHead { level: number; cycle: number; hash: string; protocol?: string }
export interface City {
  intro(): void;
  skipIntro(): void;
  onBlock(head: CityHead): { lightning: boolean };
  setFork(v: number): void;
  snap(): void;
  setPointer(x: number, y: number): void;
  setPaused(p: boolean): void;
  setCalm(c: boolean): void;
  setHolo(lines: string[]): void;
  readonly stats: { frames: number[]; pixelRatio: number };
}

const GLSL = /* glsl */ `
float h11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

const SHARED = {
  uTime: { value: 0 }, uFlash: { value: 0 }, uPulseR: { value: -100 }, uPulseA: { value: 0 }, uPulseC: { value: new THREE.Color(0.15, 0.85, 1.0) },
  uFogD: { value: 0.05 }, uFogC: { value: new THREE.Color(0.032, 0.012, 0.038) }, uCoreK: { value: 1 }, uCore: { value: new THREE.Vector3(0, 17, 0) },
  uTowerDir: { value: new THREE.Vector2(0, 1) },
};

// ── Buildings: one instanced box, windows and neon drawn in the shader ──────────────────────
const BUILD_V = /* glsl */ `
attribute float aSeed; attribute float aNeon; attribute float aBorn;
uniform float uTime; uniform float uMirror;
varying vec3 vWorld; varying vec3 vOrig; varying vec3 vN; varying vec2 vFace; varying float vSeed; varying float vNeon; varying vec3 vDims; varying float vRise;
void main(){
  mat4 im = instanceMatrix;
  vec3 dims = vec3(length(im[0].xyz), length(im[1].xyz), length(im[2].xyz));
  vec4 wp = modelMatrix * im * vec4(position, 1.0);
  float k = aBorn > 1e8 ? 0.0 : clamp((uTime - aBorn) / 2.6, 0.0, 1.0); if (aBorn < -1e8) k = 1.0;
  float ek = 1.0 - pow(1.0 - k, 3.0); wp.y *= ek; vRise = (1.0 - k) * step(-1e8, aBorn);
  vec3 lp = position * dims;
  vN = normalize(mat3(modelMatrix) * mat3(im) * normal);
  vFace = vec2(abs(normal.x) > 0.5 ? lp.z + dims.z * 0.5 : lp.x + dims.x * 0.5, wp.y);
  vOrig = wp.xyz; vDims = dims; vSeed = aSeed; vNeon = aNeon;
  if (uMirror > 0.5) { wp.y = -wp.y; wp.x += sin(wp.y * 2.3 + uTime * 1.7 + wp.z * 0.4) * 0.05 * min(-wp.y, 12.0); }
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const BUILD_F = /* glsl */ `
uniform float uTime; uniform float uFlash; uniform float uPulseR; uniform float uPulseA; uniform vec3 uPulseC; uniform float uFogD; uniform vec3 uFogC; uniform float uCoreK; uniform vec3 uCore; uniform float uMirror;
varying vec3 vWorld; varying vec3 vOrig; varying vec3 vN; varying vec2 vFace; varying float vSeed; varying float vNeon; varying vec3 vDims; varying float vRise;
${GLSL}
void main(){
  float h = vOrig.y; bool side = abs(vN.y) < 0.5; bool tower = vSeed < 0.0;
  vec3 base = vec3(0.010, 0.012, 0.022);
  vec3 c = base * (0.6 + 0.8 * clamp(h / 40.0, 0.0, 1.0));
  c += vec3(0.022, 0.010, 0.032) * max(dot(vN, normalize(vec3(-0.25, 0.35, -0.9))), 0.0);
  c += vec3(0.008, 0.012, 0.02) * max(vN.y, 0.0);
  if (tower) {
    // the Fork: dark armour panels with seams
    float faceW = abs(vN.x) > 0.5 ? vDims.z : vDims.x; float aa = fwidth(vFace.x) * 1.5 + 0.02;
    float seam = 1.0 - smoothstep(0.03, 0.03 + aa, (0.5 - abs(fract(vFace.x / 1.05) - 0.5)) * 1.05);
    float edge = (1.0 - smoothstep(0.1, 0.1 + aa, min(vFace.x, faceW - vFace.x))) * step(0.5, 1.0 - abs(vN.y));
    float band = (1.0 - smoothstep(0.05, 0.05 + aa, (0.5 - abs(fract(vFace.y / 5.5) - 0.5)) * 5.5)) * step(4.6, vFace.y);
    float run = 0.55 + 0.45 * sin(vFace.y * 0.35 - uTime * 2.4);
    c = vec3(0.008, 0.010, 0.02) + vec3(0.02, 0.03, 0.05) * seam;
    c += vec3(1.0, 0.1, 0.2) * edge * 2.4 + vec3(0.15, 0.7, 1.0) * band * 1.1 * run;
  } else if (side) {
    vec2 g = vec2(vFace.x / 0.44, vFace.y / 0.52); vec2 id = floor(g); vec2 f = fract(g);
    float aa = max(fwidth(g.x), fwidth(g.y));
    float win = smoothstep(0.16, 0.16 + aa, f.x) * smoothstep(0.84, 0.84 - aa, f.x) * smoothstep(0.24, 0.24 + aa, f.y) * smoothstep(0.78, 0.78 - aa, f.y);
    float floorLit = h21(vec2(id.y, vSeed * 17.0 + vN.x * 3.0 + vN.z * 7.0));
    float r = h21(id + vSeed * 91.7 + vN.xz * 13.0);
    float lit = step(r, 0.12 + 0.55 * floorLit * fract(vSeed * 7.3));
    float flick = 0.8 + 0.2 * sin(uTime * (0.7 + r * 2.5) + r * 40.0);
    vec3 wc = mix(vec3(1.0, 0.6, 0.26), vec3(0.42, 0.74, 1.0), step(0.7, h21(id * 1.7 + vSeed)));
    wc = mix(wc, vec3(1.0, 0.28, 0.66), step(0.965, h21(id * 3.1 + vSeed)));
    float detail = clamp(1.6 - aa * 2.2, 0.0, 1.0);
    vec3 win3 = mix(vec3(0.9, 0.62, 0.4) * 0.06 * (0.25 + floorLit), wc * win * lit * flick, detail);
    c += win3 * 1.9 * smoothstep(0.0, 1.0, h);
    if (vNeon > 0.5) {
      float faceW = abs(vN.x) > 0.5 ? vDims.z : vDims.x; float d = abs(vFace.x - faceW * 0.5);
      float strip = smoothstep(0.09, 0.03, d) * step(0.45, fract(vSeed * 13.0 + vN.x * 0.3 + vN.z * 0.7));
      float band = smoothstep(0.07, 0.0, abs(h - (vOrig.y - mod(vOrig.y, 1.0)) - 0.5)) * 0.0;
      vec3 nc = vNeon < 1.5 ? vec3(1.0, 0.12, 0.5) : vNeon < 2.5 ? vec3(0.1, 0.85, 1.0) : vec3(1.0, 0.55, 0.1);
      c += nc * (strip + band) * 2.6 * (0.82 + 0.18 * sin(uTime * 2.7 + vSeed * 50.0));
    }
  } else {
    c = base * 0.6 + vec3(0.04, 0.02, 0.05) * 0.4;
  }
  // the red core lights the faces that see it
  vec3 tc = uCore - vOrig; float dc = length(tc);
  c += vec3(1.0, 0.1, 0.16) * uCoreK * max(dot(vN, tc / dc), 0.0) * 34.0 / (dc * dc + 34.0) * (tower ? 0.35 : 1.0);
  // a block's shockwave
  float ring = exp(-pow((length(vOrig.xz) - uPulseR) / 1.8, 2.0)) * uPulseA;
  c += uPulseC * ring * 0.9;
  // a rising block glows cyan at its edges
  c += vec3(0.2, 0.9, 1.0) * vRise * 1.6 * (0.4 + 0.6 * smoothstep(0.0, 6.0, h));
  // lightning
  c += vec3(0.45, 0.5, 0.75) * uFlash * (0.18 + 0.4 * max(vN.y, 0.0) + 0.3 * max(dot(vN, normalize(vec3(0.2, 0.4, -1.0))), 0.0));
  if (uMirror > 0.5) c *= 0.5 * exp(-max(-vWorld.y, 0.0) * 0.035);
  float fog = (1.0 - exp(-pow(length(vWorld - cameraPosition) * uFogD, 1.45))) * mix(1.0, exp(-max(h - 6.0, 0.0) * 0.02), step(uMirror, 0.5));
  c = mix(c, uFogC, fog);
  gl_FragColor = vec4(c, 1.0);
}`;

const SKY_V = /* glsl */ `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_F = /* glsl */ `
uniform float uTime; uniform float uFlash; uniform vec2 uTowerDir; uniform vec3 uFogC;
varying vec3 vDir;
${GLSL}
void main(){
  vec3 d = normalize(vDir); float y = d.y;
  vec3 top = vec3(0.003, 0.005, 0.016);
  vec3 c = mix(uFogC * 1.7, top, smoothstep(-0.02, 0.4, y));
  float a = max(dot(normalize(d.xz + 1e-5), uTowerDir), 0.0);
  c += vec3(0.22, 0.025, 0.09) * pow(a, 6.0) * exp(-max(y, 0.0) * 3.8);
  vec2 uv = d.xz / max(y + 0.12, 0.04) * 0.55 + vec2(uTime * 0.006, uTime * 0.002);
  float cl = smoothstep(0.42, 0.95, fbm(uv * 1.4)) * smoothstep(-0.03, 0.18, y);
  c += cl * vec3(0.03, 0.012, 0.04) * (0.5 + 1.0 * pow(a, 3.0));
  c += cl * uFlash * vec3(0.6, 0.65, 1.0) * 1.4 + uFlash * 0.05 * vec3(0.5, 0.55, 0.85);
  gl_FragColor = vec4(c, 1.0);
}`;

const WATER_V = /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const WATER_F = /* glsl */ `
uniform float uTime; uniform float uFlash; uniform float uPulseR; uniform float uPulseA; uniform vec3 uPulseC; uniform float uFogD; uniform vec3 uFogC; uniform float uCoreK;
varying vec3 vW;
${GLSL}
float lineMask(float f, float w, float aa){ return smoothstep(w + aa, w, abs(f - 0.5)); }
void main(){
  vec2 p = vW.xz; float d = length(p);
  vec3 V = normalize(cameraPosition - vW); float fres = pow(1.0 - max(V.y, 0.0), 3.5);
  vec3 c = vec3(0.0015, 0.003, 0.008);
  float detail = clamp(1.5 - fwidth(p.x) * 1.4, 0.0, 1.0);
  // rain rings
  vec2 g = p * 0.8; vec2 id = floor(g); vec2 f = fract(g) - 0.5; float r = h21(id); float t = fract(uTime * 0.85 + r);
  float rip = smoothstep(0.07, 0.0, abs(length(f - (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.4) - t * 0.42)) * (1.0 - t);
  c += vec3(0.35, 0.5, 0.8) * rip * 0.1 * detail;
  // circuit traces under the water, radiating from the Fork
  vec2 q = p / 7.0; vec2 qi = floor(q); vec2 qf = fract(q); float aa = fwidth(q.x) * 1.2;
  float lx = lineMask(qf.y, 0.012, aa) * step(0.45, h21(vec2(qi.y, floor(q.x * 0.5)) + 1.7));
  float lz = lineMask(qf.x, 0.012, aa) * step(0.45, h21(vec2(qi.x, floor(q.y * 0.5)) + 5.3));
  float pad = smoothstep(0.06 + aa, 0.06, length(qf - 0.5)) * step(0.72, h21(qi + 9.1));
  float tr = max(max(lx, lz), pad) * smoothstep(8.0, 12.0, d) * detail;
  float pulse = exp(-pow((d - uPulseR) / 1.4, 2.0)) * uPulseA;
  float flow = 0.5 + 0.5 * sin(d * 0.9 - uTime * 2.2);
  c += vec3(0.05, 0.55, 0.85) * tr * (0.05 + 0.05 * flow + 3.0 * pulse);
  c += uPulseC * pulse * 0.28 * smoothstep(2.0, 6.0, d);
  c += vec3(0.9, 0.05, 0.14) * exp(-d * 0.085) * 0.22 * uCoreK;
  c += uFlash * vec3(0.1, 0.12, 0.2) * (0.3 + fres);
  float alpha = mix(0.88, 0.4, fres);
  float fog = 1.0 - exp(-pow(length(vW - cameraPosition) * uFogD, 1.45));
  c = mix(c, uFogC, fog); alpha = mix(alpha, 1.0, fog);
  gl_FragColor = vec4(c, alpha);
}`;

const RAIN_V = /* glsl */ `
attribute vec4 aDrop; attribute float aEnd; uniform float uTime; uniform vec3 uCenter; uniform float uCalm; varying float vA;
void main(){
  vec3 box = vec3(70.0, 46.0, 70.0);
  vec3 p = aDrop.xyz * box; p.y -= uTime * aDrop.w * (1.0 - uCalm); p.x -= uTime * aDrop.w * 0.16 * (1.0 - uCalm);
  p = uCenter + mod(p - uCenter + box * 0.5, box) - box * 0.5;
  p.y = max(p.y, 0.0);
  p += vec3(0.16, 1.0, 0.0) * aEnd * (0.6 + aDrop.w * 0.025);
  vec4 mv = viewMatrix * vec4(p, 1.0); vA = clamp(1.0 - (-mv.z) / 70.0, 0.0, 1.0) * (0.35 + aEnd * 0.65);
  gl_Position = projectionMatrix * mv;
}`;
const RAIN_F = /* glsl */ `varying float vA; void main(){ gl_FragColor = vec4(vec3(0.55, 0.7, 1.0) * vA * 0.36, 1.0); }`;

const LIGHTS_V = /* glsl */ `
attribute vec4 aPath; attribute vec3 aCol; attribute float aKind; uniform float uTime; uniform float uPR; uniform float uCalm; varying vec3 vC;
void main(){
  vec3 p; float blink = 1.0;
  if (aKind < 0.5) { // drones circling the Fork
    float an = aPath.w + uTime * aPath.z / aPath.x * (1.0 - uCalm * 0.9);
    p = vec3(cos(an) * aPath.x, aPath.y + sin(an * 3.0 + aPath.w) * 0.6, sin(an) * aPath.x * 0.86);
  } else { // rooftop beacons
    p = aPath.xyz; blink = step(0.55, fract(uTime * 0.55 + aPath.w));
  }
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_PointSize = (aKind < 0.5 ? 2.3 : 2.0) * uPR * (160.0 / max(-mv.z, 1.0)) + 1.0;
  vC = aCol * blink; gl_Position = projectionMatrix * mv;
}`;
const LIGHTS_F = /* glsl */ `varying vec3 vC; void main(){ vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(q)); gl_FragColor = vec4(vC * a * a, 1.0); }`;

const FORK_PASS = {
  uniforms: { tDiffuse: { value: null }, uFork: { value: 0 }, uSnap: { value: 0 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uCalm: { value: 0 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform float uFork; uniform float uSnap; uniform float uTime; uniform vec2 uRes; uniform float uCalm; varying vec2 vUv;
${GLSL}
void main(){
  vec2 uv = vUv; float f = uFork;
  float tick = floor(uTime * 18.0);
  float slice = floor(uv.y * 28.0);
  float tear = (h11(slice * 1.37 + tick) - 0.5) * 0.09 * f * step(0.55, h11(slice * 0.73 + tick * 1.7)) * (1.0 - uCalm);
  vec2 off = vec2(0.03 * f + 0.004 * f * sin(uTime * 40.0) * (1.0 - uCalm), 0.004 * f);
  vec3 base = texture2D(tDiffuse, uv).rgb;
  vec3 a = texture2D(tDiffuse, uv + off + vec2(tear, 0.0)).rgb;
  vec3 b = texture2D(tDiffuse, uv - off - vec2(tear, 0.0)).rgb;
  vec3 forked = a * vec3(1.25, 0.32, 0.42) + b * vec3(0.25, 0.85, 1.2);
  vec3 c = mix(base, forked * 0.8, smoothstep(0.0, 0.2, f));
  // a hairline seam where the two chains part
  float seam = smoothstep(0.004, 0.0, abs(uv.x - 0.5 - (h11(slice + tick) - 0.5) * 0.04 * f)) * f;
  c += vec3(1.0, 0.95, 1.0) * seam * 1.5;
  // fringe at the edges, always faint
  vec2 q = uv - 0.5; float e = dot(q, q);
  c.r = mix(c.r, texture2D(tDiffuse, uv + q * 0.006).r, 0.6 * smoothstep(0.08, 0.3, e));
  c.b = mix(c.b, texture2D(tDiffuse, uv - q * 0.006).b, 0.6 * smoothstep(0.08, 0.3, e));
  c *= 1.0 - e * 1.05;
  c += (h21(uv * uRes + fract(uTime) * 917.0) - 0.5) * 0.012;
  c += vec3(0.85, 0.92, 1.0) * uSnap;
  gl_FragColor = vec4(c, 1.0);
}`,
};

function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function hashOf(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

interface Lot { x: number; z: number; w: number; d: number; h: number; idx: number[]; born: number }
interface Box { x: number; y: number; z: number; sx: number; sy: number; sz: number; seed: number; neon: number; born: number; rx?: number; rz?: number }

function instanced(boxes: Box[], material: THREE.ShaderMaterial, mirror: THREE.ShaderMaterial) {
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const n = boxes.length, seed = new Float32Array(n), neon = new Float32Array(n), born = new Float32Array(n);
  const mesh = new THREE.InstancedMesh(geo, material, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  boxes.forEach((b, i) => { e.set(b.rx ?? 0, 0, b.rz ?? 0); q.setFromEuler(e); m.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.sx, b.sy, b.sz)); mesh.setMatrixAt(i, m); seed[i] = b.seed; neon[i] = b.neon; born[i] = b.born; });
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1)); geo.setAttribute('aNeon', new THREE.InstancedBufferAttribute(neon, 1));
  const bornAttr = new THREE.InstancedBufferAttribute(born, 1); bornAttr.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aBorn', bornAttr);
  mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false;
  const reflection = new THREE.InstancedMesh(geo, mirror, n); reflection.instanceMatrix = mesh.instanceMatrix; reflection.frustumCulled = false;
  return { mesh, reflection, born: bornAttr };
}

function textCanvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d')!; draw(c); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

export function createCity(canvas: HTMLCanvasElement, opts: { calm: boolean }): City {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
  renderer.setClearColor(0x020308);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 900);
  const rnd = mulberry32(0xf02c);
  let calm = opts.calm;

  // ── the skyline ────────────────────────────────────────────────────────────────────────
  const boxes: Box[] = []; const lots: Lot[] = []; const beacons: number[] = [];
  const CELL = 6.2;
  const addBuilding = (x: number, z: number, w: number, d: number, h: number, born: number, into: Box[]) => {
    const seed = rnd() * 0.999 + 0.001, neon = rnd() < 0.16 ? 1 + Math.floor(rnd() * 3) : 0;
    if (h > 9 && rnd() < 0.75) {
      const a = 0.5 + rnd() * 0.25; into.push({ x, y: 0, z, sx: w, sy: h * a, sz: d, seed, neon, born });
      const w2 = w * (0.6 + rnd() * 0.25), d2 = d * (0.6 + rnd() * 0.25); into.push({ x: x + (rnd() - 0.5) * (w - w2) * 0.6, y: h * a, z: z + (rnd() - 0.5) * (d - d2) * 0.6, sx: w2, sy: h * (1 - a), sz: d2, seed: seed * 0.7 + 0.1, neon, born });
      if (h > 16 && rnd() < 0.6) { const w3 = w2 * 0.38; into.push({ x, y: h, z, sx: w3, sy: 1.5 + rnd() * 3, sz: w3, seed: seed * 0.5 + 0.2, neon: 0, born }); }
    } else into.push({ x, y: 0, z, sx: w, sy: h, sz: d, seed, neon, born });
    return h;
  };
  for (let gx = -36; gx <= 36; gx++) for (let gz = -36; gz <= 36; gz++) {
    const inner = Math.abs(gx) < 7 && Math.abs(gz) < 7; const cell = inner ? 4.6 : CELL;
    const x = gx * cell + (rnd() - 0.5) * 1.8, z = gz * cell + (rnd() - 0.5) * 1.8, d = Math.hypot(x, z);
    if (inner !== (d < 34)) continue;
    if (d < 12 || d > 220 || (d > 34 && d < 108)) continue; // the plaza, the city's edge, and the wide canal the camera rides
    if (rnd() < (inner ? 0.3 : 0.2)) continue; // open water
    const h = inner ? 1.4 + rnd() ** 1.8 * 6.5 : (9 + rnd() ** 1.9 * 34) * (d > 170 ? 0.8 : 1);
    const w = inner ? 2 + rnd() * 2 : 2.6 + rnd() * 3, dd = inner ? 2 + rnd() * 2 : 2.6 + rnd() * 3;
    if (inner && d > 15 && lots.length < 40 && rnd() < 0.2) { lots.push({ x, z, w: w * 1.05, d: dd * 1.05, h: 8 + rnd() * 8, idx: [], born: 1e9 }); continue; }
    const top = addBuilding(x, z, w, dd, h, -1e9, boxes);
    if (top > 11 && rnd() < 0.5) beacons.push(x, top + 0.3, z, rnd());
  }
  // lots wait at zero height until a block raises them
  for (const lot of lots) { const before = boxes.length; addBuilding(lot.x, lot.z, lot.w, lot.d, lot.h, 1e9, boxes); lot.idx = Array.from({ length: boxes.length - before }, (_, i) => before + i); }
  // the Fork: two legs, a gap for the core, prongs that lean apart
  const T = -1; const forkParts: Box[] = [
    { x: 0, y: 0, z: 0, sx: 12, sy: 4.5, sz: 8, seed: T, neon: 0, born: -1e9 },
    { x: -3.3, y: 0, z: 0, sx: 3.2, sy: 27, sz: 4.6, seed: T, neon: 0, born: -1e9 }, { x: 3.3, y: 0, z: 0, sx: 3.2, sy: 27, sz: 4.6, seed: T, neon: 0, born: -1e9 },
    { x: -3.1, y: 26, z: 0, sx: 3.0, sy: 22, sz: 4.2, seed: T, neon: 0, born: -1e9, rz: 0.36 }, { x: 3.1, y: 26, z: 0, sx: 3.0, sy: 22, sz: 4.2, seed: T, neon: 0, born: -1e9, rz: -0.36 },
    { x: 0, y: 9.5, z: 0, sx: 3.6, sy: 1.2, sz: 3.6, seed: T, neon: 0, born: -1e9 }, { x: 0, y: 24.5, z: 0, sx: 3.6, sy: 1.6, sz: 3.6, seed: T, neon: 0, born: -1e9 },
  ];
  const mk = (mirror: boolean) => new THREE.ShaderMaterial({ vertexShader: BUILD_V, fragmentShader: BUILD_F, uniforms: { ...SHARED, uMirror: { value: mirror ? 1 : 0 } }, side: mirror ? THREE.DoubleSide : THREE.FrontSide });
  const city = instanced(boxes, mk(false), mk(true)), tower = instanced(forkParts, mk(false), mk(true));
  scene.add(city.mesh, city.reflection, tower.mesh, tower.reflection);

  // the core and its red slits glow past 1.0, so the bloom takes them
  const red = (k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5 * k, 0.35 * k, 0.6 * k) });
  const core = new THREE.Mesh(new THREE.SphereGeometry(2.3, 32, 20), red(1)); core.position.set(0, 17, 0); scene.add(core);
  const coreMirror = core.clone(); coreMirror.material = red(0.35); coreMirror.position.y = -17; scene.add(coreMirror);
  for (const sx of [-1, 1]) for (const zz of [-1.6, 1.6]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.22, 18, 0.22), red(0.9)); s.position.set(sx * 1.62, 15, zz); scene.add(s); const sm = s.clone(); sm.position.y = -15; sm.material = red(0.3); scene.add(sm); }
  const glowTex = textCanvas(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.6, 0.12, 0.22), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); halo.scale.set(16, 16, 1); halo.position.copy(core.position); scene.add(halo);
  const streak = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(0.9, 0.06, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); streak.scale.set(46, 1.1, 1); streak.position.copy(core.position); scene.add(streak);

  // the holo ring: live chain data turning around the core
  let holoText = ['FORK WAR', 'TEZOS MAINNET'];
  const holoCanvas = document.createElement('canvas'); holoCanvas.width = 2048; holoCanvas.height = 72;
  const holoTex = new THREE.CanvasTexture(holoCanvas); holoTex.colorSpace = THREE.SRGBColorSpace; holoTex.wrapS = THREE.RepeatWrapping;
  const drawHolo = () => { const c = holoCanvas.getContext('2d')!; c.clearRect(0, 0, 2048, 72); c.font = '700 44px Display, "Arial Narrow", sans-serif'; c.fillStyle = '#fff'; c.textBaseline = 'middle'; const s = `${holoText.join('   ◆   ')}   ◆   `; let x = 0; const w = c.measureText(s).width || 400; while (x < 2048) { c.fillText(s, x, 38); x += w; } holoTex.needsUpdate = true; };
  drawHolo();
  const holoMat = new THREE.MeshBasicMaterial({ map: holoTex, color: new THREE.Color(0.5, 2.1, 2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const holo = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 1.25, 96, 1, true), holoMat); holo.position.set(0, 17, 0); scene.add(holo);
  const holo2 = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 0.7, 96, 1, true), holoMat.clone()); (holo2.material as THREE.MeshBasicMaterial).color = new THREE.Color(1.8, 0.25, 0.6); holo2.position.set(0, 12.5, 0); holo2.rotation.x = 0.06; scene.add(holo2);

  // sky, water, rain, lights
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, uniforms: SHARED, side: THREE.BackSide, depthWrite: false })); sky.renderOrder = -1; scene.add(sky);
  const water = new THREE.Mesh(new THREE.CircleGeometry(420, 96), new THREE.ShaderMaterial({ vertexShader: WATER_V, fragmentShader: WATER_F, uniforms: SHARED, transparent: true, depthWrite: false })); water.rotation.x = -Math.PI / 2; water.renderOrder = 1; scene.add(water);
  const RAIN = 2200, rainPos = new Float32Array(RAIN * 2 * 3), rainDrop = new Float32Array(RAIN * 2 * 4), rainEnd = new Float32Array(RAIN * 2);
  for (let i = 0; i < RAIN; i++) { const d = [rnd(), rnd(), rnd(), 26 + rnd() * 20]; for (let k = 0; k < 2; k++) { rainDrop.set(d, (i * 2 + k) * 4); rainEnd[i * 2 + k] = k; } }
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3)); rainGeo.setAttribute('aDrop', new THREE.BufferAttribute(rainDrop, 4)); rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rainEnd, 1));
  const rainU = { uTime: SHARED.uTime, uCenter: { value: new THREE.Vector3() }, uCalm: { value: calm ? 1 : 0 } };
  const rain = new THREE.LineSegments(rainGeo, new THREE.ShaderMaterial({ vertexShader: RAIN_V, fragmentShader: RAIN_F, uniforms: rainU, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); rain.frustumCulled = false; rain.renderOrder = 2; scene.add(rain);
  const DRONES = 120, nL = DRONES * 2 + beacons.length / 4, lp = new Float32Array(nL * 4), lc = new Float32Array(nL * 3), lk = new Float32Array(nL);
  for (let i = 0; i < DRONES; i++) { const r = 16 + rnd() * 120, y = 5 + rnd() * 26, sp = (rnd() < 0.5 ? -1 : 1) * (5 + rnd() * 6), ph = rnd() * 6.28; for (let k = 0; k < 2; k++) { const j = i * 2 + k; lp.set([r, y, sp, ph - k * 0.6 / r * Math.sign(sp)], j * 4); lc.set(k ? [3, 0.2, 0.3] : rnd() < 0.3 ? [0.6, 2.4, 3] : [3, 2.6, 2.2], j * 3); } }
  for (let i = 0; i < beacons.length / 4; i++) { const j = DRONES * 2 + i; lp.set(beacons.slice(i * 4, i * 4 + 4), j * 4); lc.set([3.2, 0.15, 0.2], j * 3); lk[j] = 1; }
  const lightGeo = new THREE.BufferGeometry(); lightGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nL * 3), 3)); lightGeo.setAttribute('aPath', new THREE.BufferAttribute(lp, 4)); lightGeo.setAttribute('aCol', new THREE.BufferAttribute(lc, 3)); lightGeo.setAttribute('aKind', new THREE.BufferAttribute(lk, 1));
  const lightsU = { uTime: SHARED.uTime, uPR: { value: 1 }, uCalm: rainU.uCalm };
  const lights = new THREE.Points(lightGeo, new THREE.ShaderMaterial({ vertexShader: LIGHTS_V, fragmentShader: LIGHTS_F, uniforms: lightsU, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); lights.frustumCulled = false; scene.add(lights);

  // lightning: a jagged bolt from the clouds to a rooftop
  const boltGeo = new THREE.BufferGeometry(); const boltPts = new Float32Array(64 * 3); boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPts, 3));
  const boltMat = new THREE.LineBasicMaterial({ color: new THREE.Color(6, 6.5, 9), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const bolt = new THREE.LineSegments(boltGeo, boltMat); bolt.frustumCulled = false; scene.add(bolt);
  const strikeAt = (x: number, top: number, z: number, r: () => number) => {
    let n = 0; const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => { if (n >= 63) return; boltPts.set([ax, ay, az, bx, by, bz], n * 3); n += 2; };
    let px = x + (r() - 0.5) * 30, py = 150, pz = z + (r() - 0.5) * 30; const steps = 14;
    for (let i = 1; i <= steps; i++) { const t = i / steps; const nx = lerp(px, x, 1 / (steps - i + 1)) + (i < steps ? (r() - 0.5) * 7 : 0), ny = lerp(150, top, t), nz = lerp(pz, z, 1 / (steps - i + 1)) + (i < steps ? (r() - 0.5) * 7 : 0); seg(px, py, pz, nx, ny, nz); if (i > 3 && i < 10 && r() < 0.35) { let bx = nx, by = ny, bz = nz; for (let k = 0; k < 3; k++) { const ex = bx + (r() - 0.5) * 9, ey = by - 4 - r() * 6, ez = bz + (r() - 0.5) * 9; seg(bx, by, bz, ex, ey, ez); bx = ex; by = ey; bz = ez; } } px = nx; py = ny; pz = nz; }
    for (let i = n; i < 64; i++) boltPts.set([0, -999, 0], i * 3);
    boltGeo.attributes.position.needsUpdate = true; boltGeo.setDrawRange(0, n);
  };

  // a new block: a tower rises, labelled with the block's level
  const labelTex = textCanvas(1024, 192, () => {}); const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex, color: new THREE.Color(1.2, 2.2, 2.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); label.scale.set(12, 2.25, 1); label.visible = false; scene.add(label);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.5, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.8, 2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.visible = false; scene.add(beam);
  let labelAt = -99, lotNext = 0;
  const drawLabel = (head: CityHead) => { const c = (labelTex.image as HTMLCanvasElement).getContext('2d')!; c.clearRect(0, 0, 1024, 192); c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '700 92px Display, "Arial Narrow", sans-serif'; c.fillText(`BLOCK ${head.level.toLocaleString('en-US')}`, 512, 92); c.font = '500 40px ui-monospace, Menlo, monospace'; c.fillStyle = 'rgba(255,255,255,.75)'; c.fillText(head.hash ? `${head.hash.slice(0, 10)}…${head.hash.slice(-6)}` : `CYCLE ${head.cycle}`, 512, 160); labelTex.needsUpdate = true; };

  // ── post: bloom, then the fork ───────────────────────────────────────────────────────────
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.55, 0.8); composer.addPass(bloom);
  const forkPass = new ShaderPass(FORK_PASS); composer.addPass(forkPass);
  composer.addPass(new OutputPass());
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;

  // ── state ──────────────────────────────────────────────────────────────────────────────
  let w = 1, h = 1, pr = Math.min(1.5, window.devicePixelRatio || 1), paused = false, last = performance.now(), time = 0;
  let introAt = -1, fork = 0, forkTo = 0, snapK = 0, flash = 0, flashSeq: number[] = [], pulseT = 99, px = 0, py = 0, tpx = 0, tpy = 0, coreKick = 0, ema = 16, checkAt = 0;
  const frames: number[] = [];
  const resize = () => {
    const r = canvas.getBoundingClientRect(); w = Math.max(1, Math.round(r.width)); h = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h);
    bloom.resolution.set(Math.round(w * pr / 2), Math.round(h * pr / 2)); forkPass.uniforms.uRes.value.set(w * pr, h * pr); lightsU.uPR.value = pr * (h / 900);
    camera.aspect = w / h; camera.fov = camera.aspect < 0.8 ? 68 : camera.aspect < 1.2 ? 56 : 46; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const pose = (t: number) => {
    const k = introAt < 0 ? 1 : ease(clamp((t - introAt - 1) / 5.7, 0, 1));
    const portrait = camera.aspect < 0.8;
    const R = portrait ? 74 : 72, H = portrait ? 3.6 : 4.4;
    const ang = 0.55 + (calm ? 0 : t * 0.016) + px * 0.16;
    const r = lerp(60, R, k), y = lerp(0.9, H, k) + py * 1.6 + (calm ? 0 : Math.sin(t * 0.21) * 0.35);
    camera.position.set(Math.sin(ang) * r, y, Math.cos(ang) * r);
    const ty = lerp(23, portrait ? 19.5 : 19.5, k) - py * 1.5;
    camera.lookAt(0, ty, 0);
    SHARED.uTowerDir.value.set(-Math.sin(ang), -Math.cos(ang)).normalize();
    // fog lifts during the opening
    SHARED.uFogD.value = lerp(0.072, 0.0072, ease(clamp(introAt < 0 ? 1 : (t - introAt - 1.8) / 4, 0, 1)));
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); rainU.uCenter.value.copy(camera.position).addScaledVector(fwd, 26);
  };

  const strike = (seedStr: string) => {
    const r = mulberry32(hashOf(seedStr)); const pick = boxes[Math.floor(r() * boxes.length)];
    strikeAt(pick.x, pick.y + pick.sy, pick.z, r); flashSeq = [0, 0.07, 0.16]; flash = 0;
  };

  const tick = (now: number) => {
    requestAnimationFrame(tick);
    const dtRaw = Math.min(0.1, (now - last) / 1000); last = now; if (paused) return;
    frames.push(dtRaw * 1000); if (frames.length > 600) frames.shift();
    const dt = dtRaw; time += dt; SHARED.uTime.value = time;
    // pointer parallax eases in
    px = lerp(px, calm ? 0 : tpx, 1 - Math.exp(-dt * 2)); py = lerp(py, calm ? 0 : tpy, 1 - Math.exp(-dt * 2));
    pose(time);
    // block pulse
    pulseT += dt; SHARED.uPulseR.value = pulseT * 34; SHARED.uPulseA.value = pulseT < 4.2 ? Math.exp(-pulseT * 0.7) * (calm ? 0.5 : 1) : 0;
    coreKick = Math.max(0, coreKick - dt * 1.6); const breathe = 0.85 + 0.15 * Math.sin(time * 1.3);
    SHARED.uCoreK.value = breathe + coreKick * 1.5; halo.material.opacity = 0.75 + coreKick * 0.25; halo.scale.setScalar(16 + coreKick * 14); streak.scale.set(46 + coreKick * 40, 1.1 + coreKick * 0.8, 1);
    holo.rotation.y = time * 0.25; holo2.rotation.y = -time * 0.17;
    // lightning: two or three flickers
    flash = Math.max(0, flash - dt * 5.5);
    SHARED.uFlash.value = calm ? 0 : flash; boltMat.opacity = calm ? 0 : clamp(flash * 1.4, 0, 1);
    // the new tower's label and beam
    const la = time - labelAt; label.visible = beam.visible = la < 9; if (label.visible) { const a = clamp(la / 0.6, 0, 1) * clamp((9 - la) / 2, 0, 1); label.material.opacity = a; (beam.material as THREE.MeshBasicMaterial).opacity = a * 0.5 * clamp((5 - la) / 2, 0, 1); }
    // fork and snap
    fork = lerp(fork, forkTo, 1 - Math.exp(-dt * (forkTo > fork ? 3.5 : 7))); snapK = Math.max(0, snapK - dt * 2.2);
    forkPass.uniforms.uFork.value = fork; forkPass.uniforms.uSnap.value = calm ? snapK * 0.3 : snapK; forkPass.uniforms.uTime.value = time; forkPass.uniforms.uCalm.value = calm ? 1 : 0;
    SHARED.uPulseC.value.setRGB(lerp(0.15, 1, fork), lerp(0.85, 0.2, fork), lerp(1, 0.5, fork));
    composer.render(dt);
    // keep the frame rate: step the resolution down if this machine struggles
    ema = lerp(ema, dtRaw * 1000, 0.05);
    if (time > checkAt && time > 3) { checkAt = time + 2.5; if (ema > 24 && pr > 0.7) { pr = Math.max(0.7, pr - 0.25); resize(); } }
  };
  // simple scheduler for lightning flickers
  const flicker = () => { if (!flashSeq.length) return; const seq = flashSeq.slice(); flashSeq = []; seq.forEach((d, i) => window.setTimeout(() => { flash = i === seq.length - 1 ? 1 : 0.75; }, d * 1000)); };
  requestAnimationFrame(tick);

  return {
    stats: { frames, get pixelRatio() { return pr; } } as unknown as City['stats'],
    intro() {
      introAt = calm ? -1 : time;
      if (!calm) window.setTimeout(() => {
        if (introAt < 0 || calm) return;
        pulseT = 0; coreKick = 1;
      }, 4850);
    },
    skipIntro() { introAt = -1; },
    onBlock(head) {
      pulseT = 0; coreKick = 1;
      const r = mulberry32(hashOf(head.hash || String(head.level)));
      // raise the next lot, chosen by the block hash
      const free = lots.filter((l) => l.born > 1e8); const lot = (free.length ? free : lots)[Math.floor(r() * (free.length || lots.length))] ?? lots[lotNext++ % lots.length];
      if (lot) {
        lot.born = time; for (const i of lot.idx) city.born.array[i] = time; city.born.needsUpdate = true;
        drawLabel(head); labelAt = time; label.position.set(lot.x, lot.h + 4.5, lot.z); beam.position.set(lot.x, (lot.h + 3.5) / 2, lot.z); beam.scale.set(1, lot.h + 3.5, 1);
      }
      const lightning = !calm && r() < 0.4;
      if (lightning) { strike(head.hash || String(head.level)); flicker(); }
      return { lightning };
    },
    setFork(v) { forkTo = clamp(v, 0, 1); },
    snap() { forkTo = 0; fork = 0; snapK = 0.9; pulseT = 0; coreKick = 1; },
    setPointer(x, y) { tpx = clamp(x, -1, 1); tpy = clamp(y, -1, 1); },
    setPaused(p) { paused = p; last = performance.now(); },
    setCalm(c) { calm = c; rainU.uCalm.value = c ? 1 : 0; if (c) introAt = -1; },
    setHolo(lines) { holoText = lines; drawHolo(); },
  };
}
