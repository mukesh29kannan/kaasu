import { treeHeight } from './growth';

/** Spatial branch scaffold, projected onto Canvas. All attachment points are evaluated
 * against the visible parent curve. The seed controls geometry, never balance or theme. */
type Point = readonly [number, number, number];
type Branch = {
  parent: number;
  at: number;
  a: Point;
  c: Point;
  b: Point;
  radius: number;
  tip: number;
  birth: number;
  span: number;
  depth: number;
  grain: number;
};
type Foliage = {
  branch: number;
  at: number;
  size: number;
  angle: number;
  birth: number;
  z: number;
  variant: number;
  light: number;
};
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
function rng(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
function point(b: Branch, t: number): Point {
  const i = 1 - t;
  return [
    i * i * b.a[0] + 2 * i * t * b.c[0] + t * t * b.b[0],
    i * i * b.a[1] + 2 * i * t * b.c[1] + t * t * b.b[1],
    i * i * b.a[2] + 2 * i * t * b.c[2] + t * t * b.b[2],
  ];
}

function buildBotanicalModel() {
  const random = rng(172893);
  const branches: Branch[] = [],
    foliage: Foliage[] = [];
  const add = (
    parent: number,
    at: number,
    a: Point,
    c: Point,
    b: Point,
    radius: number,
    tip: number,
    birth: number,
    span: number,
    depth: number,
  ) => {
    const id = branches.length;
    branches.push({
      parent,
      at,
      a: parent < 0 ? a : point(branches[parent]!, at),
      c,
      b,
      radius,
      tip,
      birth,
      span,
      depth,
      grain: random() * Math.PI * 2,
    });
    return id;
  };
  const root: Point = [0, 0, 0];
  // Exposed roots flare into the terrain rather than ending in a straight cutoff.
  for (let i = 0; i < 6; i++) {
    const a = i * 2.399 + 0.3,
      x = Math.cos(a) * (0.1 + random() * 0.055),
      z = Math.sin(a) * 0.1;
    add(
      -1,
      0,
      [0, 0.065, 0],
      [x * 0.43, 0.005, z * 0.45],
      [x, -0.012, z],
      0.026 + random() * 0.007,
      0.001,
      0,
      0.095,
      0,
    );
  }
  const lower = add(
    -1,
    0,
    [0, -0.013, 0],
    [-0.036, 0.13, 0.01],
    [-0.008, 0.3, 0.008],
    0.053,
    0.032,
    0,
    0.13,
    0,
  );
  const middle = add(
    lower,
    1,
    root,
    [0.036, 0.44, 0.02],
    [0.018, 0.59, -0.009],
    0.032,
    0.019,
    0.04,
    0.16,
    0,
  );
  const leader = add(
    middle,
    1,
    root,
    [-0.031, 0.72, -0.02],
    [0.012, 0.86, -0.025],
    0.019,
    0.004,
    0.14,
    0.3,
    0,
  );
  // Uneven, rising scaffold of lateral boughs, with actual fore/aft structure.
  const primary: { p: number; a: number; c: Point; b: Point; r: number; birth: number }[] = [
    { p: lower, a: 0.88, c: [-0.19, 0.34, 0.032], b: [-0.44, 0.5, 0.075], r: 0.023, birth: 0.095 },
    { p: middle, a: 0.16, c: [0.18, 0.33, 0.07], b: [0.43, 0.53, 0.105], r: 0.022, birth: 0.11 },
    { p: middle, a: 0.52, c: [-0.14, 0.55, -0.13], b: [-0.35, 0.7, -0.23], r: 0.017, birth: 0.15 },
    { p: middle, a: 0.86, c: [0.17, 0.65, -0.08], b: [0.34, 0.77, -0.15], r: 0.016, birth: 0.16 },
    { p: middle, a: 0.35, c: [0.04, 0.45, -0.2], b: [0.13, 0.63, -0.32], r: 0.017, birth: 0.12 },
    { p: middle, a: 0.6, c: [-0.08, 0.57, 0.14], b: [-0.17, 0.7, 0.27], r: 0.015, birth: 0.19 },
    { p: leader, a: 0.45, c: [0.08, 0.77, 0.09], b: [0.19, 0.9, 0.13], r: 0.009, birth: 0.26 },
    {
      p: leader,
      a: 0.64,
      c: [-0.08, 0.79, -0.025],
      b: [-0.17, 0.91, -0.08],
      r: 0.009,
      birth: 0.25,
    },
  ];
  function cluster(id: number, at: number, size: number, birth: number, variant: number) {
    const p = point(branches[id]!, at);
    const light = clamp(
      0.48 + p[0] * 0.78 + (p[1] - 0.54) * 0.55 - p[2] * 0.16 + (random() - 0.5) * 0.35,
    );
    foliage.push({
      branch: id,
      at,
      size,
      angle: (random() - 0.5) * 1.3,
      birth,
      z: p[2] + (random() - 0.5) * 0.07,
      variant,
      light,
    });
  }
  function twigs(id: number, depth: number, length: number) {
    const parent = branches[id]!;
    if (depth >= 2) {
      const count = depth === 2 ? 2 : depth === 3 ? 3 : 4;
      for (let j = 0; j < count; j++) {
        const t = 0.48 + ((j + random() * 0.65) / count) * 0.52;
        cluster(
          id,
          t,
          (depth === 2 ? 0.118 : depth === 3 ? 0.106 : 0.094) * (0.76 + random() * 0.48),
          parent.birth + 0.055 + random() * 0.13,
          Math.floor(random() * 5),
        );
      }
    }
    if (depth === 4) return;
    const count = depth === 1 ? 4 : depth === 2 ? 3 : 2;
    const dx = parent.b[0] - parent.c[0],
      dy = parent.b[1] - parent.c[1];
    const heading = Math.atan2(dy, dx);
    for (let j = 0; j < count; j++) {
      const at = 0.42 + ((j + random() * 0.35) / (count - 0.32)) * 0.58;
      const a = point(parent, at);
      const side = j % 2 === 0 ? -1 : 1;
      const angle = clamp(
        heading + side * (0.29 + random() * 0.64) + (random() - 0.5) * 0.3,
        0.08,
        Math.PI - 0.08,
      );
      const len = length * (0.72 + random() * 0.35);
      const z = (random() - 0.5) * len * 1.5;
      const b: Point = [a[0] + Math.cos(angle) * len, a[1] + Math.sin(angle) * len, a[2] + z];
      const c: Point = [
        a[0] + Math.cos(heading + side * 0.18) * len * 0.59,
        a[1] + Math.sin(heading + side * 0.18) * len * 0.52,
        a[2] + z * 0.35,
      ];
      const birth = parent.birth + 0.075 + depth * 0.035 + random() * 0.075;
      const r = (parent.radius + (parent.tip - parent.radius) * at) * (0.45 + random() * 0.15);
      const child = add(
        id,
        at,
        a,
        c,
        b,
        r,
        Math.max(0.00055, r * 0.27),
        birth,
        0.16 + depth * 0.035,
        depth + 1,
      );
      twigs(child, depth + 1, length * 0.6);
    }
  }
  for (const p of primary) {
    const id = add(p.p, p.a, root, p.c, p.b, p.r, 0.003, p.birth, 0.24, 1);
    twigs(id, 1, 0.17 + random() * 0.075);
  }
  // Small terminal shoots are present at zero, rather than a miniature mature tree.
  for (let j = 0; j < 5; j++) {
    const at = 0.46 + j * 0.115,
      a = point(branches[middle]!, at),
      side = j % 2 ? 1 : -1;
    const b: Point = [
      a[0] + side * (0.025 + random() * 0.045),
      a[1] + 0.04 + random() * 0.03,
      a[2] + (random() - 0.5) * 0.06,
    ];
    const id = add(
      middle,
      at,
      a,
      [(a[0] + b[0]) * 0.5, a[1] + 0.012, a[2]],
      b,
      0.0036,
      0.0007,
      0.09 + j * 0.008,
      0.09,
      3,
    );
    cluster(id, 0.85, 0.102, 0.12 + j * 0.009, j);
  }
  for (let j = 0; j < 5; j++) cluster(leader, 0.55 + j * 0.1, 0.095, 0.27 + j * 0.026, j);
  // Occlusion is geometric and independent of colour: back foliage behind bark; near foliage in front.
  foliage.sort((a, b) => a.z - b.z);
  return { branches, foliage };
}
const model = buildBotanicalModel();

/** A small finite atlas of individual folded, veined, elliptic leaves. Unlike a circular
 * fuzzy stamp, each spray has alternating stems, gaps, foreshortened leaves and distinct tones. */
const atlases = new Map<string, HTMLCanvasElement[]>();
function leafAtlas(night: boolean, dormant: boolean) {
  const key = `${night}:${dormant}`;
  const cached = atlases.get(key);
  if (cached) return cached;
  const palette = dormant
    ? night
      ? ['#403b30', '#655846', '#938068']
      : ['#65503a', '#947548', '#b99a62']
    : night
      ? ['#172e26', '#355a47', '#78977b']
      : ['#284a32', '#567b40', '#a7b975'];
  const sprites: HTMLCanvasElement[] = [];
  for (let layer = 0; layer < 4; layer++)
    for (let variant = 0; variant < 5; variant++) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 144;
      const ctx = canvas.getContext('2d')!;
      const r = rng(6301 + layer * 701 + variant * 179);
      ctx.translate(72, 78);
      for (let twig = 0; twig < 3; twig++) {
        const angle = -Math.PI / 2 + (twig - 1) * 0.97 + (r() - 0.5) * 0.32;
        const length = 42 + r() * 15;
        ctx.strokeStyle = night ? '#4a5744' : '#6d7450';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(0, 7);
        ctx.quadraticCurveTo(
          Math.cos(angle + 0.24) * length * 0.6,
          Math.sin(angle + 0.24) * length * 0.6,
          Math.cos(angle) * length,
          Math.sin(angle) * length,
        );
        ctx.stroke();
        const count = dormant ? 4 : 7;
        for (let j = 0; j < count; j++) {
          const t = 0.2 + (j / count) * 0.81;
          const x = Math.cos(angle) * length * t,
            y = Math.sin(angle) * length * t;
          const side = j % 2 ? 1 : -1;
          const rot = angle + side * (0.43 + r() * 0.8) + (r() - 0.5) * 0.2;
          const len = (14 + r() * 11) * (1 - 0.22 * t),
            half = len * (0.16 + r() * 0.22);
          const hue = clamp(layer * 0.23 + r() * 0.34);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(len * 0.26, -half * 0.86, len * 0.69, -half, len, 0);
          ctx.bezierCurveTo(len * 0.69, half * 0.72, len * 0.24, half * 0.82, 0, 0);
          ctx.closePath();
          const fill = ctx.createLinearGradient(0, -half, len, half);
          fill.addColorStop(0, hue > 0.58 ? palette[1]! : palette[0]!);
          fill.addColorStop(0.52, palette[1]!);
          fill.addColorStop(1, hue > 0.43 ? palette[2]! : palette[1]!);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(len * 0.26, half * 0.82, len * 0.69, half * 0.72, len, 0);
          ctx.lineTo(0, 0);
          ctx.fillStyle = night ? 'rgba(3,13,10,.26)' : 'rgba(25,45,22,.20)';
          ctx.fill();
          ctx.strokeStyle = night ? 'rgba(186,211,166,.15)' : 'rgba(238,235,178,.28)';
          ctx.lineWidth = 0.65;
          ctx.beginPath();
          ctx.moveTo(1, 0);
          ctx.lineTo(len * 0.89, 0);
          ctx.stroke();
          if (layer >= 2) {
            ctx.strokeStyle = 'rgba(224,230,174,.12)';
            ctx.lineWidth = 0.55;
            for (let k = 1; k <= 3; k++) {
              const p = k * 0.19;
              ctx.beginPath();
              ctx.moveTo(len * p, 0);
              ctx.lineTo(len * (p + 0.17), -half * 0.52);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      }
      sprites.push(canvas);
    }
  atlases.set(key, sprites);
  return sprites;
}

/** Paint calm atmospheric sky, layered misty hills, and grounded meadow knoll */
function buildLandscapeBackdrop(width: number, height: number, night: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const random = rng(90421);
  const horizonY = height * 0.73;

  // 1. Serene atmospheric sky gradient matching --sky at top edge
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  if (night) {
    sky.addColorStop(0, '#11161c');
    sky.addColorStop(0.45, '#131c23');
    sky.addColorStop(0.82, '#17252a');
    sky.addColorStop(1, '#1d2f31');
  } else {
    sky.addColorStop(0, '#eef2ed');
    sky.addColorStop(0.46, '#f2f4ee');
    sky.addColorStop(0.82, '#f6f4ea');
    sky.addColorStop(1, '#f4efe1');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // 2. Subtle morning sun bloom (Day) or calm starfield & moon glow (Night)
  const lightX = width * 0.78;
  const lightY = height * 0.24;
  if (night) {
    const moonHalo = ctx.createRadialGradient(lightX, lightY, 2, lightX, lightY, width * 0.34);
    moonHalo.addColorStop(0, 'rgba(152, 184, 177, 0.13)');
    moonHalo.addColorStop(0.4, 'rgba(105, 136, 135, 0.045)');
    moonHalo.addColorStop(1, 'rgba(17, 22, 28, 0)');
    ctx.fillStyle = moonHalo;
    ctx.fillRect(0, 0, width, height);
  } else {
    const sunHalo = ctx.createRadialGradient(lightX, lightY, 4, lightX, lightY, width * 0.44);
    sunHalo.addColorStop(0, 'rgba(255, 247, 226, 0.55)');
    sunHalo.addColorStop(0.32, 'rgba(255, 238, 202, 0.17)');
    sunHalo.addColorStop(0.68, 'rgba(236, 244, 236, 0.08)');
    sunHalo.addColorStop(1, 'rgba(238, 242, 237, 0)');
    ctx.fillStyle = sunHalo;
    ctx.fillRect(0, 0, width, height);
  }

  // 3. Soft layered distant ridges receding into mist
  const ridges = night
    ? [
        { y: 0.69, amp: 0.055, freq: 2.2, color: '#18262b', phase: 0.7 },
        { y: 0.73, amp: 0.04, freq: 3.0, color: '#142123', phase: 2.2 },
        { y: 0.77, amp: 0.042, freq: 4.1, color: '#0f1b1b', phase: 4.1 },
      ]
    : [
        { y: 0.68, amp: 0.055, freq: 2.2, color: '#d7e0d9', phase: 0.7 },
        { y: 0.73, amp: 0.04, freq: 3.0, color: '#c3d1c6', phase: 2.2 },
        { y: 0.77, amp: 0.042, freq: 4.1, color: '#a7baad', phase: 4.1 },
      ];

  for (const r of ridges) {
    ctx.beginPath();
    ctx.moveTo(0, height);
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = u * width;
      const wide = width > height * 2;
      const valleyCenter = wide ? 0.68 : 0.5;
      const valley = 1 - 0.54 * Math.exp(-Math.pow((u - valleyCenter) * 3.0, 2));
      const h =
        (Math.sin(u * Math.PI * r.freq + r.phase) * 0.55 +
          Math.sin(u * Math.PI * r.freq * 2.1 + r.phase * 1.7) * 0.28 +
          Math.cos(u * Math.PI * r.freq * 0.7) * 0.17) *
        height *
        r.amp *
        valley;
      ctx.lineTo(x, height * r.y - Math.abs(h));
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = r.color;
    ctx.fill();
  }

  // Atmospheric horizon mist veil
  const mist = ctx.createLinearGradient(0, height * 0.63, 0, height * 0.83);
  mist.addColorStop(0, night ? 'rgba(22, 38, 42, 0)' : 'rgba(244, 246, 240, 0)');
  mist.addColorStop(0.55, night ? 'rgba(24, 42, 44, 0.28)' : 'rgba(244, 246, 240, 0.5)');
  mist.addColorStop(1, night ? 'rgba(14, 24, 22, 0)' : 'rgba(244, 246, 240, 0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, height * 0.6, width, height * 0.25);

  // 4. Rolling botanical meadow knoll grounded seamlessly into --lake
  const knollTop = height * 0.77;
  const knollGrad = ctx.createRadialGradient(
    width * (width > height * 2.5 ? 0.69 : 0.53),
    knollTop + height * 0.02,
    width * 0.04,
    width * 0.5,
    height * 0.98,
    width * 0.68,
  );
  if (night) {
    knollGrad.addColorStop(0, '#294139');
    knollGrad.addColorStop(0.38, '#1a3029');
    knollGrad.addColorStop(0.72, '#10201c');
    knollGrad.addColorStop(1, '#0d1614');
  } else {
    knollGrad.addColorStop(0, '#68856a');
    knollGrad.addColorStop(0.38, '#456b53');
    knollGrad.addColorStop(0.72, '#224436');
    knollGrad.addColorStop(1, '#162620');
  }

  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, height * 0.87);
  ctx.quadraticCurveTo(width * 0.5, height * 0.695, width, height * 0.87);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fillStyle = knollGrad;
  ctx.fill();

  // Fine sunlit/moonlit grass blades along the knoll crest
  const bladeCount = Math.min(220, Math.round(width * 0.3));
  ctx.lineCap = 'round';
  for (let i = 0; i < bladeCount; i++) {
    const u = 0.05 + random() * 0.9;
    const x = u * width;
    const yHill =
      (1 - u) * (1 - u) * (height * 0.87) +
      2 * (1 - u) * u * (height * 0.695) +
      u * u * (height * 0.87);
    const yBase = yHill + random() * height * 0.08;
    const bh = (3 + random() * 6.5) * (height / 360);
    const lean = (random() - 0.42) * bh * 0.78;
    const lit = u > 0.34 && u < 0.78 && yBase < yHill + height * 0.03;

    ctx.strokeStyle = night
      ? lit
        ? 'rgba(92, 162, 136, 0.32)'
        : 'rgba(24, 52, 42, 0.4)'
      : lit
        ? 'rgba(146, 200, 128, 0.42)'
        : 'rgba(38, 78, 56, 0.38)';
    ctx.lineWidth = Math.max(0.85, width / 680);
    ctx.beginPath();
    ctx.moveTo(x, yBase);
    ctx.quadraticCurveTo(x + lean * 0.5, yBase - bh * 0.6, x + lean, yBase - bh);
    ctx.stroke();
  }

  // Smooth bottom transition into --lake footer strip
  const bottomFade = ctx.createLinearGradient(0, height * 0.85, 0, height);
  bottomFade.addColorStop(0, night ? 'rgba(13, 22, 20, 0)' : 'rgba(22, 38, 32, 0)');
  bottomFade.addColorStop(1, night ? '#0d1614' : '#162620');
  ctx.fillStyle = bottomFade;
  ctx.fillRect(0, height * 0.84, width, height * 0.17);

  return c;
}

/** Tapered ribbons carry irregular longitudinal bark furrows. Tiny twigs use a single
 * stroke; bark gradients and fissures are reserved for limbs where they can be seen. */
function bark(
  ctx: CanvasRenderingContext2D,
  b: Branch,
  p: number,
  scale: number,
  ox: number,
  oy: number,
  night: boolean,
  growth: number,
) {
  const radius = b.radius * scale * (0.48 + 0.52 * growth),
    tip = b.tip * scale * (0.48 + 0.52 * growth);
  const project = (pt: Point) =>
    [ox + (pt[0] + pt[2] * 0.23) * scale, oy - (pt[1] + pt[2] * 0.055) * scale] as const;
  if (radius < 1.15 || b.depth >= 3) {
    const [x0, y0] = project(b.a),
      [x1, y1] = project(point(b, p));
    const [cx, cy] = project([
      b.a[0] + (b.c[0] - b.a[0]) * p,
      b.a[1] + (b.c[1] - b.a[1]) * p,
      b.a[2] + (b.c[2] - b.a[2]) * p,
    ]);
    ctx.strokeStyle = night ? '#44534a' : '#695b43';
    ctx.lineWidth = Math.max(0.55, radius * 1.5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
    return;
  }
  const steps = b.depth === 0 ? 16 : 9;
  const left: number[][] = [],
    right: number[][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (p * i) / steps,
      a = point(b, t),
      ahead = point(b, Math.min(1, t + 0.004)),
      behind = point(b, Math.max(0, t - 0.004));
    const [x, y] = project(a),
      [ax, ay] = project(ahead),
      [bx, by] = project(behind);
    const mag = Math.hypot(ax - bx, ay - by) || 1;
    const nx = -(ay - by) / mag,
      ny = (ax - bx) / mag;
    const r =
      (radius + (tip - radius) * t) *
      (1 + 0.048 * Math.sin(t * 23 + b.grain) + 0.026 * Math.cos(t * 51 + b.grain));
    left.push([x + nx * r, y + ny * r]);
    right.push([x - nx * r, y - ny * r]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0]![0]!, left[0]![1]!);
  for (const [x, y] of left.slice(1)) ctx.lineTo(x!, y!);
  for (let i = steps; i >= 0; i--) ctx.lineTo(right[i]![0]!, right[i]![1]!);
  ctx.closePath();
  const [x, y] = project(point(b, p * 0.46));
  const g = ctx.createLinearGradient(x - radius * 1.12, y, x + radius * 1.12, y - radius * 0.13);
  const colors = night
    ? ['#202724', '#333c36', '#555d50', '#3f4941']
    : ['#382f25', '#61513d', '#95836a', '#79654e'];
  g.addColorStop(0, colors[0]!);
  g.addColorStop(0.43, colors[1]!);
  g.addColorStop(0.81, colors[2]!);
  g.addColorStop(1, colors[3]!);
  ctx.fillStyle = g;
  ctx.fill();
  if (radius < 2.3) return;
  ctx.save();
  ctx.clip();
  const grooves = b.depth === 0 ? 7 : 3;
  for (let k = 0; k < grooves; k++) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const f = clamp(
        (k + 0.65) / grooves +
          0.032 * Math.sin(i * 0.79 + b.grain + k * 3) +
          0.018 * Math.cos(i * 1.39 + k),
      );
      const px = left[i]![0]! * (1 - f) + right[i]![0]! * f,
        py = left[i]![1]! * (1 - f) + right[i]![1]! * f;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.lineWidth = Math.max(0.45, radius * (k % 3 === 0 ? 0.09 : 0.038));
    ctx.strokeStyle =
      k % 3 === 1
        ? night
          ? 'rgba(174,186,150,.17)'
          : 'rgba(211,187,145,.27)'
        : night
          ? 'rgba(5,12,9,.40)'
          : 'rgba(43,29,18,.34)';
    ctx.stroke();
  }
  ctx.restore();
}

export function createTreeRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  let backdrop: HTMLCanvasElement | null = null,
    tree: HTMLCanvasElement | null = null,
    treeCtx: CanvasRenderingContext2D | null = null;
  let lastW = 0,
    lastH = 0,
    lastNight = false,
    lastGrowth = -1,
    rebuilds = 0;
  const progress = new Float32Array(model.branches.length);
  function rebuild(growth: number, night: boolean, w: number, h: number) {
    // Tree art occupies only its local region, not the entire desktop hero.
    const tw = Math.min(w, Math.ceil(h * 1.65)),
      th = h;
    if (!tree) {
      tree = document.createElement('canvas');
      treeCtx = tree.getContext('2d');
    }
    if (!treeCtx) return;
    if (tree.width !== tw || tree.height !== th) {
      tree.width = tw;
      tree.height = th;
    }
    const c = treeCtx;
    c.clearRect(0, 0, tw, th);
    const scale = h * 0.83 * treeHeight(growth),
      ox = tw * 0.5,
      oy = h * 0.828;
    for (let i = 0; i < model.branches.length; i++) {
      const b = model.branches[i]!;
      const parent = b.parent < 0 ? 1 : progress[b.parent]!;
      // A child is never drawn before its parent's actual attachment point is reached.
      const reach =
        b.parent < 0
          ? 1
          : b.at >= 0.999
            ? parent >= 0.999999
              ? 1
              : 0
            : smooth(b.at, Math.min(1, b.at + 0.065), parent);
      progress[i] = smooth(b.birth, b.birth + b.span, growth) * reach;
    }
    const dormancy = 1 - smooth(0.055, 0.24, growth),
      green = leafAtlas(night, false),
      dry = dormancy > 0.001 ? leafAtlas(night, true) : green;
    const paintLeaves = (rear: boolean) => {
      for (const f of model.foliage) {
        if (f.z < -0.018 !== rear) continue;
        const p = progress[f.branch]!;
        if (p <= f.at) continue;
        const bloom =
          smooth(f.birth, f.birth + 0.18, growth) * smooth(f.at, Math.min(1, f.at + 0.07), p);
        if (bloom < 0.012) continue;
        const pt = point(model.branches[f.branch]!, f.at),
          x = ox + (pt[0] + pt[2] * 0.23) * scale,
          y = oy - (pt[1] + pt[2] * 0.055) * scale;
        const layer = Math.min(3, Math.floor(f.light * 4)),
          index = layer * 5 + f.variant;
        const size = scale * f.size * (0.16 + 0.84 * Math.sqrt(bloom)) * (1 - dormancy * 0.18);
        if (size < 1) continue;
        c.save();
        c.translate(x, y);
        c.rotate(f.angle);
        c.globalAlpha = Math.min(1, bloom * 1.25) * (1 - dormancy);
        c.drawImage(green[index]!, -size * 0.5, -size * 0.54, size, size);
        if (dormancy > 0.001) {
          c.globalAlpha = Math.min(1, bloom * 1.25) * dormancy;
          c.drawImage(dry[index]!, -size * 0.5, -size * 0.54, size, size);
        }
        c.restore();
      }
    };
    paintLeaves(true);
    for (let i = 0; i < model.branches.length; i++) {
      const p = progress[i]!;
      if (p > 0.001) bark(c, model.branches[i]!, p, scale, ox, oy, night, growth);
    }
    paintLeaves(false);
    lastGrowth = growth;
    rebuilds++;
  }
  return {
    get rebuilds() {
      return rebuilds;
    },
    draw(growth: number, angle: number, time: number, night: boolean, impulse = 0) {
      const w = canvas.width,
        h = canvas.height;
      if (w < 4 || h < 4) return;
      const appearanceChanged = !backdrop || lastW !== w || lastH !== h || lastNight !== night;
      if (appearanceChanged) {
        backdrop = buildLandscapeBackdrop(w, h, night);
        lastW = w;
        lastH = h;
        lastNight = night;
      }
      if (appearanceChanged || !tree || growth !== lastGrowth) rebuild(growth, night, w, h);
      ctx.drawImage(backdrop!, 0, 0);
      if (!tree) return;
      const scale = h * 0.83 * treeHeight(growth),
        wide = w > h * 2.5,
        groundX = w * (wide ? 0.69 : 0.5),
        groundY = h * 0.828;
      // Elliptical cast shadow and a tight root-contact shadow anchor the tree in the meadow.
      const shadowWidth = scale * (0.23 + 0.31 * smooth(0.18, 0.9, growth)),
        shadowHeight = scale * 0.049;
      ctx.save();
      ctx.translate(groundX - shadowWidth * 0.22, groundY + shadowHeight * 0.37);
      ctx.scale(shadowWidth, shadowHeight);
      const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      sh.addColorStop(0, night ? 'rgba(2,8,5,.68)' : 'rgba(28,43,25,.43)');
      sh.addColorStop(0.5, night ? 'rgba(2,8,5,.32)' : 'rgba(28,43,25,.20)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sh;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      // Ambient motion is a single cached botanical raster, anchored at its roots. This
      // avoids re-tessellating bark and hundreds of foliage sprays on every idle frame.
      const breeze =
        (Math.sin(time * 0.83) * 0.008 +
          Math.sin(time * 1.67 + 0.4) * 0.003 +
          angle * 0.019 +
          impulse * 0.014) *
        smooth(0.09, 0.6, growth);
      ctx.save();
      ctx.transform(1, 0, -breeze, 1, breeze * groundY, 0);
      ctx.drawImage(tree, groundX - tree.width * 0.5, 0);
      ctx.restore();
    },
    dispose() {
      if (tree) {
        tree.width = tree.height = 1;
      }
      if (backdrop) {
        backdrop.width = backdrop.height = 1;
      }
      tree = null;
      backdrop = null;
      treeCtx = null;
    },
  };
}
