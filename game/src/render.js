// Drawing only: the world's state and the current screen in, pixels out.
// 1280x720 playfield scaled to fit window, centred with backdrop.
// Cockpit or chase view, terrain, aircraft, rings, runway, HUD, instruments.

import { FIELD, FONT, PALETTE, WORLD, ACTION_CONFIRM, ACTION_PAUSE, ACTION_VIEW, ACTION_BRAKE, LEVEL, BEST_KEY } from './config.js';
import { CHASE, createCamera } from './camera.js';
import { stepAircraft } from './aircraft.js';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 600, top: 134, line: 34, bottom: 70 };
/** Clear sky between a panel's bottom edge and the aircraft the chase camera keeps on the glass. */
const PANEL_CLEARANCE = 48;
/** The sun keeps one place on the glass: its glow stops short of the score block in the corner. */
const SUN = { glow: 60, gap: 30 };
const LIFE_SIZE = 20;
const LIFE_GAP = 8;
const INSTRUMENT_SIZE = 80;

/** HUD positions and sizes. */
const HUD = {
  altitude: { x: 20, y: 80, width: 150 },
  speed: { x: 20, y: 130, width: 150 },
  heading: { x: 20, y: 180, width: 150 },
  throttle: { x: 20, y: 230, width: 150 },
  score: { x: FIELD.width - 150, y: 20, width: 140, align: 'right' },
  best: { x: FIELD.width - 150, y: 60, width: 140, align: 'right' },
};

/** Cockpit instrument panels. */
const INSTRUMENTS = {
  airspeed: { x: FIELD.width - 200, y: 80, width: 160, height: INSTRUMENT_SIZE },
  altitudeMeter: { x: FIELD.width - 200, y: 200, width: 160, height: INSTRUMENT_SIZE },
  headingIndicator: { x: FIELD.width - 200, y: 320, width: 160, height: INSTRUMENT_SIZE },
};

