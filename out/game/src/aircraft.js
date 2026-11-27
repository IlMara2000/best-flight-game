// Aircraft flight model: an arcade flight model in field units (pixels, seconds), side view.
// Position y grows downward, as on the canvas.
//
// The aircraft is a vector: one speed along one flight-path angle. Gravity works along the path,
// so a climb costs speed and a dive pays it back, and level flight holds its height by itself.
// That makes every rule here checkable by stepping the simulation without drawing anything.

import { FIELD } from './config.js';

/** Tuning, all in pixels and seconds. */
const FLIGHT = {
  /** Speed at which thrust and drag balance with the throttle in its cruise detent, px/s. */
  cruise: 230,
  /** Terminal speed of the airframe, px/s. */
  max: 340,
  /** Below this the wing stops carrying: the nose drops and the aircraft sinks. */
  stall: 95,
  /** Gravity along the flight path, px/s². */
  gravity: 260,
  /** Thrust at full throttle, px/s². */
  thrust: 200,
  /** Quadratic drag coefficient, 1/px: drag is this times speed squared. */
  drag: 110 / (230 * 230),
  /** How fast the elevator swings the flight path, rad/s. */
  turnRate: 2.6,
  /** With the stick centred the path returns to level at this rate, 1/s. */
  trim: 0.7,
  /** The steepest the pilot may hold the nose away from level, radians. */
  noseLimit: 1.2,
  /** How hard the flight path sags below stall, rad/s at full deficit. */
  stallSag: 6,
  /** The highest the aircraft may fly, px from the top of the field. */
  ceiling: 40,
};

/**
 * Creates the aircraft state.
 * @param {number} x - Initial X in field units
 * @param {number} y - Initial Y in field units (grows downward)
 * @param {number} vx - Initial X speed, px/s
 * @param {number} vy - Initial Y speed, px/s
 * @param {number} heading - Initial nose angle in radians (0 = right, +PI/2 = down)
 */
export function createAircraft(x, y, vx, vy, heading) {
  const speed = Math.hypot(vx || 0, vy || 0);
  const path = speed > 0.001 ? Math.atan2(vy, vx) : heading || 0;
  return {
    x,
    y,
    vx,
    vy,
    // The direction the aircraft is flying, and the direction the sprite points: they are the same.
    heading: path,
    speed,
    // Visual attitude, on top of the heading.
    bank: 0,
    pitch: 0,
    // Control state, read by the HUD.
    throttle: 0,
    braking: false,
    // Speed through the air, px/s (the HUD calls it km/h; in a 1280-wide field the numbers read right).
    airspeed: speed,
    altitudeAboveGround: FIELD.groundY - y,
    grounded: false,
    groundContactTime: 0,
    stallTimer: 0,
    // Damage and warnings.
    onFire: false,
    damaged: false,
    fireWarningTimer: 0,
    invulnerable: 2,
    crashImpact: false,
    // Trails, drawn by the renderer.
    leftTrail: [],
    rightTrail: [],
    exhaustParticleTimer: 0,
    // Scoring bookkeeping, filled by world.js.
    passedRings: [],
    lastPassedRing: -1,
    ringsPassed: 0,
  };
}

/** Clamp a value into a range. */
function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

