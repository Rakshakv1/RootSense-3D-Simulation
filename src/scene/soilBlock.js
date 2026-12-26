import * as THREE from 'three';
import { LAYOUT } from './constants.js';
import {
  createSoilSurfaceTextures,
  createSoilCrossSectionTexture,
  createWoodTexture,
} from '../textures/procedural.js';

function createRng(seed = 8821) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds the unified agricultural Maize field soil cutaway:
 * - Single contiguous tilled ridge-and-furrow maize field (no plot divider or second crop)
 * - Scattered realistic soil clods, small pebbles, and dried organic maize residue mulch
 * - Stratified soil cross-section (O/A Topsoil, B Subsoil, C Regolith, R Bedrock)
 * - Dynamic moisture shader with BOTH a global wetting front AND localized radial
 *   drip-irrigation wetting plumes directly beneath every maize column!
 * - Subtle agronomic depth markers (0 cm, 20 cm, 40 cm, 60 cm)
 * - Smooth Underground View cutaway revealing roots, moisture bulbs, and soil sensors
 */
export function buildSoilBlock(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const rng = createRng(5519);
  const surfaceTex = createSoilSurfaceTextures();
  const crossTex = createSoilCrossSectionTexture();
  const woodTex = createWoodTexture('#6b5036', '#46321f');

  const W = LAYOUT.BLOCK_WIDTH;
  const D = LAYOUT.BLOCK_DEPTH;
  const H = LAYOUT.BLOCK_HEIGHT;

  // Color endpoints for realistic wet-vs-dry agricultural loam
  const drySoilColor = new THREE.Color(0xc8a682);
  const wetSoilColor = new THREE.Color(0x4c3724);
  const currentSoilColor = new THREE.Color();

  // --- Contiguous Tilled Maize Field Surface (3 full raised rows + drainage furrows) ---
  const surfGeo = new THREE.PlaneGeometry(W - 0.06, D, 72, 48);
  surfGeo.rotateX(-Math.PI / 2);

  const p = surfGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i);
    const lz = p.getZ(i);
    let ridge = 0;
    for (let r = 0; r < LAYOUT.MAIZE_ROWS_Z.length; r++) {
      const d = Math.abs(lz - LAYOUT.MAIZE_ROWS_Z[r]);
      ridge += Math.exp(-d * d * 4.4) * 0.092;
    }
    const micro =
      Math.sin(lx * 3.8) * Math.cos(lz * 5.2) * 0.016 +
      Math.sin(lx * 9.5 + lz * 7.6) * 0.008;
    p.setY(i, ridge + micro - 0.02);
  }
  surfGeo.computeVertexNormals();

  const surfaceMat = new THREE.MeshStandardMaterial({
    map: surfaceTex.albedo,
    bumpMap: surfaceTex.bump,
    bumpScale: 0.22,
    color: wetSoilColor.clone(),
    roughness: 0.85,
    metalness: 0.02,
    transparent: true,
    opacity: 1.0,
  });
  const soilSurface = new THREE.Mesh(surfGeo, surfaceMat);
  soilSurface.position.set(0, LAYOUT.TOP_Y + 0.01, 0);
  soilSurface.receiveShadow = true;
  group.add(soilSurface);

  // Subtle surface drying cracks overlay (fades in smoothly when soil drops below ~40% moisture)
  const crackMat = new THREE.MeshBasicMaterial({
    map: surfaceTex.cracks,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const crackMesh = new THREE.Mesh(surfGeo.clone(), crackMat);
  crackMesh.position.set(0, LAYOUT.TOP_Y + 0.018, 0);
  group.add(crackMesh);

  // Darkened damp drip strips along all 3 maize rows during active irrigation or rain
  const wetStripGeo = new THREE.PlaneGeometry(W - 0.6, 0.48);
  wetStripGeo.rotateX(-Math.PI / 2);
  const wetStripMat = new THREE.MeshStandardMaterial({
    color: 0x261a0e,
    roughness: 0.3,
    metalness: 0.08,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  LAYOUT.MAIZE_ROWS_Z.forEach((rz) => {
    const strip = new THREE.Mesh(wetStripGeo, wetStripMat);
    strip.position.set(0, LAYOUT.TOP_Y + 0.082, rz);
    group.add(strip);
  });

  // --- Scattered Soil Clods & Dried Maize Mulch Residue (subtle realism) ---
  const clodCount = 190;
  const clodGeo = new THREE.DodecahedronGeometry(0.038, 1);
  const clodMat = new THREE.MeshStandardMaterial({
    color: 0x6b5139,
    roughness: 0.96,
  });
  const clodMesh = new THREE.InstancedMesh(clodGeo, clodMat, clodCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < clodCount; i++) {
    const cx = (rng() - 0.5) * (W - 0.5);
    const cz = (rng() - 0.5) * (D - 0.4);
    let cy = -0.01;
    for (let r = 0; r < LAYOUT.MAIZE_ROWS_Z.length; r++) {
      const d = Math.abs(cz - LAYOUT.MAIZE_ROWS_Z[r]);
      cy += Math.exp(-d * d * 4.4) * 0.092;
    }
    const s = 0.55 + rng() * 1.15;
    dummy.position.set(cx, cy + 0.015, cz);
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    dummy.scale.set(s * 1.25, s * 0.58, s);
    dummy.updateMatrix();
    clodMesh.setMatrixAt(i, dummy.matrix);
  }
  clodMesh.receiveShadow = true;
  clodMesh.castShadow = true;
  group.add(clodMesh);

  // Dried straw/stover flecks scattered in furrows
  const strawCount = 130;
  const strawGeo = new THREE.BoxGeometry(0.14, 0.009, 0.018);
  const strawMat = new THREE.MeshStandardMaterial({ color: 0xa68e5e, roughness: 0.94 });
  const strawMesh = new THREE.InstancedMesh(strawGeo, strawMat, strawCount);
  for (let i = 0; i < strawCount; i++) {
    const sx = (rng() - 0.5) * (W - 0.6);
    const sz = (rng() - 0.5) * (D - 0.5);
    let sy = 0.0;
    for (let r = 0; r < LAYOUT.MAIZE_ROWS_Z.length; r++) {
      const d = Math.abs(sz - LAYOUT.MAIZE_ROWS_Z[r]);
      sy += Math.exp(-d * d * 4.4) * 0.092;
    }
    dummy.position.set(sx, sy + 0.008, sz);
    dummy.rotation.set(0, rng() * Math.PI * 2, (rng() - 0.5) * 0.1);
    dummy.scale.set(0.7 + rng() * 0.85, 1, 0.8 + rng() * 0.6);
    dummy.updateMatrix();
    strawMesh.setMatrixAt(i, dummy.matrix);
  }
  strawMesh.receiveShadow = true;
  group.add(strawMesh);

  // Small natural mineral stones scattered on surface & embedded in lower C/R cutaway strata
  const stoneCount = 110;
  const stoneGeo = new THREE.DodecahedronGeometry(0.052, 1);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x8e8679,
    roughness: 0.9,
    metalness: 0.04,
  });
  const stoneMesh = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
  for (let i = 0; i < stoneCount; i++) {
    const s = 0.55 + rng() * 1.15;
    if (i < 55) {
      // Surface field pebbles
      const sx = (rng() - 0.5) * (W - 0.5);
      const sz = (rng() - 0.5) * (D - 0.45);
      let sy = -0.01;
      for (let r = 0; r < LAYOUT.MAIZE_ROWS_Z.length; r++) {
        const d = Math.abs(sz - LAYOUT.MAIZE_ROWS_Z[r]);
        sy += Math.exp(-d * d * 4.4) * 0.092;
      }
      dummy.position.set(sx, sy + 0.012, sz);
    } else {
      // Embedded 3D regolith/bedrock stones protruding subtly on front soil cutaway
      const sx = (rng() - 0.5) * (W - 0.4);
      const sy = -1.42 - rng() * 1.05;
      dummy.position.set(sx, sy, LAYOUT.FRONT_Z - 0.02);
    }
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    dummy.scale.set(s * 1.3, s * 0.65, s * 0.95);
    dummy.updateMatrix();
    stoneMesh.setMatrixAt(i, dummy.matrix);
  }
  stoneMesh.receiveShadow = true;
  stoneMesh.castShadow = true;
  group.add(stoneMesh);

  // Subtle ambient occlusion contact shadow strip under the cutaway block on the trench apron
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 512;
  aoCanvas.height = 128;
  const aoCtx = aoCanvas.getContext('2d');
  const aoGrad = aoCtx.createLinearGradient(0, 0, 0, 128);
  aoGrad.addColorStop(0.0, 'rgba(18, 14, 10, 0.52)');
  aoGrad.addColorStop(1.0, 'rgba(18, 14, 10, 0.0)');
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 512, 128);
  const aoStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 0.4, 0.72),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(aoCanvas), transparent: true, depthWrite: false })
  );
  aoStrip.rotation.x = -Math.PI / 2;
  aoStrip.position.set(0, LAYOUT.BOTTOM_Y + 0.012, LAYOUT.FRONT_Z + 0.36);
  group.add(aoStrip);

  // --- Weathered Timber Framing (rear & flanks only — clean open cross-section front) ---
  const timberMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.9,
  });
  const rearBeam = new THREE.Mesh(new THREE.BoxGeometry(W + 0.24, 0.18, 0.16), timberMat);
  rearBeam.position.set(0, LAYOUT.TOP_Y + 0.01, LAYOUT.BACK_Z - 0.08);
  rearBeam.castShadow = true;
  rearBeam.receiveShadow = true;
  group.add(rearBeam);

  [-W * 0.5 - 0.08, W * 0.5 + 0.08].forEach((sx) => {
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, D + 0.16), timberMat);
    sideBeam.position.set(sx, LAYOUT.TOP_Y + 0.01, 0);
    sideBeam.castShadow = true;
    sideBeam.receiveShadow = true;
    group.add(sideBeam);
  });

  // Single unified natural wooden field plaque: ROOTSENSE · Maize (Zea mays)
  const stake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.06), timberMat);
  stake.position.set(-4.42, 0.26, 1.92);
  stake.castShadow = true;
  group.add(stake);

  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 176;
  const ctx = signCanvas.getContext('2d');
  ctx.fillStyle = '#eee7d8';
  ctx.fillRect(0, 0, 512, 176);
  ctx.strokeStyle = '#5c4632';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 160);
  ctx.fillStyle = '#2d4022';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MAIZE FIELD', 256, 76);
  ctx.fillStyle = '#5d4b38';
  ctx.font = '32px sans-serif';
  ctx.fillText('Zea mays · RootSense Plot', 256, 128);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.38, 0.045),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.78 })
  );
  plaque.position.set(-4.42, 0.56, 1.94);
  plaque.rotation.x = -0.18;
  plaque.castShadow = true;
  group.add(plaque);

  // --- Underground Stratified Soil Cross-Section Shader + Drip Wetting Bulbs ---
  const frontUniforms = {
    uCrossMap: { value: crossTex.albedo },
    uMoistureShallow: { value: 0.69 },
    uMoistureDeep: { value: 0.66 },
    uWetFront: { value: 0.78 },
    uDripBulb: { value: 0.35 },
    uIrrigating: { value: 0.0 },
    uOpacity: { value: 0.88 },
    uTime: { value: 0.0 },
  };

  const frontMat = new THREE.ShaderMaterial({
    uniforms: frontUniforms,
    transparent: true,
    depthWrite: true,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uCrossMap;
      uniform float uMoistureShallow;
      uniform float uMoistureDeep;
      uniform float uWetFront;
      uniform float uDripBulb;
      uniform float uIrrigating;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vec3 base = texture2D(uCrossMap, vUv).rgb;
        float depthFromTop = 1.0 - vUv.y;

        // Vertical blend between shallow topsoil reading & deep root-zone reading
        float soilMoist = mix(uMoistureShallow, uMoistureDeep, smoothstep(0.18, 0.78, depthFromTop));

        // Organic wavy wetting front descending through horizons
        float wave =
          sin(vUv.x * 28.0 + uTime * 0.14) * 0.022 +
          cos(vUv.x * 14.0) * 0.016;
        float frontMask = 1.0 - smoothstep(uWetFront - 0.16 + wave, uWetFront + 0.12 + wave, depthFromTop);

        // Localized radial drip-emitter wetting plumes under the 7 maize columns!
        float bulbMask = 0.0;
        for (int i = 0; i < 7; i++) {
          float cx = (float(i) + 0.5) / 7.0;
          // Aspect-adjusted distance downward from each maize plant drip emitter
          float dx = (vUv.x - cx) * 7.8;
          float dy = depthFromTop * 1.45;
          float dist = length(vec2(dx, dy));
          float radius = 0.18 + uDripBulb * 0.92;
          float plume = 1.0 - smoothstep(radius - 0.28, radius + 0.12, dist);
          bulbMask = max(bulbMask, plume * uDripBulb);
        }

        float totalWet = clamp(max(frontMask * (0.35 + soilMoist * 0.72), bulbMask * 0.92), 0.0, 1.0);

        // Realistic dry dusty loam -> rich dark saturated loam color shift
        vec3 dryTint = base * vec3(1.28, 1.16, 1.01);
        vec3 wetTint = base * vec3(0.52, 0.46, 0.42);
        vec3 soilCol = mix(dryTint, wetTint, totalWet);

        // Subtle dark damp seepage band along the moving wetting front (edge0 < edge1 strictly!)
        float band = 1.0 - smoothstep(0.0, 0.16, abs(depthFromTop - (uWetFront + wave)));
        vec3 waterTone = vec3(0.18, 0.44, 0.56);
        soilCol = mix(soilCol, waterTone, band * (0.12 + uIrrigating * 0.30) * frontMask);

        // Soft cool moisture distribution hint inside active drip wetting bulbs
        soilCol = mix(soilCol, vec3(0.20, 0.48, 0.62), bulbMask * (0.12 + uIrrigating * 0.20));

        // Gentle grounding shadow near bedrock base
        soilCol *= 0.85 + 0.15 * smoothstep(0.0, 0.12, vUv.y);

        gl_FragColor = vec4(soilCol, uOpacity);
      }
    `,
  });

  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), frontMat);
  frontWall.position.set(0, LAYOUT.TOP_Y - H * 0.5, LAYOUT.FRONT_Z);
  frontWall.renderOrder = 10;
  group.add(frontWall);

  // Subtle steel framing around cutaway soil block
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x3b332c,
    roughness: 0.72,
    metalness: 0.35,
  });
  const bottomFrame = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.08, D + 0.08), edgeMat);
  bottomFrame.position.set(0, LAYOUT.BOTTOM_Y + 0.02, 0);
  bottomFrame.receiveShadow = true;
  group.add(bottomFrame);

  [
    [-W * 0.5, LAYOUT.FRONT_Z],
    [W * 0.5, LAYOUT.FRONT_Z],
    [-W * 0.5, LAYOUT.BACK_Z],
    [W * 0.5, LAYOUT.BACK_Z],
  ].forEach(([cx, cz]) => {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.075, H, 0.075), edgeMat);
    bracket.position.set(cx, LAYOUT.TOP_Y - H * 0.5, cz);
    bracket.castShadow = true;
    group.add(bracket);
  });

  // Solid side & back stratified walls
  const sideWallMat = new THREE.MeshStandardMaterial({
    map: crossTex.albedo,
    bumpMap: crossTex.bump,
    bumpScale: 0.08,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), sideWallMat);
  backWall.position.set(0, LAYOUT.TOP_Y - H * 0.5, LAYOUT.BACK_Z);
  backWall.rotation.y = Math.PI;
  backWall.receiveShadow = true;
  group.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), sideWallMat);
  leftWall.position.set(-W * 0.5, LAYOUT.TOP_Y - H * 0.5, 0);
  leftWall.rotation.y = -Math.PI / 2;
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), sideWallMat);
  rightWall.position.set(W * 0.5, LAYOUT.TOP_Y - H * 0.5, 0);
  rightWall.rotation.y = Math.PI / 2;
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Subtle internal soil slice plane behind the main maize root layer for depth readability
  const innerBackdropMat = new THREE.ShaderMaterial({
    uniforms: {
      uCrossMap: { value: crossTex.albedo },
      uWetFront: frontUniforms.uWetFront,
      uDripBulb: frontUniforms.uDripBulb,
    },
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D uCrossMap;
      uniform float uWetFront;
      uniform float uDripBulb;
      varying vec2 vUv;
      void main() {
        vec3 base = texture2D(uCrossMap, vUv).rgb * 0.52;
        float depth = 1.0 - vUv.y;
        float wet = 1.0 - smoothstep(uWetFront - 0.14, uWetFront + 0.10, depth);
        vec3 col = mix(base * 1.16, mix(base * 0.62, vec3(0.18, 0.44, 0.58), 0.22 + uDripBulb * 0.16), wet);
        gl_FragColor = vec4(col, 0.52);
      }
    `,
  });
  const innerSlice = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.08, H - 0.08), innerBackdropMat);
  innerSlice.position.set(0, LAYOUT.TOP_Y - H * 0.5, -0.52);
  innerSlice.renderOrder = 1;
  group.add(innerSlice);

  // Soil horizon & depth labels along the left vertical cutaway rail
  const strataLabels = [
    { name: '0–15 cm · O/A Topsoil', y: -0.32, color: '#ece3d0' },
    { name: '15–35 cm · B Subsoil', y: -1.04, color: '#efdcbc' },
    { name: '35–55 cm · C Regolith', y: -1.72, color: '#e6d8c0' },
    { name: '55+ cm · R Bedrock', y: -2.28, color: '#d6d0c4' },
  ];
  strataLabels.forEach((sl) => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 56;
    const tctx = c.getContext('2d');
    tctx.fillStyle = 'rgba(28, 24, 18, 0.72)';
    tctx.fillRect(0, 0, 320, 56);
    tctx.strokeStyle = 'rgba(218, 202, 174, 0.42)';
    tctx.lineWidth = 2;
    tctx.strokeRect(2, 2, 316, 52);
    tctx.fillStyle = sl.color;
    tctx.font = 'bold 22px sans-serif';
    tctx.textAlign = 'center';
    tctx.textBaseline = 'middle';
    tctx.fillText(sl.name, 160, 29);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.21),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92 })
    );
    tag.position.set(-W * 0.5 - 0.65, sl.y, LAYOUT.FRONT_Z + 0.02);
    group.add(tag);
  });

  // Update visual soil state each frame
  let currentFrontOpacity = 0.86;
  let currentSurfaceOpacity = 1.0;

  function update(time, simState) {
    const mAvg = THREE.MathUtils.clamp(simState.moisture / 100, 0, 1);
    const mShal = THREE.MathUtils.clamp(simState.moistureShallow / 100, 0, 1);
    const mDeep = THREE.MathUtils.clamp(simState.moistureDeep / 100, 0, 1);

    // Smooth top soil color darkening/lightening driven by shallow soil moisture
    const mCurve = THREE.MathUtils.smoothstep(mShal, 0.14, 0.72);
    currentSoilColor.lerpColors(drySoilColor, wetSoilColor, mCurve);
    surfaceMat.color.copy(currentSoilColor);
    clodMat.color.copy(currentSoilColor).multiplyScalar(0.92);
    surfaceMat.roughness = THREE.MathUtils.lerp(0.98, 0.58, mCurve);

    // Surface cracking appears progressively below ~40% moisture
    crackMat.opacity = THREE.MathUtils.clamp((0.40 - mShal) * 2.4, 0, 0.70);

    // Wet strip under drip lines
    const stripTarget = simState.irrigationOn ? 0.58 : simState.rainfallOn ? 0.36 : 0.0;
    wetStripMat.opacity = THREE.MathUtils.lerp(wetStripMat.opacity, stripTarget, 0.06);

    // Update cross-section shader uniforms
    frontUniforms.uTime.value = time;
    frontUniforms.uMoistureShallow.value = mShal;
    frontUniforms.uMoistureDeep.value = mDeep;
    frontUniforms.uWetFront.value = simState.wetFront;
    frontUniforms.uDripBulb.value = simState.dripBulb;
    frontUniforms.uIrrigating.value = simState.irrigationOn ? 1.0 : simState.rainfallOn ? 0.65 : 0.0;

    // Interactive Underground View smoothly opens the front cutaway & softens topsoil occlusion
    const targetFrontOpacity = simState.undergroundView ? 0.22 : 0.86;
    const targetSurfOpacity = simState.undergroundView ? 0.55 : 1.0;
    currentFrontOpacity = THREE.MathUtils.lerp(currentFrontOpacity, targetFrontOpacity, 0.08);
    currentSurfaceOpacity = THREE.MathUtils.lerp(currentSurfaceOpacity, targetSurfOpacity, 0.08);

    frontUniforms.uOpacity.value = currentFrontOpacity;
    frontMat.depthWrite = !simState.undergroundView && currentFrontOpacity > 0.70;
    surfaceMat.opacity = currentSurfaceOpacity;
    surfaceMat.depthWrite = currentSurfaceOpacity > 0.85;
  }

  return { group, update };
}
