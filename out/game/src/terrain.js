// Procedural terrain generation for the flight simulator.
// Generates a 2D heightmap with recognizable features:
// - Rolling hills
// - Fields (different colors/patterns)
// - Roads with lanes
// - Rivers with bends
// - Lakes
// - An airstrip/ runway
// - Some obstacles

import { createRandom } from './random.js';
import { FIELD } from './config.js';

// Terrain feature types
const FeatureType = {
  GRASS: 'grass',
  FIELD: 'field',
  ROAD: 'road',
  RIVER: 'river',
  LAKE: 'lake',
  HILL: 'hill',
  AIRSTRIP: 'airstrip',
};

// Generate the complete terrain data
export function generateTerrain(random) {
  const resolution = 128; // terrain grid resolution
  const size = FIELD.width; // 1280 logical units
  const cellSize = size / resolution;
  
  // Base height function (fractal noise for rolling hills)
  const baseHeights = new Float32Array(resolution);
  for (let i = 0; i < resolution; i++) {
    let h = 0;
    let freq = 1;
    let amp = 30;
    let noise = 0;
    
    for (let o = 0; o < 4; o++) {
      const x = (i / resolution) * freq * Math.PI * 2;
      noise += Math.sin(x) * amp * 0.25 + Math.cos(x * 0.7) * amp * 0.15;
      freq *= 2;
      amp *= 0.5;
    }
    // Normalize to 0-1 range and add some offset
    baseHeights[i] = (noise / 2 + 0.5) * 40; // 0-40 units height variation
  }
  
  // Smooth the base terrain
  const smoothedHeights = new Float32Array(resolution);
  for (let i = 0; i < resolution; i++) {
    let sum = 0;
    let count = 0;
    for (let j = -2; j <= 2; j++) {
      const idx = (i + j + resolution) % resolution;
      sum += baseHeights[idx];
      count++;
    }
    smoothedHeights[i] = sum / count;
  }
  
  // Apply additional features on top of base terrain
  const terrainY = new Float32Array(resolution);
  const terrainType = new Int8Array(resolution);
  
  // First copy base terrain
  for (let i = 0; i < resolution; i++) {
    terrainY[i] = smoothedHeights[i];
    terrainType[i] = FeatureType.GRASS;
  }
  
  // Add a river that curves across the terrain
  generateRiver(terrainY, terrainType, random, resolution, cellSize);
  
  // Add a lake in the middle-lower section
  generateLake(terrainY, terrainType, random, resolution, cellSize);
  
  // Add roads following the river and crossing the terrain
  generateRoads(terrainY, terrainType, random, resolution, cellSize);
  
  // Add hills randomly
  generateHills(terrainY, terrainType, random, resolution, cellSize);
  
  // Add fields with different patterns
  generateFields(terrainY, terrainType, random, resolution, cellSize);
  
  // Add an airstrip at the bottom center
  generateAirstrip(terrainY, terrainType, random, resolution, cellSize);
  
  // Add some hills near the edges
  generateEdgeHills(terrainY, terrainType, random, resolution, cellSize);
  
  // Normalize terrain Y to be below the aircraft start area
  // Find min and adjust
  let minY = Infinity;
  for (let i = 0; i < resolution; i++) {
    if (terrainY[i] < minY) minY = terrainY[i];
  }
  // Shift so ground is at y=0 (conceptually) and add base height
  for (let i = 0; i < resolution; i++) {
    terrainY[i] -= minY;
    terrainY[i] += 30; // Base ground height
  }
  
  return {
    heights: terrainY,
    types: terrainType,
    resolution,
    cellSize,
  };
}

// Generate a river that curves across the terrain
function generateRiver(terrainY, terrainType, random, resolution, cellSize) {
  const riverWidth = 8; // cells
  const riverCurve = 0.3; // curvature strength
  
  // Start river on the left side, curve toward the right
  let riverPos = 20; // starting X position (cell index)
  
  for (let i = 0; i < resolution; i++) {
    // Add some random walk to the river path
    const randOffset = (random() - 0.5) * riverCurve * resolution / 10;
    riverPos = Math.max(riverWidth / 2, Math.min(resolution - riverWidth / 2, riverPos + randOffset));
    
    // Set terrain type to river
    terrainType[i] = FeatureType.RIVER;
    
    // River is lower than surrounding terrain
    const strength = 15; // depth
    const centerDist = Math.abs(i - riverPos);
    if (centerDist < riverWidth / 2) {
      // Deep part of river
      terrainY[i] -= strength * (1 - centerDist / (riverWidth / 2));
    } else if (centerDist < riverWidth) {
      // Shallow part
      terrainY[i] -= strength * (1 - (centerDist - riverWidth / 2) / (riverWidth / 2));
    }
  }
}

