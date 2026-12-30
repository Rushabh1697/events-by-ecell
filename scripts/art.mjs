import sharp from "sharp";
const { sin, cos, atan2, hypot } = Math;
let seed = 35;
const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
import palette from "../app/palette.json" with { type: "json" };
const [cream, teal, orange, pink, blue] = [
  "cream",
  "teal",
  "orange",
  "pink",
  "blue",
].map((name) => Array.from(Buffer.from(palette["--" + name].slice(1), "hex")));
const ink = [6, 5, 10];
const spectrum = [
  pink,
  orange,
  pink,
  orange,
  cream,
  teal,
  blue,
  blue,
  teal,
  cream,
  teal,
];
const color = (d, p = spectrum) => {
  const t = Math.min(p.length - 1.001, Math.max(0, d)),
    i = Math.floor(t);
  return p[i].map((v, k) => v + (p[i + 1][k] - v) * (t - i));
};
async function paint(file, w, h, draw) {
  const data = Buffer.alloc(w * h * 3);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const c = draw(i / w, j / h);
      const grain =
        (noise() + noise()) * (5 + Math.min(43, Math.max(...c) / 3));
      for (let k = 0; k < 3; k++)
        data[(j * w + i) * 3 + k] = Math.max(0, Math.min(255, c[k] + grain));
    }
  await sharp(data, { raw: { width: w, height: h, channels: 3 } })
    .webp({ quality: 91 })
    .toFile("public/" + file + ".webp");
}
await paint("block-party", 2400, 920, (x, y) => {
  // Sweep the colour bands around the right edge and keep the type area dark.
  const u = (x - 1.04 + 0.12 * cos(y * 3.6)) * 2.6;
  const v = y + 0.09 + 0.09 * sin(10 * x);
  const d = Math.hypot(u, v) + 0.08 * sin(9 * x + 3 * y);
  const tones = color(0.15 + d * 5.85);
  const fade = Math.max(0, Math.min(1, (x - 0.25) / 0.42));
  return tones.map(
    (n, k) => ink[k] + (n - ink[k]) * fade * fade * (3 - 2 * fade),
  );
});
for (let i = 0; i < 4; i++)
  await paint("cover" + i, 1080, 680, (x, y) => {
    const u = x - 0.68,
      v = (y - 0.48) * 0.65,
      r = hypot(u, v),
      a = atan2(v, u);
    if (i === 0) {
      const f = (x * 0.75 + y * 0.25 + 0.17 * sin(5 * y + 3 * x)) * 10;
      return color((f % 1) * 4, [ink, orange, pink, orange, ink]);
    }
    if (i === 1) {
      const d = (r + 0.04 * sin(6 * a + 8 * r)) * 42;
      return color(1.4 + sin(d) + sin(3 * a + 6 * r) + 0.8 * cos(d * 1.1), [
        ink,
        blue,
        blue,
        pink,
        cream,
      ]);
    }
    if (i === 2) {
      const f = sin(16 * u + 8 * v) + cos(16 * v - 6 * u) + 0.6 * sin(32 * r);
      return color(f + 2, [teal, teal, cream, cream, teal]);
    }
    return color(2 + sin(26 * r + 3 * a) + cos(10 * u), [
      ink,
      blue,
      blue,
      teal,
      cream,
    ]);
  });
