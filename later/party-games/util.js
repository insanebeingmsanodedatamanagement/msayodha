export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function clampLen(i) {
  if (!i) return { x: 0, y: 0, a: false };
  const l = Math.hypot(i.x, i.y);
  return l > 1 ? { x: i.x / l, y: i.y / l, a: i.a } : i;
}

// Best first. People knocked out on the same tick share a place.
export function groupByOut(ps) {
  const by = new Map();
  for (const p of ps) {
    const k = p.out ?? Infinity;
    by.set(k, [...(by.get(k) ?? []), p.id]);
  }
  return [...by.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(e => e[1]);
}

export const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
