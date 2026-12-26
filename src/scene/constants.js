/**
 * Shared spatial layout constants for RootSense (Maize Digital Twin).
 * 1 world unit ≈ 0.45 m for crisp crop, root, sensor, and irrigation legibility.
 */
export const LAYOUT = {
  // Unified Maize research field soil monolith
  BLOCK_WIDTH: 9.8,   // X: -4.9 to +4.9
  BLOCK_DEPTH: 4.3,   // Z: -2.15 to +2.15
  BLOCK_HEIGHT: 2.6,  // Y: 0.0 down to -2.6
  TOP_Y: 0.0,
  BOTTOM_Y: -2.6,
  FRONT_Z: 2.15,
  BACK_Z: -2.15,

  // Unified Maize field bounds
  FIELD_X_MIN: -4.75,
  FIELD_X_MAX: 4.75,
  // 3 planted maize rows along X × 7 columns = 21 maize plants at varied growth stages
  MAIZE_ROWS_Z: [-1.28, 0.0, 1.28],
  MAIZE_COLS_X: [-4.05, -2.70, -1.35, 0.0, 1.35, 2.70, 4.05],

  // Hardware stations
  // Left flank: Water Reservoir Tank & Centrifugal Electric Water Pump
  TANK_X: -6.35,
  TANK_Z: -1.68,
  PUMP_X: -5.62,
  PUMP_Z: -0.22,

  // Right flank: Dedicated tilted RootSense IoT Electronics Workbench
  // (completely unobstructed so ESP32, Breadboard, 3 LEDs, 16x2 LCD, Relay, DHT11 & PSU are clickable up close!)
  STATION_X: 6.55,
  STATION_Z: 0.35,

  // Two capacitive soil moisture sensors placed at real agronomic depths along the front row cutaway:
  // S1 = Shallow Topsoil probe (15 cm equivalent)
  // S2 = Deep Root-Zone probe (45 cm equivalent)
  SENSOR_SHALLOW_POS: { x: -2.02, z: 1.62, tipY: -0.58 },
  SENSOR_DEEP_POS: { x: 2.02, z: 1.62, tipY: -1.28 },
};
