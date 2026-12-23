import { describe, expect, it } from "vitest";
import { createLetterDrop, type Letter } from "@/app/login/letter-drop";

// Places of the letters in TITANS / MEDIA, measured in Chrome, in em.
const HEIGHT = 0.86;
const row = (y: number, places: [number, number][]): Letter[] =>
  places.map(([x, width]) => ({ x, y, width, height: HEIGHT }));
const letters = [
  ...row(0, [[0, 0.564], [0.564, 0.285], [0.849, 0.484], [1.333, 0.702], [2.035, 0.721], [2.756, 0.507]]),
  ...row(HEIGHT, [[-0.055, 0.904], [0.849, 0.53], [1.379, 0.707], [2.086, 0.285], [2.371, 0.702]]),
];

function run(dropHeight: number) {
  const drop = createLetterDrop(letters, dropHeight);
  const start = drop.offsets();
  let steps = 0;
  let lowest = -Infinity;
  let landed = start;
  while (drop.step()) {
    steps += 1;
    landed = drop.offsets();
    lowest = Math.max(lowest, ...landed.map((offset) => offset.y));
  }
  return { start, landed, lowest, seconds: (steps * drop.stepMs) / 1000, end: drop.offsets() };
}

// From a phone (letters start close) to a tall, narrow window (they start far up).
describe.each([1.6, 2.4, 3.8, 9.2])("dropped from %s em", (dropHeight) => {
  const result = run(dropHeight);

  it("starts with every letter above the screen", () => {
    result.start.forEach((offset, index) => {
      expect(letters[index].y + letters[index].height + offset.y).toBeLessThan(-dropHeight);
    });
  });

  it("stacks every letter in its own place without falling through a row", () => {
    expect(result.lowest).toBeLessThan(0.1);
    for (const { x, y, angle } of result.landed) {
      expect(Math.hypot(x, y)).toBeLessThan(0.02);
      expect(Math.abs(angle)).toBeLessThan(0.02);
    }
    for (const { x, y, angle } of result.end) {
      expect(Math.abs(x) + Math.abs(y) + Math.abs(angle)).toBe(0);
    }
  });

  it("is over quickly", () => {
    expect(result.seconds).toBeLessThan(2.2);
  });
});
