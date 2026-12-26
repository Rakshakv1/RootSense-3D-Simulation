import * as THREE from 'three';
import { LAYOUT } from './constants.js';
import {
  createESP32Texture,
  createMoistureSensorTexture,
  createDHT11FaceTexture,
  createBreadboardTexture,
  createPSUTexture,
  createWoodTexture,
} from '../textures/procedural.js';

/**
 * Helper to recursively tag a 3D hardware group so raycasting identifies which
 * physical component the user clicked anywhere on its mesh hierarchy.
 */
function tagInteractive(obj, componentId) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.userData.componentId = componentId;
    }
  });
}

/**
 * Builds a realistic 5mm domed LED with bent anode/cathode legs and soft emissive halo.
 */
function createPhysicalLED(colorHex, offHex, radius = 0.044) {
  const grp = new THREE.Group();

  // Thin metal leads plugging straight down into breadboard sockets
  const legMat = new THREE.MeshStandardMaterial({ color: 0xc2c8cc, roughness: 0.3, metalness: 0.88 });
  [-0.015, 0.015].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.075, 6), legMat);
    leg.position.set(lx, 0.036, 0);
    grp.add(leg);
  });

  // Base flange skirt
  const lensMat = new THREE.MeshStandardMaterial({
    color: offHex,
    emissive: new THREE.Color(colorHex),
    emissiveIntensity: 0.0,
    roughness: 0.16,
    metalness: 0.05,
    transparent: true,
    opacity: 0.90,
  });

  const flange = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.12, radius * 1.12, 0.022, 16), lensMat);
  flange.position.y = 0.078;
  grp.add(flange);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.075, 16), lensMat);
  body.position.y = 0.118;
  grp.add(body);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    lensMat
  );
  dome.position.y = 0.154;
  grp.add(dome);

  // Subtle physical light glow halo sprite (visible only when LED illuminates)
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const gctx = glowCanvas.getContext('2d');
  const col = new THREE.Color(colorHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);
  const grad = gctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, `rgba(${r},${g},${b},0.92)`);
  grad.addColorStop(0.35, `rgba(${r},${g},${b},0.42)`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const glowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  glowSprite.scale.set(0.32, 0.32, 1);
  glowSprite.position.y = 0.14;
  grp.add(glowSprite);

  return { group: grp, lensMat, glowSprite, offColor: new THREE.Color(offHex), onColor: new THREE.Color(colorHex) };
}

/**
 * Adds a tiny realistic 220 Ω axial carbon-film resistor horizontally beside an LED.
 */
function createResistor() {
  const grp = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.095, 10),
    new THREE.MeshStandardMaterial({ color: 0xcab082, roughness: 0.55 })
  );
  body.rotation.z = Math.PI / 2;
  body.position.y = 0.028;
  grp.add(body);

  // Red-Red-Brown-Gold color bands (220 Ω ±5%)
  const bands = [
    { x: -0.026, c: 0xb82e24 },
    { x: -0.008, c: 0xb82e24 },
    { x: 0.010, c: 0x6b3e1d },
    { x: 0.029, c: 0xc9a336 },
  ];
  bands.forEach((b) => {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.008, 10),
      new THREE.MeshStandardMaterial({ color: b.c, roughness: 0.5 })
    );
    ring.rotation.z = Math.PI / 2;
    ring.position.set(b.x, 0.028, 0);
    grp.add(ring);
  });

  const wireMat = new THREE.MeshStandardMaterial({ color: 0xbac0c4, roughness: 0.32, metalness: 0.85 });
  [-0.068, 0.068].forEach((wx) => {
    const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.042, 6), wireMat);
    lead.position.set(wx, 0.014, 0);
    grp.add(lead);
  });
  return grp;
}

/**
 * Builds the complete interactive 12-component RootSense IoT hardware digital twin:
 * 1. ESP32 DevKit V1
 * 2. Capacitive Soil Moisture Sensors (S1 · 15 cm Topsoil, S2 · 45 cm Root Zone)
 * 3. DHT11 Temperature & Humidity Sensor
 * 4. Green LED (Normal)
 * 5. Yellow LED (Warning)
 * 6. Red LED (Critical blinking)
 * 7. 2-Channel Relay Module
 * 8. Centrifugal Electric Water Pump (+ IBC Reservoir Tank)
 * 9. 16×2 Character LCD Display with I2C Backpack (GND, VCC, SDA, SCL)
 * 10. 830-Point Solderless Breadboard
 * 11. Color-coded curved connecting wires & field harness
 * 12. Regulated 5V DC / 2A Power Supply Module
 */
