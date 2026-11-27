// Keyboard and pointer input for flight game.
// Held keys give continuous control; one-shot presses are queued as bit flags.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_VIEW = 4;
export const ACTION_BRAKE = 8;

const PITCH_UP = new Set(['ArrowUp', 'KeyW']);
const PITCH_DOWN = new Set(['ArrowDown', 'KeyS']);
const ROLL_LEFT = new Set(['ArrowLeft', 'KeyA']);
const ROLL_RIGHT = new Set(['ArrowRight', 'KeyD']);
const YAW_LEFT = new Set(['KeyQ']);
const YAW_RIGHT = new Set(['KeyE']);
const THROTTLE_UP = new Set(['ShiftLeft', 'ShiftRight']);
const THROTTLE_DOWN = new Set(['ControlLeft', 'ControlRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const VIEW = new Set(['KeyV', 'KeyC']);
const BRAKE = new Set(['KeyB']);

export function createInput(target) {
  const state = {
    pitch: 0,
    roll: 0,
    yaw: 0,
    throttle: 0,
    brake: false,
    actions: 0,
    mouseLook: { x: 0, y: 0, active: false },
  };

  window.addEventListener('keydown', (event) => {
    if (PITCH_UP.has(event.code)) state.pitch = -1;
    else if (PITCH_DOWN.has(event.code)) state.pitch = 1;
    else if (ROLL_LEFT.has(event.code)) state.roll = -1;
    else if (ROLL_RIGHT.has(event.code)) state.roll = 1;
    else if (YAW_LEFT.has(event.code)) state.yaw = -1;
    else if (YAW_RIGHT.has(event.code)) state.yaw = 1;
    else if (THROTTLE_UP.has(event.code)) state.throttle = 1;
    else if (THROTTLE_DOWN.has(event.code)) state.throttle = -1;
    else if (BRAKE.has(event.code)) state.brake = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) state.actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) state.actions |= ACTION_PAUSE;
    } else if (VIEW.has(event.code)) {
      if (!event.repeat) state.actions |= ACTION_VIEW;
    } else return;
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (PITCH_UP.has(event.code) && state.pitch === -1) state.pitch = 0;
    else if (PITCH_DOWN.has(event.code) && state.pitch === 1) state.pitch = 0;
    else if (ROLL_LEFT.has(event.code) && state.roll === -1) state.roll = 0;
    else if (ROLL_RIGHT.has(event.code) && state.roll === 1) state.roll = 0;
    else if (YAW_LEFT.has(event.code) && state.yaw === -1) state.yaw = 0;
    else if (YAW_RIGHT.has(event.code) && state.yaw === 1) state.yaw = 0;
    else if (THROTTLE_UP.has(event.code) && state.throttle === 1) state.throttle = 0;
    else if (THROTTLE_DOWN.has(event.code) && state.throttle === -1) state.throttle = 0;
    else if (BRAKE.has(event.code)) state.brake = false;
  });

  window.addEventListener('blur', () => {
    state.pitch = 0;
    state.roll = 0;
    state.yaw = 0;
    state.throttle = 0;
    state.brake = false;
    state.mouseLook.active = false;
  });

  // Mouse look for camera (right click + drag)
  target.addEventListener('mousedown', (event) => {
    if (event.button === 2) {
      state.mouseLook.active = true;
      state.mouseLook.x = 0;
      state.mouseLook.y = 0;
      event.preventDefault();
    }
  });

  window.addEventListener('mouseup', (event) => {
    if (event.button === 2) state.mouseLook.active = false;
  });

  window.addEventListener('mousemove', (event) => {
    if (state.mouseLook.active) {
      state.mouseLook.x = event.movementX * 0.002;
      state.mouseLook.y = event.movementY * 0.002;
    }
  });

  // Disable context menu on right click
  target.addEventListener('contextmenu', (event) => event.preventDefault());

  // Click to confirm
  target.addEventListener('pointerdown', () => {
    state.actions |= ACTION_CONFIRM;
  });

  return {
    /** Returns { pitch, roll, yaw, throttle, brake, mouseLook } */
    getControls() {
      return {
        pitch: state.pitch,
        roll: state.roll,
        yaw: state.yaw,
        throttle: state.throttle,
        brake: state.brake,
        mouseLook: state.mouseLook,
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = state.actions;
      state.actions = 0;
      state.mouseLook.x = 0;
      state.mouseLook.y = 0;
      return taken;
    },
  };
}
