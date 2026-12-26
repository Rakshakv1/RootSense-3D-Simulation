/**
 * RootSense Complete IoT Agricultural Digital Twin — Simulation State Machine
 *
 * NOTE: No Arduino/ESP32 firmware (.ino/.cpp) was found in the workspace.
 * The pin assignments below follow a standard, non-conflicting ESP32 DevKit V1
 * reference layout (labeled clearly as Reference Pinout in the UI).
 *
 * All sensor readings are SIMULATED DATA for demonstration.
 */

export const PINOUT = {
  SENSOR_SHALLOW: 'GPIO34 (ADC1_CH6)',
  SENSOR_DEEP: 'GPIO35 (ADC1_CH7)',
  DHT11: 'GPIO4 (DATA)',
  LED_GREEN: 'GPIO25',
  LED_YELLOW: 'GPIO26',
  LED_RED: 'GPIO27',
  RELAY: 'GPIO23 (IN1)',
  LCD_SDA: 'GPIO21 (SDA)',
  LCD_SCL: 'GPIO22 (SCL)',
  POWER_RAIL: '5V DC / 2A PSU',
};

/**
 * Detailed metadata for individual clickable ESP32 DevKit V1 pins.
 * Strictly matches PINOUT above (reference configuration; no .ino found in workspace).
 */
export const ESP32_PINS = {
  pin_3v3: { label: '3V3', dir: 'POWER OUT', target: 'S1, S2 & DHT11 VCC', role: 'Provides regulated 3.3 V logic supply to capacitive moisture probes and DHT11.' },
  pin_5v: { label: 'VIN (5V)', dir: 'POWER IN', target: '5V DC / 2A PSU (+)', role: 'Receives regulated 5 V DC power from the external switching power supply.' },
  pin_gnd: { label: 'GND', dir: 'GROUND', target: 'Common Ground Rail', role: 'Shared electrical return reference for sensors, LEDs, LCD, relay, and PSU.' },
  pin_gpio34: { label: 'GPIO34', dir: 'ANALOG IN (ADC1_CH6)', target: 'S1 · 15 cm Moisture Probe', role: 'Reads 12-bit analog voltage from shallow topsoil capacitive probe (0–4095).' },
  pin_gpio35: { label: 'GPIO35', dir: 'ANALOG IN (ADC1_CH7)', target: 'S2 · 45 cm Moisture Probe', role: 'Reads 12-bit analog voltage from deep maize root-zone probe (0–4095).' },
  pin_gpio4: { label: 'GPIO4', dir: 'DIGITAL I/O', target: 'DHT11 DATA Pin', role: 'Receives single-wire temperature and relative humidity frames from DHT11.' },
  pin_gpio25: { label: 'GPIO25', dir: 'DIGITAL OUT', target: 'Green LED (via 220 Ω)', role: 'Drives Green status LED HIGH during normal moisture conditions.' },
  pin_gpio26: { label: 'GPIO26', dir: 'DIGITAL OUT', target: 'Yellow LED (via 220 Ω)', role: 'Drives Yellow warning LED HIGH when moisture falls below warning threshold.' },
  pin_gpio27: { label: 'GPIO27', dir: 'DIGITAL OUT', target: 'Red LED (via 220 Ω)', role: 'Pulses Red alert LED during critically low moisture or sensor fault.' },
  pin_gpio23: { label: 'GPIO23', dir: 'DIGITAL OUT', target: 'Relay Module IN1', role: 'Switches the isolated relay coil to turn the water pump ON or OFF.' },
  pin_gpio21: { label: 'GPIO21', dir: 'I2C SDA', target: '16×2 LCD Backpack SDA', role: 'Carries bidirectional I2C display data to the PCF8574 LCD backpack.' },
  pin_gpio22: { label: 'GPIO22', dir: 'I2C SCL', target: '16×2 LCD Backpack SCL', role: 'Carries synchronized I2C clock pulses to the PCF8574 LCD backpack.' },
};

/**
 * 9-step Circuit Explanation Mode sequence required by EXPLAIN WORKING.
 */
export const EXPLAIN_STEPS = [
  { step: 1, component: 'moisture_shallow', title: '1. Soil Moisture Measurement', desc: 'Capacitive sensors S1 (15 cm) and S2 (45 cm) measure soil dielectric permittivity and output analog voltage to ADC1.' },
  { step: 2, component: 'dht11', title: '2. Temperature & Humidity Sensing', desc: 'The DHT11 sensor measures ambient air temperature (°C) and relative humidity (%RH) inside the shaded housing.' },
  { step: 3, component: 'esp32', title: '3. ESP32 Receives Sensor Data', desc: 'Cyan data pulses travel along GPIO34, GPIO35, and GPIO4 into the ESP32 DevKit V1 for 12-bit ADC conversion.' },
  { step: 4, component: 'esp32', title: '4. ESP32 Evaluates Conditions', desc: 'Firmware compares simulated soil moisture against Dry, Warning, and Target maize thresholds and checks for sensor faults.' },
  { step: 5, component: 'led_dynamic', title: '5. LED Status Indication', desc: 'Control signals drive the breadboard LEDs: Green (Normal), Yellow (Warning), or blinking Red (Critical / Fault).' },
  { step: 6, component: 'relay', title: '6. Relay Switching Signal', desc: 'When irrigation is needed, GPIO23 (IN1) energizes the relay coil, physically closing the isolated NO switch contact.' },
  { step: 7, component: 'pump', title: '7. Water Pump Activation', desc: 'Switched DC power flows from the relay to the water pump, pushing water through translucent manifolds and drip laterals.' },
  { step: 8, component: 'lcd', title: '8. 16×2 I2C LCD Readout', desc: 'ESP32 sends formatted text over GPIO21 (SDA) & GPIO22 (SCL) so the backlit LCD displays live Soil, Temp, Hum, and Pump.' },
  { step: 9, component: 'moisture_deep', title: '9. Soil Moisture Recovery', desc: 'Water infiltrates down to the maize roots; once moisture hits the target threshold, the relay opens and pump stops automatically.' },
];

