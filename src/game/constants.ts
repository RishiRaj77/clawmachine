export const CABINET = {
  // Inner cabinet extents
  minX: -1.85,
  maxX: 1.85,
  minZ: -1.35,
  maxZ: 1.35,
  floorY: 0.0,
  ceilingY: 4.65,
  gantryY: 4.42,

  // Acrylic partition separating left prize chute from capsule pit
  chuteWallX: -0.92,
  chuteWallHeight: 1.92,
  chuteCenterX: -1.39,
  chuteCenterZ: 0.15,
  chuteSensorY: -0.45,
  chuteBottomY: -1.25,

  // Gantry travel bounds (guaranteed clearance so open prongs never clip acrylic divider or glass walls)
  clawMinX: -0.38,
  clawMaxX: 1.36,
  clawMinZ: -0.84,
  clawMaxZ: 0.84,

  // Home / parked position
  homeX: 0.35,
  homeZ: 0.1,
  minCableLength: 0.92,
  maxCableLength: 3.38,

  // Capsule specs
  capsuleRadius: 0.235,
  capsuleCount: 52,

  // Claw geometry offsets relative to gimbal pivot (top of motor hub)
  clawHubLength: 0.42,
  clawPocketOffsetY: -0.82, // vertical center of caught capsule inside closed prongs
} as const;
