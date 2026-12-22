// Finds a spot for a panel that floats over the browser, clear of the numbered boxes. Plain geometry, no Electron.
"use strict";

const overlap = (a, b) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/** How much of the obstacles a panel at `r` covers; `weight` makes covering some of them worse (labels, the other panel). */
const covered = (r, obstacles) => obstacles.reduce((sum, o) => sum + overlap(r, o) * (o.weight || 1), 0);

/** The two resting places over the browser, best first: the bottom right corner, then the bottom left. */
function corners({ width, height }, area, gap = 16) {
  const y = area.y + area.height - height - gap;
  return [
    { x: area.x + area.width - width - gap, y, width, height },
    { x: area.x + gap, y, width, height },
  ];
}

const PAD = 8; // air between a panel and a box
const widen = (o) => ({ ...o, x: o.x - PAD, y: o.y - PAD, width: o.width + 2 * PAD, height: o.height + 2 * PAD });
const within = (r, area) =>
  r.x >= area.x && r.y >= area.y && r.x + r.width <= area.x + area.width && r.y + r.height <= area.y + area.height;

/**
 * The best bounds for a panel inside `area`.
 * `keep`: a spot the viewer chose (dragged there); it wins while it is clear. Then the first clear one of `homes` (the
 * corners by default), then the clear spot nearest to the first home. When nothing is clear, the spot that covers least.
 */
function place({ size, keep, homes, area, obstacles, gap = 16 }) {
  const { width, height } = size;
  const wide = obstacles.map(widen);
  const spots = homes || corners(size, area, gap);
  const fits = (r) => within(r, area) && covered(r, wide) === 0;
  if (keep && fits({ ...keep, width, height })) return { x: keep.x, y: keep.y, width, height };
  const free = spots.find((h) => fits({ x: h.x, y: h.y, width, height }));
  if (free) return { x: free.x, y: free.y, width, height };
  const home = spots[0];
  const min = { x: area.x + gap, y: area.y + gap };
  const max = { x: area.x + area.width - width - gap, y: area.y + area.height - height - gap };
  const clamp = (v, k) => Math.round(Math.max(min[k], Math.min(max[k], v)));
  // The useful spots: the usual one, the screen's edges, and right beside each obstacle.
  const xs = new Set([home.x, min.x, max.x].map((v) => clamp(v, "x")));
  const ys = new Set([home.y, min.y, max.y].map((v) => clamp(v, "y")));
  for (const o of wide) {
    for (const v of [o.x - width, o.x + o.width]) xs.add(clamp(v, "x"));
    for (const v of [o.y - height, o.y + o.height]) ys.add(clamp(v, "y"));
  }
  let best = null;
  for (const x of xs)
    for (const y of ys) {
      const r = { x, y, width, height };
      const cost = covered(r, wide);
      const far = Math.hypot(x - home.x, y - home.y);
      if (!best || cost < best.cost || (cost === best.cost && far < best.far)) best = { r, cost, far };
    }
  return best.r;
}

/**
 * Spots for the topics and sketch panels as a pair: the topics in a corner, the sketch above them or beside them. The
 * bottom right corner first, then the bottom left, then the nearest clear spot. They part only when no clear spot takes
 * them together.
 */
function placePair({ sizes, area, obstacles, gap = 16, between = 8 }) {
  const { topics: t, sketch: k } = sizes;
  const shapes = (left) => {
    const w = Math.max(t.width, k.width);
    const h = Math.max(t.height, k.height);
    return [
      { width: w, height: t.height + between + k.height, topics: [left ? 0 : w - t.width, k.height + between], sketch: [left ? 0 : w - k.width, 0] },
      { width: t.width + between + k.width, height: h, topics: [left ? 0 : k.width + between, h - t.height], sketch: [left ? t.width + between : 0, h - k.height] },
    ];
  };
  const at = (r, shape) => ({
    topics: { ...t, x: r.x + shape.topics[0], y: r.y + shape.topics[1] },
    sketch: { ...k, x: r.x + shape.sketch[0], y: r.y + shape.sketch[1] },
  });
  const wide = obstacles.map(widen);
  const cost = (p) => covered(p.topics, wide) + covered(p.sketch, wide);
  for (const [i, left] of [false, true].entries())
    for (const shape of shapes(left)) {
      const r = corners(shape, area, gap)[i];
      if (within(r, area) && cost(at(r, shape)) === 0) return at(r, shape);
    }
  const options = shapes(false).map((shape) => at(place({ size: shape, area, obstacles, gap }), shape));
  const topics = place({ size: t, area, obstacles, gap });
  options.push({ topics, sketch: placeBeside({ size: k, other: topics, area, obstacles, gap, between }) });
  return options.reduce((best, p) => (cost(p) < cost(best) ? p : best));
}

/** A spot for one panel next to the `other` one, which stays where it is: above it, below it, else a corner. */
function placeBeside({ size, keep, other, area, obstacles, gap = 16, between = 8 }) {
  const x = other.x + other.width / 2 > area.x + area.width / 2 ? other.x + other.width - size.width : other.x;
  const homes = [
    { x, y: other.y - between - size.height },
    { x, y: other.y + other.height + between },
    ...corners(size, area, gap),
  ];
  // The other panel needs no extra air: take off what `widen` adds.
  const slim = { x: other.x + PAD, y: other.y + PAD, width: other.width - 2 * PAD, height: other.height - 2 * PAD, weight: 4 };
  return place({ size, keep, homes, area, obstacles: [...obstacles, slim], gap });
}

module.exports = { place, placePair, placeBeside, corners, covered };