// Generate a lake in the middle-lower section
function generateLake(terrainY, terrainType, random, resolution, cellSize) {
  // Lake positioned roughly 40-60% across, 30-50% down
  const lakeCenter = Math.floor(resolution * 0.5);
  const lakeWidth = Math.floor(resolution * 0.15);
  const lakeDepth = 40; // how much lower
  
  for (let i = lakeCenter - lakeWidth; i < lakeCenter + lakeWidth; i++) {
    if (i >= 0 && i < resolution) {
      terrainType[i] = FeatureType.LAKE;
      // Lake is a flat, low area
      const distFromCenter = Math.abs(i - lakeCenter);
      if (distFromCenter < lakeWidth / 2) {
        terrainY[i] = Math.max(terrainY[i], 20 + (lakeWidth / 2 - distFromCenter) * 2); // flat bottom
      }
    }
  }
}

// Generate roads following the river and crossing
function generateRoads(terrainY, terrainType, random, resolution, cellSize) {
  const roadWidth = 3; // cells
  
  // Main road following the river's general path with some cross-connectors
  for (let i = 0; i < resolution; i += 20) {
    // Add a road segment
    const roadPos = Math.max(roadWidth / 2, Math.min(resolution - roadWidth / 2, i));
    for (let j = -roadWidth / 2; j <= roadWidth / 2; j++) {
      const idx = i + j;
      if (idx >= 0 && idx < resolution) {
        terrainType[idx] = FeatureType.ROAD;
        // Roads are relatively flat
        terrainY[idx] = Math.max(terrainY[idx] - 5, 30); // slightly lower but not too low
      }
    }
  }
  
  // Cross roads perpendicular to the main road every so often
  for (let i = 10; i < resolution; i += 40) {
    for (let j = -1; j <= 1; j++) {
      const idx = i + j;
      if (idx >= 0 && idx < resolution) {
        terrainType[idx] = FeatureType.ROAD;
        terrainY[idx] = Math.max(terrainY[idx] - 3, 35);
      }
    }
  }
}

// Generate hills randomly distributed
function generateHills(terrainY, terrainType, random, resolution, cellSize) {
  const hillCount = 8 + Math.floor(random() * 6); // 8-14 hills
  
  for (let h = 0; h < hillCount; h++) {
    // Random position
    const pos = Math.floor(random() * resolution);
    const height = 15 + Math.floor(random() * 25); // 15-40 units tall
    const radius = 8 + Math.floor(random() * 12); // 8-20 cells wide
    
    for (let i = 0; i < resolution; i++) {
      const dist = Math.abs(i - pos);
      if (dist < radius) {
        // Hill shape: highest at center, tapering at edges
        const hillHeight = height * (1 - dist / radius);
        if (hillHeight > terrainY[i]) {
          terrainY[i] = hillHeight;
          terrainType[i] = FeatureType.HILL;
        }
      }
    }
  }
}

// Generate fields with different patterns/colors
function generateFields(terrainY, terrainType, random, resolution, cellSize) {
  const fieldCount = 5 + Math.floor(random() * 5); // 5-10 fields
  
  for (let f = 0; f < fieldCount; f++) {
    // Random position, avoiding edges and existing features
    let pos;
    let valid = false;
    let attempts = 0;
    while (!valid && attempts < 20) {
      pos = Math.floor(random() * resolution);
      valid = terrainType[pos] === FeatureType.GRASS && terrainY[pos] > 40;
      attempts++;
    }
    if (!valid) continue;
    
    const width = 20 + Math.floor(random() * 30); // 20-50 cells
    const fieldType = Math.random() > 0.5 ? FeatureType.FIELD : FeatureType.GRASS;
    
    for (let i = Math.max(0, pos - width / 2); i < Math.min(resolution, pos + width / 2); i++) {
      terrainType[i] = fieldType;
      // Fields are at base height with slight variation
      const fieldVar = (random() - 0.5) * 5;
      terrainY[i] = Math.max(terrainY[i] - 3, 40 + fieldVar);
    }
  }
}

