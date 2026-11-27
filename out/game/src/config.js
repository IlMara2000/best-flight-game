// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to fit the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Maximum frames to catch up per render tick (0.25s). */
export const MAX_FRAME = 0.25;

/** Aircraft physics constants. */
export const AIRCRAFT = {
  // Mass in kg
  mass: 800,
  // Wing area in m^2
  wingArea: 14,
  // Aspect ratio
  aspectRatio: 6,
  // Max lift coefficient
  clMax: 1.6,
  // Zero-lift drag coefficient
  cd0: 0.025,
  // Induced drag factor
  k: 0.045,
  // Engine thrust (N) at full throttle
  maxThrust: 3500,
  // Engine thrust at idle
  idleThrust: 200,
  // Roll rate (rad/s) at max aileron
  maxRollRate: 2.5,
  // Pitch rate (rad/s) at max elevator
  maxPitchRate: 1.8,
  // Yaw rate (rad/s) at max rudder
  maxYawRate: 0.8,
  // Control sensitivity
  rollSensitivity: 1.0,
  pitchSensitivity: 1.0,
  yawSensitivity: 1.0,
};

/** World constants. */
export const WORLD = {
  // Gravity m/s^2
  gravity: 9.81,
  // Air density at sea level kg/m^3
  airDensity: 1.225,
  // Terrain size (world units)
  terrainSize: 8000,
  // Terrain grid resolution
  terrainResolution: 128,
  // Number of rings
  ringCount: 12,
  // Ring radius
  ringRadius: 35,
  // Runway
  runwayLength: 600,
  runwayWidth: 40,
  // Clouds
  cloudCount: 40,
  // Sun position
  sunAngle: Math.PI / 4,
};

/** Camera constants. */
export const CAMERA = {
  // Chase camera distance behind aircraft
  chaseDistance: 120,
  // Chase camera height above aircraft
  chaseHeight: 40,
  // Chase camera lerp factor
  chaseLerp: 0.08,
  // Cockpit camera offset from aircraft center
  cockpitOffset: { x: 0, y: 2, z: -4 },
};

/** Input action bit flags. */
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_VIEW = 4;
export const ACTION_BRAKE = 8;

/** Screens. */
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'skyward.best';

/** Palette. */
export const PALETTE = {
  // Letterbox around the playfield
  backdrop: '#0b0d12',
  // Sky gradient
  skyTop: '#1a233a',
  skyHorizon: '#3a5a8c',
  skySun: '#ffdd88',
  sunGlow: '#ffaa44',
  // Clouds
  cloudLight: '#ffffff',
  cloudDark: '#a8b8d0',
  cloudShadow: '#607088',
  // Terrain
  grassLight: '#3a6b3a',
  grassDark: '#2a4a2a',
  grassHighlight: '#4a8b4a',
  fieldYellow: '#c8b850',
  fieldGreen: '#4a7a3a',
  roadColor: '#3a3a3a',
  roadLine: '#ffffff',
  riverColor: '#2a4a7a',
  riverHighlight: '#4a7ac0',
  lakeColor: '#1a3a6a',
  hillColor: '#3a5a3a',
  runwayColor: '#2a2a2a',
  runwayMarking: '#ffffff',
  runwayEdge: '#ffff00',
  // Aircraft
  fuselage: '#c8c8c8',
  fuselageDark: '#989898',
  wing: '#b8b8b8',
  wingDark: '#888888',
  cockpit: '#2a3a5a',
  cockpitGlass: '#4a6ab8',
  propeller: '#1a1a1a',
  propBlur: '#4a4a4a',
  // HUD/Instruments
  hudText: '#00ff88',
  hudDim: '#00aa66',
  hudWarning: '#ff4444',
  hudCaution: '#ffaa00',
  panelBg: '#1a1a2a',
  panelBorder: '#3a3a5a',
  instrumentFace: '#0a1a0a',
  instrumentMark: '#00ff88',
  instrumentNeedle: '#ff3333',
  instrumentText: '#00dd66',
  // Rings
  ringColor: '#00ff88',
  ringGlow: '#00ffaa',
  ringPassed: '#888888',
  // Particles
  smokeColor: '#6a6a6a',
  // Score
  scoreText: '#ffffff',
  scoreAccent: '#00ff88',
};

/** Font. */
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = '"SF Mono", "Fira Code", "Consolas", monospace';

/** Shot scene durations. */
export const SHOT = {
  startSeconds: 3,
  playSeconds: 20,
  endLimitSeconds: 300,
  landSeconds: 15,
};

/** LEVEL configuration (same structure as original). */
export const LEVEL = { seconds: 12, max: 12 };
