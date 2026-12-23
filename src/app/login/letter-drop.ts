import { Bodies, Body, Composite, Engine } from "matter-js";

/** Where a letter ends up, in em, measured from the top left of the wordmark. */
export type Letter = { x: number; y: number; width: number; height: number };

/** How far a letter is from its place right now: em and radians. */
export type Offset = { x: number; y: number; angle: number };

const UNIT = 100; // physics units per em
const STEP_MS = 1000 / 120;
const GRAVITY = 0.0042; // about 42 em per second squared, so the letters feel heavy
const PULL_HOME = 0.0003; // sideways, like a loose rail
const PULL_UPRIGHT = 0.00022;
const FRICTION = 0.1;
const BOUNCE = 0.22;
const START_MARGIN = 0.3; // em, so no tilted corner shows before the fall
const ROW_DELAY = 3.4; // em of extra height, so the row below lands first
const HOME_DISTANCE = 0.015; // em
const HOME_ANGLE = 0.015; // radians
const REST_STEPS = 8;
const LONGEST_FALL_STEPS = 360; // three seconds, then the letters go home anyway
const GO_HOME_STEPS = 22;

// Starting tilt and extra height per letter. Fixed numbers instead of random
// ones, so the drop looks the same on every visit and can be tested.
const TILT = [-0.22, 0.16, -0.12, 0.2, -0.17, 0.24];
const DELAY = [0.35, 1.25, 0, 0.8, 1.7, 0.5];

/**
 * Drops the letters from above and stacks them into the wordmark. The bottom
 * row lands first and the top row lands on it, so each row holds up the next.
 */
export function createLetterDrop(letters: Letter[], dropHeight: number) {
  const engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
  engine.gravity.scale = GRAVITY;

  const bottom = Math.max(...letters.map((letter) => letter.y + letter.height));
  const right = Math.max(...letters.map((letter) => letter.x + letter.width));

  // Each row has its own invisible floor. Without it, a narrow letter such as
  // the I could slip between two letters below that have not settled yet.
  const rowTops = [...new Set(letters.map((letter) => letter.y))];
  const rowCategory = (y: number) => 2 << rowTops.indexOf(y);
  const floors = rowTops.map((y) => {
    const height = letters.find((letter) => letter.y === y)?.height ?? 0;
    return Bodies.rectangle((right / 2) * UNIT, (y + height + 2) * UNIT, (right + 40) * UNIT, 4 * UNIT, {
      isStatic: true,
      friction: FRICTION,
      collisionFilter: { category: 1, mask: rowCategory(y) },
    });
  });

  const pieces = letters.map((letter, index) => {
    const home = { x: (letter.x + letter.width / 2) * UNIT, y: (letter.y + letter.height / 2) * UNIT };
    const rowsBelow = Math.round((bottom - letter.y) / letter.height) - 1;
    const start =
      dropHeight +
      START_MARGIN +
      letter.y +
      letter.height +
      DELAY[index % DELAY.length] +
      rowsBelow * ROW_DELAY;
    const body = Bodies.rectangle(
      home.x,
      home.y - start * UNIT,
      letter.width * UNIT - 1.5,
      letter.height * UNIT,
      {
        restitution: BOUNCE,
        friction: FRICTION,
        frictionAir: 0.004,
        angle: TILT[index % TILT.length],
        slop: 0.02,
        collisionFilter: { category: rowCategory(letter.y) },
      },
    );
    return { body, home };
  });
  Composite.add(engine.world, [...floors, ...pieces.map((piece) => piece.body)]);

  let steps = 0;
  let quietSteps = 0;
  let goHomeStep = 0;
  let landed: Offset[] | undefined;

  const current = (): Offset[] =>
    pieces.map(({ body, home }) => ({
      x: (body.position.x - home.x) / UNIT,
      y: (body.position.y - home.y) / UNIT,
      angle: body.angle,
    }));

  /** Moves time forward by one step. Returns false once every letter is home. */
  function step(): boolean {
    if (landed) return ++goHomeStep < GO_HOME_STEPS;

    for (const { body, home } of pieces) {
      body.force.x += body.mass * PULL_HOME * (home.x - body.position.x);
      body.torque -= body.inertia * PULL_UPRIGHT * body.angle;
      Body.setAngularVelocity(body, body.angularVelocity * 0.985);
    }
    Engine.update(engine, STEP_MS);

    const nearHome = current().every(
      ({ x, y, angle }) => Math.hypot(x, y) < HOME_DISTANCE && Math.abs(angle) < HOME_ANGLE,
    );
    quietSteps = nearHome ? quietSteps + 1 : 0;
    steps += 1;
    if (quietSteps >= REST_STEPS || steps >= LONGEST_FALL_STEPS) landed = current();
    return true;
  }

  return {
    stepMs: STEP_MS,
    step,
    offsets(): Offset[] {
      if (!landed) return current();
      // Physics ends a hair off. Ease out the rest, so the type is set exactly.
      const left = (1 - goHomeStep / GO_HOME_STEPS) ** 3;
      return landed.map(({ x, y, angle }) => ({ x: x * left, y: y * left, angle: angle * left }));
    },
  };
}
