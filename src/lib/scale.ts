/** True for a value with nothing on either side. A line needs two points, so it would not show. */
export const isAlone = (values: (number | null)[], index: number): boolean =>
  values[index] !== null && (values[index - 1] ?? null) === null && (values[index + 1] ?? null) === null;

/**
 * Round axis values that enclose "min" and "max", such as 0, 250, 500, 750.
 * The axis starts at zero unless all values lie in the upper half. From zero,
 * two lines that are close together would then look the same.
 */
export function ticks(max: number, min = 0): number[] {
  if (!(max > 0)) return [0, 1];
  const from = min > max / 2 && min < max ? min : 0;
  const rough = (max - from) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((size) => size >= rough)!;
  const first = Math.floor(from / step);
  // Multiplying instead of adding up keeps 0.3 from becoming 0.30000000000000004.
  return Array.from({ length: Math.ceil(max / step) - first + 1 }, (_, index) =>
    Number(((first + index) * step).toPrecision(12)),
  );
}