export const STAGES = {
  1: {
    id: 1,
    key: 'NORMAL',
    name: 'Normal Condition',
    shortName: 'Normal',
    summary: 'Optimal maize moisture. Green LED ON, relay OPEN, water pump STANDBY.',
  },
  2: {
    id: 2,
    key: 'SHORTAGE',
    name: 'Water Shortage',
    shortName: 'Shortage',
    summary: 'Moisture dropping below warning threshold. Yellow LED ON as leaves begin stressing.',
  },
  3: {
    id: 3,
    key: 'STRESS',
    name: 'Crop Stress Detection',
    shortName: 'Stress',
    summary: 'Critically low moisture detected! Red LED blinking; ESP32 prepares relay activation.',
  },
  4: {
    id: 4,
    key: 'IRRIGATION',
    name: 'Irrigation',
    shortName: 'Irrigation',
    summary: 'Relay CLOSED, water pump RUNNING — drip lines deliver water toward maize roots.',
  },
  5: {
    id: 5,
    key: 'RECOVERY',
    name: 'Recovery',
    shortName: 'Recovery',
    summary: 'Target moisture reached. Pump stopped, roots absorb water, maize recovers turgor.',
  },
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * 12-Stage Automatic Live Demonstration sequence (synchronized with the exact same simState).
 */
export const DEMO_STAGES = [
  { id: 1, title: 'Normal Moisture', desc: 'Healthy maize field, optimal soil moisture (68%), Green LED ON, pump OFF.', duration: 3.5, cam: 'default', under: false, circuit: false, select: null },
  { id: 2, title: 'Moisture Decreasing', desc: 'Evapotranspiration lowers soil moisture toward warning level; Yellow LED turns ON.', duration: 4.5, cam: 'default', under: false, circuit: false, select: null },
  { id: 3, title: 'Critical Moisture', desc: 'Soil reaches critical threshold; drying cracks appear and maize leaves droop.', duration: 3.8, cam: 'default', under: false, circuit: false, select: 'moisture_shallow' },
  { id: 4, title: 'ESP32 Detects Condition', desc: 'Analog ADC readings travel from S1/S2 & DHT11 into ESP32 for threshold evaluation.', duration: 3.8, cam: 'focus', under: false, circuit: true, select: 'esp32' },
  { id: 5, title: 'Red LED Blinks', desc: 'ESP32 pulses GPIO27 HIGH/LOW so the physical Red critical-alert LED blinks.', duration: 3.8, cam: 'focus', under: false, circuit: true, select: 'led_red' },
  { id: 6, title: 'LCD Displays Warning', desc: 'I2C bus updates the 16×2 LCD with live Soil %, Temp °C, and STATUS: CRITICAL.', duration: 4.0, cam: 'focus', under: false, circuit: true, select: 'lcd' },
  { id: 7, title: 'Relay Activates', desc: 'GPIO23 (IN1) signal wire energizes the relay coil; switch contact clicks CLOSED.', duration: 3.8, cam: 'focus', under: false, circuit: true, select: 'relay' },
  { id: 8, title: 'Pump Starts', desc: 'Switched power reaches the DC water pump; fan spins and water fills drip lines.', duration: 4.0, cam: 'focus', under: false, circuit: false, select: 'pump' },
  { id: 9, title: 'Water Reaches Maize Roots', desc: 'Underground cutaway shows water bulbs infiltrating downward to fibrous maize roots.', duration: 5.0, cam: 'underground', under: true, circuit: false, select: null },
  { id: 10, title: 'Moisture Increases', desc: 'Soil darkens, shallow and deep sensor readings climb, and maize foliage recovers.', duration: 4.6, cam: 'default', under: false, circuit: false, select: null },
  { id: 11, title: 'Pump Stops', desc: 'Target moisture reached! ESP32 opens the relay contact and halts pump & water flow.', duration: 3.8, cam: 'focus', under: false, circuit: true, select: 'relay' },
  { id: 12, title: 'Green LED Shows Recovery', desc: 'Normal moisture restored, Green LED illuminates, and maize stands healthy again.', duration: 4.5, cam: 'focus', under: false, circuit: true, select: 'led_green' },
];

/**
 * Converts moisture % (0–100) to realistic inverted 12-bit ESP32 capacitive soil ADC reading.
 * Dry air/soil produces HIGHER voltage (~3050–3200); wet soil produces LOWER voltage (~1200–1450).
 */
export function moistureToRawADC(moisturePct, fault = false) {
  if (fault) return 4095;
  const clamped = clamp(moisturePct, 0, 100);
  // Linear calibrated mapping: 0% -> 3200, 100% -> 1150
  return Math.round(lerp(3200, 1150, clamped / 100));
}

export class SimulationState {
  constructor() {
    this.reset();
  }

  reset() {
    this.running = true;
    this.autoAdvance = true;
    this.simTime = 0;
    this.stageTime = 0;
    this.stage = 1;

    // Control mode: 'AUTO' (closed-loop ESP32 automation) | 'MANUAL' (user controls pump)
    this.controlMode = 'AUTO';

    // Configurable crop-specific Maize moisture thresholds (%)
    this.thresholdDry = 30;     // Critical low -> Red LED blink + Auto Pump ON
    this.thresholdWarn = 50;    // Decreasing moisture warning -> Yellow LED ON
    this.thresholdTarget = 70;  // Target field capacity -> Auto Pump OFF + Green LED ON

    // Fault & environmental simulation toggles
    this.sensorFault = false;
    this.heatwaveOn = false;
    this.rainfallOn = false;
    this.undergroundView = false;
    this.circuitView = false;
    this.explainActive = false;
    this.explainStep = 0; // 0..8 matching EXPLAIN_STEPS
    this.selectedPin = null;

    // 12-stage Live Demonstration state
    this.demoActive = false;
    this.demoPaused = false;
    this.demoStage = 1; // 1..12
    this.demoStageTime = 0;
    this._demoChangedCb = null;

    // Live ESP32 sampling & processing pulse envelopes (0..1)
    this.samplingPulse = 0.0;
    this.espProcessing = 0.0;
    this._sampleTimer = 0.0;
    this._lastSampledMoisture = this.moisture;

    // Dual-depth simulated soil moisture (%)
    this.moistureShallow = 69.0; // S1 · 15 cm Topsoil
    this.moistureDeep = 66.0;    // S2 · 45 cm Deep Root Zone
    this.moisture = 67.5;        // Combined root-zone reading

    // Raw 12-bit ESP32 ADC values
    this.rawAdcShallow = moistureToRawADC(this.moistureShallow);
    this.rawAdcDeep = moistureToRawADC(this.moistureDeep);
    this.rawAdc = Math.round((this.rawAdcShallow + this.rawAdcDeep) * 0.5);

    // Subsurface infiltration wetting front & drip bulb expansion
    this.wetFront = 0.78;
    this.dripBulb = 0.35;

    // Atmospheric conditions (simulated DHT11)
    this.temperature = 26.2; // °C
    this.humidity = 58.0;    // %
    this.ambientSun = 1.0;

    // Actuators & hardware statuses
    this.irrigationOn = false;
    this.relayClosed = false;
    this.pumpStatus = 'STANDBY';
    this.sensorStatus = 'CONNECTED';
    this.dhtStatus = 'CONNECTED';
    this.psuVoltage = 5.02;

    // Physical LED states (derived continuously from readings)
    this.ledGreen = true;
    this.ledYellow = false;
    this.ledRed = false;
    this.ledRedBlink = false;

    // Biological maize canopy state (0 = healthy, 1 = severely wilted)
    this.wiltLevel = 0.0;
    this.absorptionRate = 0.28;
    this.pipeFlow = 0.0;
    this.tankLevel = 0.88;

    // Alerts & active pipeline stage (0..7 for live flow highlight)
    this.stressAlert = false;
    this.selectedComponent = null;
    this.manualHold = false;
    this.cropHealth = 'Healthy';
    this.waterStressLevel = 'Low';
    this.stressScore = 0.0;
    this.statusMessage = STAGES[1].summary;
    this.pipelineStep = 7; // 0:Sensor,1:ESP32,2:Detect,3:LED,4:Relay,5:Pump,6:Soil,7:Maize

    // Subtle delay timer in Auto Mode so users can clearly SEE Stage 3 Red LED blinking before relay clicks ON
    this._autoIrrigateDelay = 0;

    this.stageDurations = {
      1: 6.5,
      2: 14.0,
      3: 3.5, // In AUTO mode, stays in Stage 3 blinking Red LED for 3.5s so user sees detection before Relay activates!
      4: 999.0,
      5: 10.0,
    };

    this._onChange = null;
  }

  onChange(cb) {
    this._onChange = cb;
  }

  onDemoStageChange(cb) {
    this._demoChangedCb = cb;
  }

  startDemo() {
    this.running = true;
    this.demoActive = true;
    this.demoPaused = false;
    this.controlMode = 'AUTO';
    this.sensorFault = false;
    this.heatwaveOn = false;
    this.rainfallOn = false;
    this.explainActive = false;
    this.demoStage = 1;
    this.demoStageTime = 0;
    this._applyDemoStagePreset(1);
    this._updateDerivedMetrics();
    if (this._demoChangedCb) this._demoChangedCb(DEMO_STAGES[0]);
    this._notify();
  }

  toggleDemoPause() {
    if (!this.demoActive) return;
    this.demoPaused = !this.demoPaused;
    this.running = !this.demoPaused;
    this._notify();
  }

  stopDemo() {
    this.demoActive = false;
    this.demoPaused = false;
    this.running = true;
    this._notify();
  }

  _applyDemoStagePreset(stageNum) {
    const st = DEMO_STAGES[stageNum - 1];
    if (!st) return;
    this.circuitView = st.circuit;
    this.undergroundView = st.under;
    this.selectedComponent = st.select;
    this.selectedPin = null;

    switch (stageNum) {
      case 1:
        this.stage = 1;
        this.moistureShallow = 69.0;
        this.moistureDeep = 66.0;
        this.wetFront = 0.78;
        this.dripBulb = 0.30;
        this.wiltLevel = 0.02;
        this.temperature = 26.2;
        this.humidity = 58.0;
        this.irrigationOn = false;
        this.relayClosed = false;
        break;
      case 2:
        this.stage = 2;
        this.irrigationOn = false;
        this.relayClosed = false;
        break;
      case 3:
        this.stage = 3;
        this.moistureShallow = 17.0;
        this.moistureDeep = 22.0;
        this.wetFront = 0.19;
        this.dripBulb = 0.0;
        this.wiltLevel = 0.85;
        this.temperature = 35.4;
        this.humidity = 29.0;
        this.irrigationOn = false;
        this.relayClosed = false;
        break;
      case 4:
        this.stage = 3;
        this.samplingPulse = 1.0;
        this.espProcessing = 1.0;
        break;
      case 5:
        this.stage = 3;
        this.espProcessing = 0.85;
        break;
      case 6:
        this.stage = 3;
        break;
      case 7:
        this.stage = 4;
        this.irrigationOn = true;
        this.relayClosed = true;
        this.espProcessing = 1.0;
        break;
      case 8:
        this.stage = 4;
        this.irrigationOn = true;
        this.relayClosed = true;
        break;
      case 9:
        this.stage = 4;
        this.irrigationOn = true;
        this.relayClosed = true;
        this.dripBulb = Math.max(this.dripBulb, 0.55);
        this.wetFront = Math.max(this.wetFront, 0.48);
        break;
      case 10:
        this.stage = 4;
        this.irrigationOn = true;
        this.relayClosed = true;
        break;
      case 11:
        this.stage = 5;
        this.moistureShallow = 71.0;
        this.moistureDeep = 69.0;
        this.wetFront = 0.80;
        this.dripBulb = 0.52;
        this.irrigationOn = false;
        this.relayClosed = false;
        this.temperature = 27.0;
        this.humidity = 57.0;
        break;
      case 12:
        this.stage = 1;
        this.moistureShallow = 70.0;
        this.moistureDeep = 68.0;
        this.wetFront = 0.80;
        this.wiltLevel = 0.04;
        this.irrigationOn = false;
        this.relayClosed = false;
        this.temperature = 26.3;
        this.humidity = 58.0;
        break;
      default:
        break;
    }
  }

  _notify() {
    if (this._onChange) this._onChange(this);
  }

  start() {
    this.running = true;
    this.manualHold = false;
    this._notify();
  }

  pause() {
    this.running = false;
    this._notify();
  }

  setControlMode(mode) {
    this.controlMode = mode === 'MANUAL' ? 'MANUAL' : 'AUTO';
    this._autoIrrigateDelay = 0;
    this._updateDerivedMetrics();
    this._notify();
  }

  setThresholds({ dry, warn, target }) {
    if (typeof dry === 'number') this.thresholdDry = clamp(dry, 12, 42);
    if (typeof warn === 'number') this.thresholdWarn = clamp(warn, this.thresholdDry + 6, 65);
    if (typeof target === 'number') this.thresholdTarget = clamp(target, this.thresholdWarn + 8, 88);
    this._updateDerivedMetrics();
    this._notify();
  }

  setIrrigation(on) {
    const next = Boolean(on);
    if (next && this.sensorFault && this.controlMode === 'AUTO') {
      return; // Safety interlock prevents blind auto-flood during sensor fault
    }
    if (this.irrigationOn === next) return;
    this.irrigationOn = next;
    this.relayClosed = next;
    this.manualHold = false;
    this._autoIrrigateDelay = 0;
    if (next) {
      this.stage = 4;
      this.stageTime = 0;
    } else if (this.stage === 4) {
      if (this.moisture >= this.thresholdTarget - 10) {
        this.stage = 5;
        this.stageTime = 0;
      } else if (this.moisture <= this.thresholdDry) {
        this.stage = 3;
        this.stageTime = 0;
      } else {
        this.stage = 2;
        this.stageTime = 0;
      }
    }
    this._updateDerivedMetrics();
    this._notify();
  }

  setRainfall(on) {
    this.rainfallOn = Boolean(on);
    if (this.rainfallOn) this.heatwaveOn = false;
    this.manualHold = false;
    this._updateDerivedMetrics();
    this._notify();
  }

  setSensorFault(on) {
    this.sensorFault = Boolean(on);
    if (this.sensorFault) {
      // Fail-safe: open relay & halt pump so field isn't flooded blindly
      this.irrigationOn = false;
      this.relayClosed = false;
      this.pumpStatus = 'LOCKOUT';
    }
    this._updateDerivedMetrics();
    this._notify();
  }

  setHeatwave(on) {
    this.heatwaveOn = Boolean(on);
    if (this.heatwaveOn) this.rainfallOn = false;
    this._updateDerivedMetrics();
    this._notify();
  }

  setUndergroundView(on) {
    this.undergroundView = Boolean(on);
    if (this.undergroundView) this.circuitView = false;
    this._notify();
  }

  setCircuitView(on) {
    this.circuitView = Boolean(on);
    if (this.circuitView) this.undergroundView = false;
    this._notify();
  }

  setExplainMode(active, stepIdx = 0) {
    this.explainActive = Boolean(active);
    this.explainStep = clamp(stepIdx, 0, EXPLAIN_STEPS.length - 1);
    if (this.explainActive) {
      this.circuitView = true;
      this.undergroundView = false;
      this.selectedPin = null;
      const stepObj = EXPLAIN_STEPS[this.explainStep];
      this.selectedComponent =
        stepObj.component === 'led_dynamic'
          ? this.ledRed
            ? 'led_red'
            : this.ledYellow
            ? 'led_yellow'
            : 'led_green'
          : stepObj.component;
    }
    this._notify();
  }

  selectComponent(id) {
    this.selectedComponent = id || null;
    if (id) this.selectedPin = null;
    this._notify();
  }

  selectPin(pinId) {
    this.selectedPin = pinId || null;
    if (pinId) this.selectedComponent = null;
    this._notify();
  }

  applyDrySoil() {
    this.sensorFault = false;
    this.moistureShallow = 14.5;
    this.moistureDeep = 19.5;
    this.moisture = (this.moistureShallow + this.moistureDeep) * 0.5;
    this.wetFront = 0.14;
    this.dripBulb = 0.0;
    this.wiltLevel = 0.88;
    this.temperature = 36.4;
    this.humidity = 27.0;
    this.irrigationOn = false;
    this.relayClosed = false;
    this.rainfallOn = false;
    this.pipeFlow = 0.0;
    this.stage = 3;
    this.stageTime = 0;
    this._autoIrrigateDelay = 0;
    // Allow Auto Mode to react naturally after brief detection window
    this.manualHold = this.controlMode === 'MANUAL';
    this._updateDerivedMetrics();
    this._notify();
  }

  applyNormalMoisture() {
    this.sensorFault = false;
    this.heatwaveOn = false;
    this.moistureShallow = 69.0;
    this.moistureDeep = 66.0;
    this.moisture = (this.moistureShallow + this.moistureDeep) * 0.5;
    this.wetFront = 0.78;
    this.dripBulb = 0.35;
    this.wiltLevel = 0.02;
    this.temperature = 26.2;
    this.humidity = 59.0;
    this.irrigationOn = false;
    this.relayClosed = false;
    this.rainfallOn = false;
    this.pipeFlow = 0.0;
    this.stage = 1;
    this.stageTime = 0;
    this._autoIrrigateDelay = 0;
    this.manualHold = false;
    this._updateDerivedMetrics();
    this._notify();
  }

  jumpToStage(stageId) {
    this.manualHold = false;
    this.sensorFault = false;
    this.running = true;
    this.stageTime = 0;
    this._autoIrrigateDelay = 0;

    switch (stageId) {
      case 1:
        this.applyNormalMoisture();
        break;
      case 2:
        this.stage = 2;
        this.irrigationOn = false;
        this.relayClosed = false;
        this.rainfallOn = false;
        this.moistureShallow = 42.0;
        this.moistureDeep = 48.0;
        this.wetFront = 0.50;
        this.dripBulb = 0.12;
        this.wiltLevel = 0.34;
        this.temperature = 31.8;
        this.humidity = 40.0;
        break;
      case 3:
        this.stage = 3;
        this.irrigationOn = false;
        this.relayClosed = false;
        this.rainfallOn = false;
        this.moistureShallow = 17.5;
        this.moistureDeep = 22.5;
        this.wetFront = 0.20;
        this.dripBulb = 0.0;
        this.wiltLevel = 0.84;
        this.temperature = 35.4;
        this.humidity = 30.0;
        break;
      case 4:
        this.stage = 4;
        this.moistureShallow = 28.0;
        this.moistureDeep = 24.0;
        this.wetFront = 0.36;
        this.dripBulb = 0.52;
        this.wiltLevel = 0.72;
        this.temperature = 32.4;
        this.humidity = 39.0;
        this.irrigationOn = true;
        this.relayClosed = true;
        this.rainfallOn = false;
        break;
      case 5:
        this.stage = 5;
        this.irrigationOn = false;
        this.relayClosed = false;
        this.rainfallOn = false;
        this.moistureShallow = 65.0;
        this.moistureDeep = 62.0;
        this.wetFront = 0.76;
        this.dripBulb = 0.45;
        this.wiltLevel = 0.38;
        this.temperature = 27.6;
        this.humidity = 56.0;
        break;
      default:
        break;
    }
    this._updateDerivedMetrics();
    this._notify();
  }

  update(dt) {
    const safeDt = Math.min(dt, 0.05);

    // Smooth pump/pipe water ramp
    const targetFlow = this.irrigationOn ? 1.0 : 0.0;
    this.pipeFlow = lerp(this.pipeFlow, targetFlow, Math.min(1, safeDt * 3.8));

    // Ambient sun dims during rain, slightly stronger during heatwave
    const targetSun = this.rainfallOn ? 0.54 : this.heatwaveOn ? 1.08 : 1.0;
    this.ambientSun = lerp(this.ambientSun, targetSun, Math.min(1, safeDt * 1.6));

    // Always keep Red LED blink oscillating cleanly even when paused? No, tick when running.
    if (!this.running) return;

    this.simTime += safeDt;
    this.stageTime += safeDt;

    // Periodic ESP32 sampling / processing pulse when readings shift
    this.samplingPulse = Math.max(0, this.samplingPulse - safeDt * 1.35);
    this.espProcessing = Math.max(0, this.espProcessing - safeDt * 1.15);
    this._sampleTimer += safeDt;
    if (this._sampleTimer >= 1.15 || Math.abs(this.moisture - this._lastSampledMoisture) >= 2.2) {
      this._sampleTimer = 0;
      this._lastSampledMoisture = this.moisture;
      this.samplingPulse = 1.0;
      this.espProcessing = 1.0;
    }

    // Advance 12-stage Live Demonstration if active
    if (this.demoActive && !this.demoPaused) {
      this._updateDemo(safeDt);
      return;
    }

    // Slight realistic PSU voltage sag when relay + pump kick ON
    const targetV = this.irrigationOn ? 4.86 : 5.02;
    this.psuVoltage = lerp(this.psuVoltage, targetV, Math.min(1, safeDt * 4.0));

    let targetTemp = this.heatwaveOn ? 42.4 : 26.4;
    let targetHum = this.heatwaveOn ? 22.0 : 58.0;
    const evapMult = this.heatwaveOn ? 1.65 : 1.0;

    if (this.rainfallOn) {
      this.moistureShallow = clamp(this.moistureShallow + 8.6 * safeDt, 0, 96);
      this.moistureDeep = clamp(this.moistureDeep + 5.8 * safeDt, 0, 94);
      this.wetFront = clamp(this.wetFront + 0.145 * safeDt, 0, 1.0);
      this.dripBulb = lerp(this.dripBulb, 0.55, safeDt * 0.4);
      targetTemp = 21.6;
      targetHum = 85.0;
      if (this.moisture >= this.thresholdWarn + 8 && (this.stage === 2 || this.stage === 3)) {
        this.stage = 5;
        this.stageTime = 0;
      }
    } else if (this.irrigationOn && !this.sensorFault) {
      this.moistureShallow = clamp(this.moistureShallow + 7.2 * safeDt, 0, 92);
      this.moistureDeep = clamp(this.moistureDeep + 5.6 * safeDt, 0, 90);
      this.wetFront = clamp(this.wetFront + 0.12 * safeDt, 0, 0.96);
      this.dripBulb = clamp(this.dripBulb + 0.24 * safeDt, 0, 1.0);
      this.tankLevel = clamp(this.tankLevel - 0.012 * safeDt, 0.24, 1.0);
      targetTemp = this.heatwaveOn ? 38.0 : 29.0;
      targetHum = this.heatwaveOn ? 34.0 : 52.0;

      // Closed-loop auto shutoff when target moisture threshold is reached
      if (this.controlMode === 'AUTO' && this.moisture >= this.thresholdTarget) {
        this.irrigationOn = false;
        this.relayClosed = false;
        this.stage = 5;
        this.stageTime = 0;
      }
    } else {
      this.dripBulb = lerp(this.dripBulb, this.stage === 1 ? 0.28 : 0.0, safeDt * 0.16);

      if (this.stage === 1 && !this.manualHold) {
        if (!this.heatwaveOn) {
          this.moistureShallow = lerp(this.moistureShallow, 69.0, safeDt * 0.22);
          this.moistureDeep = lerp(this.moistureDeep, 66.0, safeDt * 0.22);
          this.wetFront = lerp(this.wetFront, 0.78, safeDt * 0.22);
          targetTemp = 26.2 + Math.sin(this.simTime * 0.35) * 0.6;
          targetHum = 58.0 + Math.cos(this.simTime * 0.28) * 1.8;
        } else {
          // Heatwave accelerates transition into water shortage
          this.moistureShallow = clamp(this.moistureShallow - 4.8 * safeDt, 12, 100);
          this.moistureDeep = clamp(this.moistureDeep - 3.2 * safeDt, 16, 100);
          this.wetFront = clamp(this.wetFront - 0.055 * safeDt, 0.12, 1);
        }

        if ((this.autoAdvance && this.stageTime >= this.stageDurations[1]) || this.moisture < this.thresholdWarn) {
          this.stage = 2;
          this.stageTime = 0;
        }
      } else if (this.stage === 2) {
        this.moistureShallow = clamp(this.moistureShallow - 3.95 * evapMult * safeDt, 12, 100);
        this.moistureDeep = clamp(this.moistureDeep - 2.75 * evapMult * safeDt, 16, 100);
        this.wetFront = clamp(this.wetFront - 0.05 * evapMult * safeDt, 0.12, 1);
        targetTemp = this.heatwaveOn
          ? 42.2
          : lerp(27.0, 35.2, 1 - clamp((this.moisture - 20) / 46, 0, 1));
        targetHum = this.heatwaveOn
          ? 22.0
          : lerp(55.0, 30.0, 1 - clamp((this.moisture - 20) / 46, 0, 1));

        if (!this.sensorFault && this.moisture <= this.thresholdDry) {
          this.stage = 3;
          this.stageTime = 0;
          this._autoIrrigateDelay = 0;
        }
      } else if (this.stage === 3) {
        this.moistureShallow = clamp(this.moistureShallow - 0.55 * evapMult * safeDt, 12, 100);
        this.moistureDeep = clamp(this.moistureDeep - 0.45 * evapMult * safeDt, 16, 100);
        this.wetFront = clamp(this.wetFront - 0.01 * safeDt, 0.12, 1);
        targetTemp = this.heatwaveOn ? 42.8 : 35.2 + Math.sin(this.simTime * 0.6) * 0.35;
        targetHum = this.heatwaveOn ? 20.0 : 29.0 + Math.cos(this.simTime * 0.4) * 1.2;

        // AUTOMATIC MODE: Brief detection/LED blink phase, then ESP32 triggers Relay -> Pump ON!
        if (this.controlMode === 'AUTO' && !this.sensorFault && !this.manualHold) {
          this._autoIrrigateDelay += safeDt;
          if (this._autoIrrigateDelay >= this.stageDurations[3]) {
            this.irrigationOn = true;
            this.relayClosed = true;
            this.stage = 4;
            this.stageTime = 0;
            this._autoIrrigateDelay = 0;
          }
        }
      } else if (this.stage === 5) {
        this.moistureShallow = lerp(this.moistureShallow, 69.0, safeDt * 0.24);
        this.moistureDeep = lerp(this.moistureDeep, 66.5, safeDt * 0.20);
        this.wetFront = lerp(this.wetFront, 0.80, safeDt * 0.28);
        targetTemp = this.heatwaveOn ? 39.5 : 26.8;
        targetHum = this.heatwaveOn ? 28.0 : 58.0;
        this.tankLevel = clamp(this.tankLevel + 0.008 * safeDt, 0.24, 0.92);

        if (this.stageTime >= this.stageDurations[5] && this.wiltLevel < 0.06) {
          this.stage = 1;
          this.stageTime = 0;
        }
      }
    }

    this.moisture = (this.moistureShallow + this.moistureDeep) * 0.5;
    this.temperature = lerp(this.temperature, targetTemp, Math.min(1, safeDt * 0.72));
    this.humidity = lerp(this.humidity, targetHum, Math.min(1, safeDt * 0.72));

    // Biological maize wilting (also accelerated slightly during severe heatwave)
    const heatStressBoost = this.heatwaveOn ? 0.14 : 0.0;
    const targetWilt = clamp((55 - this.moisture) / 36 + heatStressBoost, 0, 1);
    const wiltRate = targetWilt > this.wiltLevel ? 0.54 : 0.36;
    this.wiltLevel = lerp(this.wiltLevel, targetWilt, Math.min(1, safeDt * wiltRate));

    // Root absorption dynamics
    let targetAbsorption = 0.24;
    if (this.irrigationOn) targetAbsorption = 1.0;
    else if (this.rainfallOn) targetAbsorption = 0.90;
    else if (this.stage === 5) targetAbsorption = lerp(0.84, 0.30, clamp(this.stageTime / 10.0, 0, 1));
    else if (this.stage === 1) targetAbsorption = 0.30;
    else if (this.stage === 2) targetAbsorption = lerp(0.28, 0.08, this.wiltLevel);
    else if (this.stage === 3) targetAbsorption = 0.05;
    this.absorptionRate = lerp(this.absorptionRate, targetAbsorption, Math.min(1, safeDt * 1.4));

    this._updateDerivedMetrics();
  }

  _updateDemo(safeDt) {
    this.demoStageTime += safeDt;
    const def = DEMO_STAGES[this.demoStage - 1];

    // Smooth synchronized farm & sensor transitions per demo stage
    if (this.demoStage === 2) {
      this.moistureShallow = clamp(this.moistureShallow - 9.2 * safeDt, 24, 100);
      this.moistureDeep = clamp(this.moistureDeep - 6.6 * safeDt, 28, 100);
      this.wetFront = clamp(this.wetFront - 0.11 * safeDt, 0.25, 1.0);
      this.dripBulb = lerp(this.dripBulb, 0.05, safeDt * 0.8);
      this.temperature = lerp(this.temperature, 32.5, safeDt * 0.7);
      this.humidity = lerp(this.humidity, 38.0, safeDt * 0.7);
    } else if (this.demoStage === 4) {
      // Keep ESP32 processing glow active throughout detection stage
      this.espProcessing = Math.max(this.espProcessing, 0.72 + 0.28 * Math.sin(this.simTime * 8.0));
      this.samplingPulse = Math.max(this.samplingPulse, 0.65);
    } else if (this.demoStage === 7 || this.demoStage === 8) {
      this.moistureShallow = clamp(this.moistureShallow + 2.8 * safeDt, 0, 88);
      this.moistureDeep = clamp(this.moistureDeep + 2.0 * safeDt, 0, 85);
      this.dripBulb = clamp(this.dripBulb + 0.14 * safeDt, 0, 0.7);
    } else if (this.demoStage === 9 || this.demoStage === 10) {
      this.moistureShallow = clamp(this.moistureShallow + 6.8 * safeDt, 0, 72);
      this.moistureDeep = clamp(this.moistureDeep + 5.8 * safeDt, 0, 70);
      this.wetFront = clamp(this.wetFront + 0.09 * safeDt, 0, 0.88);
      this.dripBulb = clamp(this.dripBulb + 0.18 * safeDt, 0, 0.98);
      this.temperature = lerp(this.temperature, 27.6, safeDt * 0.55);
      this.humidity = lerp(this.humidity, 55.0, safeDt * 0.55);
      this.tankLevel = clamp(this.tankLevel - 0.01 * safeDt, 0.28, 1.0);
    } else if (this.demoStage === 11 || this.demoStage === 12) {
      this.wiltLevel = lerp(this.wiltLevel, 0.0, safeDt * 1.15);
    }

    this.moisture = (this.moistureShallow + this.moistureDeep) * 0.5;
    const targetWilt = this.demoStage >= 11 ? 0.02 : clamp((55 - this.moisture) / 36, 0, 1);
    this.wiltLevel = lerp(this.wiltLevel, targetWilt, Math.min(1, safeDt * 0.9));
    this.absorptionRate = this.demoStage >= 8 && this.demoStage <= 10 ? 1.0 : this.demoStage === 11 ? 0.65 : 0.25;
    this.psuVoltage = lerp(this.psuVoltage, this.irrigationOn ? 4.86 : 5.02, Math.min(1, safeDt * 4.0));

    this._updateDerivedMetrics();

    if (def && this.demoStageTime >= def.duration) {
      if (this.demoStage < DEMO_STAGES.length) {
        this.demoStage += 1;
        this.demoStageTime = 0;
        this._applyDemoStagePreset(this.demoStage);
        this._updateDerivedMetrics();
        if (this._demoChangedCb) this._demoChangedCb(DEMO_STAGES[this.demoStage - 1]);
        this._notify();
      } else {
        // Finished Stage 12 cleanly -> keep running in healthy Stage 1 Normal!
        this.demoActive = false;
        this._notify();
      }
    }
  }

  _updateDerivedMetrics() {
    this.moisture = (this.moistureShallow + this.moistureDeep) * 0.5;
    // Raw 12-bit ESP32 ADC values
    this.rawAdcShallow = moistureToRawADC(this.moistureShallow, this.sensorFault);
    this.rawAdcDeep = moistureToRawADC(this.moistureDeep, this.sensorFault);
    this.rawAdc = this.sensorFault
      ? 4095
      : Math.round((this.rawAdcShallow + this.rawAdcDeep) * 0.5);

    this.sensorStatus = this.sensorFault ? 'FAULT / DISCONNECTED' : 'CONNECTED';
    this.dhtStatus = 'CONNECTED';
    this.relayClosed = this.irrigationOn && !this.sensorFault;
    this.pumpStatus = this.sensorFault
      ? 'LOCKOUT'
      : this.irrigationOn
      ? 'RUNNING'
      : 'STANDBY';

    // Physical 3-LED indicator logic synchronized with ESP32 thresholds
    if (this.sensorFault) {
      this.ledGreen = false;
      this.ledYellow = false;
      this.ledRed = true;
      this.ledRedBlink = true;
    } else if (this.moisture <= this.thresholdDry || (this.stage === 3 && !this.irrigationOn)) {
      this.ledGreen = false;
      this.ledYellow = false;
      this.ledRed = true;
      this.ledRedBlink = true;
    } else if (this.moisture < this.thresholdWarn) {
      this.ledGreen = false;
      this.ledYellow = true;
      this.ledRed = false;
      this.ledRedBlink = false;
    } else {
      this.ledGreen = true;
      this.ledYellow = false;
      this.ledRed = false;
      this.ledRedBlink = false;
    }

    // Stress & crop health
    this.stressScore = clamp((56 - this.moisture) / 40 + (this.heatwaveOn ? 0.16 : 0), 0, 1);

    if (this.sensorFault) {
      this.cropHealth = 'Check Sensor';
      this.waterStressLevel = 'Unknown';
    } else if (this.moisture >= this.thresholdWarn + 2 && this.wiltLevel < 0.22) {
      this.cropHealth = this.stage === 5 && this.wiltLevel > 0.06 ? 'Recovering' : 'Healthy';
      this.waterStressLevel = this.heatwaveOn ? 'Moderate (Heat)' : 'Low';
    } else if (this.moisture >= this.thresholdDry + 4) {
      this.cropHealth = this.irrigationOn ? 'Rehydrating' : 'Mild Stress';
      this.waterStressLevel = 'Moderate';
    } else {
      this.cropHealth = this.irrigationOn ? 'Rehydrating' : 'Critical Stress';
      this.waterStressLevel = this.irrigationOn ? 'High' : 'Severe';
    }

    this.stressAlert =
      this.sensorFault ||
      (!this.irrigationOn && !this.rainfallOn && (this.stage === 3 || this.moisture <= this.thresholdDry));

    // Active IoT pipeline step index for UI signal-chain highlight
    if (this.sensorFault) this.pipelineStep = 1;
    else if (this.irrigationOn) this.pipelineStep = 5;
    else if (this.stage === 5) this.pipelineStep = 6;
    else if (this.stage === 3) this.pipelineStep = 3;
    else if (this.stage === 2) this.pipelineStep = 2;
    else this.pipelineStep = 7;

    // Human-readable status text
    if (this.sensorFault) {
      this.statusMessage =
        'SENSOR FAULT: Soil probe disconnected (ADC 4095). Red LED blinking; relay safely locked OPEN.';
    } else if (this.irrigationOn) {
      this.statusMessage =
        `Relay CLOSED → Pump RUNNING (${this.controlMode}). Irrigating maize roots to ${this.thresholdTarget}% target.`;
    } else if (this.rainfallOn) {
      this.statusMessage = 'Rainfall simulation active — natural infiltration replenishing maize root zones.';
    } else if (this.heatwaveOn && this.stage === 2) {
      this.statusMessage = `Heatwave active (${this.temperature.toFixed(1)}°C) — rapid evapotranspiration stressing maize canopy.`;
    } else if (this.stage === 3) {
      this.statusMessage =
        this.controlMode === 'AUTO'
          ? 'Critical moisture! Red LED blinking — ESP32 engaging relay momentarily...'
          : 'Critical moisture! Red LED blinking — switch Irrigation ON or switch to Auto Mode.';
    } else {
      this.statusMessage = (STAGES[this.stage] || STAGES[1]).summary;
    }
  }

  getStageInfo() {
    return STAGES[this.stage] || STAGES[1];
  }
}
