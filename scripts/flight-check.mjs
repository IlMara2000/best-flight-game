// Headless checks for Skyward: the flight model and the chase framing, with no browser and no canvas.
// Run: node scripts/flight-check.mjs        (exit code 0 = everything passes)

import { createWorld, EVENT_RING, EVENT_CRASH, EVENT_LANDED, EVENT_OVER } from '../game/src/world.js';
import { createCamera, CHASE } from '../game/src/camera.js';
import { FIELD } from '../game/src/config.js';

const STEP = 1 / 60;
const NEUTRAL = { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: false };
const results = [];

function check(name, ok, detail) {
  results.push({ name, ok, detail });
}

/** Step a fresh world for `seconds`, reading the state the renderer would read. */
function fly({ seconds, controls = () => NEUTRAL, seed = 7 }) {
  const world = createWorld(seed);
  const track = {
    rings: 0,
    crashes: 0,
    over: false,
    landed: false,
    minY: Infinity,
    maxY: -Infinity,
    minSpeed: Infinity,
    maxSpeed: -Infinity,
    last: null,
  };
  for (let i = 0; i < seconds / STEP; i++) {
    const aircraft = world.state.aircraft;
    const events = world.step(STEP, controls(i * STEP, aircraft, world.state) || NEUTRAL, false);
    track.minY = Math.min(track.minY, aircraft.y);
    track.maxY = Math.max(track.maxY, aircraft.y);
    track.minSpeed = Math.min(track.minSpeed, aircraft.speed);
    track.maxSpeed = Math.max(track.maxSpeed, aircraft.speed);
    if (events & EVENT_RING) track.rings++;
    if (events & EVENT_CRASH) {
      track.crashes++;
      // Read the aircraft the moment the world has put it back in the air.
      track.afterCrash = { x: Math.round(aircraft.x), y: Math.round(aircraft.y), alt: Math.round(aircraft.altitudeAboveGround) };
    }
    if (events & EVENT_LANDED) track.landed = true;
    if (events & EVENT_OVER) {
      track.over = true;
      break;
    }
    track.last = {
      t: +(i * STEP).toFixed(1),
      x: Math.round(aircraft.x),
      y: Math.round(aircraft.y),
      alt: Math.round(aircraft.altitudeAboveGround),
      speed: Math.round(aircraft.speed),
    };
  }
  track.lives = world.state.lives;
  track.score = world.state.score;
  return track;
}

// --- Flight ---------------------------------------------------------------

// 1. Hands off. The aircraft must fly itself level, not climb to the ceiling or sink to the strip.
{
  const r = fly({ seconds: 60 });
  const level = r.maxY - r.minY < 40;
  const speed = r.minSpeed > 150 && r.maxSpeed < 300;
  check(
    'hands off holds its altitude and its speed',
    level && speed && r.crashes === 0 && r.minY > 120,
    { yRange: [Math.round(r.minY), Math.round(r.maxY)], speedRange: [Math.round(r.minSpeed), Math.round(r.maxSpeed)], crashes: r.crashes },
  );
}

// 2. Pulling up to the stop. The ceiling ends the climb and the aircraft leaves it with enough
//    speed to fly again, instead of scraping along the top edge.
{
  const climb = fly({ seconds: 6, controls: () => ({ ...NEUTRAL, pitch: -1, throttle: 1 }) });
  const released = fly({ seconds: 14, controls: (t) => (t < 6 ? { ...NEUTRAL, pitch: -1, throttle: 1 } : NEUTRAL) });
  check(
    'the ceiling stops the climb and the aircraft flies away from it',
    climb.minY >= 39.5 && released.last.y > climb.last.y + 100 && released.last.speed > 150,
    { highest: Math.round(climb.minY), atRelease: Math.round(climb.last.y), afterRelease: released.last.y, speedAfter: released.last.speed },
  );
}

// 3. A dive into the ground costs exactly one life, and the aircraft is back in the air.
{
  // Dive into the strip, then fly level: the respawned aircraft must not be diving again when we look.
  const r = fly({ seconds: 5, controls: (t) => (t < 1.2 ? { ...NEUTRAL, pitch: 1, throttle: 1 } : NEUTRAL) });
  check(
    'a dive into the ground crashes for one life and respawns in the air',
    r.crashes === 1 && r.lives === 2 && r.afterCrash && r.afterCrash.alt > 200,
    { crashes: r.crashes, lives: r.lives, afterCrash: r.afterCrash },
  );
}