// Generate an airstrip at the bottom center
function generateAirstrip(terrainY, terrainType, random, resolution, cellSize) {
  const stripWidth = 20; // cells - wide enough for landing
  const stripLength = 60; // cells - long enough for runway
  const stripCenter = Math.floor(resolution / 2);
  
  // Airstrip runs east-west at the bottom
  const startIdx = Math.max(0, stripCenter - stripLength / 2);
  const endIdx = Math.min(resolution - 1, stripCenter + stripLength / 2);
  
  // Make the airstrip flat and at a consistent height
  for (let i = startIdx; i <= endIdx && i < resolution; i++) {
    terrainType[i] = FeatureType.AIRSTRIP;
    // Runway surface: flat at about 45 units
    terrainY[i] = 45;
    
    // Add runway markings every 50 cells
    if ((i - startIdx) % 50 === 0 && (i - startIdx) > 0) {
      // Marking is just visual, already set to AIRSTRIP type
    }
  }
  
  // Add runway edge lines
  for (let i = 0; i < resolution; i++) {
    if (i < startIdx || i > endIdx) {
      // Terrace on either side
      terrainType[i] = FeatureType.GRASS;
      // Slight slope toward the runway
      const slope = Math.abs(i - stripCenter) / (resolution / 2);
      terrainY[i] = 45 + 15 * slope + (random() - 0.5) * 5;
    }
  }
  
  // Add some taxiways
  const taxiwayPos1 = Math.floor(startIdx + 10);
  const taxiwayPos2 = Math.floor(endIdx - 10);
  if (taxiwayPos1 > 0 && taxiwayPos1 < resolution) {
    for (let i = Math.max(0, taxiwayPos1 - 3); i < Math.min(resolution, taxiwayPos1 + 3); i++) {
      terrainType[i] = FeatureType.ROAD;
      terrainY[i] = 48;
    }
  }
  if (taxiwayPos2 > 0 && taxiwayPos2 < resolution) {
    for (let i = Math.max(0, taxiwayPos2 - 3); i < Math.min(resolution, taxiwayPos2 + 3); i++) {
      terrainType[i] = FeatureType.ROAD;
      terrainY[i] = 48;
    }
  }
}

// Generate edge hills at the left and right sides
function generateEdgeHills(terrainY, terrainType, random, resolution, cellSize) {
  // Left hill
  const leftPos = 15 + Math.floor(random() * 10);
  const leftHeight = 20 + Math.floor(random() * 30);
  const leftRadius = 12 + Math.floor(random() * 15);
  for (let i = 0; i < Math.min(resolution, leftPos + leftRadius); i++) {
    const dist = Math.abs(i - leftPos);
    if (dist < leftRadius) {
      const hillHeight = leftHeight * (1 - dist / leftRadius);
      if (hillHeight > terrainY[i]) {
        terrainY[i] = hillHeight;
        terrainType[i] = FeatureType.HILL;
      }
    }
  }
  
  // Right hill
  const rightPos = resolution - 15 - Math.floor(random() * 10);
  const rightHeight = 20 + Math.floor(random() * 30);
  const rightRadius = 12 + Math.floor(random() * 15);
  for (let i = Math.max(0, rightPos - rightRadius); i < resolution; i++) {
    const dist = Math.abs(i - rightPos);
    if (dist < rightRadius) {
      const hillHeight = rightHeight * (1 - dist / rightRadius);
      if (hillHeight > terrainY[i]) {
        terrainY[i] = hillHeight;
        terrainType[i] = FeatureType.HILL;
      }
    }
  }
}

// Get terrain height at a given X position (interpolated)
export function getTerrainHeight(terrain, x) {
  const { heights, resolution, cellSize } = terrain;
  const cellIndex = Math.floor(x / cellSize);
  if (cellIndex < 0) return heights[0];
  if (cellIndex >= resolution) return heights[resolution - 1];
  
  // Linear interpolation between cells
  const idx = cellIndex;
  const localX = (x / cellSize) - idx;
  if (idx + 1 >= resolution) return heights[idx];
  
  return heights[idx] * (1 - localX) + heights[idx + 1] * localX;
}

// Get terrain type at a given X position
export function getTerrainType(terrain, x) {
  const { types, resolution, cellSize } = terrain;
  const cellIndex = Math.floor(x / cellSize);
  if (cellIndex < 0) return types[0];
  if (cellIndex >= resolution) return types[resolution - 1];
  return types[cellIndex];
}
