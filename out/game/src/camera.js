// The chase camera: where the world is looked at from, and how close.
// Kept out of the renderer so the framing can be checked by arithmetic, without a canvas.

import { FIELD, STEP } from './config.js';

/** Framing: the aircraft sits this far across the field, at this zoom. */
export const CHASE = {
  anchorX: 0.36,
  anchorY: 0.56,
  zoom: 1.6,
  follow: 5,
};

export function createCamera() {
  const state = { x: 0, y: 0, zoom: 1, ready: false };

  /**
   * Aim at the aircraft. In chase view the camera follows it smoothly and stays inside the field;
   * in cockpit view it holds still on the whole field, so the instruments line up with the world.
   */
  function update(aircraft, chase = true, snap = false) {
    if (!chase) {
      state.zoom = 1;
      state.x = 0;
      state.y = 0;
      state.ready = false;
      return state;
    }

    const zoom = CHASE.zoom;
    const viewWidth = FIELD.width / zoom;
    const viewHeight = FIELD.height / zoom;
    const targetX = clamp(aircraft.x - (FIELD.width * CHASE.anchorX) / zoom, 0, FIELD.width - viewWidth);
    const targetY = clamp(aircraft.y - (FIELD.height * CHASE.anchorY) / zoom, 0, FIELD.height - viewHeight);

    // A new scene, a teleport or a staged frame wants the framing now, not a pan: cut straight to
    // it rather than easing in from wherever the camera happened to be.
    const jumped = Math.abs(targetX - state.x) > viewWidth * 0.75 || Math.abs(targetY - state.y) > viewHeight * 0.75;
    if (!state.ready || jumped || snap) {
      state.x = targetX;
      state.y = targetY;
      state.ready = true;
    } else {
      const k = 1 - Math.exp(-CHASE.follow * STEP);
      state.x += (targetX - state.x) * k;
      state.y += (targetY - state.y) * k;
    }
    state.zoom = zoom;
    return state;
  }

  /** Where a world point lands on the field, in field units: the same transform the renderer sets. */
  function project(x, y) {
    return { x: (x - state.x) * state.zoom, y: (y - state.y) * state.zoom };
  }

  return { state, update, project };
}

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

export default { createCamera, CHASE };
