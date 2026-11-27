// The game's rules and state: terrain, aircraft, rings, runway, scoring, collisions.
// No drawing and no browser in it. step() advances one fixed step and returns
// what happened as bit flags.

import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_VIEW, ACTION_BRAKE } from './input.js';
import { AIRCRAFT, WORLD, FIELD, STEP, SHOT, BEST_KEY, PALETTE } from './config.js';
import { createAircraft, stepAircraft } from './aircraft.js';
import { generateTerrain, getTerrainHeight, getTerrainType } from './terrain.js';
import { createRandom, createGaussian } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_GATE = 2;
export const EVENT_RING = 4;
export const EVENT_CRASH = 8;
export const EVENT_LANDED = 16;
export const EVENT_OVER = 32;

/**
 * Create a new game world/state.
 * @param {object} random - The seeded random function
 * @param {number} seed - The seed for deterministic world generation
 * @returns {object} World state with state, reset, step methods
 */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const gaussian = createGaussian(rng);
  
  // Generate the terrain
  const terrain = generateTerrain(rng);
  
  // The aircraft starts on the left, at cruise height, pointing right across the field.
  const startX = 150;
  const startY = FIELD.height * 0.45;
  const aircraft = createAircraft(startX, startY, 210, 0, 0);
  
  // Game state
  const state = {
    aircraft,
    terrain,
    rings: [],
    runway: [],
    gates: [],
    score: 0,
    lives: 3,
    level: 1,
    elapsed: 0,
    ringTimer: 0,
    gateTimer: 0,
    passedRings: [],
    crashed: false,
    landed: false,
    // Shot scene tracking
    shotScene: null,
    // View mode: 'cockpit' or 'chase'
    viewMode: 'chase',
    // Fire state
    onFire: false,
    fireTimer: 0,
    // Brake state
    braking: false,
  };
  
  // Initialize rings (floating through which the player scores)
  initializeRings(state, rng);
  
  // Initialize runway/gate
  initializeRunway(state, rng);
  
  // Initialize gates/checkpoints
  initializeGates(state, rng);
  
  function reset() {
    // Regenerate terrain with same seed
    const newTerrain = generateTerrain(rng);
    state.terrain = newTerrain;
    
    // Reset aircraft to start position
    state.aircraft = createAircraft(startX, startY, 210, 0, 0);
    state.aircraft.invulnerable = 2.0;
    state.aircraft.onFire = false;
    state.aircraft.fireTimer = 0;
    state.aircraft.braking = false;
    state.aircraft.leftTrail = [];
    state.aircraft.rightTrail = [];
    state.aircraft.exhaustParticleTimer = 0;
    state.aircraft.passedRings = [];
    state.aircraft.lastPassedRing = -1;
    
    // Reset game state
    state.score = 0;
    state.lives = 3;
    state.level = 1;
    state.elapsed = 0;
    state.ringTimer = 0;
    state.gateTimer = 0;
    state.passedRings = [];
    state.crashed = false;
    state.landed = false;
    state.rings = [];
    state.runway = [];
    state.gates = [];
    state.rings = [];
    initializeRings(state, rng);
    initializeRunway(state, rng);
    initializeGates(state, rng);
  }
  
  function initializeRings(state, rng) {
    const ringCount = WORLD.ringCount;
    state.rings = [];
    
    // Distribute rings across the play area, following a path toward the runway
    for (let i = 0; i < ringCount; i++) {
      const progress = i / (ringCount - 1); // 0 to 1
      
      // Position along a curved path toward the runway
      const angle = Math.PI * (0.3 + progress * 0.7); // from left-to-right curve
      const radius = 400 + progress * 600; // spreading out
      
      const ringX = FIELD.width / 2 + Math.cos(angle) * radius * (0.5 + rng() * 0.5);
      const ringY = 110 + progress * 340; // a descending line, with room to fly under it
      const ringRadius = 12 + rng() * 8; // 12-20 units
      
      state.rings.push({
        x: ringX,
        y: ringY,
        radius: ringRadius,
        passed: false,
        glowProgress: 0,
      });
    }
  }
  
  function initializeRunway(state, rng) {
    // Airstrip at the bottom center, running east-west
    const stripWidth = 20; // cells
    const stripLength = 60; // cells
    const stripCenter = Math.floor(FIELD.width / 2 / (FIELD.width / terrain.resolution));
    
    // In world units, lying across the horizon: the renderer draws this band as it is.
    state.runway = {
      x: FIELD.width / 2 - WORLD.runwayLength / 2,
      y: FIELD.groundY - 14,
      width: WORLD.runwayLength,
      height: 14,
      markingInterval: 50,
      edgeColor: PALETTE.runwayEdge,
      markingColor: PALETTE.runwayMarking,
    };
    
    // Build the runway segments
    state.gates = [];
    for (let i = 0; i < stripLength; i += 20) {
      state.gates.push({
        x: stripCenter - 5 + (rng() - 0.5) * 10, // slightly offset
        y: FIELD.height - 40 + (rng() - 0.5) * 5,
        width: 10,
        height: 3,
        passed: false,
      });
    }
  }
  
  function initializeGates(state, rng) {
    // Gates are intermediate checkpoints between rings
    const gateCount = Math.max(1, WORLD.ringCount - 2);
    state.gates = state.gates || [];
    
    // Distribute gates along the path between rings
    for (let i = 0; i < gateCount; i++) {
      const progress = i / Math.max(1, gateCount - 1);
      const ringIdx = Math.floor(progress * (WORLD.ringCount - 1));
      
      if (state.rings[ringIdx]) {
        state.gates.push({
          x: state.rings[ringIdx].x + (rng() - 0.5) * 30,
          y: state.rings[ringIdx].y + (rng() - 0.5) * 20,
          radius: 15 + rng() * 10,
          passed: false,
        });
      }
    }
  }
  
  /**
   * One fixed step. Returns event flags.
   * @param {number} direction - -1, 0, 1 for left/right/neutral (for backward compat)
   * @param {object} controls - { pitch, roll, yaw, throttle, brake, mouseLook }
   * @param {boolean} harmless - if true, no collisions or scoring
   * @returns {number} Event flags bitmask
   */
  function step(dt, controls, harmless) {
    const { pitch, roll, yaw, throttle, brake, mouseLook } = controls || { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: false, mouseLook: { x: 0, y: 0 } };
    
    let events = 0;
    state.elapsed += STEP;
    state.level = Math.min(LEVEL.max, 1 + Math.floor(state.elapsed / LEVEL.seconds));
    
    // Update aircraft orientation and physics
    stepAircraft(state.aircraft, controls || { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: false }, STEP);

    
    // Apply control inputs from the pilot
    // (already done inside stepAircraft)
    
    // Staged shots ask for a frame, not for a game: no scoring and no damage.
          if (!harmless) {
      events = checkRingCollisions(state, events);
      events = checkGateCollisions(state, events);
      events = checkLanding(state, events);
      events = checkGroundCollision(state, events);
      events = checkFireState(state, events);
      events = updateDifficulty(state, events);

      // A crash costs a life and puts the aircraft back in the air, not on its belly on the strip.
      if (events & EVENT_CRASH && !(events & EVENT_OVER)) respawnAircraft(state);
    }
    
    return events;
  }
  
  /** Put the aircraft back into flying order after a crash. */
  function respawnAircraft(state) {
    const aircraft = state.aircraft;
    aircraft.x = 200;
    aircraft.y = FIELD.height * 0.35;
    aircraft.vx = 210;
    aircraft.vy = 0;
    aircraft.heading = 0;
    aircraft.speed = 210;
    aircraft.airspeed = 210;
    aircraft.bank = 0;
    aircraft.grounded = false;
    aircraft.crashImpact = false;
    aircraft.onFire = false;
    aircraft.fireWarningTimer = 0;
    aircraft.invulnerable = 1.5;
    aircraft.altitudeAboveGround = FIELD.groundY - aircraft.y;
  }

  function checkRingCollisions(state, events) {
    const aircraft = state.aircraft;
    const rings = state.rings;
    
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      if (ring.passed) continue;
      
      // Distance from aircraft to ring center
      const dx = aircraft.x - ring.x;
      const dy = aircraft.y - ring.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      if (dist < ring.radius + 20) { // 20 is aircraft collision radius
        ring.passed = true;
        events |= EVENT_RING;
        state.score += 100 * state.level; // Points per ring per level
        state.aircraft.ringsPassed++;
        state.passedRings.push(i);
        
//ring collected! Just marking as passed without changing state here
      }
    }
    return events;
  }
  
  function checkGateCollisions(state, events) {
    const gates = state.gates || [];
    const aircraft = state.aircraft;
    
    for (let i = 0; i < gates.length; i++) {
      const gate = gates[i];
      if (gate.passed) continue;
      
      // Simple distance check
      const dx = aircraft.x - gate.x;
      const dy = aircraft.y - gate.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      if (dist < gate.radius) {
        gate.passed = true;
        events |= EVENT_GATE;
        state.score += 50 * state.level;
      }
    }
    return events;
  }
  
  function checkLanding(state, events) {
    const aircraft = state.aircraft;
    const runway = state.runway;
    
    if (!runway) return events;
    
    // Landing condition: on the runway, slow, rolling along it
    // Check if aircraft is over the runway area
    const overRunway = aircraft.x > runway.x && aircraft.x < runway.x + runway.width;
    const onStrip = aircraft.grounded;
    const lowSpeed = Math.sqrt(aircraft.vx * aircraft.vx + aircraft.vy * aircraft.vy) < 140;
    const aligned = Math.abs(Math.sin(aircraft.heading)) < 0.5; // rolling along the strip
    
    if (overRunway && onStrip && lowSpeed && aligned && !state.landed) {
      // Successful landing!
      state.landed = true;
      events |= EVENT_LANDED;
      state.score += 1000; // Bonus for landing
    }
    return events;
  }
  
  function checkGroundCollision(state, events) {
    const aircraft = state.aircraft;
    const groundY = FIELD.groundY; // the surface the terrain is drawn to
    
    // A hard arrival is a crash. The flight model flags it once, so it costs exactly one life.
    if (!aircraft.crashImpact) return events;
    aircraft.crashImpact = false;
    aircraft.y = Math.min(aircraft.y, groundY);
    aircraft.invulnerable = 1.0;
    state.lives -= 1;
    events |= EVENT_CRASH;
    
    if (state.lives <= 0) {
      events |= EVENT_OVER;
    }
    return events;
  }
  
  function checkFireState(state, events) {
    const aircraft = state.aircraft;
    
    // Skimming the ground raises an alarm; holding it lights the fire warning once, not
    // once a frame, so a low pass costs a single life.
    const low = aircraft.altitudeAboveGround < 30 && !aircraft.grounded;
    if (low && !aircraft.onFire) {
      aircraft.fireWarningTimer = (aircraft.fireWarningTimer || 0) + STEP;
      if (aircraft.fireWarningTimer > 2.0) {
        aircraft.onFire = true;
        aircraft.fireWarningTimer = 0;
        state.lives -= 1;
        events |= EVENT_CRASH;
        if (state.lives <= 0) events |= EVENT_OVER;
      }
    } else {
      aircraft.fireWarningTimer = Math.max(0, (aircraft.fireWarningTimer || 0) - STEP);
      if (!low) aircraft.onFire = false;
    }
    return events;
  }
  
  function updateDifficulty(state, events) {
    // Increase speed and spawn rate as level increases
    // Already handled in config-based difficulty scaling
    return events;
  }
  
  // Public API
  return {
    state,
    reset,
    step,
  };
}

// LEVEL configuration (same structure as original)
export const LEVEL = { seconds: 12, max: 12 };

// For backward compatibility with shot scenes
export const START_SECONDS = 5;
export const PLAY_SECONDS = 26;
export const END_LIMIT_SECONDS = 600;