/** Shot scene durations. */
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Cache for labels that change infrequently. */
function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = createCamera();

  const scoreLabel = cachedLabel('Score ');
  const levelLabel = cachedLabel('Level ');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const altitudeLabel = cachedLabel('Alt ');
  const speedLabel = cachedLabel('Spd ');
  const headingLabel = cachedLabel('Hdg ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function drawText(value, x, y, size, color, align = 'left') {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  const fonts = new Map();

  function drawSky() {
    // Draw gradient sky
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(1, PALETTE.skyHorizon);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawSun() {
    // The sun is sky, not scenery: it holds one place on the glass, and the camera carries that
    // place into world coordinates. Parked in the top gap, left of the score block, so the numbers
    // and the sun stay out of each other's way whatever the camera is framing.
    const zoom = camera.state.zoom || 1;
    const sunX = camera.state.x + (HUD.score.x - SUN.glow - SUN.gap) / zoom;
    const sunY = camera.state.y + (HUD.best.y + SUN.glow + SUN.gap) / zoom;
    const rayAngle0 = Math.PI / 4;
    
    // Sun glow
    context.fillStyle = PALETTE.sunGlow;
    context.beginPath();
    context.arc(sunX, sunY, SUN.glow, 0, Math.PI * 2);
    context.fill();
    
    // Sun disc
    context.fillStyle = PALETTE.skySun;
    context.beginPath();
    context.arc(sunX, sunY, 18, 0, Math.PI * 2);
    context.fill();
    
    // Sun rays
    context.strokeStyle = PALETTE.sunGlow;
    context.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const rayAngle = (rayAngle0 + (i * Math.PI / 4)) % (Math.PI * 2);
      const rx = sunX + Math.cos(rayAngle) * 50;
      const ry = sunY + Math.sin(rayAngle) * 50;
      context.beginPath();
      context.moveTo(sunX, sunY);
      context.lineTo(rx, ry);
      context.stroke();
    }
  }

  function drawClouds() {
    // Simple cloud drawing - scattered across the sky
    const cloudCount = WORLD.cloudCount || 40;
    // We'll draw a few representative clouds
    const clouds = [
      { x: 200, y: 80, width: 80, height: 40 },
      { x: 500, y: 100, width: 100, height: 50 },
      { x: 800, y: 120, width: 70, height: 35 },
      { x: 1000, y: 90, width: 90, height: 45 },
    ];
    
    for (const cloud of clouds) {
      context.fillStyle = PALETTE.cloudLight;
      context.beginPath();
      // Simple cloud shape: two overlapping circles
      const cx = cloud.x + cloud.width / 2;
      const cy = cloud.y + cloud.height / 2;
      const cw = cloud.width;
      const ch = cloud.height;
      
      // Two circles for cloud
      context.arc(cx - cw / 4, cy, cw / 3, 0, Math.PI * 2);
      context.arc(cx + cw / 4, cy, cw / 3, 0, Math.PI * 2);
      // Connecting rectangle
      context.moveTo(cx - cw / 4, cy);
      context.arc(cx - cw / 4, cy + ch / 2, cw / 4, Math.PI, 0);
      context.arc(cx + cw / 4, cy + ch / 2, cw / 4, Math.PI, 0);
      context.fill();
      
      // Shadow below cloud
      context.fillStyle = PALETTE.cloudShadow;
      context.beginPath();
      context.ellipse(cx, cy + ch / 2 + 5, cw / 2 + 10, 8, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTerrain(terrain, aircraft) {
    const heights = terrain.heights;
    const resolution = terrain.resolution;
    const cellSize = terrain.cellSize;
    const groundY = FIELD.groundY || 600;
    
    // Draw terrain features by type
    const types = terrain.types;
    
    // Draw from left to right, building up from ground
    for (let i = 0; i < resolution - 1; i++) {
      const x1 = i * cellSize;
      const x2 = (i + 1) * cellSize;
      const y1 = heights[i];
      const y2 = heights[i + 1];
      
      const type = types[i];
      
      // Determine fill style based on terrain type
      let fillStyle;
      let highlightStyle;
      
      switch (type) {
        case 'grass':
          fillStyle = i % 20 < 10 ? PALETTE.grassLight : PALETTE.grassDark;
          break;
        case 'field':
          fillStyle = i % 30 < 15 ? PALETTE.fieldGreen : PALETTE.fieldYellow;
          highlightStyle = PALETTE.grassHighlight;
          break;
        case 'road':
          fillStyle = PALETTE.roadColor;
          highlightStyle = PALETTE.roadLine;
          break;
        case 'river':
          fillStyle = PALETTE.riverColor;
          highlightStyle = PALETTE.riverHighlight;
          break;
        case 'lake':
          fillStyle = PALETTE.lakeColor;
          highlightStyle = PALETTE.riverHighlight;
          break;
        case 'hill':
          fillStyle = PALETTE.hillColor;
          highlightStyle = PALETTE.grassLight;
          break;
        case 'airstrip':
          fillStyle = PALETTE.runwayColor;
          highlightStyle = PALETTE.runwayMarking;
          break;
        default:
          fillStyle = PALETTE.grassLight;
      }
      
      // Draw the terrain segment as a filled polygon from the surface down to the bottom of the field,
      // so the ground never leaves a strip of sky under the horizon.
      context.fillStyle = fillStyle;
      context.beginPath();
      context.moveTo(x1, FIELD.height);
      context.lineTo(x2, FIELD.height);
      context.lineTo(x2, groundY - y2);
      context.lineTo(x1, groundY - y1);
      context.closePath();
      context.fill();
      
      // Add highlight on top surfaces for slope indication
      if (highlightStyle && y1 < groundY && y2 < groundY) {
        context.fillStyle = highlightStyle;
        context.beginPath();
        context.moveTo(x1, groundY - y1);
        context.lineTo(x2, groundY - y2);
        context.lineTo(x2, groundY - y2 - 3);
        context.lineTo(x1, groundY - y1 - 3);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawAircraft(terrain, aircraft, controls) {
    const plane = aircraft;
    
    // Save transformation context
    context.save();
    context.translate(plane.x, plane.y);
    
    // Fly left without turning the aircraft upside down: mirror the sprite and undo the extra
    // half turn, so the nose still points along the flight path.
    if (Math.cos(plane.heading) < 0) {
      context.scale(-1, 1);
      context.rotate(Math.PI - plane.heading);
    } else {
      context.rotate(plane.heading);
    }

    // A little bank, so the wings lean into the turn.
    context.rotate(plane.bank);
    
    // Aircraft color scheme based on view and state
    const isGrounded = plane.grounded || plane.altitudeAboveGround < 5;
    const isOnFire = plane.onFire;
    const isDamaged = plane.damaged;
    
    // Cockpit or fuselage - main body
    context.fillStyle = PALETTE.fuselage;
    context.beginPath();
    
    // Simple aircraft shape: rounded rectangle with wings
    const wingspan = 64;
    const length = 76;
    const height = 26;
    
    // Fuselage body
    context.roundRect(-length / 2, -height / 2, length, height, 4);
    context.fill();
    
    // Wings
    context.fillStyle = PALETTE.wing;
    context.fillRect(-wingspan / 2, -8, wingspan / 4, 16); // Left wing
    context.fillRect(wingspan / 4, -8, wingspan / 4, 16); // Right wing
    
    // Wing details
    context.fillStyle = PALETTE.wingDark;
    context.fillRect(-wingspan / 2, -10, wingspan / 4 + 4, 4); // Wing lower surface
    context.fillRect(wingspan / 4 - 4, -10, wingspan / 4 + 4, 4); // Wing lower surface
    
    // Cockpit canopy
    context.fillStyle = PALETTE.cockpitGlass;
    context.beginPath();
    // Curved canopy - simplified as ellipse
    const cockpitX = -10; // forward of center
    const cockpitY = 0;
    const cockpitWidth = 25;
    const cockpitHeight = 16;
    context.ellipse(cockpitX, cockpitY, cockpitWidth / 2, cockpitHeight / 2, plane.pitch, 0, Math.PI * 2);
    context.fill();
    
    // Cockpit frame lines (simple)
    context.strokeStyle = '#000022';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(-10, -8);
    context.lineTo(-10, 8);
    context.stroke();
    
    // Propeller (if plane has engine)
    context.fillStyle = PALETTE.propeller;
    context.beginPath();
    context.arc(-length / 2 + 10, 0, 12, 0, Math.PI * 2);
    context.fill();
    
    // Propeller blur/lines
    context.strokeStyle = PALETTE.propBlur;
    context.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI / 2) + plane.heading * 0.3;
      const px = -length / 2 + 12 + 18 * Math.cos(angle);
      const py = 18 * Math.sin(angle);
      context.beginPath();
      context.moveTo(-length / 2 + 12, 0);
      context.lineTo(px, py);
      context.stroke();
    }
    
    // Tail fin
    context.fillStyle = PALETTE.fuselageDark;
    context.fillRect(length / 2 - 12, -15, 12, 30);
    
    // Tail markings
    context.fillStyle = PALETTE.runwayMarking;
    context.fillRect(length / 2 - 8, -8, 4, 16);
    context.fillRect(length / 2 - 8, 0, 4, 16);
    context.fillRect(length / 2 - 8, 8, 4, 16);
    
    // Landing gear indicator (when grounded)
    if (isGrounded) {
      context.fillStyle = '#ffff00';
      context.beginPath();
      context.arc(-length / 2 + 8, height / 2 + 5, 5, 0, Math.PI * 2);
      context.arc(length / 2 - 8, height / 2 + 5, 5, 0, Math.PI * 2);
      context.fill();
    }
    
    // Fire effect when on fire
    if (isOnFire) {
      context.fillStyle = '#ff4444';
      // Engine fire
      context.beginPath();
      context.arc(-length / 2 + 10, 0, 15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ff6666';
      context.beginPath();
      context.arc(-length / 2 + 18, 0, 8, 0, Math.PI * 2);
      context.fill();
    }
    
    // Restore context
    context.restore();
    
    // Draw engine exhaust trail
    drawExhaust(plane);
    
    // Draw left trail if rolling
    drawTrail(plane.leftTrail, plane.x - 20, plane.y + 30, -1);
    drawTrail(plane.rightTrail, plane.x + 20, plane.y + 30, 1);
  }

  function drawExhaust(plane) {
    // Simple exhaust effect
    if (!plane.exhaustParticleTimer) return;
    
    const t = (plane.exhaustParticleTimer % 0.5) / 0.5;
    const exhaustX = plane.x - 25;
    const exhaustY = plane.y + 25;
    
    context.fillStyle = 'rgba(200, 200, 200, 0.3)';
    context.beginPath();
    context.arc(exhaustX, exhaustY, 8 * (1 - t), 0, Math.PI * 2);
    context.fill();
  }

  function drawTrail(trailPoints, baseX, baseY, direction) {
    if (!trailPoints || trailPoints.length === 0) return;
    
    const last = trailPoints[trailPoints.length - 1];
    if (!last.alive) return;
    
    context.fillStyle = 'rgba(100, 100, 100, 0.5)';
    context.beginPath();
    context.arc(baseX + direction * 10, baseY, 3, 0, Math.PI * 2);
    context.fill();
    
    // Draw trail segment
    for (let i = 0; i < trailPoints.length - 1; i++) {
      const p1 = trailPoints[i];
      const p2 = trailPoints[i + 1];
      const alpha = 1 - i / trailPoints.length;
      context.fillStyle = `rgba(100, 100, 100, ${alpha * 0.5})`;
      context.beginPath();
      context.arc(baseX + direction * (10 - i * 2), p1.y + (p2.y - p1.y) * (i / trailPoints.length), 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawRings(rings) {
    if (!rings) return;
    
    for (const ring of rings) {
      if (ring.passed) {
        // Draw passed ring as wireframe or dimmed
        context.strokeStyle = PALETTE.ringPassed;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
        context.stroke();
        continue;
      }
      
      // The ring is a thick circle: no hole to clip out, so no negative radius can reach the canvas.
      context.beginPath();
      context.arc(ring.x, ring.y, Math.max(4, ring.radius), 0, Math.PI * 2);
      context.strokeStyle = PALETTE.ringColor;
      context.lineWidth = Math.max(3, ring.radius * 0.35);
      context.stroke();

      // Glow effect
      context.strokeStyle = PALETTE.ringGlow;
      context.lineWidth = 2;
      const glowAlpha = 0.5 + Math.sin(Date.now() / 100) * 0.3;
      context.globalAlpha = glowAlpha;
      context.beginPath();
      context.arc(ring.x, ring.y, Math.max(4, ring.radius) + 8, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
  }

  /** The airstrip lies across the horizon: asphalt band, yellow edges, dashed centre line. */
  function drawRunway(runway) {
    if (!runway) return;

    const x = runway.x;
    const y = runway.y;
    const width = runway.width;
    const height = runway.height || 14;

    context.fillStyle = runway.runwayColor || PALETTE.runwayColor;
    context.fillRect(x, y, width, height);

    context.strokeStyle = runway.edgeColor || PALETTE.runwayEdge;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + width, y);
    context.moveTo(x, y + height);
    context.lineTo(x + width, y + height);
    context.stroke();

    context.strokeStyle = runway.markingColor || PALETTE.runwayMarking;
    context.lineWidth = 2;
    context.setLineDash([26, 20]);
    context.beginPath();
    context.moveTo(x + 14, y + height / 2);
    context.lineTo(x + width - 14, y + height / 2);
    context.stroke();
    context.setLineDash([]);

    // The threshold bars at each end, so the strip reads as a runway from the air.
    context.fillStyle = runway.markingColor || PALETTE.runwayMarking;
    for (let i = 0; i < 4; i += 1) {
      context.fillRect(x + 26 + i * 9, y + 2, 4, height - 4);
      context.fillRect(x + width - 30 - i * 9, y + 2, 4, height - 4);
    }
  }

  function drawHud(state) {
    const aircraft = state.aircraft;
    if (!aircraft) return;
    
    const gs = HUD;
    
    // One line per dial, number already rounded: a HUD that prints 502.4166379604326 is not a HUD.
    const alt = Math.round(Math.max(0, aircraft.altitudeAboveGround || 0));
    drawText(`Alt ${alt} m`, gs.altitude.x, gs.altitude.y, 22, PALETTE.hudText, 'left');

    const airspeed = Math.round(Math.abs(aircraft.airspeed || Math.hypot(aircraft.vx, aircraft.vy) || 0));
    drawText(`Spd ${airspeed} km/h`, gs.speed.x, gs.speed.y, 22, PALETTE.hudText, 'left');

    let headingDeg = Math.round((aircraft.heading * 180 / Math.PI) % 360);
    if (headingDeg < 0) headingDeg += 360;
    drawText(`Hdg ${headingDeg}°`, gs.heading.x, gs.heading.y, 22, PALETTE.hudText, 'left');

    const throttlePct = Math.round((aircraft.throttle || 0) * 100);
    drawText(`Throttle ${throttlePct}%`, gs.throttle.x, gs.throttle.y, 22,
      throttlePct > 70 ? PALETTE.hudCaution : PALETTE.hudText, 'left');
    
    // Brake indicator
    if (aircraft.braking) {
      drawText('Braking', gs.brake.x || gs.throttle.x, gs.brake.y || gs.throttle.y, 24, PALETTE.hudWarning, 'left');
    }
    
    // Score
    drawText(`Score ${state.score}`, gs.score.x, gs.score.y, 22, PALETTE.hudText, gs.score.align || 'right');
    
    // Best score (from localStorage)
    try {
      const best = Number.parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10);
      drawText(bestLabel(best), gs.best.x, gs.best.y, 24, PALETTE.hudDim, gs.best.align || 'right');
    } catch {
      // Storage may be disabled in private windows
    }
  }

  function drawInstruments(state) {
    const aircraft = state.aircraft;
    if (!aircraft) return;
    
    // Airspeed indicator
    context.fillStyle = INSTRUMENTS.airspeed.foreground || PALETTE.instrumentFace;
    context.strokeStyle = PALETTE.instrumentMark;
    context.lineWidth = 2;
    
    // Simple airspeed gauge
    const airspeed = aircraft.airspeed || 0;
    const maxSpeed = 300;
    const needleAngle = (airspeed / maxSpeed) * Math.PI;
    
    context.beginPath();
    context.arc(INSTRUMENTS.airspeed.x + INSTRUMENTS.airspeed.width / 2, 
                INSTRUMENTS.airspeed.y + INSTRUMENTS.airspeed.height / 2, 
                INSTRUMENTS.airspeed.width / 2 - 10, 0, Math.PI);
    context.stroke();
    
    // Needle
    context.fillStyle = PALETTE.instrumentNeedle;
    context.beginPath();
    context.moveTo(INSTRUMENTS.airspeed.x + INSTRUMENTS.airspeed.width / 2, INSTRUMENTS.airspeed.y);
    context.lineTo(
      INSTRUMENTS.airspeed.x + INSTRUMENTS.airspeed.width / 2 + Math.sin(needleAngle) * (INSTRUMENTS.airspeed.width / 2 - 20),
      INSTRUMENTS.airspeed.y + Math.cos(needleAngle) * (INSTRUMENTS.airspeed.width / 2 - 20)
    );
    context.stroke();
    
    // Altitude meter
    const alt = aircraft.altitudeAboveGround || 0;
    const altMax = 500;
    const altNeedleAngle = (alt / altMax) * Math.PI;
    
    context.fillStyle = PALETTE.instrumentFace;
    context.beginPath();
    context.arc(INSTRUMENTS.altitudeMeter.x + INSTRUMENTS.altitudeMeter.width / 2, 
                INSTRUMENTS.altitudeMeter.y + INSTRUMENTS.altitudeMeter.height / 2, 
                INSTRUMENTS.altitudeMeter.width / 2 - 10, Math.PI, 2 * Math.PI);
    context.fill();
    context.strokeStyle = PALETTE.instrumentMark;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(INSTRUMENTS.altitudeMeter.x + INSTRUMENTS.altitudeMeter.width / 2, 
                INSTRUMENTS.altitudeMeter.y + INSTRUMENTS.altitudeMeter.height / 2, 
                INSTRUMENTS.altitudeMeter.width / 2 - 10, Math.PI, 2 * Math.PI);
    context.stroke();
    
    // Heading indicator
    const headingDeg = Math.round(aircraft.heading * 180 / Math.PI);
    if (headingDeg < 0) headingDeg += 360;
    
    context.fillStyle = PALETTE.instrumentFace;
    context.beginPath();
    context.arc(INSTRUMENTS.headingIndicator.x + INSTRUMENTS.headingIndicator.width / 2, 
                INSTRUMENTS.headingIndicator.y + INSTRUMENTS.headingIndicator.height / 2, 
                INSTRUMENTS.headingIndicator.width / 2 - 10, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.instrumentMark;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(INSTRUMENTS.headingIndicator.x + INSTRUMENTS.headingIndicator.width / 2, 
                INSTRUMENTS.headingIndicator.y + INSTRUMENTS.headingIndicator.height / 2, 
                INSTRUMENTS.headingIndicator.width / 2 - 10, 0, Math.PI * 2);
    context.stroke();
    
    // Draw heading tick marks
    context.fillStyle = PALETTE.instrumentText;
    for (let i = 0; i < 8; i++) {
      const tickAngle = (i * Math.PI / 4) - Math.PI / 2;
      const x = INSTRUMENTS.headingIndicator.x + INSTRUMENTS.headingIndicator.width / 2 + Math.cos(tickAngle) * (INSTRUMENTS.headingIndicator.width / 2 - 15);
      const y = INSTRUMENTS.headingIndicator.y + INSTRUMENTS.headingIndicator.height / 2 + Math.sin(tickAngle) * (INSTRUMENTS.headingIndicator.width / 2 - 15);
      drawText(`${i * 45}°`, x - 10, y - 5, 14, PALETTE.instrumentText, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    // Above the aircraft, which the camera holds CHASE.anchorY down the glass: a title screen that
    // hides the plane says nothing about the game. Derived, so a panel of any height clears it.
    const y = FIELD.height * CHASE.anchorY - PANEL_CLEARANCE - height;
    context.fillStyle = PALETTE.panelBg;
    context.fillRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.scoreText, 'center');
    for (let i = 0; i < lines.length; i++) {
      text(lines[i], FIELD.width / 2, y + PANEL.top + i * PANEL.line, 22, PALETTE.hudDim, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.scoreAccent, 'center');
  }

  const TITLE_LINES = ['A flight adventure', 'Fly the rings', ''];
  const PANEL_TITLE = 'Skyward';
  const PAUSED_LINES = ['Flight paused. Use P to resume'];
  const OVER_LINES = ['', ''];

  /** Paint one frame: the field, aircraft, rings, runway and HUD. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    
    // Get terrain and aircraft from state
    const terrain = state.terrain;
    const aircraft = state.aircraft;
    const rings = state.rings || [];
    const runway = state.runway;
    
    if (!terrain || !aircraft) return;
    
    // Draw sky gradient
    drawSky();
    
    // The world is seen through the chase camera; the HUD is not.
    const chase = state.viewMode !== 'cockpit';
    const cam = camera.update(aircraft, chase);
    // The camera already carries the framing: it aims so the aircraft lands where CHASE says.
    const camScale = view.scale * cam.zoom;
    context.setTransform(
      camScale,
      0,
      0,
      camScale,
      view.x - view.scale * cam.x * cam.zoom,
      view.y - view.scale * cam.y * cam.zoom,
    );

    // Draw sun
    drawSun();

    // Draw clouds
    drawClouds();

    // Draw terrain
    drawTerrain(terrain, aircraft);

    // Draw rings
    drawRings(rings);

    // Draw runway
    drawRunway(runway);

    // Draw aircraft (cockpit or chase view)
    const controls = aircraft.getControls ? aircraft.getControls() : { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: false };
    drawAircraft(terrain, aircraft, controls);

    // Instruments, HUD and panels live on the glass, not in the world.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawHud(state);
    
    // The instrument panel belongs to the cockpit view: in the chase view it only covers the sky.
    if (state.viewMode === 'cockpit') drawInstruments(state);
    
    // Draw screen-specific panels
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[2] = bestLabel(best);
      drawPanel(PANEL_TITLE, TITLE_LINES, 'Press Space or click to start');
    }
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      drawPanel('Game over', OVER_LINES, 'Press Space or click to play again');
    }
  }

  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function cachedText(value, x, y, size, color, align) {
    // Simple caching - rebuild if value changes
    return function draw() {
      text(value, x, y, size, color, align);
    };
  }

  // A staged frame (?shot=) is not a moment of flight: it has no history to ease in from, so the
  // camera goes straight to its framing instead of starting wherever the last frame left it.
  function snapCamera(state) {
    const aircraft = state && state.aircraft;
    if (aircraft) camera.update(aircraft, state.viewMode !== 'cockpit', true);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, snapCamera };
}