// 4. A slow aircraft stalls and sinks instead of hanging in the air.
{
  const r = fly({ seconds: 25, controls: () => ({ ...NEUTRAL, pitch: -1, throttle: -1 }) });
  check('holding the nose up with the throttle back bleeds speed', r.minSpeed < 160 || r.crashes > 0, {
    minSpeed: Math.round(r.minSpeed),
    crashes: r.crashes,
  });
}

// 5. A test pilot can fly the course: the rings are reachable and the flight model can turn.
{
  const r = fly({
    seconds: 90,
    controls: (t, a, state) => {
      const ring = state.rings.find((x) => !x.passed) || state.rings[0];
      const want = Math.atan2(ring.y - a.y, ring.x - a.x);
      let error = Math.atan2(Math.sin(want - a.heading), Math.cos(want - a.heading));
      // Stay off the deck: a pilot that digs into the ground says nothing about the rings.
      if (a.altitudeAboveGround < 140 && error > -0.2) error = -0.2;
      return {
        pitch: Math.max(-1, Math.min(1, error * 2)),
        roll: 0,
        yaw: 0,
        throttle: Math.abs(error) > 0.3 ? 1 : 0,
        brake: false,
      };
    },
  });
  check('a test pilot flies the rings for ninety seconds', r.rings >= 6 && r.crashes === 0, {
    rings: r.rings,
    crashes: r.crashes,
    score: r.score,
  });
}

// --- Chase framing --------------------------------------------------------

// 6. The aircraft is framed where the design says: a third from the left, a little below centre,
//    at a zoom that makes it read as an aircraft on a 1280x720 field.
{
  const camera = createCamera();
  let cam = camera.state;
  for (let i = 0; i < 240; i++) cam = camera.update({ x: FIELD.width / 2, y: 320 }, true);
  const at = camera.project(FIELD.width / 2, 320);
  const wantX = FIELD.width * CHASE.anchorX;
  const wantY = FIELD.height * CHASE.anchorY;
  check(
    'the chase view frames the aircraft at the anchor',
    Math.abs(at.x - wantX) < 1.5 && Math.abs(at.y - wantY) < 1.5 && cam.zoom > 1.4,
    { projected: [Math.round(at.x), Math.round(at.y)], anchor: [Math.round(wantX), Math.round(wantY)], zoom: cam.zoom },
  );
}

// 7. The zoom makes the aircraft big enough to read: a 76px aircraft covers a tenth of the field.
{
  const camera = createCamera();
  let cam = camera.state;
  for (let i = 0; i < 240; i++) cam = camera.update({ x: 700, y: 300 }, true);
  const onField = 76 * cam.zoom;
  check('the aircraft is drawn at a size the player can read', onField > 110, {
    fieldWidth: FIELD.width,
    onScreenWidth: Math.round(onField),
  });
}

// 8. At the edges the camera holds inside the field and keeps the aircraft on screen.
{
  const corners = [
    { x: 8, y: 45 },
    { x: FIELD.width - 8, y: 45 },
    { x: 8, y: FIELD.groundY - 5 },
    { x: FIELD.width - 8, y: FIELD.groundY - 5 },
  ];
  const offScreen = [];
  let outside = 0;
  for (const corner of corners) {
    const camera = createCamera();
    let cam = camera.state;
    for (let i = 0; i < 400; i++) cam = camera.update(corner, true);
    const at = camera.project(corner.x, corner.y);
    if (at.x < 0 || at.x > FIELD.width || at.y < 0 || at.y > FIELD.height) offScreen.push({ corner, at });
    const viewWidth = FIELD.width / cam.zoom;
    const viewHeight = FIELD.height / cam.zoom;
    if (cam.x < -0.01 || cam.y < -0.01 || cam.x > FIELD.width - viewWidth + 0.01 || cam.y > FIELD.height - viewHeight + 0.01) {
      outside++;
    }
  }
  check('the camera stays inside the field and keeps the aircraft on screen', offScreen.length === 0 && outside === 0, {
    offScreen: offScreen.length,
    cameraLeftField: outside,
  });
}

// 9. Cockpit view is the whole field, unzoomed, so the instruments line up with the world.
{
  const camera = createCamera();
  const cam = camera.update({ x: 700, y: 300 }, false);
  check('cockpit view shows the whole field', cam.zoom === 1 && cam.x === 0 && cam.y === 0, { zoom: cam.zoom });
}

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}\n      ${JSON.stringify(r.detail)}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
