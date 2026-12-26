import * as THREE from 'three';
import { LAYOUT } from './constants.js';
import { createGrassGroundTextures, createWoodTexture } from '../textures/procedural.js';

/**
 * Builds the natural agricultural environment surrounding the cutaway plots:
 * - Physical-feel daylight sky gradient dome with warm sun disc & atmospheric haze
 * - Soft directional sunlight with high-res PCFSoftShadowMap + hemisphere sky/ground bounce
 * - Natural rolling meadow terrain with an excavated observation apron in front of the cutaway
 * - Instanced swaying grass blades
 * - Rustic split-rail fence and distant multi-tier broadleaf farm trees
 * - Dynamic overcast cloud dome darkening during rainfall simulation
 */
export function buildEnvironment(scene) {
  const group = new THREE.Group();
  scene.add(group);

  // Subtle horizon fog for realistic atmospheric depth
  const clearFogColor = new THREE.Color(0xcad9e4);
  const rainFogColor = new THREE.Color(0x88949e);
  scene.fog = new THREE.FogExp2(clearFogColor.getHex(), 0.0115);

  // --- Sky Dome Shader (Rayleigh/Mie inspired warm afternoon sky) ---
  const skyGeo = new THREE.SphereGeometry(120, 48, 28);
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x4b7fb5) },
    uHorizonColor: { value: new THREE.Color(0xdbe6ee) },
    uBottomColor: { value: new THREE.Color(0x879978) },
    uSunDir: { value: new THREE.Vector3(0.55, 0.62, 0.56).normalize() },
    uOvercast: { value: 0.0 },
    uTime: { value: 0.0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunDir;
      uniform float uOvercast;
      uniform float uTime;
      varying vec3 vWorldDir;

      // Smooth hash noise for soft realistic cumulus wisps
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;
        vec3 skyCol = mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.58));
        if (h < 0.0) {
          skyCol = mix(uHorizonColor, uBottomColor, clamp(-h * 3.5, 0.0, 1.0));
        }

        // Soft Mie sun glow & crisp sun disc
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        vec3 sunGlow = vec3(1.0, 0.94, 0.80) * pow(sunDot, 10.0) * 0.24 * (1.0 - uOvercast);
        float sunDisc = smoothstep(0.9982, 0.9994, sunDot) * (1.0 - uOvercast * 0.95);
        skyCol += sunGlow + vec3(1.0, 0.98, 0.90) * sunDisc * 1.1;

        // Soft drifting clouds above horizon
        if (h > 0.03) {
          vec2 uv = dir.xz / (h + 0.16) * 1.25 + vec2(uTime * 0.004, uTime * 0.0018);
          float c = fbm(uv);
          float cloudMask = smoothstep(mix(0.54, 0.22, uOvercast), mix(0.82, 0.62, uOvercast), c);
          cloudMask *= smoothstep(0.03, 0.20, h);
          vec3 cloudBright = mix(vec3(0.97, 0.97, 0.95), vec3(0.52, 0.57, 0.62), uOvercast);
          vec3 cloudShadow = mix(vec3(0.76, 0.81, 0.86), vec3(0.35, 0.39, 0.44), uOvercast);
          vec3 cloudCol = mix(cloudShadow, cloudBright, smoothstep(0.35, 0.78, c + sunDot * 0.15));
          skyCol = mix(skyCol, cloudCol, cloudMask * mix(0.62, 0.92, uOvercast));
        }

        // Overcast atmospheric tint
        vec3 rainTint = vec3(0.54, 0.60, 0.64);
        skyCol = mix(skyCol, mix(rainTint, skyCol, 0.38), uOvercast);

        gl_FragColor = vec4(skyCol, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  group.add(sky);

  // Subtle procedural daylight IBL reflections for realistic metals (ESP32 RF shield, brass pins, pump, wet soil)
  let envRT = null;
  function setupIBL(renderer) {
    if (!renderer || envRT) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    const envSphere = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vD;
          void main() {
            float h = vD.y;
            vec3 skyC = mix(vec3(0.84, 0.89, 0.92), vec3(0.32, 0.52, 0.78), pow(clamp(h, 0.0, 1.0), 0.55));
            vec3 groundC = mix(vec3(0.46, 0.44, 0.36), vec3(0.28, 0.34, 0.22), clamp(-h * 2.5, 0.0, 1.0));
            vec3 col = h >= 0.0 ? skyC : groundC;
            float sunDot = max(dot(vD, normalize(vec3(0.55, 0.62, 0.56))), 0.0);
            col += vec3(1.0, 0.94, 0.80) * pow(sunDot, 22.0) * 1.4;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    envScene.add(envSphere);
    envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    if ('environmentIntensity' in scene) scene.environmentIntensity = 0.68;
    pmrem.dispose();
  }

  // --- Lighting Rig (Natural warm sun + sky/grass bounce + gentle front fill for soil cross-section) ---
  const hemiLight = new THREE.HemisphereLight(0xd9eaf8, 0x6b7048, 0.92);
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.55);
  sunLight.position.set(11.5, 13.5, 10.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 42;
  const sc = 11.5;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  group.add(sunLight);

  // Soft cool sky fill from opposite rear-left so shadowed leaves & roots stay naturally legible
  const fillLight = new THREE.DirectionalLight(0xb8cde0, 0.55);
  fillLight.position.set(-10, 6, -7);
  group.add(fillLight);

  // Subtle low bounce light aimed toward the soil cross-section face so root hairs stay readable
  const frontBounce = new THREE.DirectionalLight(0xf3e4cc, 0.42);
  frontBounce.position.set(0, -1.2, 9.0);
  group.add(frontBounce);

  // --- Natural Surrounding Terrain with Excavated Observation Apron ---
  const grassTex = createGrassGroundTextures();
  const terrainGeo = new THREE.PlaneGeometry(110, 110, 96, 96);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);

    // Gentle distant rolling meadow hills
    const dist = Math.hypot(x, z);
    const hillFactor = smoothstep(11.0, 42.0, dist);
    let y =
      -0.08 +
      hillFactor *
        (Math.sin(x * 0.085) * Math.cos(z * 0.075) * 2.2 +
          Math.sin(x * 0.17 + z * 0.14) * 0.65);

    // Create a clean excavated observation floor right under/in front of the soil cutaway
    const inCutX = smoothstep(LAYOUT.BLOCK_WIDTH * 0.5 + 4.4, LAYOUT.BLOCK_WIDTH * 0.5 + 0.1, Math.abs(x));
    const inCutZFront = smoothstep(LAYOUT.FRONT_Z + 8.6, LAYOUT.FRONT_Z - 0.1, z);
    const inCutZBack = smoothstep(LAYOUT.BACK_Z - 0.4, LAYOUT.BACK_Z + 0.1, z);
    const trenchMask = inCutX * inCutZFront * inCutZBack;

    // Under the soil block footprint, drop safely to BOTTOM_Y so terrain never pokes through soil
    const insideBlock =
      Math.abs(x) < LAYOUT.BLOCK_WIDTH * 0.5 + 0.12 &&
      z > LAYOUT.BACK_Z - 0.12 &&
      z < LAYOUT.FRONT_Z + 0.12;

    if (insideBlock) {
      y = LAYOUT.BOTTOM_Y - 0.02;
    } else {
      y = THREE.MathUtils.lerp(y, LAYOUT.BOTTOM_Y - 0.02, trenchMask * 0.99);
    }

    // Smooth flat agricultural pad around the water tank & pump on the left
    const padDist = Math.hypot(x - (LAYOUT.TANK_X + 0.3), z - (LAYOUT.TANK_Z + 0.7));
    if (padDist < 2.2 && !insideBlock) {
      y = THREE.MathUtils.lerp(-0.08, y, smoothstep(1.2, 2.2, padDist));
    }

    pos.setY(i, y);
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: grassTex.albedo,
    bumpMap: grassTex.bump,
    bumpScale: 0.08,
    roughness: 0.95,
    metalness: 0.0,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Subtle compacted gravel/soil pad at the bottom of the observation trench & around pump/tank
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x8b806d,
    roughness: 0.96,
    metalness: 0.0,
  });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 5.4), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, LAYOUT.BOTTOM_Y + 0.005, LAYOUT.FRONT_Z + 1.9);
  apron.receiveShadow = true;
  group.add(apron);

  // Subtle concrete pad under tank & water pump
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x9b9890,
    roughness: 0.92,
    metalness: 0.04,
  });
  const tankPad = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 3.15), concreteMat);
  tankPad.position.set(-5.98, -0.05, -0.92);
  tankPad.receiveShadow = true;
  tankPad.castShadow = true;
  group.add(tankPad);

  // Clean concrete pad under right-flank RootSense IoT Electronics Station
  const stationPad = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.14, 2.35), concreteMat);
  stationPad.position.set(LAYOUT.STATION_X, -0.05, LAYOUT.STATION_Z);
  stationPad.receiveShadow = true;
  stationPad.castShadow = true;
  group.add(stationPad);

  // --- Instanced Natural Grass Blades surrounding the field ---
  const bladeCount = 3200;
  const bladeGeo = buildGrassBladeGeometry();
  const grassBladeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const grassMesh = new THREE.InstancedMesh(bladeGeo, grassBladeMat, bladeCount);
  grassMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const baseData = [];
  let placed = 0;
  let seed = 9001;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let attempt = 0; attempt < 9000 && placed < bladeCount; attempt++) {
    const angle = rand() * Math.PI * 2;
    const radius = 3.2 + Math.pow(rand(), 0.72) * 18.0;
    const x = Math.cos(angle) * radius * 1.15;
    const z = Math.sin(angle) * radius * 0.92;

    // Exclude soil plots, observation trench, and tank pad
    if (
      Math.abs(x) < LAYOUT.BLOCK_WIDTH * 0.5 + 1.0 &&
      z > LAYOUT.BACK_Z - 1.15 &&
      z < LAYOUT.FRONT_Z + 8.4
    ) {
      continue;
    }
    if (Math.abs(x) < LAYOUT.BLOCK_WIDTH * 0.5 + 3.8 && z >= LAYOUT.FRONT_Z - 0.5 && z < LAYOUT.FRONT_Z + 7.2) {
      continue;
    }
    if (x > -7.5 && x < -4.6 && z > -2.9 && z < 1.0) continue;
    if (x > 5.0 && x < 8.1 && z > -1.0 && z < 1.75) continue;

    const hScale = 0.65 + rand() * 0.9;
    const wScale = 0.85 + rand() * 0.6;
    const ry = rand() * Math.PI * 2;
    const dist = Math.hypot(x, z);
    const hillFactor = smoothstep(11.0, 42.0, dist);
    const y =
      -0.08 +
      hillFactor *
        (Math.sin(x * 0.085) * Math.cos(z * 0.075) * 2.2 +
          Math.sin(x * 0.17 + z * 0.14) * 0.65);

    dummy.position.set(x, y, z);
    dummy.rotation.set((rand() - 0.5) * 0.18, ry, (rand() - 0.5) * 0.18);
    dummy.scale.set(wScale, hScale, 1);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(placed, dummy.matrix);

    const gHue = 0.21 + (rand() - 0.5) * 0.055;
    const gSat = 0.34 + rand() * 0.18;
    const gLight = 0.26 + rand() * 0.16;
    color.setHSL(gHue, gSat, gLight);
    grassMesh.setColorAt(placed, color);

    baseData.push({ x, y, z, ry, wScale, hScale, phase: rand() * Math.PI * 2 });
    placed++;
  }
  grassMesh.count = placed;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  group.add(grassMesh);

  // --- Rustic Wooden Split-Rail Farm Fence (rear & flanks) ---
  const woodTex = createWoodTexture('#78614a', '#4e3c2b');
  const fenceMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const fenceGroup = new THREE.Group();
  const postXs = [-11, -7.8, -4.6, -1.4, 1.8, 5.0, 8.2, 11.4];
  const fenceZ = -9.2;
  postXs.forEach((px, idx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.6, 8), fenceMat);
    post.position.set(px, 0.72, fenceZ);
    post.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.025;
    post.castShadow = true;
    post.receiveShadow = true;
    fenceGroup.add(post);

    if (idx < postXs.length - 1) {
      const nextX = postXs[idx + 1];
      const len = nextX - px;
      const midX = (px + nextX) * 0.5;
      [0.58, 1.16].forEach((ry) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.08), fenceMat);
        rail.position.set(midX, ry, fenceZ);
        rail.castShadow = true;
        rail.receiveShadow = true;
        fenceGroup.add(rail);
      });
    }
  });
  group.add(fenceGroup);

  // --- Soft Realistic Distant Farm Trees (layered organic canopies, no low-poly cones) ---
  const treePositions = [
    { x: -16.5, z: -14.5, s: 1.2 },
    { x: -10.8, z: -16.8, s: 0.95 },
    { x: -4.2, z: -19.2, s: 1.15 },
    { x: 4.8, z: -18.5, s: 1.05 },
    { x: 11.6, z: -15.4, s: 1.25 },
    { x: 17.0, z: -12.0, s: 1.0 },
    { x: -19.2, z: -6.5, s: 0.95 },
    { x: 18.8, z: -4.2, s: 1.08 },
  ];
  const trunkMat = new THREE.MeshStandardMaterial({
    map: createWoodTexture('#54402f', '#352619'),
    roughness: 0.95,
  });
  const canopyPalette = [0x3d5c2b, 0x4b6b33, 0x56773a, 0x355226];
  treePositions.forEach((tp, idx) => {
    const tGroup = new THREE.Group();
    const h = 3.2 * tp.s;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * tp.s, 0.28 * tp.s, h, 9), trunkMat);
    trunk.position.y = h * 0.45;
    trunk.castShadow = true;
    tGroup.add(trunk);

    // Clustered irregular rounded leaf puffs
    const puffs = [
      [0, h + 0.5 * tp.s, 0, 1.55],
      [0.85 * tp.s, h + 0.1 * tp.s, 0.55 * tp.s, 1.12],
      [-0.8 * tp.s, h + 0.15 * tp.s, -0.45 * tp.s, 1.18],
      [0.45 * tp.s, h + 1.0 * tp.s, -0.6 * tp.s, 1.05],
      [-0.55 * tp.s, h + 0.78 * tp.s, 0.72 * tp.s, 1.0],
    ];
    puffs.forEach(([px, py, pz, pr], pi) => {
      const geo = new THREE.IcosahedronGeometry(pr * tp.s, 2);
      // Gently organic-perturb vertices
      const gp = geo.attributes.position;
      for (let v = 0; v < gp.count; v++) {
        const vx = gp.getX(v);
        const vy = gp.getY(v);
        const vz = gp.getZ(v);
        const n = 1 + 0.14 * Math.sin(vx * 2.1 + pi) * Math.cos(vy * 2.3 + vz * 1.9);
        gp.setXYZ(v, vx * n, vy * n * 0.85, vz * n);
      }
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        color: canopyPalette[(idx + pi) % canopyPalette.length],
        roughness: 0.9,
      });
      const puff = new THREE.Mesh(geo, mat);
      puff.position.set(px, py, pz);
      puff.castShadow = true;
      puff.receiveShadow = true;
      tGroup.add(puff);
    });

    tGroup.position.set(tp.x, 0.0, tp.z);
    group.add(tGroup);
  });

  // --- Update hook for wind sway & rainfall lighting ---
  let grassFrame = 0;
  function update(time, simState) {
    const rainFactor = simState.rainfallOn ? 1.0 : 0.0;
    skyUniforms.uTime.value = time;
    skyUniforms.uOvercast.value = THREE.MathUtils.lerp(skyUniforms.uOvercast.value, rainFactor, 0.04);

    // Modulate natural light levels & subtle IBL reflections smoothly with rainfall
    const sunMix = simState.ambientSun; // 1.0 clear, 0.56 rain
    const normSun = THREE.MathUtils.clamp((sunMix - 0.55) / 0.45, 0, 1);
    sunLight.intensity = THREE.MathUtils.lerp(0.85, 2.55, normSun);
    hemiLight.intensity = THREE.MathUtils.lerp(0.72, 0.92, normSun);
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = THREE.MathUtils.lerp(0.42, 0.72, normSun);
    }
    scene.fog.color.lerpColors(rainFogColor, clearFogColor, normSun);

    // Gentle wind sway on grass blades (throttled lightly on alternate frames for mobile efficiency)
    grassFrame++;
    if (grassFrame % 2 === 0) {
      const windAmp = simState.rainfallOn ? 0.18 : 0.085;
      for (let i = 0; i < baseData.length; i += 2) {
        const b = baseData[i];
        const sway = Math.sin(time * 1.9 + b.phase + b.x * 0.25) * windAmp;
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(sway * 0.5, b.ry, sway);
        dummy.scale.set(b.wScale, b.hScale, 1);
        dummy.updateMatrix();
        grassMesh.setMatrixAt(i, dummy.matrix);
      }
      grassMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return { group, sunLight, setupIBL, update };
}

function buildGrassBladeGeometry() {
  const geo = new THREE.PlaneGeometry(0.055, 0.34, 1, 3);
  geo.translate(0, 0.17, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const t = y / 0.34;
    p.setX(i, p.getX(i) * (1 - t * 0.92));
    p.setZ(i, t * t * 0.075);
  }
  geo.computeVertexNormals();
  return geo;
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
