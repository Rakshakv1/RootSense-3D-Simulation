import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { SimulationState, EXPLAIN_STEPS } from './simulation/state.js';
import { buildEnvironment } from './scene/environment.js';
import { buildSoilBlock } from './scene/soilBlock.js';
import { buildCropsAndRoots } from './scene/crops.js';
import { buildIoTHardware } from './scene/iotHardware.js';
import { buildParticleSystems } from './scene/particles.js';
import { buildHUD } from './ui/hud.js';

const canvas = document.getElementById('scene-canvas');
const hudRoot = document.getElementById('hud-root');

// --- Renderer (adaptive performance for Windows laptops & smartphones) ---
const isMobile = window.innerWidth <= 780 || ('ontouchstart' in window && window.innerWidth < 1024);
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isMobile,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Graceful WebGL context-loss guard for mobile browsers switching tabs/apps
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
});

// --- Scene & Camera ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 220);

const CAMERA_PRESETS = {
  default: {
    pos: new THREE.Vector3(8.2, 4.5, 12.6),
    target: new THREE.Vector3(0.55, 0.25, -0.05),
  },
  hardware: {
    pos: new THREE.Vector3(5.65, 2.38, 3.05),
    target: new THREE.Vector3(6.48, 1.15, 0.28),
  },
  top: {
    pos: new THREE.Vector3(0.5, 15.2, 2.4),
    target: new THREE.Vector3(0.5, 0.0, -0.1),
  },
  side: {
    pos: new THREE.Vector3(13.8, 2.4, 1.6),
    target: new THREE.Vector3(0.4, 0.1, -0.1),
  },
  underground: {
    pos: new THREE.Vector3(0.0, -0.65, 8.8),
    target: new THREE.Vector3(0.0, -1.05, 0.55),
  },
};

camera.position.copy(CAMERA_PRESETS.default.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(CAMERA_PRESETS.default.target);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.minDistance = 0.85; // Lets users zoom right into individual LEDs, 16x2 LCD & ESP32!
controls.maxDistance = 32;
controls.maxPolarAngle = Math.PI * 0.58;
controls.update();

let camTween = null;
function moveCameraTo(presetName) {
  const preset = CAMERA_PRESETS[presetName];
  if (!preset) return;
  camTween = { goalPos: preset.pos.clone(), goalTarget: preset.target.clone() };
}
function tweenToPoint(pos, target) {
  camTween = { goalPos: pos.clone(), goalTarget: target.clone() };
}

controls.addEventListener('start', () => {
  camTween = null;
});

// --- Build Complete 3D World ---
const simState = new SimulationState();
const environment = buildEnvironment(scene);
environment.setupIBL(renderer);
if (isMobile && environment.sunLight) {
  environment.sunLight.shadow.mapSize.set(1024, 1024);
}
const soilBlock = buildSoilBlock(scene);
const crops = buildCropsAndRoots(scene);
const hardware = buildIoTHardware(scene);
const particles = buildParticleSystems(scene, hardware.emitterPositions, crops.rootAbsorptionCurves);

// --- Actions ---
const actions = {
  startDemo: () => simState.startDemo(),
  toggleDemoPause: () => simState.toggleDemoPause(),
  stopDemo: () => {
    simState.stopDemo();
    moveCameraTo('default');
  },
  start: () => {
    if (simState.demoActive && simState.demoPaused) simState.toggleDemoPause();
    else simState.start();
  },
  pause: () => {
    if (simState.demoActive && !simState.demoPaused) simState.toggleDemoPause();
    else simState.pause();
  },
  reset: () => {
    simState.reset();
    moveCameraTo('default');
  },
  setControlMode: (mode) => simState.setControlMode(mode),
  setThresholds: (vals) => simState.setThresholds(vals),
  toggleIrrigation: () => simState.setIrrigation(!simState.irrigationOn),
  setIrrigation: (on) => simState.setIrrigation(on),
  drySoil: () => simState.applyDrySoil(),
  normalMoisture: () => simState.applyNormalMoisture(),
  toggleHeatwave: () => simState.setHeatwave(!simState.heatwaveOn),
  toggleSensorFault: () => simState.setSensorFault(!simState.sensorFault),
  toggleRainfall: () => simState.setRainfall(!simState.rainfallOn),
  toggleUnderground: () => {
    const next = !simState.undergroundView;
    simState.setUndergroundView(next);
    if (next) moveCameraTo('underground');
  },
  toggleCircuitView: () => {
    const next = !simState.circuitView;
    simState.setCircuitView(next);
    if (next) moveCameraTo('hardware');
    else {
      simState.setExplainMode(false, simState.explainStep);
      moveCameraTo('default');
    }
  },
  toggleExplainMode: () => {
    if (simState.explainActive) {
      simState.setExplainMode(false, 0);
      return;
    }
    simState.setExplainMode(true, 0);
    const es = EXPLAIN_STEPS[0];
    const focus = hardware.getComponentWorldFocus(es.component);
    if (focus) tweenToPoint(focus.pos, focus.target);
  },
  closeExplainMode: () => {
    simState.setExplainMode(false, simState.explainStep);
  },
  stepExplain: (dir) => {
    const nextIdx = (simState.explainStep + dir + EXPLAIN_STEPS.length) % EXPLAIN_STEPS.length;
    simState.setExplainMode(true, nextIdx);
    const cid = simState.selectedComponent;
    if (cid) {
      const focus = hardware.getComponentWorldFocus(cid);
      if (focus) tweenToPoint(focus.pos, focus.target);
    }
  },
  selectComponent: (id) => {
    simState.selectComponent(id);
    // Smoothly zoom right into any clicked 3D hardware component!
    if (id) {
      const focus = hardware.getComponentWorldFocus(id);
      if (focus) tweenToPoint(focus.pos, focus.target);
    }
  },
  selectPin: (pinId) => simState.selectPin(pinId),
  focusComponent: (id) => {
    const focus = hardware.getComponentWorldFocus(id);
    if (focus) tweenToPoint(focus.pos, focus.target);
  },
  jumpToStage: (id) => {
    simState.jumpToStage(id);
  },
  setCamera: (presetName) => {
    if (presetName === 'underground') simState.setUndergroundView(true);
    else if (presetName === 'top') simState.setUndergroundView(false);
    moveCameraTo(presetName);
  },
  zoom: (delta) => {
    camTween = null;
    const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
    const len = dir.length();
    const nextLen = THREE.MathUtils.clamp(len + delta, controls.minDistance, controls.maxDistance);
    dir.normalize().multiplyScalar(nextLen);
    camera.position.copy(controls.target).add(dir);
    controls.update();
  },
};

const hud = buildHUD(hudRoot, simState, actions);
simState.onChange(() => hud.update(elapsed));

// Automatic camera choreography synchronized with the 12-stage Live Demonstration
simState.onDemoStageChange((stageDef) => {
  if (stageDef.cam === 'default') moveCameraTo('default');
  else if (stageDef.cam === 'underground') moveCameraTo('underground');
  else if (stageDef.cam === 'focus' && stageDef.select) {
    const focus = hardware.getComponentWorldFocus(stageDef.select);
    if (focus) tweenToPoint(focus.pos, focus.target);
    else moveCameraTo('hardware');
  }
});

// --- Raycasting for Clicking & Hovering Any 3D IoT Hardware Component ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

renderer.domElement.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(hardware.interactiveTargets, true);
  renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
});

