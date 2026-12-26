import * as THREE from 'three';
import { LAYOUT } from './constants.js';

/**
 * Generates a soft radial Gaussian alpha sprite texture so water seepage and
 * root capillary uptake look organic and translucent — NEVER hard floating dots.
 */
function createSoftWaterTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(195, 232, 248, 0.92)');
  g.addColorStop(0.32, 'rgba(105, 184, 218, 0.52)');
  g.addColorStop(0.7, 'rgba(54, 128, 168, 0.14)');
  g.addColorStop(1.0, 'rgba(30, 88, 128, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Physically restrained water simulation systems for the Maize Digital Twin:
 * 1. Fine wind-slanted rainfall filaments
 * 2. Clear glassy irrigation drip droplets + subtle expanding wet soil splash rings
 * 3. Soft translucent moisture seepage wisps infiltrating downward into root-zone bulbs
 * 4. Subtle capillary hydration sheen gliding up real maize roots (no floating blue dots!)
 */
export function buildParticleSystems(scene, emitterPositions, rootAbsorptionCurves) {
  const group = new THREE.Group();
  scene.add(group);

  const softWaterTex = createSoftWaterTexture();

  // --- 1. Fine Rainfall Filaments ---
  const rainCount = 860;
  const rainPos = new Float32Array(rainCount * 2 * 3);
  const rainSeeds = [];
  for (let i = 0; i < rainCount; i++) {
    const x = (Math.random() - 0.5) * 20;
    const y = Math.random() * 11;
    const z = (Math.random() - 0.5) * 14;
    const speed = 11.8 + Math.random() * 4.6;
    const len = 0.44 + Math.random() * 0.24;
    rainSeeds.push({ x, y, z, speed, len });

    const idx = i * 6;
    rainPos[idx] = x;
    rainPos[idx + 1] = y;
    rainPos[idx + 2] = z;
    rainPos[idx + 3] = x - 0.08;
    rainPos[idx + 4] = y - len;
    rainPos[idx + 5] = z;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xd6e4ee,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  group.add(rainLines);

  // --- 2. Clear Glassy Drip Droplets & Damp Furrow Splash Rings ---
  const dripsPerEmitter = 2;
  const dripCount = emitterPositions.length * dripsPerEmitter;
  const dripGeo = new THREE.SphereGeometry(0.015, 8, 8);
  const dripMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8effa,
    roughness: 0.08,
    metalness: 0.0,
    transparent: true,
    opacity: 0.0,
  });
  const dripMesh = new THREE.InstancedMesh(dripGeo, dripMat, dripCount);
  const dripState = [];
  const dummy = new THREE.Object3D();

  emitterPositions.forEach((em) => {
    for (let k = 0; k < dripsPerEmitter; k++) {
      dripState.push({
        baseX: em.x + (Math.random() - 0.5) * 0.02,
        baseY: em.y,
        baseZ: em.z + (Math.random() - 0.5) * 0.02,
        progress: Math.random(),
        speed: 1.45 + Math.random() * 0.45,
        spreadX: (Math.random() - 0.5) * 0.05,
        spreadZ: (Math.random() - 0.5) * 0.05,
      });
    }
  });
  group.add(dripMesh);

  // Subtle expanding wet soil rings right beneath each emitter
  const ringGeo = new THREE.RingGeometry(0.03, 0.05, 18);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x3b7896,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const splashMesh = new THREE.InstancedMesh(ringGeo, ringMat, emitterPositions.length);
  const splashPhases = emitterPositions.map(() => Math.random());
  group.add(splashMesh);

  // --- 3. Soft Translucent Underground Moisture Seepage Wisps ---
  const percCount = 190;
  const percPos = new Float32Array(percCount * 3);
  const percSeeds = [];
  for (let i = 0; i < percCount; i++) {
    const colX = LAYOUT.MAIZE_COLS_X[i % LAYOUT.MAIZE_COLS_X.length];
    const spreadX = (Math.random() - 0.5) * 0.95;
    const x = THREE.MathUtils.clamp(colX + spreadX * 0.35, LAYOUT.FIELD_X_MIN + 0.2, LAYOUT.FIELD_X_MAX - 0.2);
    const z = THREE.MathUtils.lerp(0.55, LAYOUT.FRONT_Z - 0.08, Math.random());
    const t = Math.random();
    percSeeds.push({ baseX: x, z, t, speed: 0.12 + Math.random() * 0.10, fanX: spreadX * 0.42 });
    percPos[i * 3] = x;
    percPos[i * 3 + 1] = -t * 2.0;
    percPos[i * 3 + 2] = z;
  }
  const percGeo = new THREE.BufferGeometry();
  percGeo.setAttribute('position', new THREE.BufferAttribute(percPos, 3));
  const percMat = new THREE.PointsMaterial({
    map: softWaterTex,
    color: 0x62aac9,
    size: 0.22,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const percPoints = new THREE.Points(percGeo, percMat);
  percPoints.renderOrder = 11;
  group.add(percPoints);

  // --- 4. Delicate Capillary Root Absorption Sheen (hugs exact root curves) ---
  const absorbCount = Math.min(180, Math.max(80, rootAbsorptionCurves.length * 3));
  const absorbPos = new Float32Array(absorbCount * 3);
  const absorbSeeds = [];
  for (let i = 0; i < absorbCount; i++) {
    const curve = rootAbsorptionCurves[i % rootAbsorptionCurves.length];
    absorbSeeds.push({ curve, u: Math.random(), speed: 0.18 + Math.random() * 0.16 });
    const pt = curve.getPoint(1 - Math.random());
    absorbPos[i * 3] = pt.x;
    absorbPos[i * 3 + 1] = pt.y;
    absorbPos[i * 3 + 2] = pt.z;
  }
  const absorbGeo = new THREE.BufferGeometry();
  absorbGeo.setAttribute('position', new THREE.BufferAttribute(absorbPos, 3));
  const absorbMat = new THREE.PointsMaterial({
    map: softWaterTex,
    color: 0x8ad1ea,
    size: 0.115,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const absorbPoints = new THREE.Points(absorbGeo, absorbMat);
  absorbPoints.renderOrder = 12;
  group.add(absorbPoints);

  function update(dt, simState) {
    const safeDt = Math.min(dt, 0.05);

    // 1. Rainfall filaments
    const targetRainOp = simState.rainfallOn ? 0.50 : 0.0;
    rainMat.opacity = THREE.MathUtils.lerp(rainMat.opacity, targetRainOp, 0.08);
    if (rainMat.opacity > 0.01) {
      const arr = rainGeo.attributes.position.array;
      for (let i = 0; i < rainCount; i++) {
        const rs = rainSeeds[i];
        rs.y -= rs.speed * safeDt;
        rs.x -= 1.2 * safeDt;
        if (rs.y < -0.1) {
          rs.y = 9.5 + Math.random() * 2.5;
          rs.x = (Math.random() - 0.5) * 20;
        }
        const idx = i * 6;
        arr[idx] = rs.x;
        arr[idx + 1] = rs.y;
        arr[idx + 2] = rs.z;
        arr[idx + 3] = rs.x - 0.09;
        arr[idx + 4] = rs.y - rs.len;
        arr[idx + 5] = rs.z;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // 2. Glassy drip droplets & subtle damp splash rings
    dripMat.opacity = THREE.MathUtils.lerp(dripMat.opacity, simState.pipeFlow * 0.78, 0.12);
    ringMat.opacity = THREE.MathUtils.lerp(ringMat.opacity, simState.pipeFlow * 0.28, 0.12);
    if (dripMat.opacity > 0.02) {
      for (let i = 0; i < dripState.length; i++) {
        const ds = dripState[i];
        ds.progress = (ds.progress + ds.speed * safeDt * Math.max(0.25, simState.pipeFlow)) % 1.0;
        const p = ds.progress;
        dummy.position.set(ds.baseX + ds.spreadX * p, ds.baseY - p * p * 0.14, ds.baseZ + ds.spreadZ * p);
        dummy.scale.set(0.75, 1.35, 0.75);
        dummy.updateMatrix();
        dripMesh.setMatrixAt(i, dummy.matrix);
      }
      dripMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < emitterPositions.length; i++) {
        splashPhases[i] = (splashPhases[i] + safeDt * 1.15 * Math.max(0.25, simState.pipeFlow)) % 1.0;
        const rScale = 0.6 + splashPhases[i] * 2.2;
        const em = emitterPositions[i];
        dummy.position.set(em.x, em.y - 0.01, em.z);
        dummy.scale.set(rScale, 1, rScale);
        dummy.updateMatrix();
        splashMesh.setMatrixAt(i, dummy.matrix);
      }
      splashMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Soft translucent seepage wisps infiltrating downward into wet soil plumes
    const percActive = simState.irrigationOn ? 1.0 : simState.rainfallOn ? 0.85 : simState.stage === 5 ? 0.30 : 0.0;
    const percBoost = simState.undergroundView ? 0.42 : 0.16;
    percMat.opacity = THREE.MathUtils.lerp(percMat.opacity, percActive * percBoost, 0.07);
    if (percMat.opacity > 0.01) {
      const pArr = percGeo.attributes.position.array;
      const maxDepth = 0.38 + simState.wetFront * 1.98;
      for (let i = 0; i < percCount; i++) {
        const ps = percSeeds[i];
        ps.t = (ps.t + ps.speed * safeDt * (simState.irrigationOn || simState.rainfallOn ? 1.1 : 0.45)) % 1.0;
        pArr[i * 3] = ps.baseX + ps.fanX * ps.t;
        pArr[i * 3 + 1] = -0.06 - ps.t * maxDepth;
        pArr[i * 3 + 2] = ps.z;
      }
      percGeo.attributes.position.needsUpdate = true;
    }

    // 4. Subtle root capillary hydration beads hugging exact maize root curves
    const absorbBoost = simState.undergroundView ? 0.56 : 0.22;
    const targetAbsorbOp = THREE.MathUtils.clamp(simState.absorptionRate * absorbBoost, 0, 0.58);
    absorbMat.opacity = THREE.MathUtils.lerp(absorbMat.opacity, targetAbsorbOp, 0.07);
    if (absorbMat.opacity > 0.01) {
      const aArr = absorbGeo.attributes.position.array;
      for (let i = 0; i < absorbCount; i++) {
        const ab = absorbSeeds[i];
        ab.u = (ab.u + ab.speed * (0.4 + simState.absorptionRate * 1.05) * safeDt) % 1.0;
        const pt = ab.curve.getPoint(1.0 - ab.u);
        aArr[i * 3] = pt.x;
        aArr[i * 3 + 1] = pt.y;
        aArr[i * 3 + 2] = pt.z;
      }
      absorbGeo.attributes.position.needsUpdate = true;
    }
  }

  return { group, update };
}