/** Wrap an angle into (-PI, PI]. */
function wrap(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/**
 * One fixed step. `controls` is { pitch, roll, yaw, throttle, brake }:
 * pitch -1 pulls the nose up, +1 pushes it down; throttle -1..1 leans the lever around cruise.
 */
export function stepAircraft(aircraft, controls, dt = 1 / 60) {
  const pitchInput = clamp(controls?.pitch ?? 0, -1, 1);
  const throttleInput = clamp(controls?.throttle ?? 0, -1, 1);

  // The lever rests at cruise; the throttle keys lean it up or back from there.
  aircraft.throttle = clamp(0.55 + 0.45 * throttleInput, 0, 1);
  aircraft.braking = Boolean(controls?.brake);

  let speed = Math.max(0, aircraft.speed ?? Math.hypot(aircraft.vx, aircraft.vy));
  let path = Number.isFinite(aircraft.heading) ? aircraft.heading : Math.atan2(aircraft.vy, aircraft.vx);

  // --- Nose ---------------------------------------------------------------
  // The elevator needs air over it: at walking pace the aircraft barely turns. Below stall the
  // wing has stopped carrying, so the nose can be pushed down but not held up.
  const authority = clamp(speed / FLIGHT.stall, 0, 1);
  const steer = pitchInput * FLIGHT.turnRate * authority * dt;
  path += speed < FLIGHT.stall && steer < 0 ? 0 : steer;

  // The elevator cannot hold the nose past the limit, so pulling up climbs instead of looping.
  if (Math.abs(path) > FLIGHT.noseLimit && Math.abs(path) > Math.abs(path - pitchInput * FLIGHT.turnRate * authority * dt)) {
    path = Math.sign(path) * FLIGHT.noseLimit;
  }

  // With the stick centred the path settles back to the nearest level heading, so a pilot can let
  // go of the keys without the aircraft rolling over.
  if (Math.abs(pitchInput) < 0.05) {
    const level = Math.abs(path) > Math.PI / 2 ? Math.sign(path) * Math.PI : 0;
    path += wrap(level - path) * FLIGHT.trim * dt;
  }

  // Slow flight loses the nose: the aircraft mushes down instead of hanging in the air.
  if (speed < FLIGHT.stall) {
    aircraft.stallTimer += dt;
    // The path sags toward straight down at full deficit: slow flight sinks, with no hovering.
    const deficit = clamp(1 - speed / FLIGHT.stall, 0, 1);
    path += (Math.PI / 2 - path) * deficit * FLIGHT.stallSag * dt;
  } else {
    aircraft.stallTimer = 0;
  }
  path = wrap(path);

  // --- Speed along the path ----------------------------------------------
  // Gravity pulls along the flight path: climbing bleeds speed, diving builds it.
  speed += FLIGHT.gravity * Math.sin(path) * dt;
  // Thrust pushes along it, drag resists it.
  speed += FLIGHT.thrust * aircraft.throttle * dt;
  speed -= FLIGHT.drag * speed * speed * dt * (aircraft.braking ? 2.5 : 1);
  speed = clamp(speed, 0, FLIGHT.max);

  // --- Position -----------------------------------------------------------
  let vx = Math.cos(path) * speed;
  let vy = Math.sin(path) * speed;
  aircraft.x += vx * dt;
  aircraft.y += vy * dt;

  // The top of the field is a ceiling: a climb ends there instead of leaving the play area. The
  // aircraft noses over and leaves with speed, so nobody ends up scraping along the top edge.
  if (aircraft.y < FLIGHT.ceiling) {
    aircraft.y = FLIGHT.ceiling;
    if (vy < 0) {
      vy = 0;
      speed = Math.max(speed, FLIGHT.stall * 1.2);
      if (pitchInput > -0.05) {
        path = Math.max(path, 0.55);
        path = wrap(path);
      }
    }
  }

  // The field is a box. At the boundary the course is mirrored: the aircraft banks away from the
  // edge and keeps its energy, instead of turning, stalling and falling out of the game.
  if (aircraft.x < 8 || aircraft.x > FIELD.width - 8) {
    const inward = aircraft.x <= 8 ? Math.cos(path) > 0 : Math.cos(path) < 0;
    aircraft.x = clamp(aircraft.x, 8, FIELD.width - 8);
    // Only a turn away from the edge mirrors the course: flying back inside keeps its heading,
    // otherwise the mirror flips every frame and the aircraft is pinned in the corner.
    if (!inward) {
      path = wrap(Math.PI - path);
      // The turn away from the edge also carries the aircraft back inside and keeps it flying: with
      // no speed and no room it would turn into the wall forever without ever moving again.
      aircraft.x = clamp(aircraft.x + Math.cos(path) * 6, 8, FIELD.width - 8);
      speed = Math.max(speed, FLIGHT.stall * 1.2);
      vx = Math.cos(path) * speed;
      vy = Math.sin(path) * speed;
    }
  }

  // --- Ground -------------------------------------------------------------
  if (aircraft.y >= FIELD.groundY && vy >= 0) {
    aircraft.y = FIELD.groundY;
    if (vy > 60) {
      // Arriving too hard is a crash: bounce, lose the speed, and flag it so the world charges a life.
      vy = -vy * 0.25;
      speed *= 0.55;
      aircraft.crashImpact = true;
    } else {
      // A gentle arrival is a landing: the wheels take it, the path flattens and it rolls out.
      vy = 0;
      path = 0;
      speed /= 1 + 2.5 * dt;
      aircraft.grounded = true;
      aircraft.groundContactTime += dt;
    }
  } else if (aircraft.y < FIELD.groundY) {
    aircraft.grounded = false;
    aircraft.groundContactTime = 0;
  }

  // The heading is where the aircraft is going; the sprite leans a little into the turn.
  aircraft.heading = path;
  aircraft.speed = speed;
  aircraft.vx = Math.cos(path) * speed;
  // `vy` keeps what the ceiling and the ground decided (zero, or a bounce); recomputing it from the
  // path here would glue the aircraft to the strip with its nose still pointing into it.
  aircraft.vy = vy;
  aircraft.airspeed = speed;
  aircraft.altitudeAboveGround = Math.max(0, FIELD.groundY - aircraft.y);
  aircraft.bank = clamp((controls?.roll ?? 0) * 0.18, -0.25, 0.25);
  aircraft.pitch = 0;

  // --- Warnings, for the HUD and the fire light ---------------------------
  const lowAndSlow = aircraft.altitudeAboveGround < 40 && !aircraft.grounded;
  aircraft.fireWarningTimer = lowAndSlow ? (aircraft.fireWarningTimer || 0) + dt : 0;

  // --- Trails, drawn by the renderer --------------------------------------
  aircraft.exhaustParticleTimer = (aircraft.exhaustParticleTimer || 0) + dt;
  if (aircraft.exhaustParticleTimer > 0.08 && !aircraft.grounded) {
    aircraft.exhaustParticleTimer = 0;
    aircraft.leftTrail.push({ x: aircraft.x - Math.cos(path) * 26, y: aircraft.y - Math.sin(path) * 26, t: 0 });
    if (aircraft.leftTrail.length > 24) aircraft.leftTrail.shift();
  }
  for (const particle of aircraft.leftTrail) particle.t += dt;
  aircraft.leftTrail = aircraft.leftTrail.filter((particle) => particle.t < 0.9);

  return aircraft;
}

export default { createAircraft, stepAircraft, FLIGHT };
