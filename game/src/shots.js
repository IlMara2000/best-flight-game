// The screenshot scenes behind ?shot=start|play|end|land&seed=N. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot, so the
// frame is what a short game really looks like and the same seed always gives the same frame.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER, EVENT_RING } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 3;
const PLAY_SECONDS = 20;
const END_LIMIT_SECONDS = 120;
const LAND_SECONDS = 15;

/** In the end scene, fly properly for a while, then dive: a game over has to be earned. */
const END_FLY_SECONDS = 8;

/** How close to the strip the pilot keeps the aircraft while it looks ahead, px. */
const FLOOR_MARGIN = 120;

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

/** The shortest angle from `from` to `to`. */
function angleTo(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * A pilot for the scenes: point at the next ring, pull up before the ground, and lean on the
 * throttle when the nose is far from the target. Returns controls for one step.
 */
function steerAt(state, targetX, targetY, { dive = false } = {}) {
  const aircraft = state.aircraft;
  if (dive) return { pitch: 1, roll: 0, yaw: 0, throttle: 1, brake: false };

  const want = Math.atan2(targetY - aircraft.y, targetX - aircraft.x);
  let error = angleTo(aircraft.heading, want);

  // Keep clear of the ground: with the deck close, the nose goes up whatever the target says.
  if (aircraft.altitudeAboveGround < FLOOR_MARGIN && error > -0.25) error = -0.25;

  return {
    pitch: clamp(error * 2, -1, 1),
    roll: 0,
    yaw: 0,
    throttle: Math.abs(error) > 0.3 ? 1 : 0,
    brake: false,
  };
}

/** The next ring still to fly through, or the last one once they are all done. */
function nextRing(state) {
  const rings = state.rings ?? [];
  return rings.find((ring) => !ring.passed) ?? rings[rings.length - 1] ?? null;
}

/** Short final: aim at the strip and pull the lever back once the runway is close. */
function approach(state, target) {
  const aircraft = state.aircraft;
  const want = Math.atan2(target.y - aircraft.y, target.x - aircraft.x);
  const distance = Math.hypot(target.x - aircraft.x, target.y - aircraft.y);
  return {
    pitch: clamp(angleTo(aircraft.heading, want) * 2, -1, 1),
    roll: 0,
    yaw: 0,
    throttle: distance > 400 ? 0 : -1,
    brake: false,
  };
}

/** Where the aircraft should be heading for the final approach: the middle of the strip. */
function runwayTarget(state) {
  const runway = state.runway;
  if (!runway || !runway.width) return { x: FIELD.width * 0.6, y: FIELD.groundY - 8 };
  return { x: runway.x + runway.width / 2, y: FIELD.groundY - 8 };
}

/**
 * Set `world` to the named scene (start, play, end or land; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();

  if (name !== 'play' && name !== 'end' && name !== 'land') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, 0, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }

  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'land' ? LAND_SECONDS : PLAY_SECONDS;
  const totalSteps = Math.floor(limit / STEP);

  let ringPasses = 0;
  for (let index = 0; index < totalSteps; index += 1) {
    const seconds = index * STEP;
    let controls;
    if (name === 'land') {
      controls = approach(world.state, runwayTarget(world.state));
    } else {
      const ring = nextRing(world.state);
      const dive = name === 'end' && seconds > END_FLY_SECONDS;
      controls = ring
        ? steerAt(world.state, ring.x, ring.y, { dive })
        : steerAt(world.state, FIELD.width * 0.6, FIELD.height * 0.4, { dive });
    }
    const events = world.step(STEP, controls, false);
    if (events & EVENT_RING) ringPasses += 1;
    if (events & EVENT_OVER) break;
    // The play scene stops just after a ring and low enough for the strip to be in the frame: a
    // screenshot of nothing but sky says little about the game.
    const altitude = world.state.aircraft.altitudeAboveGround;
    if (name === 'play' && ringPasses >= 3 && altitude > 135 && altitude < 160) break;
  }

  const over = world.state.lives <= 0 || world.state.crashed;
  const landed = Boolean(world.state.landed);
  const best = world.state.score;

  return { screen: over || landed ? SCREEN_OVER : SCREEN_PLAY, best };
}
