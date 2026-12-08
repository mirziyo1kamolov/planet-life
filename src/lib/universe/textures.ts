import * as THREE from "three";

/**
 * Procedural texture factory.
 *
 * Everything here is generated on a 2D canvas at runtime, which keeps the
 * bundle tiny (no multi-megabyte planet maps) while still producing rich,
 * high-resolution PBR maps for every body in the Solar System.
 */

/* ------------------------------------------------------------------ noise */

function makePermutation(seed: number) {
  const p = new Uint8Array(512);
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = base[i]!;
    base[i] = base[j]!;
    base[j] = t;
  }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255]!;
  return p;
}

/** Classic 2D value/gradient noise with fractal octaves. */
export function createNoise2D(seed = 1) {
  const perm = makePermutation(seed);
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (hash: number, x: number, y: number) => {
    switch (hash & 3) {
      case 0:
        return x + y;
      case 1:
        return -x + y;
      case 2:
        return x - y;
      default:
        return -x - y;
    }
  };
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const aa = perm[perm[xi]! + yi]!;
    const ab = perm[perm[xi]! + yi + 1]!;
    const ba = perm[perm[xi + 1]! + yi]!;
    const bb = perm[perm[xi + 1]! + yi + 1]!;
    const x1 = THREE.MathUtils.lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
    const x2 = THREE.MathUtils.lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
    return THREE.MathUtils.lerp(x1, x2, v);
  };
  return (x: number, y: number, octaves = 5, persistence = 0.5) => {
    let total = 0;
    let freq = 1;
    let amp = 1;
    let max = 0;
    for (let i = 0; i < octaves; i++) {
      total += noise(x * freq, y * freq) * amp;
      max += amp;
      amp *= persistence;
      freq *= 2;
    }
    return total / max;
  };
}

function canvas2d(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext("2d")! };
}

function toTexture(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}

/* --------------------------------------------------------- planet surfaces */

/** Rocky / cratered body (Mercury, Mars, Moon-like). */
export function rockyTexture(colors: [string, string, string], seed = 7, w = 1024) {
  const h = w / 2;
  const { canvas, ctx } = canvas2d(w, h);
  const noise = createNoise2D(seed);
  const img = ctx.createImageData(w, h);
  const c1 = new THREE.Color(colors[0]);
  const c2 = new THREE.Color(colors[1]);
  const c3 = new THREE.Color(colors[2]);
  const tmp = new THREE.Color();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x / w) * 8;
      const v = (y / h) * 4;
      let n = noise(u, v, 6, 0.55) * 0.5 + 0.5;
      n = Math.pow(THREE.MathUtils.clamp(n, 0, 1), 1.1);
      if (n < 0.45) tmp.copy(c3).lerp(c2, n / 0.45);
      else tmp.copy(c2).lerp(c1, (n - 0.45) / 0.55);
      const i = (y * w + x) * 4;
      img.data[i] = tmp.r * 255;
      img.data[i + 1] = tmp.g * 255;
      img.data[i + 2] = tmp.b * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // craters
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 3 + Math.random() * 22;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(0,0,0,0.28)");
    g.addColorStop(0.72, "rgba(0,0,0,0.06)");
    g.addColorStop(0.85, "rgba(255,255,255,0.16)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(canvas);
}

