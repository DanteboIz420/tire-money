export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapPi = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

export function rng(seed) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.pick = arr => arr[(f() * arr.length) | 0];
  f.int = (a, b) => (a + f() * (b - a + 1)) | 0;
  return f;
}

// Monotone-ish cubic through [x, y] knots, baked to a lookup table so it is cheap to call a million times.
export function curve(knots, n = 512) {
  const k = [...knots].sort((a, b) => a[0] - b[0]);
  const x0 = k[0][0], x1 = k[k.length - 1][0];
  const m = k.map((p, i) => {
    if (i === 0) return (k[1][1] - p[1]) / (k[1][0] - p[0]);
    if (i === k.length - 1) return (p[1] - k[i - 1][1]) / (p[0] - k[i - 1][0]);
    const a = (p[1] - k[i - 1][1]) / (p[0] - k[i - 1][0]), b = (k[i + 1][1] - p[1]) / (k[i + 1][0] - p[0]);
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  });
  const t = new Float32Array(n + 1);
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n;
    while (j < k.length - 2 && x > k[j + 1][0]) j++;
    const h = k[j + 1][0] - k[j][0], s = clamp((x - k[j][0]) / h), s2 = s * s, s3 = s2 * s;
    t[i] = k[j][1] * (2 * s3 - 3 * s2 + 1) + m[j] * h * (s3 - 2 * s2 + s) + k[j + 1][1] * (3 * s2 - 2 * s3) + m[j + 1] * h * (s3 - s2);
  }
  const inv = n / (x1 - x0);
  return x => {
    const u = (x - x0) * inv;
    if (u <= 0) return t[0];
    if (u >= n) return t[n];
    const i = u | 0; return t[i] + (t[i + 1] - t[i]) * (u - i);
  };
}

export const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
