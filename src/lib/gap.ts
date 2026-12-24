type Values = (number | null)[];
type Edge = { x: number; now: number; before: number };

export type Gap = {
  /** True where "now" is the higher line. */
  above: boolean;
  /** The outline. "x" counts the values and has a fraction where the lines cross. */
  outline: [x: number, value: number][];
};

/** The areas between two lines, cut where the lines cross. */
export function gaps(now: Values, before: Values): Gap[] {
  const parts: { above: boolean; edges: Edge[] }[] = [];
  const add = (above: boolean, from: Edge, to: Edge) => {
    const last = parts.at(-1);
    if (last?.above === above && last.edges.at(-1)?.x === from.x) last.edges.push(to);
    else parts.push({ above, edges: [from, to] });
  };

  for (let x = 1; x < now.length; x++) {
    const from = edge(now, before, x - 1);
    const to = edge(now, before, x);
    if (!from || !to) continue;
    const start = from.now - from.before;
    const end = to.now - to.before;
    if (start * end < 0) {
      const share = start / (start - end);
      const value = from.now + (to.now - from.now) * share;
      const crossing = { x: x - 1 + share, now: value, before: value };
      add(start > 0, from, crossing);
      add(end > 0, crossing, to);
    } else if (start !== 0 || end !== 0) {
      add(start + end > 0, from, to);
    }
  }

  return parts.map(({ above, edges }) => ({
    above,
    outline: [
      ...edges.map(({ x, now }): [number, number] => [x, now]),
      ...edges.toReversed().map(({ x, before }): [number, number] => [x, before]),
    ],
  }));
}

/** Where the two lines are furthest apart, or null if they never differ. */
export function widestGap(now: Values, before: Values): number | null {
  let widest: number | null = null;
  let most = 0;
  now.forEach((_, x) => {
    const at = edge(now, before, x);
    const size = at ? Math.abs(at.now - at.before) : 0;
    if (size > most) [widest, most] = [x, size];
  });
  return widest;
}

function edge(now: Values, before: Values, x: number): Edge | null {
  const [a, b] = [now[x], before[x]];
  return a === null || b === null ? null : { x, now: a, before: b };
}