/** Banded gas giant with storm ovals. */
export function gasGiantTexture(colors: [string, string, string], seed = 11, w = 1024) {
  const h = w / 2;
  const { canvas, ctx } = canvas2d(w, h);
  const noise = createNoise2D(seed);
  const img = ctx.createImageData(w, h);
  const c1 = new THREE.Color(colors[0]);
  const c2 = new THREE.Color(colors[1]);
  const c3 = new THREE.Color(colors[2]);
  const tmp = new THREE.Color();
  for (let y = 0; y < h; y++) {
    const lat = y / h;
    const bands = Math.sin(lat * Math.PI * 14) * 0.5 + 0.5;
    for (let x = 0; x < w; x++) {
      const swirl = noise((x / w) * 6, lat * 26, 4, 0.6) * 0.35;
      let n = THREE.MathUtils.clamp(bands + swirl, 0, 1);
      n = Math.pow(n, 0.9);
      if (n < 0.5) tmp.copy(c3).lerp(c2, n / 0.5);
      else tmp.copy(c2).lerp(c1, (n - 0.5) / 0.5);
      const i = (y * w + x) * 4;
      img.data[i] = tmp.r * 255;
      img.data[i + 1] = tmp.g * 255;
      img.data[i + 2] = tmp.b * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // storm ovals (Great Red Spot style)
  for (let i = 0; i < 8; i++) {
    const x = Math.random() * w;
    const y = h * (0.25 + Math.random() * 0.5);
    const rx = 30 + Math.random() * 70;
    const ry = rx * (0.35 + Math.random() * 0.3);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, "rgba(255,150,110,0.55)");
    g.addColorStop(0.6, "rgba(220,120,80,0.22)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return toTexture(canvas);
}

/** Turbulent plasma surface for the Sun. */
export function sunTexture(w = 1024) {
  const h = w / 2;
  const { canvas, ctx } = canvas2d(w, h);
  const noise = createNoise2D(23);
  const img = ctx.createImageData(w, h);
  const hot = new THREE.Color("#fff6d8");
  const mid = new THREE.Color("#ffae2b");
  const cool = new THREE.Color("#e14a06");
  const tmp = new THREE.Color();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = Math.abs(noise((x / w) * 12, (y / h) * 6, 6, 0.6));
      const t = THREE.MathUtils.clamp(Math.pow(n * 2.1, 0.8), 0, 1);
      tmp.copy(cool).lerp(mid, t).lerp(hot, Math.pow(t, 3));
      const i = (y * w + x) * 4;
      img.data[i] = tmp.r * 255;
      img.data[i + 1] = tmp.g * 255;
      img.data[i + 2] = tmp.b * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(canvas);
}

/** Grayscale bump/roughness companion derived from noise. */
export function bumpTexture(seed = 3, w = 1024) {
  const h = w / 2;
  const { canvas, ctx } = canvas2d(w, h);
  const noise = createNoise2D(seed);
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = noise((x / w) * 10, (y / h) * 5, 6, 0.55) * 0.5 + 0.5;
      const v = THREE.MathUtils.clamp(n, 0, 1) * 255;
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(canvas, false);
}

/* --------------------------------------------------------------- ring maps */

export function ringTexture(color: string, w = 1024) {
  const { canvas, ctx } = canvas2d(w, 8);
  const base = new THREE.Color(color);
  for (let x = 0; x < w; x++) {
    const t = x / w;
    const bands =
      Math.sin(t * 120) * 0.16 + Math.sin(t * 47) * 0.2 + Math.sin(t * 311) * 0.08 + 0.62;
    const gap = t > 0.62 && t < 0.66 ? 0.05 : 1; // Cassini division
    const alpha = THREE.MathUtils.clamp(bands * gap, 0, 1) * (t < 0.06 ? t / 0.06 : 1);
    const c = base.clone().multiplyScalar(0.7 + bands * 0.5);
    ctx.fillStyle = `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},${alpha})`;
    ctx.fillRect(x, 0, 1, 8);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ----------------------------------------------------------- sprite assets */

/** Soft radial glow sprite, used for stars, lens flares and point glows. */
export function glowSprite(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)", size = 256) {
  const { canvas, ctx } = canvas2d(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.25, inner.replace(/[\d.]+\)$/, "0.55)"));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Wispy fractal cloud used for nebulae. */
export function nebulaSprite(color: string, seed = 5, size = 512) {
  const { canvas, ctx } = canvas2d(size, size);
  const noise = createNoise2D(seed);
  const img = ctx.createImageData(size, size);
  const c = new THREE.Color(color);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x / size - 0.5) * 2;
      const dy = (y / size - 0.5) * 2;
      const d = Math.sqrt(dx * dx + dy * dy);
      const falloff = THREE.MathUtils.clamp(1 - d, 0, 1);
      const n = Math.abs(noise((x / size) * 4, (y / size) * 4, 6, 0.6));
      const a = Math.pow(falloff, 2.2) * Math.pow(n * 2.4, 1.4);
      const i = (y * size + x) * 4;
      img.data[i] = c.r * 255;
      img.data[i + 1] = c.g * 255;
      img.data[i + 2] = c.b * 255;
      img.data[i + 3] = THREE.MathUtils.clamp(a, 0, 1) * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Vertical gradient strip used for aurora curtains. */
export function auroraTexture(size = 256) {
  const { canvas, ctx } = canvas2d(size, size);
  const g = ctx.createLinearGradient(0, size, 0, 0);
  g.addColorStop(0, "rgba(80,255,190,0.85)");
  g.addColorStop(0.4, "rgba(90,220,255,0.35)");
  g.addColorStop(0.75, "rgba(160,120,255,0.12)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // vertical ray streaks
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.5})`;
    ctx.fillRect(Math.random() * size, 0, 1 + Math.random() * 3, size);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