export function buildIoTHardware(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const interactiveTargets = [];
  const componentCenters = {}; // For crisp selection ring & camera focus presets!
  const pinCenters = {};       // For clickable individual ESP32 pins!
  const wireRegistry = [];     // For highlighting connected wires & animating signal pulses!
  const signalPulses = [];     // Animated beads travelling along 3D wire curves!

  const woodTex = createWoodTexture('#6f5439', '#4a3622');
  const espTex = createESP32Texture();
  const sensorTex = createMoistureSensorTexture();
  const dhtTex = createDHT11FaceTexture();
  const breadboardTex = createBreadboardTexture();
  const psuTex = createPSUTexture();

  const postMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.88 });
  const enclosureMat = new THREE.MeshStandardMaterial({ color: 0xd9d6ce, roughness: 0.5, metalness: 0.05 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xb0b6ba, roughness: 0.32, metalness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29c46, roughness: 0.32, metalness: 0.88 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x2a3034, roughness: 0.5, metalness: 0.72 });
  const pvcMat = new THREE.MeshStandardMaterial({ color: 0x626b73, roughness: 0.45, metalness: 0.08 });

  // =========================================================================
  // RIGHT-FLANK UNOBSTRUCTED ROOTSENSE ELECTRONICS WORKBENCH
  // =========================================================================
  const station = new THREE.Group();
  station.position.set(LAYOUT.STATION_X, 0.02, LAYOUT.STATION_Z);
  station.rotation.y = -0.32; // Gently angled toward default 3/4 camera!
  group.add(station);

  // Sturdy wooden/steel outdoor research stand
  const legPositions = [
    [-1.08, -0.78],
    [1.08, -0.78],
    [-1.08, 0.78],
    [1.08, 0.78],
  ];
  legPositions.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.05, 0.11), postMat);
    leg.position.set(lx, 0.525, lz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    station.add(leg);
  });

  // Lower shelf holding 5V/2A Power Supply Module
  const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.07, 1.72), postMat);
  lowerShelf.position.set(0, 0.36, 0);
  lowerShelf.castShadow = true;
  lowerShelf.receiveShadow = true;
  station.add(lowerShelf);

  // Main upper table deck holding Breadboard, LEDs, ESP32, Relay, 16x2 LCD & DHT11
  const topDeck = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.08, 1.84), postMat);
  topDeck.position.set(0, 1.05, 0);
  topDeck.castShadow = true;
  topDeck.receiveShadow = true;
  station.add(topDeck);

  // Protective matte-gray anti-static electronics mat on deck
  const matSurface = new THREE.Mesh(
    new THREE.BoxGeometry(2.26, 0.02, 1.68),
    new THREE.MeshStandardMaterial({ color: 0x3b4844, roughness: 0.78, metalness: 0.04 })
  );
  matSurface.position.set(0, 1.10, 0);
  matSurface.receiveShadow = true;
  station.add(matSurface);

  // Subtle station title bar on front edge of workbench
  const plaqueCanvas = document.createElement('canvas');
  plaqueCanvas.width = 512;
  plaqueCanvas.height = 76;
  const pctx = plaqueCanvas.getContext('2d');
  pctx.fillStyle = '#1f2523';
  pctx.fillRect(0, 0, 512, 76);
  pctx.strokeStyle = 'rgba(220,210,185,0.45)';
  pctx.lineWidth = 4;
  pctx.strokeRect(4, 4, 504, 68);
  pctx.fillStyle = '#ece6d8';
  pctx.font = 'bold 28px monospace';
  pctx.textAlign = 'center';
  pctx.textBaseline = 'middle';
  pctx.fillText('ROOTSENSE · IoT CONTROL STATION', 256, 38);
  const plaqueTex = new THREE.CanvasTexture(plaqueCanvas);
  plaqueTex.colorSpace = THREE.SRGBColorSpace;
  const frontPlaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.24),
    new THREE.MeshBasicMaterial({ map: plaqueTex })
  );
  frontPlaque.position.set(0, 0.90, 0.93);
  station.add(frontPlaque);

  // Small slanted overhead polycarbonate weather canopy on rear posts (keeps electronics clearly visible!)
  [-1.08, 1.08].forEach((px) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.25, 8), darkMetalMat);
    pole.position.set(px, 1.66, -0.78);
    pole.castShadow = true;
    station.add(pole);
  });
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(2.48, 0.04, 1.88),
    new THREE.MeshStandardMaterial({
      color: 0xe6ecee,
      roughness: 0.22,
      transparent: true,
      opacity: 0.24,
    })
  );
  canopy.position.set(0, 2.28, -0.02);
  canopy.rotation.x = 0.08;
  station.add(canopy);

  // Helper to record world center for focus/selection ring
  const registerComponent = (id, obj, focusRadius = 0.72) => {
    tagInteractive(obj, id);
    interactiveTargets.push(obj);
    componentCenters[id] = { obj, radius: focusRadius };
  };

  // --- 1. 830-Point Solderless Breadboard (Center-front of workbench) ---
  const breadboardGrp = new THREE.Group();
  breadboardGrp.position.set(-0.18, 1.15, 0.28);
  station.add(breadboardGrp);

  const breadboardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, 0.08, 0.56),
    new THREE.MeshStandardMaterial({ map: breadboardTex, roughness: 0.58 })
  );
  breadboardMesh.castShadow = true;
  breadboardMesh.receiveShadow = true;
  breadboardGrp.add(breadboardMesh);
  registerComponent('breadboard', breadboardGrp, 1.25);

  // --- 2. ESP32 DevKit V1 (Seated horizontally across the breadboard center trench!) ---
  const espGrp = new THREE.Group();
  espGrp.position.set(-0.46, 0.095, 0.0);
  breadboardGrp.add(espGrp);

  const espPCB = new THREE.Mesh(
    new THREE.BoxGeometry(0.29, 0.024, 0.56),
    new THREE.MeshStandardMaterial({ map: espTex, roughness: 0.44, metalness: 0.18 })
  );
  espPCB.rotation.y = -Math.PI / 2;
  espPCB.castShadow = true;
  espGrp.add(espPCB);

  // Silver ESP-WROOM-32 RF shield CAN
  const rfShield = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.175), metalMat);
  rfShield.position.set(-0.08, 0.028, 0);
  espGrp.add(rfShield);

  // Micro-USB port facing left edge + plugged black USB cable
  const usbPort = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.034, 0.082), metalMat);
  usbPort.position.set(-0.275, 0.026, 0);
  espGrp.add(usbPort);

  const usbPlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.095, 0.046, 0.088),
    new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.55 })
  );
  usbPlug.position.set(-0.335, 0.026, 0);
  espGrp.add(usbPlug);

  const usbCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.38, 0.026, 0.0),
    new THREE.Vector3(-0.56, 0.020, 0.06),
    new THREE.Vector3(-0.66, -0.05, 0.24),
    new THREE.Vector3(-0.66, -0.14, 0.55),
  ]);
  const usbCable = new THREE.Mesh(
    new THREE.TubeGeometry(usbCableCurve, 18, 0.015, 7, false),
    new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.65 })
  );
  usbCable.castShadow = true;
  espGrp.add(usbCable);

  // Dual rows of gold header pins stepping into breadboard
  [-0.115, 0.115].forEach((pz) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.058, 0.018), brassMat);
    bar.position.set(0.01, -0.026, pz);
    espGrp.add(bar);
  });

  // ESP32 tiny power + blinking telemetry LEDs
  const espPwr = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff3b2f })
  );
  espPwr.position.set(0.17, 0.018, -0.06);
  espGrp.add(espPwr);

  const espTxMat = new THREE.MeshBasicMaterial({ color: 0x3b8eea });
  const espTx = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), espTxMat);
  espTx.position.set(0.17, 0.02, 0.06);
  espGrp.add(espTx);

  // Subtle glowing processing indicator strip mounted on RF shield edge (illuminates during ESP32 evaluation!)
  const espProcMat = new THREE.MeshBasicMaterial({
    color: 0x38d2ff,
    transparent: true,
    opacity: 0.0,
  });
  const espProcStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.008, 0.022), espProcMat);
  espProcStrip.position.set(-0.08, 0.05, 0.06);
  espGrp.add(espProcStrip);

  registerComponent('esp32', espGrp, 0.85);

  // 12 Individual clickable ESP32 pin pads matching PINOUT exactly
  const espPinDefs = [
    // Front row (+Z): Power & Output GPIOs
    { id: 'pin_gnd', x: -0.17, z: 0.115, c: 0x262a2e },
    { id: 'pin_5v', x: -0.10, z: 0.115, c: 0xd94336 },
    { id: 'pin_gpio25', x: -0.02, z: 0.115, c: 0x3ab556 },
    { id: 'pin_gpio26', x: 0.05, z: 0.115, c: 0xe3b82d },
    { id: 'pin_gpio27', x: 0.12, z: 0.115, c: 0xc93b32 },
    { id: 'pin_3v3', x: 0.19, z: 0.115, c: 0xde6f2b },
    // Rear row (-Z): Analog inputs, DHT11, Relay & I2C LCD
    { id: 'pin_gpio21', x: -0.17, z: -0.115, c: 0xe0822a },
    { id: 'pin_gpio22', x: -0.10, z: -0.115, c: 0x357ec2 },
    { id: 'pin_gpio23', x: -0.02, z: -0.115, c: 0x9b5fd0 },
    { id: 'pin_gpio4', x: 0.05, z: -0.115, c: 0x45a358 },
    { id: 'pin_gpio34', x: 0.12, z: -0.115, c: 0x38c9e8 },
    { id: 'pin_gpio35', x: 0.19, z: -0.115, c: 0x2ea0c9 },
  ];
  const pinGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.032, 10);
  espPinDefs.forEach((pd) => {
    const pMat = new THREE.MeshStandardMaterial({
      color: pd.c,
      emissive: new THREE.Color(pd.c),
      emissiveIntensity: 0.18,
      roughness: 0.3,
      metalness: 0.65,
    });
    const pinMesh = new THREE.Mesh(pinGeo, pMat);
    pinMesh.position.set(pd.x, 0.022, pd.z);
    pinMesh.userData.pinId = pd.id;
    espGrp.add(pinMesh);
    interactiveTargets.push(pinMesh);
    pinCenters[pd.id] = { obj: pinMesh, mat: pMat };
  });

  // --- 3, 4, 5. Three Physical 5mm LEDs + 220Ω Resistors on the Breadboard ---
  const greenLED = createPhysicalLED(0x2ce65f, 0x265936, 0.044);
  greenLED.group.position.set(0.18, 0.038, -0.07);
  breadboardGrp.add(greenLED.group);
  const rGreen = createResistor();
  rGreen.position.set(0.18, 0.038, 0.05);
  breadboardGrp.add(rGreen);
  registerComponent('led_green', greenLED.group, 0.55);

  const yellowLED = createPhysicalLED(0xf5c838, 0x6b5c26, 0.044);
  yellowLED.group.position.set(0.36, 0.038, -0.07);
  breadboardGrp.add(yellowLED.group);
  const rYellow = createResistor();
  rYellow.position.set(0.36, 0.038, 0.05);
  breadboardGrp.add(rYellow);
  registerComponent('led_yellow', yellowLED.group, 0.55);

  const redLED = createPhysicalLED(0xf0382e, 0x662825, 0.044);
  redLED.group.position.set(0.54, 0.038, -0.07);
  breadboardGrp.add(redLED.group);
  const rRed = createResistor();
  rRed.position.set(0.54, 0.038, 0.05);
  breadboardGrp.add(rRed);
  registerComponent('led_red', redLED.group, 0.55);

  // Single pooled physical PointLight casting real colored light from the active LED onto breadboard & resistors!
  const activeLedLight = new THREE.PointLight(0x2ce65f, 0.0, 1.35, 2.0);
  activeLedLight.position.set(0.18, 0.24, -0.07);
  breadboardGrp.add(activeLedLight);

  // Tiny silkscreen indicator labels directly in front of the 3 LEDs
  const ledLblCanvas = document.createElement('canvas');
  ledLblCanvas.width = 256;
  ledLblCanvas.height = 48;
  const llctx = ledLblCanvas.getContext('2d');
  llctx.fillStyle = '#1e2422';
  llctx.fillRect(0, 0, 256, 48);
  llctx.font = 'bold 17px monospace';
  llctx.textAlign = 'center';
  llctx.fillStyle = '#7de89a';
  llctx.fillText('OK', 42, 29);
  llctx.fillStyle = '#f5d268';
  llctx.fillText('WARN', 128, 29);
  llctx.fillStyle = '#f5766e';
  llctx.fillText('CRIT', 214, 29);
  const ledLbl = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.10),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ledLblCanvas) })
  );
  ledLbl.rotation.x = -Math.PI / 2;
  ledLbl.position.set(0.36, 0.042, 0.21);
  breadboardGrp.add(ledLbl);

  // --- 6. Live 16×2 Character LCD Display with I2C Backpack (PCF8574) ---
  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 512;
  lcdCanvas.height = 160;
  const lcdCtx = lcdCanvas.getContext('2d');
  const lcdTex = new THREE.CanvasTexture(lcdCanvas);
  lcdTex.colorSpace = THREE.SRGBColorSpace;
  lcdTex.anisotropy = 4;

  const lcdGrp = new THREE.Group();
  lcdGrp.position.set(-0.46, 1.46, -0.44);
  lcdGrp.rotation.x = -0.26;
  station.add(lcdGrp);

  // Dual vertical support brackets holding the 16×2 LCD cleanly angled toward viewer
  [-0.42, 0.42].forEach((bx) => {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.08), darkMetalMat);
    bracket.position.set(bx, -0.20, -0.07);
    lcdGrp.add(bracket);
  });

  // Classic green 16×2 LCD main PCB (80 × 36 mm proportions)
  const lcdPCB = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.52, 0.026),
    new THREE.MeshStandardMaterial({ color: 0x1d6838, roughness: 0.46, metalness: 0.14 })
  );
  lcdPCB.castShadow = true;
  lcdGrp.add(lcdPCB);

  // 4 brass-ringed corner mounting holes on the LCD PCB
  const holeRingMat = new THREE.MeshStandardMaterial({ color: 0xc9a84c, roughness: 0.35, metalness: 0.8 });
  [
    [-0.52, 0.21],
    [0.52, 0.21],
    [-0.52, -0.21],
    [0.52, -0.21],
  ].forEach(([hx, hy]) => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.032, 12), holeRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(hx, hy, 0);
    lcdGrp.add(ring);
  });

  // Stamped matte-black metal front bezel framing the backlit character window
  const lcdBezel = new THREE.Mesh(
    new THREE.BoxGeometry(1.04, 0.37, 0.038),
    new THREE.MeshStandardMaterial({ color: 0x171a1d, roughness: 0.38, metalness: 0.42 })
  );
  lcdBezel.position.set(0, -0.015, 0.028);
  lcdBezel.castShadow = true;
  lcdGrp.add(lcdBezel);

  // Live backlit blue 16×2 character grid screen (emissive LCD backlight)
  const lcdScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.94, 0.28),
    new THREE.MeshBasicMaterial({ map: lcdTex })
  );
  lcdScreen.position.set(0, -0.015, 0.049);
  lcdGrp.add(lcdScreen);

  // 16-pin solder header strip along top edge linking main LCD PCB to I2C backpack
  for (let i = 0; i < 16; i++) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.038, 6), brassMat);
    pad.rotation.x = Math.PI / 2;
    pad.position.set(-0.375 + i * 0.05, 0.215, 0.005);
    lcdGrp.add(pad);
  }

  // Rear I2C Backpack Module (PCF8574 black daughterboard)
  const i2cBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.28, 0.026),
    new THREE.MeshStandardMaterial({ color: 0x181c20, roughness: 0.48, metalness: 0.16 })
  );
  i2cBoard.position.set(0.0, 0.04, -0.034);
  lcdGrp.add(i2cBoard);

  // Blue contrast-adjustment trimpot potentiometer on rear backpack
  const trimpot = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.11, 0.075),
    new THREE.MeshStandardMaterial({ color: 0x1f6fc4, roughness: 0.4 })
  );
  trimpot.position.set(-0.18, 0.03, -0.072);
  lcdGrp.add(trimpot);
  const potScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 10), metalMat);
  potScrew.rotation.x = Math.PI / 2;
  potScrew.position.set(-0.18, 0.03, -0.112);
  lcdGrp.add(potScrew);

  // PCF8574 I2C expander IC chip
  const i2cChip = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.09, 0.026),
    new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.55 })
  );
  i2cChip.position.set(0.06, 0.02, -0.054);
  lcdGrp.add(i2cChip);

  // Backlight jumper cap on right edge of backpack
  const blJumper = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.08, 0.038),
    new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.5 })
  );
  blJumper.position.set(0.24, -0.03, -0.058);
  lcdGrp.add(blJumper);

  // Silkscreen label strip on backpack showing GND, VCC, SDA, SCL
  const pinLblCanvas = document.createElement('canvas');
  pinLblCanvas.width = 256;
  pinLblCanvas.height = 56;
  const plctx = pinLblCanvas.getContext('2d');
  plctx.fillStyle = '#181c20';
  plctx.fillRect(0, 0, 256, 56);
  plctx.fillStyle = '#e5e2d8';
  plctx.font = 'bold 18px monospace';
  plctx.textAlign = 'center';
  plctx.fillText('GND VCC SDA SCL', 128, 34);
  const pinLblMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.07),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pinLblCanvas) })
  );
  pinLblMesh.rotation.y = Math.PI;
  pinLblMesh.position.set(0.02, -0.055, -0.049);
  lcdGrp.add(pinLblMesh);

  // Four actual I2C right-angle header pins protruding from backpack left side: GND, VCC, SDA, SCL
  const i2cPinNames = ['GND', 'VCC', 'SDA', 'SCL'];
  i2cPinNames.forEach((_, idx) => {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 6), brassMat);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(-0.35, 0.10 - idx * 0.055, -0.052);
    lcdGrp.add(pin);
  });

  registerComponent('lcd', lcdGrp, 1.05);

  // --- 7. 2-Channel Relay Module (Rear-center of workbench) ---
  const relayGrp = new THREE.Group();
  relayGrp.position.set(0.32, 1.15, -0.44);
  station.add(relayGrp);

  const relayPCB = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.028, 0.44),
    new THREE.MeshStandardMaterial({ color: 0x1a4884, roughness: 0.44, metalness: 0.15 })
  );
  relayPCB.castShadow = true;
  relayGrp.add(relayPCB);

  const relayCubeMat = new THREE.MeshStandardMaterial({ color: 0x1f72c4, roughness: 0.34 });
  [-0.115, 0.115].forEach((rx) => {
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.20), relayCubeMat);
    cube.position.set(rx, 0.088, -0.04);
    cube.castShadow = true;
    relayGrp.add(cube);
  });

  const termBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.095, 0.095),
    new THREE.MeshStandardMaterial({ color: 0x2f7d44, roughness: 0.55 })
  );
  termBlock.position.set(0, 0.055, -0.17);
  relayGrp.add(termBlock);

  const relayLedMat = new THREE.MeshBasicMaterial({ color: 0x3b2622 });
  const relayLed = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), relayLedMat);
  relayLed.position.set(-0.11, 0.032, 0.14);
  relayGrp.add(relayLed);

  // Translucent cutaway SPDT contact switch housing showing physical relay ON/OFF armature!
  const switchBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.04, 0.085),
    new THREE.MeshStandardMaterial({ color: 0x20252a, roughness: 0.6 })
  );
  switchBase.position.set(0.09, 0.025, 0.145);
  relayGrp.add(switchBase);

  // Fixed NO (Normally Open) brass contact post
  const noPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.055, 8), brassMat);
  noPost.position.set(0.175, 0.052, 0.145);
  relayGrp.add(noPost);

  // Moving contact armature pivot (swings flat down onto NO post when Relay = CLOSED/ON!)
  const relayArmPivot = new THREE.Group();
  relayArmPivot.position.set(0.01, 0.068, 0.145);
  const relayArm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.014, 0.026), metalMat);
  relayArm.position.set(0.085, 0, 0);
  relayArmPivot.add(relayArm);
  const armTip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), brassMat);
  armTip.position.set(0.165, -0.008, 0);
  relayArmPivot.add(armTip);
  relayGrp.add(relayArmPivot);

  registerComponent('relay', relayGrp, 0.85);

  // --- 8. DHT11 Temperature & Humidity Sensor (Open ventilated side post on right of station) ---
  const dhtGrp = new THREE.Group();
  dhtGrp.position.set(0.86, 1.48, -0.25);
  station.add(dhtGrp);

  const dhtMount = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.05), darkMetalMat);
  dhtMount.position.set(0, -0.16, -0.08);
  dhtGrp.add(dhtMount);

  // White louvered solar shield above DHT11
  for (let i = 0; i < 3; i++) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.022, 16), enclosureMat);
    disc.position.y = 0.22 - i * 0.046;
    disc.castShadow = true;
    dhtGrp.add(disc);
  }

  const dhtBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.21, 0.085),
    new THREE.MeshStandardMaterial({ map: dhtTex, roughness: 0.42 })
  );
  dhtBox.position.set(0, 0.0, 0);
  dhtBox.castShadow = true;
  dhtGrp.add(dhtBox);

  for (let p = 0; p < 4; p++) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.065, 6), metalMat);
    pin.position.set(-0.048 + p * 0.032, -0.13, 0);
    dhtGrp.add(pin);
  }
  registerComponent('dht11', dhtGrp, 0.75);

  // --- 9. Regulated 5V DC / 2A Power Supply Module (Lower shelf) ---
  const psuGrp = new THREE.Group();
  psuGrp.position.set(0.0, 0.56, 0.02);
  station.add(psuGrp);

  const psuCase = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 0.32, 0.62),
    [
      new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.5, metalness: 0.65 }),
      new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.5, metalness: 0.65 }),
      new THREE.MeshStandardMaterial({ color: 0x32373c, roughness: 0.45, metalness: 0.7 }),
      new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.6, metalness: 0.5 }),
      new THREE.MeshStandardMaterial({ map: psuTex, roughness: 0.45, metalness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.5, metalness: 0.65 }),
    ]
  );
  psuCase.castShadow = true;
  psuGrp.add(psuCase);

  const psuLedMat = new THREE.MeshBasicMaterial({ color: 0x4ae66a });
  const psuLed = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), psuLedMat);
  psuLed.position.set(0.42, 0.06, 0.32);
  psuGrp.add(psuLed);
  registerComponent('psu', psuGrp, 1.0);

  // --- Station Internal Dupont Jumper Wires + Signal Pulse Registration ---
  const createSignalPulse = (curve, signalType, colorHex, reverse = false, speed = 0.55) => {
    const pMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.0,
    });
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), pMat);
    station.add(bead);
    signalPulses.push({ mesh: bead, mat: pMat, curve, signalType, t: Math.random(), speed, reverse });
  };

  const addStationWire = (points, colorHex, r = 0.0085, tags = [], signalType = null, signalColor = null, reverse = false) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.0,
      roughness: 0.56,
    });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, r, 6, false), mat);
    mesh.castShadow = true;
    station.add(mesh);
    wireRegistry.push({ mat, baseColor: colorHex, tags, signalType });
    if (signalType && signalColor) {
      createSignalPulse(curve, signalType, signalColor, reverse, 0.58);
      createSignalPulse(curve, signalType, signalColor, reverse, 0.58);
      signalPulses[signalPulses.length - 1].t = (signalPulses[signalPulses.length - 2].t + 0.5) % 1;
    }
  };

  // ESP32 -> 3 LEDs via Breadboard (Control signals: warm amber)
  addStationWire([new THREE.Vector3(-0.48, 1.24, 0.38), new THREE.Vector3(-0.22, 1.33, 0.40), new THREE.Vector3(0.00, 1.20, 0.28)], 0x3ab556, 0.0085, ['esp32', 'led_green', 'breadboard', 'pin_gpio25'], 'led_green', 0x52f27f);
  addStationWire([new THREE.Vector3(-0.44, 1.24, 0.38), new THREE.Vector3(-0.08, 1.36, 0.44), new THREE.Vector3(0.18, 1.20, 0.28)], 0xe3b82d, 0.0085, ['esp32', 'led_yellow', 'breadboard', 'pin_gpio26'], 'led_yellow', 0xf5d24e);
  addStationWire([new THREE.Vector3(-0.40, 1.24, 0.38), new THREE.Vector3(0.06, 1.39, 0.48), new THREE.Vector3(0.36, 1.20, 0.28)], 0xc93b32, 0.0085, ['esp32', 'led_red', 'breadboard', 'pin_gpio27'], 'led_red', 0xff5a50);

  // ESP32 / Breadboard -> 16×2 LCD I2C Backpack (GND, VCC, SDA GPIO21, SCL GPIO22)
  addStationWire([new THREE.Vector3(-0.74, 1.20, 0.50), new THREE.Vector3(-0.96, 1.38, 0.10), new THREE.Vector3(-0.84, 1.56, -0.49)], 0x1c2023, 0.0085, ['lcd', 'breadboard', 'psu', 'pin_gnd']);
  addStationWire([new THREE.Vector3(-0.70, 1.20, 0.50), new THREE.Vector3(-0.92, 1.40, 0.06), new THREE.Vector3(-0.84, 1.50, -0.49)], 0xc93b2e, 0.0085, ['lcd', 'breadboard', 'psu', 'pin_5v']);
  addStationWire([new THREE.Vector3(-0.62, 1.24, 0.16), new THREE.Vector3(-0.88, 1.39, -0.10), new THREE.Vector3(-0.84, 1.45, -0.49)], 0xe0822a, 0.0085, ['esp32', 'lcd', 'pin_gpio21'], 'i2c', 0xb28cf5);
  addStationWire([new THREE.Vector3(-0.56, 1.24, 0.16), new THREE.Vector3(-0.84, 1.36, -0.16), new THREE.Vector3(-0.84, 1.39, -0.49)], 0x357ec2, 0.0085, ['esp32', 'lcd', 'pin_gpio22'], 'i2c', 0xb28cf5);

  // ESP32 -> Relay IN1 (GPIO23 purple control signal)
  addStationWire([new THREE.Vector3(-0.40, 1.24, 0.16), new THREE.Vector3(-0.05, 1.32, -0.10), new THREE.Vector3(0.22, 1.18, -0.30)], 0x8b4cb8, 0.009, ['esp32', 'relay', 'pin_gpio23'], 'relay_ctrl', 0xf5b836);

  // DHT11 DATA -> ESP32 (GPIO4 green; signal flows FROM DHT11 TO ESP32!)
  addStationWire([new THREE.Vector3(-0.44, 1.24, 0.16), new THREE.Vector3(0.28, 1.35, 0.05), new THREE.Vector3(0.84, 1.36, -0.25)], 0x459452, 0.009, ['esp32', 'dht11', 'pin_gpio4'], 'sensor_dht', 0x38c9e8, true);

  // PSU +5V (red) & GND (black) -> Breadboard power rail & Relay VCC
  addStationWire([new THREE.Vector3(0.32, 0.62, 0.32), new THREE.Vector3(0.55, 0.96, 0.46), new THREE.Vector3(0.46, 1.20, 0.50)], 0xc93b2e, 0.012, ['psu', 'breadboard', 'pin_5v']);
  addStationWire([new THREE.Vector3(0.24, 0.62, 0.32), new THREE.Vector3(0.42, 0.92, 0.49), new THREE.Vector3(0.38, 1.20, 0.52)], 0x1c2023, 0.012, ['psu', 'breadboard', 'pin_gnd']);
  addStationWire([new THREE.Vector3(0.36, 0.62, 0.32), new THREE.Vector3(0.68, 1.05, -0.15), new THREE.Vector3(0.44, 1.18, -0.30)], 0xc93b2e, 0.012, ['psu', 'relay', 'pin_5v']);

  // =========================================================================
  // 10. DUAL-DEPTH CAPACITIVE SOIL MOISTURE SENSORS (Inside Maize Cutaway)
  // =========================================================================
  const sensorMat = new THREE.MeshStandardMaterial({
    map: sensorTex,
    roughness: 0.42,
    metalness: 0.25,
  });

  function createSoilSensor(pos, labelText, compId) {
    const sGroup = new THREE.Group();
    sGroup.position.set(pos.x, LAYOUT.TOP_Y, pos.z);
    group.add(sGroup);

    const topY = 0.36;
    const totalLen = topY - pos.tipY;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.20, totalLen, 0.028), sensorMat);
    blade.position.y = pos.tipY + totalLen * 0.5;
    blade.castShadow = true;
    sGroup.add(blade);

    const jst = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.05), enclosureMat);
    jst.position.set(0, topY + 0.02, 0.015);
    sGroup.add(jst);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.06), darkMetalMat);
    cap.position.set(0, 0.16, 0);
    sGroup.add(cap);

    const tc = document.createElement('canvas');
    tc.width = 220;
    tc.height = 48;
    const tctx = tc.getContext('2d');
    tctx.fillStyle = '#202624';
    tctx.fillRect(0, 0, 220, 48);
    tctx.strokeStyle = 'rgba(220,210,190,0.45)';
    tctx.lineWidth = 2;
    tctx.strokeRect(2, 2, 216, 44);
    tctx.fillStyle = '#ece7dc';
    tctx.font = 'bold 20px sans-serif';
    tctx.textAlign = 'center';
    tctx.textBaseline = 'middle';
    tctx.fillText(labelText, 110, 24);
    const lTex = new THREE.CanvasTexture(tc);
    lTex.colorSpace = THREE.SRGBColorSpace;
    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.095),
      new THREE.MeshBasicMaterial({ map: lTex })
    );
    lbl.position.set(0, topY + 0.14, 0.018);
    sGroup.add(lbl);

    registerComponent(compId, sGroup, 0.85);
  }
  createSoilSensor(LAYOUT.SENSOR_SHALLOW_POS, 'S1 · 15 cm Topsoil', 'moisture_shallow');
  createSoilSensor(LAYOUT.SENSOR_DEEP_POS, 'S2 · 45 cm Roots', 'moisture_deep');

  // =========================================================================
  // 11. WATER RESERVOIR TANK & CENTRIFUGAL ELECTRIC WATER PUMP (Left flank)
  // =========================================================================
  const tankGroup = new THREE.Group();
  tankGroup.position.set(LAYOUT.TANK_X, 0.02, LAYOUT.TANK_Z);
  group.add(tankGroup);

  const tankBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, 1.55, 1.38),
    new THREE.MeshStandardMaterial({
      color: 0xd4dbe0,
      roughness: 0.45,
      metalness: 0.06,
      transparent: true,
      opacity: 0.56,
    })
  );
  tankBody.position.y = 0.80;
  tankBody.castShadow = true;
  tankGroup.add(tankBody);

  const tankWater = new THREE.Mesh(
    new THREE.BoxGeometry(1.28, 1.38, 1.28),
    new THREE.MeshStandardMaterial({
      color: 0x3a82a8,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.82,
    })
  );
  tankWater.position.y = 0.72;
  tankGroup.add(tankWater);

  [0.12, 0.62, 1.12, 1.55].forEach((ry) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.43, 0.04, 1.43), metalMat);
    frame.position.y = ry;
    tankGroup.add(frame);
  });
  const tankLid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.09, 14),
    new THREE.MeshStandardMaterial({ color: 0x264860, roughness: 0.5 })
  );
  tankLid.position.y = 1.62;
  tankGroup.add(tankLid);

  const outletValve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 10), brassMat);
  outletValve.rotation.x = Math.PI / 2;
  outletValve.position.set(0.32, 0.24, 0.76);
  tankGroup.add(outletValve);

  const pumpGroup = new THREE.Group();
  pumpGroup.position.set(LAYOUT.PUMP_X, 0.02, LAYOUT.PUMP_Z);
  group.add(pumpGroup);

  const pumpBlueMat = new THREE.MeshStandardMaterial({ color: 0x23527c, roughness: 0.38, metalness: 0.55 });
  const pumpBase = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.08, 0.40), darkMetalMat);
  pumpBase.position.y = 0.04;
  pumpBase.castShadow = true;
  pumpGroup.add(pumpBase);

  const motorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.44, 16), pumpBlueMat);
  motorBody.rotation.z = Math.PI / 2;
  motorBody.position.set(-0.08, 0.26, 0);
  motorBody.castShadow = true;
  pumpGroup.add(motorBody);

  for (let f = -3; f <= 3; f++) {
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.016, 16), pumpBlueMat);
    fin.rotation.z = Math.PI / 2;
    fin.position.set(-0.08 + f * 0.055, 0.26, 0);
    pumpGroup.add(fin);
  }

  const fanGroup = new THREE.Group();
  fanGroup.position.set(-0.32, 0.26, 0);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.26, 0.045), metalMat);
    blade.rotation.x = (b / 4) * Math.PI;
    fanGroup.add(blade);
  }
  pumpGroup.add(fanGroup);

  const jBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.15), darkMetalMat);
  jBox.position.set(-0.10, 0.47, 0);
  pumpGroup.add(jBox);

  const pumpLedMat = new THREE.MeshBasicMaterial({ color: 0x3b2c20 });
  const pumpLed = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), pumpLedMat);
  pumpLed.position.set(-0.04, 0.525, 0.05);
  pumpGroup.add(pumpLed);

  const volute = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.16, 16), pumpBlueMat);
  volute.rotation.z = Math.PI / 2;
  volute.position.set(0.22, 0.26, 0);
  volute.castShadow = true;
  pumpGroup.add(volute);
  registerComponent('pump', pumpGroup, 0.95);

  // =========================================================================
  // 12. IRRIGATION MANIFOLD, DRIP LATERALS & FIELD CABLES
  // =========================================================================
  const suctionPts = [
    new THREE.Vector3(LAYOUT.TANK_X + 0.32, 0.26, LAYOUT.TANK_Z + 0.78),
    new THREE.Vector3(LAYOUT.TANK_X + 0.32, 0.26, LAYOUT.PUMP_Z - 0.04),
    new THREE.Vector3(LAYOUT.PUMP_X + 0.22, 0.28, LAYOUT.PUMP_Z),
  ];
  const suctionMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(suctionPts), 16, 0.048, 10, false),
    pvcMat
  );
  suctionMesh.castShadow = true;
  group.add(suctionMesh);

  const mainPipeMat = new THREE.MeshStandardMaterial({
    color: 0x6f7e89,
    roughness: 0.28,
    metalness: 0.08,
    transparent: true,
    opacity: 0.56,
  });
  const mainHeaderPts = [
    new THREE.Vector3(LAYOUT.PUMP_X + 0.22, 0.45, LAYOUT.PUMP_Z),
    new THREE.Vector3(LAYOUT.PUMP_X + 0.22, 0.45, -1.82),
    new THREE.Vector3(-4.62, 0.18, -1.82),
    new THREE.Vector3(-2.3, 0.18, -1.82),
    new THREE.Vector3(0.0, 0.18, -1.82),
    new THREE.Vector3(2.3, 0.18, -1.82),
    new THREE.Vector3(4.62, 0.18, -1.82),
  ];
  const mainCurve = new THREE.CatmullRomCurve3(mainHeaderPts);
  const mainPipe = new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 48, 0.048, 10, false), mainPipeMat);
  mainPipe.castShadow = true;
  group.add(mainPipe);

  [-4.62, -0.05].forEach((vx) => {
    const valveBody = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.16, 10), brassMat);
    valveBody.rotation.z = Math.PI / 2;
    valveBody.position.set(vx, 0.18, -1.82);
    group.add(valveBody);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.025, 0.032),
      new THREE.MeshStandardMaterial({ color: 0xb33326, roughness: 0.4 })
    );
    handle.position.set(vx, 0.25, -1.82);
    group.add(handle);
  });

  const sightGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdff2fa,
    roughness: 0.1,
    metalness: 0.05,
    transparent: true,
    opacity: 0.34,
  });
  [-2.4, 2.4].forEach((sx) => {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 1.25, 10), sightGlassMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.set(sx, 0.18, -1.82);
    group.add(collar);
  });

  const flowPulseMat = new THREE.MeshBasicMaterial({
    color: 0x45b4ea,
    transparent: true,
    opacity: 0.0,
  });
  const dripFlowMat = new THREE.MeshStandardMaterial({
    color: 0x252b30,
    roughness: 0.45,
    metalness: 0.08,
    transparent: true,
    opacity: 0.9,
  });

  const flowBeads = [];
  const mainBeadGeo = new THREE.SphereGeometry(0.036, 8, 8);
  for (let i = 0; i < 30; i++) {
    const bead = new THREE.Mesh(mainBeadGeo, flowPulseMat);
    bead.scale.set(1.7, 0.88, 0.88);
    group.add(bead);
    flowBeads.push({ mesh: bead, t: i / 30, curve: mainCurve, speed: 0.36 });
  }

  const feederCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.62, 0.18, -1.82),
    new THREE.Vector3(-4.62, 0.10, 1.48),
  ]);
  const feeder = new THREE.Mesh(new THREE.TubeGeometry(feederCurve, 18, 0.034, 8, false), dripFlowMat);
  feeder.castShadow = true;
  group.add(feeder);

  const emitterPositions = [];
  LAYOUT.MAIZE_ROWS_Z.forEach((rz) => {
    const lCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.62, 0.10, rz + 0.18),
      new THREE.Vector3(LAYOUT.FIELD_X_MIN + 0.15, 0.09, rz + 0.18),
      new THREE.Vector3(0.0, 0.09, rz + 0.18),
      new THREE.Vector3(LAYOUT.FIELD_X_MAX - 0.15, 0.09, rz + 0.18),
    ]);
    const dripLine = new THREE.Mesh(new THREE.TubeGeometry(lCurve, 32, 0.025, 7, false), dripFlowMat);
    dripLine.castShadow = true;
    group.add(dripLine);

    for (let k = 0; k < 10; k++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), flowPulseMat);
      b.scale.set(1.4, 0.72, 0.72);
      group.add(b);
      flowBeads.push({ mesh: b, t: k / 10, curve: lCurve, speed: 0.38 });
    }

    LAYOUT.MAIZE_COLS_X.forEach((cx) => {
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.04, 8), darkMetalMat);
      emitter.position.set(cx + 0.10, 0.108, rz + 0.18);
      group.add(emitter);
      emitterPositions.push(new THREE.Vector3(cx + 0.10, 0.092, rz + 0.18));
    });
  });

  // Field cables linking IoT station on the right back into maize field sensors & water pump
  const addFieldCable = (points, colorHex, radius = 0.013, tags = [], signalType = null, signalColor = null, reverse = false) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.0,
      roughness: 0.62,
    });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, radius, 6, false), mat);
    mesh.castShadow = true;
    group.add(mesh);
    wireRegistry.push({ mat, baseColor: colorHex, tags, signalType });
    if (signalType && signalColor) {
      for (let k = 0; k < 3; k++) {
        const pMat = new THREE.MeshBasicMaterial({ color: signalColor, transparent: true, opacity: 0.0 });
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), pMat);
        group.add(bead);
        signalPulses.push({ mesh: bead, mat: pMat, curve, signalType, t: k / 3, speed: 0.28, reverse });
      }
    }
  };

  // Sensor cable bundle: S2 (45 cm) & S1 (15 cm) -> Station ESP32 (cyan sensor data pulses!)
  addFieldCable(
    [
      new THREE.Vector3(LAYOUT.STATION_X - 0.85, 0.92, LAYOUT.STATION_Z + 0.45),
      new THREE.Vector3(4.92, 0.16, 1.65),
      new THREE.Vector3(LAYOUT.SENSOR_DEEP_POS.x, 0.38, LAYOUT.SENSOR_DEEP_POS.z + 0.02),
    ],
    0xd4a428,
    0.011,
    ['esp32', 'moisture_deep', 'pin_gpio35', 'pin_3v3'],
    'sensor_soil',
    0x38c9e8,
    true
  );
  addFieldCable(
    [
      new THREE.Vector3(LAYOUT.STATION_X - 0.88, 0.92, LAYOUT.STATION_Z + 0.40),
      new THREE.Vector3(4.92, 0.16, 1.85),
      new THREE.Vector3(1.2, 0.08, 1.88),
      new THREE.Vector3(LAYOUT.SENSOR_SHALLOW_POS.x, 0.38, LAYOUT.SENSOR_SHALLOW_POS.z + 0.02),
    ],
    0xc93b2e,
    0.011,
    ['esp32', 'moisture_shallow', 'pin_gpio34', 'pin_3v3'],
    'sensor_soil',
    0x38c9e8,
    true
  );

  // Heavy-duty Relay -> Pump switched power cable (red-orange energized pulses when pump ON!)
  addFieldCable(
    [
      new THREE.Vector3(LAYOUT.STATION_X - 0.45, 1.05, LAYOUT.STATION_Z - 0.45),
      new THREE.Vector3(4.92, 0.14, -2.25),
      new THREE.Vector3(0.0, 0.12, -2.30),
      new THREE.Vector3(-4.95, 0.12, -2.20),
      new THREE.Vector3(LAYOUT.PUMP_X - 0.10, 0.48, LAYOUT.PUMP_Z - 0.02),
    ],
    0x1b1e21,
    0.017,
    ['relay', 'pump', 'psu'],
    'pump_power',
    0xf26438,
    false
  );

  // Floating 3D engineering callout labels (shown cleanly in Circuit View!)
  const labelGroup = new THREE.Group();
  station.add(labelGroup);
  function addCallout(text, x, y, z, accent = '#7dd4f5', parent = labelGroup) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 56;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(14, 18, 20, 0.84)';
    ctx.fillRect(2, 2, 252, 52);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 52);
    ctx.fillStyle = '#f4f0e6';
    ctx.font = 'bold 21px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 29);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(0.62, 0.135, 1);
    sp.position.set(x, y, z);
    sp.renderOrder = 25;
    parent.add(sp);
  }
  addCallout('ESP32 DevKit V1', -0.64, 1.48, 0.28, '#38c9e8');
  addCallout('16×2 I2C LCD', -0.46, 1.88, -0.42, '#b28cf5');
  addCallout('Relay Module', 0.32, 1.44, -0.42, '#f5b836');
  addCallout('DHT11 Sensor', 0.88, 1.86, -0.25, '#52e07c');
  addCallout('LEDs · G / Y / R', 0.20, 1.44, 0.22, '#f2d04e');
  addCallout('Breadboard 830', -0.18, 1.06, 0.72, '#d8d2c4');
  addCallout('5V DC / 2A PSU', 0.0, 0.80, 0.48, '#e86852');
  labelGroup.visible = false;

  // Subtle selection highlight ring that tracks clicked component
  const selRing = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.23, 32),
    new THREE.MeshBasicMaterial({
      color: 0xe6b85c,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthTest: false,
    })
  );
  selRing.renderOrder = 30;
  scene.add(selRing);

  // --- Live 16×2 Blue Backlit Character LCD Drawing ---
  let lastLcdUpdate = -1;
  function pad16(str) {
    return str.slice(0, 16).padEnd(16, ' ');
  }

  function drawLCD(simState, time) {
    // Classic backlit HD44780 cobalt-blue LCD background
    const bgGrad = lcdCtx.createLinearGradient(0, 0, 0, 160);
    bgGrad.addColorStop(0.0, '#105cc9');
    bgGrad.addColorStop(0.5, '#0b4dad');
    bgGrad.addColorStop(1.0, '#083b8c');
    lcdCtx.fillStyle = bgGrad;
    lcdCtx.fillRect(0, 0, 512, 160);

    // Subtle 16×2 character cell matrix grid
    const padX = 16;
    const padY = 20;
    const cellW = (512 - padX * 2) / 16; // 30 px
    const cellH = (160 - padY * 2) / 2;  // 60 px

    let line1 = '';
    let line2 = '';

    const moistPct = Math.round(simState.moisture);
    const tempC = Math.round(simState.temperature);
    const humPct = Math.round(simState.humidity);
    const pumpStr = simState.irrigationOn ? 'ON ' : 'OFF';
    const irrStr = simState.irrigationOn ? 'ON ' : simState.rainfallOn ? 'RN ' : 'OFF';

    const statusWord = simState.sensorFault
      ? 'FAULT'
      : simState.irrigationOn
      ? 'IRRIGATE'
      : simState.moisture <= simState.thresholdDry || (simState.demoActive && simState.demoStage === 6)
      ? 'CRITICAL'
      : simState.moisture < simState.thresholdWarn
      ? 'WARNING'
      : simState.stage === 5 || (simState.demoActive && simState.demoStage === 12)
      ? 'RECOVERY'
      : 'NORMAL';

    const lockStatusPage = simState.demoActive && (simState.demoStage === 5 || simState.demoStage === 6 || simState.demoStage === 12);

    if (simState.sensorFault) {
      line1 = pad16('! SENSOR FAULT !');
      line2 = pad16('ADC:4095 RLY:OFF');
    } else if (lockStatusPage || Math.floor(time / 4.2) % 2 === 0) {
      // Exact synchronized RootSense 16×2 LCD status readout
      line1 = pad16(`SOIL:${String(moistPct).padStart(2, ' ')}% TEMP:${tempC}C`);
      line2 = pad16(`STATUS: ${statusWord}`);
    } else {
      // Secondary page cycling to show Humidity, Raw ADC, Pump & Relay states
      line1 = pad16(`HUM:${String(humPct).padStart(2, ' ')}% ADC:${simState.rawAdc}`);
      line2 = pad16(`PUMP:${pumpStr} RLY:${simState.relayClosed ? 'ON ' : 'OFF'}`);
    }

    const lines = [line1, line2];
    lcdCtx.textAlign = 'center';
    lcdCtx.textBaseline = 'middle';
    lcdCtx.font = 'bold 34px "Courier New", monospace';

    for (let r = 0; r < 2; r++) {
      const cy = padY + r * cellH;
      for (let c = 0; c < 16; c++) {
        const cx = padX + c * cellW;
        // Faint translucent darker cell recess (authentic LCD character matrix feel)
        lcdCtx.fillStyle = 'rgba(4, 24, 64, 0.24)';
        lcdCtx.fillRect(cx + 2, cy + 5, cellW - 4, cellH - 10);

        // Crisp glowing light-ice-blue dot-matrix character glyph
        const ch = lines[r][c];
        if (ch && ch !== ' ') {
          lcdCtx.fillStyle = 'rgba(220, 244, 255, 0.96)';
          lcdCtx.fillText(ch, cx + cellW * 0.5, cy + cellH * 0.52);
        }
      }
    }

    lcdTex.needsUpdate = true;
  }
  const tmpWorld = new THREE.Vector3();

  function update(time, dt, simState, camera) {
    const safeDt = Math.min(dt, 0.05);

    // 1. ESP32 processing / telemetry illumination (brightens on sensor sample & evaluation!)
    const procGlow = THREE.MathUtils.clamp(simState.espProcessing, 0, 1);
    const txOn = procGlow > 0.25 || Math.sin(time * 5.8) > 0.55;
    espTxMat.color.setHex(txOn ? 0x56c8ff : 0x16314c);
    espProcMat.opacity = procGlow * 0.9;

    // 2. Physical 3-LED array illumination (Green, Yellow, Red blinking)
    const setLED = (led, on, brightness = 2.4) => {
      led.lensMat.color.copy(on ? led.onColor : led.offColor);
      led.lensMat.emissiveIntensity = on ? brightness : 0.0;
      led.glowSprite.material.opacity = on ? 0.78 : 0.0;
    };
    setLED(greenLED, simState.ledGreen, 2.3);
    setLED(yellowLED, simState.ledYellow, 2.5);

    // Crisp blinking red alert during critical moisture or sensor fault
    const redBlinkHz = simState.sensorFault ? 14.0 : 7.0;
    const redOn = simState.ledRed && (!simState.ledRedBlink || Math.sin(time * redBlinkHz) > -0.05);
    setLED(redLED, redOn, 3.0);

    // Move & tint real breadboard LED bounce light to whichever physical LED is illuminated
    if (redOn) {
      activeLedLight.color.setHex(0xf0382e);
      activeLedLight.position.set(0.54, 0.24, -0.07);
      activeLedLight.intensity = 1.65;
    } else if (simState.ledYellow) {
      activeLedLight.color.setHex(0xf5c838);
      activeLedLight.position.set(0.36, 0.24, -0.07);
      activeLedLight.intensity = 1.35;
    } else if (simState.ledGreen) {
      activeLedLight.color.setHex(0x2ce65f);
      activeLedLight.position.set(0.18, 0.24, -0.07);
      activeLedLight.intensity = 1.25;
    } else {
      activeLedLight.intensity = 0.0;
    }

    // 3. Relay & Pump LEDs + PHYSICAL animated relay switch armature (NO contact!)
    relayLedMat.color.setHex(simState.relayClosed ? 0x4ee068 : 0x3b2622);
    pumpLedMat.color.setHex(simState.irrigationOn ? 0x4ee068 : simState.sensorFault ? 0xe04836 : 0x3b2c20);
    psuLedMat.color.setHex(simState.sensorFault ? 0xf5b83d : 0x4ae66a);
    const targetArmAngle = simState.relayClosed ? -0.02 : 0.42; // Swings open when OFF, closes flat onto NO post when ON!
    relayArmPivot.rotation.z = THREE.MathUtils.lerp(relayArmPivot.rotation.z, targetArmAngle, 0.18);

    // 3b. Floating component callouts in Circuit View
    labelGroup.visible = simState.circuitView;

    // 3c. Highlight wires connected to selected component/pin + auto-highlight relay wire when switching!
    const activeKey = simState.selectedPin || simState.selectedComponent;
    const relayWireHot = simState.relayClosed || (simState.demoActive && simState.demoStage === 7);
    for (let i = 0; i < wireRegistry.length; i++) {
      const wr = wireRegistry[i];
      const hit = activeKey && wr.tags.includes(activeKey);
      const isRelayWire = wr.signalType === 'relay_ctrl' && relayWireHot;
      const isPumpPower = wr.signalType === 'pump_power' && simState.relayClosed && simState.irrigationOn;
      const targetGlow = isRelayWire || isPumpPower
        ? 1.15
        : hit
        ? 0.95
        : activeKey
        ? 0.0
        : simState.circuitView
        ? 0.18
        : 0.0;
      wr.mat.emissiveIntensity = THREE.MathUtils.lerp(wr.mat.emissiveIntensity, targetGlow, 0.14);
    }

    // 3d. Typed electrical signal pulse animation along actual 3D wire paths
    const baseVis = simState.circuitView ? 0.95 : 0.35;
    for (let i = 0; i < signalPulses.length; i++) {
      const sp = signalPulses[i];
      let active = false;
      if (sp.signalType === 'sensor_soil') active = !simState.sensorFault;
      else if (sp.signalType === 'sensor_dht') active = true;
      else if (sp.signalType === 'i2c') active = true;
      else if (sp.signalType === 'led_green') active = simState.ledGreen;
      else if (sp.signalType === 'led_yellow') active = simState.ledYellow;
      else if (sp.signalType === 'led_red') active = redOn;
      else if (sp.signalType === 'relay_ctrl') active = simState.relayClosed;
      else if (sp.signalType === 'pump_power') active = simState.relayClosed && simState.irrigationOn;

      sp.mat.opacity = THREE.MathUtils.lerp(sp.mat.opacity, active ? baseVis : 0.0, 0.15);
      if (sp.mat.opacity > 0.02) {
        sp.t = (sp.t + sp.speed * safeDt) % 1.0;
        const u = sp.reverse ? 1.0 - sp.t : sp.t;
        sp.mesh.position.copy(sp.curve.getPoint(u));
      }
    }

    // 4. 16×2 I2C LCD live display refresh
    if (time - lastLcdUpdate >= 0.22) {
      lastLcdUpdate = time;
      drawLCD(simState, time);
    }

    // 5. Reservoir tank level & pump fan rotation / vibration
    const lvl = THREE.MathUtils.clamp(simState.tankLevel, 0.2, 0.95);
    tankWater.scale.y = lvl;
    tankWater.position.y = 0.06 + (1.38 * lvl) * 0.5;

    if (simState.pipeFlow > 0.03) {
      fanGroup.rotation.x += safeDt * 22.0 * simState.pipeFlow;
      const vib = simState.pipeFlow * 0.0045;
      pumpGroup.position.set(
        LAYOUT.PUMP_X + Math.sin(time * 72) * vib,
        0.02 + Math.cos(time * 88) * vib * 0.5,
        LAYOUT.PUMP_Z
      );
    } else {
      pumpGroup.position.set(LAYOUT.PUMP_X, 0.02, LAYOUT.PUMP_Z);
    }

    // 6. Flowing water pulses racing through translucent manifold & drip lines
    dripFlowMat.opacity = THREE.MathUtils.lerp(0.94, 0.54, simState.pipeFlow);
    flowPulseMat.opacity = simState.pipeFlow * 0.94;
    if (simState.pipeFlow > 0.01) {
      for (let i = 0; i < flowBeads.length; i++) {
        const fb = flowBeads[i];
        fb.t = (fb.t + fb.speed * safeDt * simState.pipeFlow) % 1.0;
        const pos = fb.curve.getPoint(fb.t);
        fb.mesh.position.copy(pos);
      }
    }

    // 7. Track selected hardware component OR individual ESP32 pin with subtle glowing ring
    if (simState.selectedPin && pinCenters[simState.selectedPin]) {
      const pEntry = pinCenters[simState.selectedPin];
      pEntry.obj.getWorldPosition(tmpWorld);
      selRing.position.copy(tmpWorld);
      if (camera) selRing.quaternion.copy(camera.quaternion);
      selRing.scale.set(0.32, 0.32, 1);
      selRing.material.opacity = 0.88;
    } else if (simState.selectedComponent && componentCenters[simState.selectedComponent]) {
      const entry = componentCenters[simState.selectedComponent];
      entry.obj.getWorldPosition(tmpWorld);
      selRing.position.copy(tmpWorld);
      if (camera) selRing.quaternion.copy(camera.quaternion);
      const pulse = entry.radius * (0.48 + 0.04 * Math.sin(time * 4.5));
      selRing.scale.set(pulse * 2.2, pulse * 2.2, 1);
      selRing.material.opacity = 0.72;
    } else {
      selRing.material.opacity = 0.0;
    }
  }

  function getComponentWorldFocus(id) {
    const entry = componentCenters[id];
    if (!entry) return null;
    const target = new THREE.Vector3();
    entry.obj.getWorldPosition(target);
    // Offset cleanly along station front-right sightline
    const offset =
      id === 'pump'
        ? new THREE.Vector3(0.4, 0.9, 2.3)
        : id === 'moisture_shallow' || id === 'moisture_deep'
        ? new THREE.Vector3(0.0, 0.25, 2.6)
        : new THREE.Vector3(-0.75, 0.95, 2.15);
    return { target, pos: target.clone().add(offset) };
  }

  return { group, emitterPositions, interactiveTargets, getComponentWorldFocus, update };
}
