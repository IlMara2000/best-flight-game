// The screenshot scenes behind ?shot=start|play|end|land&seed=N. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot,
// so the frame is what a short game really looks like and the same seed always gives the same frame.

import { FIELD, STEP, LEVEL, PALETTE } from './config.js';
import { EVENT_OVER, EVENT_RING, EVENT_GATE, EVENT_LANDED, EVENT_CRASH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 3;
const PLAY_SECONDS = 20;
const END_LIMIT_SECONDS = 120;
const LAND_SECONDS = 15;

/**
 * How far ahead, in seconds, the autopilot checks each way it could move: the play scene's pilot
 * looks well ahead and keeps clear of terrain and rings; the end scene's looks only a moment ahead.
 */
const HORIZON_PLAY = 1.0;
const HORIZON_END = 0.3;
const HORIZON_LAND = 0.5;
const SAMPLE = 1 / 30;
const DIRECTIONS = [0, -1, 1];
/** Extra room, each side, it keeps between the aircraft and terrain/rings. */
const MARGIN = 20;

/** Of the safe ways to move, the one toward the best path; else the one that is safest. */
function autopilot(state, horizon) {
  const aircraft = state.aircraft;
  // Check terrain collision time to each side
  let best = 0;
  let bestTime = Infinity;
  
  for (let d = 0; d < DIRECTIONS.length; d++) {
    const direction = DIRECTIONS[d];
    const time = timeToHit(state, direction, horizon);
    if (time < bestTime) {
      bestTime = time;
      best = direction;
    }
  }
  
  return best;
}

/** How long until moving in `direction` (-1, 0, 1) runs the aircraft into terrain or a ring; Infinity when it never does. */
function timeToHit(state, direction, horizon) {
  const aircraft = state.aircraft;
  const player = aircraft;
  
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width, Math.max(0, player.x + player.vx * t));
    const y = player.y + player.vy * t;
    
    // Check terrain height at this position
    const terrainHeight = getTerrainHeightAt(x, state.terrain);
    
    // Check if we'd hit the terrain
    if (y + 30 > terrainHeight) { // aircraft height buffer
      return t;
    }
    
    // Check ring collision
    for (const ring of state.rings) {
      if (ring.passed) continue;
      const dx = x - ring.x;
      const dy = y - ring.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < ring.radius + 25) return t;
    }
    
    // Check gate collision
    for (const gate of state.gates || []) {
      if (gate.passed) continue;
      const dx = x - gate.x;
      const dy = y - gate.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < gate.radius) return t;
    }
  }
  return Infinity;
}

/** Get terrain height at a given X position from the terrain data. */
function getTerrainHeightAt(x, terrain) {
  const { heights, resolution, cellSize } = terrain;
  if (!heights || resolution <= 0) return 0;
  
  const cellIndex = Math.floor(x / cellSize);
  if (cellIndex < 0) return heights[0];
  if (cellIndex >= resolution - 1) return heights[resolution - 1];
  
  const idx = cellIndex;
  const localX = (x / cellSize) - idx;
  return heights[idx] * (1 - localX) + heights[idx + 1] * localX;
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
  const horizon = name === 'end' ? HORIZON_END : name === 'land' ? HORIZON_LAND : HORIZON_PLAY;
  
  const totalSteps = Math.floor(limit / STEP);
  for (let index = 0; index < totalSteps; index += 1) {
    const direction = autopilot(world.state, horizon);
    const controls = { pitch: 0, roll: direction, yaw: 0, throttle: 1, brake: false };
    if (world.step(STEP, controls, false) & EVENT_OVER) break;
  }
  
  const over = world.state.lives <= 0 || world.state.crashed;
  const landed = world.state.landed;
  
  let screen;
  let best = world.state.score;
  
  if (landed) {
    screen = SCREEN_OVER;
  } else if (over) {
    screen = SCREEN_OVER;
  } else {
    screen = SCREEN_PLAY;
  }
  
  return { screen, best };
}

// Helper for announce in shots - we'll just return the info
