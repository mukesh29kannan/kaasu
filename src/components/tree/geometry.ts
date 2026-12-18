// Model coordinates in tree heights, Y up. One interleaved triangle list keeps the
// entire crown, bark and roots in one draw call. Leaf offsets fold around each stem.
type V = [number, number, number];
type Knot = [number, number, number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function unit(a: V): V {
  const d = Math.hypot(...a) || 1;
  return [a[0] / d, a[1] / d, a[2] / d];
}
const origin: V = [0, 0, 0];
export const stride = 10;

export function buildTree() {
  let seed = 517;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const jitter = () => random() * 2 - 1;
  const tau = 2 * Math.PI;
  let vertices = new Float32Array(170000 * stride);
  let cursor = 0;
  function vertex(p: V, col: V, offset: V = origin, bud = -1) {
    if (cursor + stride > vertices.length) {
      const expanded = new Float32Array(vertices.length * 2);
      expanded.set(vertices);
      vertices = expanded;
    }
    for (let i = 0; i < 3; i++) {
      vertices[cursor + i] = p[i]!;
      vertices[cursor + i + 3] = col[i]!;
      vertices[cursor + i + 6] = offset[i]!;
    }
    vertices[cursor + 9] = bud;
    cursor += stride;
  }
  // Sweep tapered, fluted bark along a Catmull-Rom spine. Parallel transport
  // the radial frame to avoid twisting at vertical/horizontal transitions.
  function limb(knots: Knot[], sides = 9, steps = 4) {
    let prev: V[] = [];
    let prevCol: V[] = [];
    let axis: V = [0, 0, 1];
    const grooves = Array.from({ length: sides }, () => jitter());
    const points: Knot[] = [];
    for (let i = 0; i < knots.length - 1; i++) {
      for (let j = 0; j < steps; j++) {
        const t = j / steps;
        points.push(
          knots[i]!.map((b, k) => {
            const a = knots[Math.max(0, i - 1)]![k]!,
              c = knots[i + 1]![k]!,
              d = knots[Math.min(knots.length - 1, i + 2)]![k]!;
            return (
              b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
            );
          }) as Knot,
        );
      }
    }
    points.push(knots.at(-1)!);
    const center = (i: number): V => {
      const [x, y, z] = points[i]!;
      return [x, y, z];
    };
    for (let i = 0; i < points.length; i++) {
      const p = center(i);
      const tangent = unit(
        add(center(Math.min(points.length - 1, i + 1)), center(Math.max(0, i - 1)), -1),
      );
      const normal = unit(cross(tangent, axis));
      axis = unit(cross(normal, tangent));
      const ring: V[] = [],
        colors: V[] = [];
      for (let s = 0; s < sides; s++) {
        const a = (tau * s) / sides + i * 0.037;
        const n = add(add(origin, normal, Math.cos(a)), axis, Math.sin(a));
        const r = points[i]![3] * (1 + 0.13 * grooves[s]! + 0.053 * jitter());
        ring.push(add(p, n, r));
        const sun = Math.max(0, 0.86 * n[0] + 0.46 * n[1] - 0.28 * n[2]);
        const light =
          (0.22 + sun * 0.78 + 0.12 * n[1]) * (0.96 + 0.34 * grooves[s]! + 0.11 * jitter());
        colors.push([0.105 + light * 0.63, 0.083 + light * 0.44, 0.065 + light * 0.24]);
      }
      if (i)
        for (let s = 0; s < sides; s++) {
          const next = (s + 1) % sides;
          vertex(prev[s]!, prevCol[s]!);
          vertex(ring[s]!, colors[s]!);
          vertex(ring[next]!, colors[next]!);
          vertex(prev[s]!, prevCol[s]!);
          vertex(ring[next]!, colors[next]!);
          vertex(prev[next]!, prevCol[next]!);
        }
      prev = ring;
      prevCol = colors;
    }
  }
  for (let i = 0; i < 11; i++) {
    const a = (i * tau) / 11;
    const x = Math.sin(a),
      z = Math.cos(a);
    limb(
      [
        [0, 0.122, 0.01, 0.028],
        [0.044 * x, 0.032, 0.045 * z, 0.026],
        [0.092 * x, 0.006, 0.078 * z, 0.011],
        [0.15 * x, -0.008, 0.11 * z, 0.001],
      ],
      9,
    );
  }
  limb(
    [
      [0, -0.013, 0, 0.08],
      [-0.005, 0.045, 0, 0.055],
      [0.029, 0.135, 0.013, 0.044],
      [0.022, 0.191, 0.012, 0.042],
      [-0.014, 0.29, 0, 0.039],
      [0.013, 0.401, -0.013, 0.031],
      [0.054, 0.51, -0.003, 0.025],
      [0.032, 0.634, -0.006, 0.018],
      [0.065, 0.756, -0.02, 0.011],
      [0.044, 0.893, 0, 0.003],
    ],
    33,
    6,
  );
  // Branch scaffold and primary crowns, intentionally asymmetric.
  const crowns: [V, number][] = [];
  function branch(path: Knot[], radius: number) {
    limb(path, 14);
    const [x, y, z] = path.at(-1)!;
    crowns.push([[x, y, z], radius]);
  }
  branch(
    [
      [-0.01, 0.26, 0, 0.029],
      [-0.091, 0.36, 0.02, 0.022],
      [-0.21, 0.402, 0.036, 0.018],
      [-0.304, 0.456, 0.082, 0.012],
      [-0.323, 0.509, 0.102, 0.008],
      [-0.37, 0.596, 0.085, 0.003],
    ],
    0.15,
  );
  branch(
    [
      [-0.21, 0.402, 0.036, 0.015],
      [-0.327, 0.421, 0.026, 0.011],
      [-0.414, 0.463, 0.038, 0.008],
      [-0.48, 0.489, 0.01, 0.006],
      [-0.54, 0.55, 0, 0.002],
    ],
    0.132,
  );
  branch(
    [
      [-0.09, 0.36, 0.02, 0.017],
      [-0.134, 0.484, -0.04, 0.014],
      [-0.214, 0.63, -0.07, 0.009],
      [-0.29, 0.733, -0.08, 0.003],
    ],
    0.157,
  );
  branch(
    [
      [-0.21, 0.62, -0.07, 0.009],
      [-0.32, 0.63, -0.12, 0.007],
      [-0.438, 0.691, -0.14, 0.002],
    ],
    0.125,
  );
  branch(
    [
      [0.006, 0.34, -0.01, 0.025],
      [0.096, 0.436, 0.057, 0.021],
      [0.161, 0.439, 0.07, 0.018],
      [0.228, 0.458, 0.069, 0.015],
      [0.34, 0.546, 0.076, 0.012],
      [0.417, 0.571, 0.113, 0.003],
    ],
    0.16,
  );
  branch(
    [
      [0.224, 0.46, 0.07, 0.013],
      [0.29, 0.49, 0.06, 0.011],
      [0.376, 0.482, 0.063, 0.008],
      [0.475, 0.523, 0.054, 0.006],
      [0.576, 0.633, 0, 0.001],
    ],
    0.115,
  );
  branch(
    [
      [0.106, 0.43, 0.057, 0.015],
      [0.152, 0.545, 0.098, 0.011],
      [0.25, 0.623, 0.164, 0.003],
    ],
    0.14,
  );
  branch(
    [
      [0.042, 0.55, -0.01, 0.018],
      [0.115, 0.66, -0.05, 0.014],
      [0.266, 0.71, -0.056, 0.009],
      [0.345, 0.794, -0.073, 0.003],
    ],
    0.165,
  );
  branch(
    [
      [0.028, 0.47, -0.006, 0.021],
      [-0.049, 0.576, 0.064, 0.015],
      [-0.155, 0.623, 0.155, 0.012],
      [-0.224, 0.68, 0.24, 0.003],
    ],
    0.155,
  );
  branch(
    [
      [0.035, 0.625, -0.006, 0.014],
      [-0.054, 0.714, 0.042, 0.01],
      [-0.143, 0.858, 0.08, 0.003],
    ],
    0.156,
  );
  branch(
    [
      [0.065, 0.75, -0.02, 0.01],
      [0.147, 0.809, 0.034, 0.008],
      [0.221, 0.872, 0.074, 0.002],
    ],
    0.137,
  );
  branch(
    [
      [-0.01, 0.31, 0, 0.019],
      [0.06, 0.438, -0.146, 0.014],
      [0.135, 0.515, -0.26, 0.006],
      [0.166, 0.6, -0.346, 0.002],
    ],
    0.14,
  );
  branch(
    [
      [0.019, 0.413, 0, 0.014],
      [-0.043, 0.52, -0.15, 0.01],
      [-0.135, 0.636, -0.29, 0.003],
    ],
    0.16,
  );
  branch(
    [
      [0.029, 0.633, 0, 0.012],
      [0.11, 0.698, 0.127, 0.009],
      [0.105, 0.775, 0.258, 0.003],
    ],
    0.147,
  );
  branch(
    [
      [-0.06, 0.58, 0.066, 0.011],
      [-0.015, 0.654, 0.168, 0.007],
      [-0.056, 0.707, 0.33, 0.002],
    ],
    0.12,
  );
  crowns.push([[0.047, 0.909, 0], 0.178]);

  // A small light-space depth field bakes occlusion into the individual leaves.
  const shadow = new Float32Array(192 * 192).fill(-10);
  const leaves: { p: V; light: number; bud: number }[] = [];
  const pixel = ([x, y, z]: V) =>
    Math.floor(96 + (x * 0.52 - y * 0.84 + 0.52) * 115) +
    192 * Math.floor(96 + (z + 0.26 * x) * 116);
  const depth = ([x, y, z]: V) => x * 0.84 + y * 0.52 - z * 0.22;
  for (const [base, r] of crowns) {
    for (let j = 0; j < 13; j++) {
      const a = j * 2.4 + random() * 0.45;
      const reach = Math.sqrt(j / 12) * r * 0.94;
      const c = add(base, [
        Math.cos(a) * reach,
        (r - reach) * 0.59 + jitter() * 0.028,
        Math.sin(a) * reach,
      ]);
      const mid = add(base, c).map((n) => n * 0.5) as V;
      mid[1] -= 0.023;
      limb(
        [
          [...base, 0.0046],
          [...mid, 0.0029],
          [...c, 0.0008],
        ],
        4,
        1,
      );
      const radius = r * (0.43 + 0.19 * random());
      for (let k = 0; k < 94; k++) {
        const theta = random() * tau;
        const y = jitter();
        const size = Math.sqrt(1 - y * y);
        const v: V = [Math.cos(theta) * size, y * 0.72, Math.sin(theta) * size];
        const p = add(c, v, radius * (0.55 + 0.58 * random()));
        const key = pixel(p);
        shadow[key] = Math.max(shadow[key]!, depth(p));
        leaves.push({
          p,
          light: v[0] * 0.43 + v[1] * 0.72 + random() * 0.46,
          bud: random() * 1.04 - 0.18,
        });
      }
    }
  }
  for (const { p, light, bud } of leaves) {
    const key = pixel(p),
      d = depth(p);
    let sun = 0;
    for (const off of [0, 1, -1, 192, -192, 193, -193, 191, -191]) {
      sun += Math.exp(-16 * Math.max(0, shadow[key + off]! - d - 0.01)) / 9;
    }
    const luminance = Math.min(1, Math.max(0, 0.06 + light * 0.31 + sun * 0.63 + jitter() * 0.12));
    const warm = random() ** 6 * 0.2;
    const col: V = [
      0.032 + 0.78 * luminance ** 1.85 + warm,
      0.16 + 0.64 * luminance + warm * 0.4,
      0.106 + 0.13 * luminance,
    ];
    const dir = unit([jitter(), jitter() - 0.18, jitter()]);
    const normal = unit(cross(dir, [jitter(), 1, jitter()]));
    const length = 0.014 + 0.024 * random();
    const tip = add(origin, dir, length);
    const l = add(add(origin, dir, length * 0.46), normal, length * 0.29);
    const r = add(l, normal, -length * 0.58);
    const bright = add(col, [0.115, 0.105, 0.015]);
    vertex(p, col, origin, bud);
    vertex(p, bright, l, bud);
    vertex(p, col, tip, bud);
    vertex(p, col, origin, bud);
    vertex(p, col, r, bud);
    vertex(p, bright, tip, bud);
  }
  return vertices.subarray(0, cursor);
}