renderer.domElement.addEventListener('pointerup', (e) => {
  // Ignore orbit drags
  if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 5) return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(hardware.interactiveTargets, true);
  if (hits.length > 0) {
    const hitObj = hits[0].object;
    if (hitObj.userData.pinId) actions.selectPin(hitObj.userData.pinId);
    else if (hitObj.userData.componentId) actions.selectComponent(hitObj.userData.componentId);
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === ' ') {
    e.preventDefault();
    simState.running ? actions.pause() : actions.start();
  } else if (k === 'i') actions.toggleIrrigation();
  else if (k === 'r') actions.toggleRainfall();
  else if (k === 'u') actions.toggleUnderground();
  else if (k === 'c' || k === 'h') actions.toggleCircuitView();
  else if (k === 'e') actions.toggleExplainMode();
  else if (k === 'f') actions.toggleSensorFault();
  else if (['1', '2', '3', '4', '5'].includes(k)) actions.jumpToStage(Number(k));
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.__ROOTSENSE__ = { simState, actions, moveCameraTo, camera, controls, scene };

// --- Render Loop ---
const clock = new THREE.Clock();
let elapsed = 0;
let hudTick = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  simState.update(dt);

  if (camTween) {
    camera.position.lerp(camTween.goalPos, Math.min(1, dt * 4.6));
    controls.target.lerp(camTween.goalTarget, Math.min(1, dt * 4.6));
    if (
      camera.position.distanceTo(camTween.goalPos) < 0.03 &&
      controls.target.distanceTo(camTween.goalTarget) < 0.03
    ) {
      camTween = null;
    }
  }
  controls.update();

  environment.update(elapsed, simState);
  soilBlock.update(elapsed, simState);
  crops.update(elapsed, simState);
  hardware.update(elapsed, dt, simState, camera);
  particles.update(dt, simState);

  hudTick += dt;
  if (hudTick >= 0.08) {
    hudTick = 0;
    hud.update(elapsed);
  }

  renderer.render(scene, camera);
}

animate();
