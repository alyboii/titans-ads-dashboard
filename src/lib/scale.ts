/** True for a value with nothing on either side. A line needs two points, so it would not show. */
export const isAlone = (values: (number | null)[], index: number): boolean =>
  values[index] !== null && (values[index - 1] ?? null) === null && (values[index + 1] ?? null) === null;

/** Round axis values from zero to just above "max", such as 0, 250, 500, 750, 1000. */
export function ticks(max: number): number[] {
  if (!(max > 0)) return [0, 1];
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((size) => size >= rough)!;
  // Multiplying instead of adding up keeps 0.3 from becoming 0.30000000000000004.
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => Number((index * step).toPrecision(12)));
}
